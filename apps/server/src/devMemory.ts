/**
 * Local development without any secret: `pnpm --filter @azalea/server dev:memory`.
 *
 * Worlds, members and invites live in memory and vanish on restart. Nothing is
 * written to the database. This file is not part of the production build.
 *
 * Sign-in has two modes:
 *   - default: real Supabase sign-ins, checked against the project's public keys.
 *   - DEV_AUTH=local: the server hands out its own guest tokens at POST /dev/guest,
 *     so tests need no network and create no accounts. The smoke test uses this.
 *     In this mode a world named "Kit: <preset>" starts as that dev preset
 *     (packages/host/src/devKits.ts): "Kit: Waters" hands out a rod and a
 *     crate, "Kit: Night" wakes up at 20:00, "Kit: Bloom" with the Sprout
 *     capstone done, and so on.
 *   - Either way the dev tools are on in every world (D-086): the world menu
 *     can load any preset, give things, set the hour and the weather.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { HOME_TEMPLATE, HOME_ZONE, balance, zoneTemplates } from "@azalea/content";
import { type DevKit, type SavedCharacter, devKit } from "@azalea/host";
import { NEW_CHARACTER } from "@azalea/sim";
import {
  type AccessTokenVerifier,
  createAccessTokenVerifier,
  supabaseIssuer,
  supabaseKeys,
} from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { createGameServer, type ServerDeps } from "./createServer";
import { MemoryBugReportStore } from "./bugReports/store";
import { createLogger } from "./log";
import { TEST_ISSUER, createTestAuth } from "./testing/tokens";
import { MemoryRepository } from "./worlds/memoryRepository";

const log = createLogger((line) => console.log(line));
const port = Number(process.env["PORT"] ?? 2567);
const nowMs = () => Date.now();
const repo = new MemoryRepository(nowMs);

/**
 * A world named "Kit: <preset>" (any case) gives each newcomer that dev
 * preset's bag, and wakes up with its quests, flags, hour and weather
 * (D-086). "Kit: Waters" is the "waters" preset. A "Kit: " world with no
 * preset of that name gives the Sprout machines.
 */
const KIT_WORLD = "Kit: ";

function kitOf(worldId: string): DevKit | null {
  const name = repo.worlds.get(worldId)?.name;
  if (!name?.startsWith(KIT_WORLD)) return null;
  const id = name.slice(KIT_WORLD.length).trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return devKit(id) ?? devKit("machines") ?? null;
}

function kitFor(worldId: string, profileId: string): SavedCharacter | null {
  const spawn = zoneTemplates.find((template) => template.id === HOME_TEMPLATE)?.spawn;
  const kit = kitOf(worldId);
  if (!spawn || !kit) return null;
  // The Forge preset tries eating: start with half the hearts.
  const hungry = kit.id === "forge";
  return {
    ...NEW_CHARACTER,
    health: hungry ? NEW_CHARACTER.health / 2 : NEW_CHARACTER.health,
    profileId,
    name: "",
    appearance: { hair: 0, outfit: 0 },
    zoneId: HOME_ZONE,
    pos: spawn,
    inventory: Array.from(
      { length: balance.inventory.hotbarSlots + balance.inventory.bagSlots },
      (_, slot) => kit.items[slot] ?? null,
    ),
    selected: 0,
    activity: null,
  };
}

let verify: AccessTokenVerifier;
let extraRoutes: ServerDeps["extraRoutes"];
let startHour: ServerDeps["startHour"];
let startWeather: ServerDeps["startWeather"];
let startQuests: ServerDeps["startQuests"];
let startFlags: ServerDeps["startFlags"];

if (process.env["DEV_AUTH"] === "local") {
  const auth = await createTestAuth();
  verify = createAccessTokenVerifier({ issuer: TEST_ISSUER, keys: auth.keys });
  const load = repo.loadCharacter.bind(repo);
  repo.loadCharacter = async (worldId, profileId) =>
    (await load(worldId, profileId)) ?? kitFor(worldId, profileId);
  startHour = (worldId) => kitOf(worldId)?.hour;
  startWeather = (worldId) => kitOf(worldId)?.weather;
  startQuests = (worldId) => kitOf(worldId)?.quests;
  startFlags = (worldId) => kitOf(worldId)?.flags;
  extraRoutes = (app) => {
    app.post("/dev/guest", (_req, res) => {
      void auth.accessToken(randomUUID(), { isGuest: true }).then((token) => res.json({ token }));
    });
  };
} else {
  const supabaseUrl = (process.env["SUPABASE_URL"] ?? "").replace(/\/+$/, "");
  if (!supabaseUrl) throw new Error("SUPABASE_URL is not set (the public project URL).");
  verify = createAccessTokenVerifier({
    issuer: supabaseIssuer(supabaseUrl),
    keys: supabaseKeys(supabaseUrl),
  });
}

const server = createGameServer({
  repo,
  // Reports sent to the local server stay in memory, to try the screen without Supabase.
  bugReports: new MemoryBugReportStore(nowMs),
  verifyAccessToken: async (token) => {
    const who = await verify(token);
    if (who) repo.ensureProfile(who.profileId);
    return who;
  },
  joinTokens: createJoinTokens(randomBytes(32), nowMs),
  clientOrigins: (
    process.env["CLIENT_ORIGINS"] ?? "http://localhost:5173,http://127.0.0.1:5173,http://[::1]:5173"
  ).split(","),
  nowMs,
  log,
  ...(extraRoutes ? { extraRoutes } : {}),
  ...(startHour ? { startHour } : {}),
  ...(startWeather ? { startWeather } : {}),
  ...(startQuests ? { startQuests } : {}),
  ...(startFlags ? { startFlags } : {}),
  // Nothing here is saved, so the dev tools are always on (D-086).
  devTools: true,
});

await server.listen(port, "0.0.0.0");
log.warn("memory_server_listening", {
  port,
  auth: extraRoutes ? "local test tokens" : "supabase",
  note: "nothing is saved",
});
