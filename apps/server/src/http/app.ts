import { randomInt } from "node:crypto";
import { balance } from "@azalea/content";
import { TokenBucket } from "@azalea/host";
import {
  CreateWorldRequestSchema,
  type HttpErrorCode,
  InviteCodeSchema,
  PROTOCOL_VERSION,
  SetNameRequestSchema,
  UploadWorldRequestSchema,
} from "@azalea/protocol";
import express, {
  type Application,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { z } from "zod";
import type { AccessTokenVerifier, Identity } from "../auth/accessToken";
import { JOIN_TOKEN_TTL_SEC, type JoinTokens } from "../auth/joinToken";
import type { Logger } from "../log";
import type { WorldRepository } from "../worlds/repository";
import { uploadDelta } from "../worlds/worldRows";

/** Letters and digits that are hard to mix up when read aloud or typed on a phone. */
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_ATTEMPTS = 5;

/** Request allowance per player (or per address when signed out): a burst of 30, then 2 per second. */
const HTTP_BURST = 30;
const HTTP_REFILL_PER_SEC = 2;
const MAX_TRACKED_CALLERS = 10_000;

const STATUS: Record<HttpErrorCode, number> = {
  unauthorized: 401,
  bad_request: 400,
  rate_limited: 429,
  not_found: 404,
  not_member: 403,
  invite_invalid: 404,
  invite_expired: 410,
  world_full: 409,
  server_error: 500,
};

export interface HttpDeps {
  repo: WorldRepository;
  verifyAccessToken: AccessTokenVerifier;
  joinTokens: JoinTokens;
  clientOrigins: string[];
  nowMs: () => number;
  log: Logger;
}

class HttpError extends Error {
  constructor(readonly code: HttpErrorCode) {
    super(code);
  }
}

function fail(res: Response, code: HttpErrorCode): void {
  res.status(STATUS[code]).json({ error: code });
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError("bad_request");
  return result.data;
}

function newInviteCode(): string {
  let code = "";
  for (let i = 0; i < balance.invites.codeLength; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

/**
 * Adds the HTTP endpoints to an Express app. Each one: rate limit, verify the
 * Supabase access token, validate the input with Zod, then check against
 * stored state (membership, invite rules). Nothing a client sends is trusted.
 */
export function mountHttp(app: Application, deps: HttpDeps): void {
  const { repo, log } = deps;
  const buckets = new Map<string, TokenBucket>();

  const allow = (key: string): boolean => {
    const now = deps.nowMs();
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= MAX_TRACKED_CALLERS) buckets.clear();
      bucket = new TokenBucket(HTTP_BURST, HTTP_REFILL_PER_SEC, now);
      buckets.set(key, bucket);
    }
    return bucket.tryTake(now);
  };

  const cors: RequestHandler = (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && deps.clientOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type, Content-Encoding",
      );
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  };

  /** Wraps a handler that needs a signed-in caller. */
  const authed =
    (handler: (who: Identity, req: Request) => Promise<unknown>): RequestHandler =>
    async (req, res) => {
      try {
        const header = req.headers.authorization ?? "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : "";
        const who = token ? await deps.verifyAccessToken(token) : null;
        if (!allow(who?.profileId ?? `ip:${req.ip ?? "unknown"}`))
          throw new HttpError("rate_limited");
        if (!who) throw new HttpError("unauthorized");
        res.json(await handler(who, req));
      } catch (error) {
        if (error instanceof HttpError) {
          fail(res, error.code);
          return;
        }
        log.error("http_error", {
          path: req.route instanceof Object ? String(req.route.path) : req.path,
          message: error instanceof Error ? error.message : String(error),
        });
        fail(res, "server_error");
      }
    };

  const requireProfile = async (who: Identity) => {
    const profile = await repo.getProfile(who.profileId);
    if (!profile) throw new HttpError("unauthorized");
    return profile;
  };

  const worldId = (req: Request) => parse(z.uuid(), req.params["id"]);

  const api = express.Router();
  api.use(cors);
  // An uploaded world is the only large body (call 46): sent gzipped, read whole here.
  api.use("/worlds/upload", express.json({ limit: "32mb" }));
  api.use(express.json({ limit: "4kb" }));

  api.get("/health", (_req, res) => {
    res.json({ ok: true, protocolVersion: PROTOCOL_VERSION });
  });

  api.get(
    "/me",
    authed(async (who) => {
      const profile = await requireProfile(who);
      return { profileId: profile.id, displayName: profile.displayName, isGuest: who.isGuest };
    }),
  );

  api.put(
    "/me/name",
    authed(async (who, req) => {
      const { displayName } = parse(SetNameRequestSchema, req.body);
      await requireProfile(who);
      await repo.setDisplayName(who.profileId, displayName);
      return { profileId: who.profileId, displayName, isGuest: who.isGuest };
    }),
  );

  api.get(
    "/worlds",
    authed(async (who) => ({ worlds: await repo.listWorlds(who.profileId) })),
  );

  api.post(
    "/worlds",
    authed(async (who, req) => {
      const { name } = parse(CreateWorldRequestSchema, req.body);
      await requireProfile(who);
      // The seed is the server's choice, never the client's.
      const id = await repo.createWorld(who.profileId, name, randomInt(2 ** 32));
      log.info("world_created", { worldId: id });
      return { world: { id, name, role: "owner", blooms: 0, day: 1 } };
    }),
  );

  api.post(
    "/worlds/upload",
    authed(async (who, req) => {
      const body = parse(UploadWorldRequestSchema, req.body);
      const profile = await requireProfile(who);
      // The character the uploader played offline becomes theirs, wherever the world names it.
      const text = JSON.stringify({ world: body.world, character: body.character }).replaceAll(
        body.localProfileId,
        who.profileId,
      );
      const { world, character } = JSON.parse(text) as { world: unknown; character: unknown };
      const named =
        character !== null && typeof character === "object"
          ? { ...character, name: profile.displayName }
          : character;
      const upload = uploadDelta(world, named, new Date(deps.nowMs()).toISOString());
      if (!upload) throw new HttpError("bad_request");
      const id = await repo.createWorld(who.profileId, body.name, upload.seed);
      await repo.saveWorld(id, upload.delta);
      log.info("world_uploaded", { worldId: id });
      const { blooms, day } = upload;
      return { world: { id, name: body.name, role: "owner", blooms, day } };
    }),
  );

  api.post(
    "/worlds/:id/invites",
    authed(async (who, req) => {
      const id = worldId(req);
      // Worlds are invite-only and the owner hands out the codes (docs/02-netcode.md).
      if ((await repo.getRole(id, who.profileId)) !== "owner") throw new HttpError("not_member");
      const expiresAt = new Date(deps.nowMs() + balance.invites.expiresSec * 1000);
      for (let attempt = 0; attempt < INVITE_CODE_ATTEMPTS; attempt++) {
        const code = newInviteCode();
        const created = await repo.createInvite({
          code,
          worldId: id,
          createdBy: who.profileId,
          expiresAt,
          uses: balance.invites.uses,
        });
        if (created) return { code, expiresAt: expiresAt.toISOString() };
      }
      throw new Error("could not find a free invite code");
    }),
  );

  api.post(
    "/invites/:code/redeem",
    authed(async (who, req) => {
      const code = parse(InviteCodeSchema, req.params["code"]);
      await requireProfile(who);
      const result = await repo.redeemInvite(code, who.profileId, balance.world.maxMembers);
      switch (result.status) {
        case "ok":
        case "already_member":
          return { worldId: result.worldId };
        case "invalid":
          throw new HttpError("invite_invalid");
        case "expired":
          throw new HttpError("invite_expired");
        case "full":
          throw new HttpError("world_full");
      }
    }),
  );

  api.post(
    "/worlds/:id/join-token",
    authed(async (who, req) => {
      const id = worldId(req);
      const profile = await requireProfile(who);
      if (!(await repo.getRole(id, who.profileId))) throw new HttpError("not_member");
      const token = await deps.joinTokens.sign({
        profileId: who.profileId,
        worldId: id,
        name: profile.displayName,
        isGuest: who.isGuest,
      });
      return { token, expiresInSec: JOIN_TOKEN_TTL_SEC };
    }),
  );

  app.use(api);
}
