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
 *     In this mode a world whose name starts with "Kit: " gives each newcomer a
 *     bag of machines to try, so a test need not play an hour to reach a kiln.
 *     A world whose name starts with "Kit: Night" wakes up at 20:00, and one
 *     whose name starts with "Kit: Rain" wakes up to rain. One that starts
 *     with "Kit: Garden" hands out the garden and sky things, and Land Seeds,
 *     instead. One that starts with "Kit: Build" hands out stacks of blocks
 *     and shapes, to look at how they are drawn. One that starts with
 *     "Kit: Bloom" wakes up with the Sprout capstone done, ready for its
 *     first Blooming (acceptance test 89). One that starts with "Kit: Forge"
 *     hands out an axe and food to a character with half its energy, to try
 *     tool energy and eating (v0.3). One that starts with "Kit: Smith" wakes
 *     up after the first Blooming and hands out a sieve, a furnace, an anvil,
 *     a Tool Bench and a little ore, to smelt and build a copper pickaxe
 *     (acceptance test 141). One that starts with "Kit: Kitchen" hands out
 *     a pot, a campfire, a counter, a pantry and ingredients, to cook. One
 *     that starts with "Kit: Waters" hands out a rod, bait, a shipping crate
 *     and things that sell, to fish off the edge and fill the crate.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { HOME_TEMPLATE, HOME_ZONE, balance, content, zoneTemplates } from "@azalea/content";
import type { SavedCharacter } from "@azalea/host";
import { NEW_CHARACTER, type ItemStack } from "@azalea/sim";
import {
  type AccessTokenVerifier,
  createAccessTokenVerifier,
  supabaseIssuer,
  supabaseKeys,
} from "./auth/accessToken";
import { createJoinTokens } from "./auth/joinToken";
import { createGameServer, type ServerDeps } from "./createServer";
import { createLogger } from "./log";
import { TEST_ISSUER, createTestAuth } from "./testing/tokens";
import { MemoryRepository } from "./worlds/memoryRepository";

const log = createLogger((line) => console.log(line));
const port = Number(process.env["PORT"] ?? 2567);
const nowMs = () => Date.now();
const repo = new MemoryRepository(nowMs);

/** What a newcomer to a "Kit: " world carries, from the first hotbar slot on. */
const KIT_WORLD = "Kit: ";
const NIGHT_WORLD = "Kit: Night";
const RAIN_WORLD = "Kit: Rain";
const GARDEN_WORLD = "Kit: Garden";
const BUILD_WORLD = "Kit: Build";
const BLOOM_WORLD = "Kit: Bloom";
const FORGE_WORLD = "Kit: Forge";
const SMITH_WORLD = "Kit: Smith";
const FIELDS_WORLD = "Kit: Fields";
const KITCHEN_WORLD = "Kit: Kitchen";
const WATERS_WORLD = "Kit: Waters";
const KIT = [
  { item: "item.sieve", count: 1 },
  { item: "item.dirt", count: 4 },
  { item: "item.string_mesh", count: 1 },
  { item: "item.kiln", count: 1 },
  { item: "item.clay", count: 1 },
  { item: "item.twig", count: 1 },
  { item: "item.bed", count: 1 },
  { item: "item.torch", count: 2 },
];
const GARDEN_KIT = [
  { item: "item.bonsai_pot", count: 1 },
  { item: "item.sapling", count: 1 },
  { item: "item.bone_meal", count: 4 },
  { item: "item.daisy_seeds", count: 2 },
  { item: "item.compost_barrel", count: 1 },
  { item: "item.compost_worm", count: 1 },
  { item: "item.silk_moth_cocoon", count: 1 },
  { item: "item.leaves", count: 4 },
  { item: "item.mystery_pod", count: 2 },
  { item: "item.dirt", count: 4 },
  { item: "item.land_seed", count: 3 },
];

const FORGE_KIT = [
  { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
  { item: "item.turnip", count: 4 },
  { item: "item.carrot", count: 4 },
  { item: "item.potato", count: 4 },
  { item: "item.bean", count: 4 },
];

/** Three ingots make a head: one comes from the furnace, two are in the bag. */
const SMITH_KIT = [
  { item: "item.sieve", count: 1 },
  { item: "item.gravel", count: 4 },
  { item: "item.furnace", count: 1 },
  { item: "item.copper_chunk", count: 1 },
  { item: "item.charcoal", count: 2 },
  { item: "item.anvil", count: 1 },
  { item: "item.tool_bench", count: 1 },
  { item: "item.copper_ingot", count: 2 },
  { item: "item.wood_handle", count: 1 },
  { item: "item.wood_binding", count: 1 },
  { item: "item.flint_mesh", count: 1 },
];

const FIELDS_KIT = [
  { item: "item.wood_hoe", count: 1, inst: { durability: 120 } },
  { item: "item.turnip_seeds", count: 8 },
  { item: "item.pumpkin_seeds", count: 4 },
  { item: "item.sprinkler_copper", count: 1 },
  { item: "item.speed_feed", count: 4 },
  { item: "item.rich_loam", count: 4 },
  { item: "item.button_cap_spore", count: 2 },
  { item: "item.turnip", count: 3, inst: { stars: 3, mutation: "mutation.golden" } },
  { item: "item.turnip", count: 2, inst: { stars: 2, mutation: "mutation.giant" } },
  { item: "item.apple", count: 1, inst: { stars: 1, mutation: "mutation.wet" } },
  { item: "item.daisy", count: 1, inst: { stars: 0, mutation: "mutation.rainbow" } },
  { item: "item.turnip", count: 5, inst: { stars: 1 } },
  { item: "item.cherry", count: 2, inst: { stars: 2, mutation: "mutation.moonlit" } },
  { item: "item.heartwood_log", count: 2 },
];

/** A pot by a campfire, a counter and a pantry make a kitchen (v0.3). */
const KITCHEN_KIT = [
  { item: "item.pot", count: 1 },
  { item: "item.campfire", count: 1 },
  { item: "item.counter", count: 1 },
  { item: "item.pantry", count: 1 },
  { item: "item.turnip", count: 6, inst: { stars: 1 } },
  { item: "item.water_cup", count: 6 },
  { item: "item.potato", count: 4 },
  { item: "item.bean", count: 4 },
  { item: "item.carrot", count: 4 },
  { item: "item.wood_axe", count: 1, inst: { durability: 120 } },
];

const WATERS_KIT = [
  { item: "item.wood_rod", count: 1 },
  { item: "item.bait", count: 8 },
  { item: "item.shipping_crate", count: 1 },
  { item: "item.turnip", count: 12 },
  { item: "item.turnip", count: 4, inst: { stars: 2 } },
  { item: "item.potato", count: 8 },
  { item: "item.wood_bucket_water", count: 1, inst: { charges: 4 } },
];

const BUILD_KIT = [
  "item.heartwood_planks",
  "item.cobblestone",
  "item.dirt",
  "item.bricks",
  "item.glass",
  "item.plank_slab",
  "item.plank_stairs",
  "item.ladder",
  "item.plank_fence",
  "item.sand",
  "item.gravel",
  "item.heartwood_log",
  "item.cobble_slab",
  "item.cobble_stairs",
  "item.brick_slab",
  "item.clay_block",
].map((item) => ({ item, count: 64 }));

function kitFor(worldId: string, profileId: string): SavedCharacter | null {
  const spawn = zoneTemplates.find((template) => template.id === HOME_TEMPLATE)?.spawn;
  const name = repo.worlds.get(worldId)?.name;
  if (!spawn || !name?.startsWith(KIT_WORLD)) return null;
  const forge = name.startsWith(FORGE_WORLD);
  const kit: readonly ItemStack[] = name.startsWith(GARDEN_WORLD)
    ? GARDEN_KIT
    : name.startsWith(BUILD_WORLD)
      ? BUILD_KIT
      : forge
        ? FORGE_KIT
        : name.startsWith(SMITH_WORLD)
          ? SMITH_KIT
          : name.startsWith(FIELDS_WORLD)
            ? FIELDS_KIT
            : name.startsWith(KITCHEN_WORLD)
              ? KITCHEN_KIT
              : name.startsWith(WATERS_WORLD)
                ? WATERS_KIT
                : KIT;
  return {
    ...NEW_CHARACTER,
    energy: forge ? NEW_CHARACTER.maxEnergy / 2 : NEW_CHARACTER.energy,
    profileId,
    name: "",
    appearance: { hair: 0, outfit: 0 },
    zoneId: HOME_ZONE,
    pos: spawn,
    inventory: Array.from(
      { length: balance.inventory.hotbarSlots + balance.inventory.bagSlots },
      (_, slot) => kit[slot] ?? null,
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
  startHour = (worldId) =>
    repo.worlds.get(worldId)?.name.startsWith(NIGHT_WORLD) ? balance.sleep.fromHour : undefined;
  startWeather = (worldId) =>
    repo.worlds.get(worldId)?.name.startsWith(RAIN_WORLD) ? "weather.rain" : undefined;
  startQuests = (worldId) => {
    const capstone = content.blooms.find((bloom) => bloom.index === 1)?.capstone;
    return repo.worlds.get(worldId)?.name.startsWith(BLOOM_WORLD) && capstone
      ? [capstone]
      : undefined;
  };
  startFlags = (worldId) =>
    repo.worlds.get(worldId)?.name.startsWith(SMITH_WORLD) ? ["bloom.1"] : undefined;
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
});

await server.listen(port, "0.0.0.0");
log.warn("memory_server_listening", {
  port,
  auth: extraRoutes ? "local test tokens" : "supabase",
  note: "nothing is saved",
});
