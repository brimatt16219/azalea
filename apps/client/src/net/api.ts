import {
  BugReportResponseSchema,
  CreateInviteResponseSchema,
  CreateWorldResponseSchema,
  HttpErrorSchema,
  JoinTokenResponseSchema,
  MeResponseSchema,
  RedeemInviteResponseSchema,
  WorldListResponseSchema,
  type BugReportRequest,
  type HttpErrorCode,
  type MeResponse,
  type UploadWorldRequest,
  type WorldSummary,
} from "@azalea/protocol";
import type { z } from "zod";

/** Why a request did not work. "offline" covers anything that never reached the server. */
export type ApiError = HttpErrorCode | "offline";
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/** The server's HTTP endpoints. Screens never call fetch themselves. */
export interface Api {
  me(): Promise<ApiResult<MeResponse>>;
  setName(displayName: string): Promise<ApiResult<MeResponse>>;
  listWorlds(): Promise<ApiResult<WorldSummary[]>>;
  createWorld(name: string): Promise<ApiResult<WorldSummary>>;
  createInvite(worldId: string): Promise<ApiResult<{ code: string }>>;
  redeemInvite(code: string): Promise<ApiResult<{ worldId: string }>>;
  joinToken(worldId: string): Promise<ApiResult<{ token: string }>>;
  /** Sends an offline world up to become an online one (call 46). */
  uploadWorld(request: UploadWorldRequest): Promise<ApiResult<WorldSummary>>;
  /** Sends a bug report (issue 241, D-300). */
  sendBugReport(report: BugReportRequest): Promise<ApiResult<{ id: string }>>;
}

/** A body gzipped when the browser can, since an uploaded world is large. */
async function encode(text: string): Promise<{ body: BodyInit; gzip: boolean }> {
  if (typeof CompressionStream === "undefined") return { body: text, gzip: false };
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return { body: await new Response(stream).arrayBuffer(), gzip: true };
}

export interface ApiOptions {
  baseUrl: string;
  /** The current Supabase access token, or null when signed out. */
  getAccessToken: () => Promise<string | null>;
  fetchFn?: typeof fetch;
}

export function createApi(options: ApiOptions): Api {
  const fetchFn = options.fetchFn ?? ((...args) => fetch(...args));

  async function call<S extends z.ZodType>(
    method: string,
    path: string,
    schema: S,
    body?: unknown,
    zip = false,
  ): Promise<ApiResult<z.infer<S>>> {
    const token = await options.getAccessToken();
    if (!token) return { ok: false, error: "unauthorized" };
    const sent =
      body === undefined
        ? null
        : zip
          ? await encode(JSON.stringify(body))
          : { body: JSON.stringify(body), gzip: false };

    let response: Response;
    let json: unknown;
    try {
      response = await fetchFn(options.baseUrl + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(sent ? { "Content-Type": "application/json" } : {}),
          ...(sent?.gzip ? { "Content-Encoding": "gzip" } : {}),
        },
        ...(sent ? { body: sent.body } : {}),
      });
      json = await response.json();
    } catch {
      return { ok: false, error: "offline" };
    }

    if (!response.ok) {
      const error = HttpErrorSchema.safeParse(json);
      return { ok: false, error: error.success ? error.data.error : "server_error" };
    }
    // Replies are checked too: a surprise from the server becomes a kind error, not a crash.
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: "server_error" };
  }

  const map = <A, B>(result: ApiResult<A>, pick: (data: A) => B): ApiResult<B> =>
    result.ok ? { ok: true, data: pick(result.data) } : result;
  const seg = encodeURIComponent;

  return {
    me: () => call("GET", "/me", MeResponseSchema),
    setName: (displayName) => call("PUT", "/me/name", MeResponseSchema, { displayName }),
    listWorlds: async () =>
      map(await call("GET", "/worlds", WorldListResponseSchema), (data) => data.worlds),
    createWorld: async (name) =>
      map(await call("POST", "/worlds", CreateWorldResponseSchema, { name }), (d) => d.world),
    createInvite: async (worldId) =>
      map(
        await call("POST", `/worlds/${seg(worldId)}/invites`, CreateInviteResponseSchema),
        (data) => ({ code: data.code }),
      ),
    redeemInvite: (code) =>
      call("POST", `/invites/${seg(code)}/redeem`, RedeemInviteResponseSchema),
    joinToken: async (worldId) =>
      map(
        await call("POST", `/worlds/${seg(worldId)}/join-token`, JoinTokenResponseSchema),
        (data) => ({ token: data.token }),
      ),
    uploadWorld: async (request) =>
      map(
        await call("POST", "/worlds/upload", CreateWorldResponseSchema, request, true),
        (d) => d.world,
      ),
    sendBugReport: (report) => call("POST", "/bug-reports", BugReportResponseSchema, report),
  };
}
