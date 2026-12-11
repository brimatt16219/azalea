import { balance } from "../balance";
import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { PatternDef, StatId } from "../schema";
import { CONSTELLATIONS, type ConstellationDef } from "./nightSky";

/**
 * Stargazing, its first part (docs/30-milestone-v0.9-spec.md, 5.3, D-325,
 * D-355): tracing a constellation of tonight's sky with the Looking Glass or
 * at the observatory, attuning to a bright one at the attunement altar, and
 * the web of perks it opens. Starlight, crystals' stats, starmetal, night
 * rituals and mantles come in row 9b. Pure: the host and every client share
 * `checkTrace` and the webs.
 */

const CANOPY = { flag: "bloom.3" } as const;
const tagged = (...tags: string[]): string[] => tags;
const roll = (item: string) => ({ item, min: 1, max: 1, chance: 1 });
const lifted = (item: string, tool: "axe" | "pickaxe" = "pickaxe") => ({
  hardness: 1.5,
  tool,
  minTier: 0,
  drops: { rolls: [roll(item)] },
});
const cube = { solid: true, walkableTop: true, shape: "cube", minTier: 0 } as const;

/** A constellation by id. */
export function constellationDef(id: string): ConstellationDef | undefined {
  return CONSTELLATIONS.find((one) => one.id === id);
}

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * A finished trace (5.3, test 380): every line joins two of the shape's
 * stars that the shape joins, every line of the shape is drawn, and nothing
 * else is. The order, the direction of a line and lines drawn twice do not
 * matter. Stars past the shape's own (the decoys of `tracePatch`) are wrong.
 */
export function checkTrace(id: string, pairs: readonly (readonly [number, number])[]): boolean {
  const def = constellationDef(id);
  if (!def) return false;
  const want = new Set(def.lines.map(([a, b]) => pairKey(a, b)));
  const drawn = new Set<string>();
  for (const [a, b] of pairs) {
    if (a === b || a < 0 || b < 0 || a >= def.stars.length || b >= def.stars.length) return false;
    const key = pairKey(a, b);
    if (!want.has(key)) return false;
    drawn.add(key);
  }
  return drawn.size === want.size;
}

function hash(a: number, b: number): number {
  let h = Math.imul(a | 0, 2246822519) ^ Math.imul(b | 0, 3266489917);
  h = Math.imul(h ^ (h >>> 15), 668265263);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * The patch of sky a trace is made in (5.3): the shape's stars first, in
 * their own order, then 20 to 40 others round them, the same for a night on
 * every client. Points are in the shape's own units, with a margin round it.
 */
export function tracePatch(id: string, day: number): readonly (readonly [number, number])[] {
  const def = constellationDef(id);
  if (!def) return [];
  const xs = def.stars.map(([x]) => x);
  const ys = def.stars.map(([, y]) => y);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.1);
  const margin = span * 0.35;
  const left = Math.min(...xs) - margin;
  const top = Math.min(...ys) - margin;
  const width = Math.max(...xs) - Math.min(...xs) + margin * 2;
  const height = Math.max(...ys) - Math.min(...ys) + margin * 2;
  const seed = CONSTELLATIONS.indexOf(def) + 1;
  const count = 20 + (hash(day, seed) % 21);
  const out: (readonly [number, number])[] = [...def.stars];
  // Decoys never sit on top of a star already placed.
  const near = span * 0.07;
  for (let i = 0; out.length < def.stars.length + count && i < count * 6; i++) {
    const x = left + ((hash(day * 131 + i, seed * 7) % 1000) / 1000) * width;
    const y = top + ((hash(day * 17 + i, seed * 13 + 1) % 1000) / 1000) * height;
    if (out.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < near)) continue;
    out.push([x, y]);
  }
  return out;
}

// The webs (5.3, test 381): twelve perks in a ring round the constellation, three of them
// next to its heart, and a keystone once six are taken.

export interface StarEffect {
  readonly stat: StatId;
  readonly op: "add" | "mul";
  readonly value: number;
}

interface WebDef {
  /** The three small effects the ring's perks take in turn. */
  readonly ring: readonly [StarEffect, StarEffect, StarEffect];
  /** The keystone's one big idea. */
  readonly key: readonly StarEffect[];
}

const fx = (stat: StatId, op: "add" | "mul", value: number): StarEffect => ({ stat, op, value });

/** The bright constellations' webs, by constellation id. */
export const STAR_WEBS: Readonly<Record<string, WebDef>> = {
  "constellation.plough": {
    ring: [
      fx("cropYield", "add", 0.02),
      fx("workSpeed", "mul", 1.02),
      fx("gardenGrowth", "add", 0.02),
    ],
    // Crops you plant start one stage in.
    key: [fx("plantStage", "add", 1)],
  },
  "constellation.anvil": {
    ring: [fx("breakSpeed", "mul", 1.03), fx("toolWear", "mul", 0.97), fx("luck", "add", 0.25)],
    // Forging gives a star more, one time in five.
    key: [fx("forgeStar", "add", 0.2)],
  },
  "constellation.sail": {
    ring: [fx("moveSpeed", "mul", 1.02), fx("glide", "add", 0.5), fx("voyageSpeed", "add", 0.02)],
    // A second roll: the roll is back in half the time (as the wind charm, D-178).
    key: [fx("dodgeCooldown", "mul", 0.5)],
  },
  "constellation.lantern": {
    ring: [fx("light", "add", 0.5), fx("luck", "add", 0.25), fx("reach", "add", 0.25)],
    // A light of 4 around you always.
    key: [fx("light", "add", 4)],
  },
  "constellation.hearth": {
    ring: [fx("dishHeal", "mul", 1.03), fx("buffTime", "mul", 1.04), fx("friendship", "mul", 1.02)],
    // Dishes heal a quarter more.
    key: [fx("dishHeal", "mul", 1.25)],
  },
  "constellation.shield": {
    ring: [fx("defense", "add", 1), fx("dodgeCooldown", "mul", 0.97), fx("maxHealth", "add", 4)],
    // The first hit of a fight is ignored.
    key: [fx("firstGuard", "add", 1)],
  },
  "constellation.loom": {
    ring: [fx("workSpeed", "mul", 1.02), fx("buildReach", "add", 0.5), fx("toolWear", "mul", 0.97)],
    // Build strokes laid from afar half again as long.
    key: [fx("strokeCells", "mul", 1.5)],
  },
};

/** A web's perks: `<constellation>:<0..11>`, and its keystone `<constellation>:key`. */
export const perkId = (web: string, index: number | "key"): string => `${web}:${index}`;

/** The constellation and the index of a perk id (or "key"), or undefined. */
export function perkOf(id: string): { web: string; index: number | "key" } | undefined {
  const at = id.lastIndexOf(":");
  if (at < 0) return undefined;
  const web = id.slice(0, at);
  const tail = id.slice(at + 1);
  if (!STAR_WEBS[web]) return undefined;
  if (tail === "key") return { web, index: "key" };
  const index = Number(tail);
  return Number.isInteger(index) && index >= 0 && index < balance.stars.webPerks
    ? { web, index }
    : undefined;
}

/** The ring's perks that sit next to the web's heart and need no neighbor. */
const ENTRIES = [0, 4, 8];

/**
 * Whether a perk may be taken beside the perks already taken: an entry, or
 * one beside a perk taken; the keystone once `keystoneAfter` perks are.
 * Never one already taken, and only on the web the character is attuned to.
 */
export function perkOpen(
  attuned: string | undefined,
  taken: readonly string[],
  id: string,
): boolean {
  const perk = perkOf(id);
  if (!perk || perk.web !== attuned || taken.includes(id)) return false;
  if (perk.index === "key") {
    const ring = taken.filter((one) => perkOf(one)?.index !== "key").length;
    return ring >= balance.stars.keystoneAfter;
  }
  if (ENTRIES.includes(perk.index)) return true;
  const n = balance.stars.webPerks;
  return [(perk.index + 1) % n, (perk.index + n - 1) % n].some((side) =>
    taken.includes(perkId(perk.web, side)),
  );
}

/** A character's level on their web from star XP (a point a level), up to `maxLevel`. */
export function starLevel(xp: number): number {
  return Math.min(balance.stars.maxLevel, Math.floor(Math.max(0, xp) / balance.stars.levelXp));
}

/** What the perks taken give, for `statOf`. */
export function starEffects(perks: readonly string[]): StarEffect[] {
  const out: StarEffect[] = [];
  for (const id of perks) {
    const perk = perkOf(id);
    const web = perk ? STAR_WEBS[perk.web] : undefined;
    if (!perk || !web) continue;
    if (perk.index === "key") out.push(...web.key);
    else out.push(web.ring[perk.index % 3] as StarEffect);
  }
  return out;
}

// The altar and the observatory are multiblocks with a controller (D-077, D-223).

const SQUARE = (half: number) =>
  Array.from({ length: (half * 2 + 1) ** 2 }, (_, i) => ({
    dx: (i % (half * 2 + 1)) - half,
    dy: Math.floor(i / (half * 2 + 1)) - half,
  }));

export const stargazingPatterns: PatternDef[] = [
  {
    id: "pattern.attunement_altar",
    controller: "te.attunement_altar",
    rotates: false,
    cells: [
      ...SQUARE(1).map(({ dx, dy }) => ({ dx, dy, dz: -1, block: "block.starstone" })),
      ...[
        [-2, -2],
        [2, -2],
        [-2, 2],
        [2, 2],
      ].map(([dx, dy]) => ({
        dx: dx as number,
        dy: dy as number,
        dz: 0,
        tileEntity: "te.lens_pillar",
      })),
    ],
  },
  {
    id: "pattern.observatory",
    controller: "te.brass_telescope",
    rotates: false,
    cells: SQUARE(2).map(({ dx, dy }) => ({ dx, dy, dz: -1, block: "block.starstone" })),
  },
];

export const stargazingBlocks = [
  defineBlock({
    ...cube,
    id: "block.starstone",
    name: "block.starstone.name",
    hardness: 2,
    tool: "pickaxe",
    drops: { rolls: [roll("item.starstone")] },
    sprite: "block.starstone",
    faces: { top: "block.starstone.top", front: "block.starstone.front" },
    tags: tagged("stone", "starstone"),
  }),
];

export const stargazingItems = [
  defineItem({
    id: "item.looking_glass",
    name: "item.looking_glass.name",
    description: "item.looking_glass.desc",
    sprite: "item.looking_glass",
    maxStack: 1,
    tags: tagged("tool", "looking_glass"),
    sellPrice: 120,
  }),
  defineItem({
    id: "item.rock_crystal",
    name: "item.rock_crystal.name",
    description: "item.rock_crystal.desc",
    sprite: "item.rock_crystal",
    maxStack: 64,
    tags: tagged("crystal", "gem_rough"),
    sellPrice: 60,
  }),
  defineItem({
    id: "item.starstone",
    name: "item.starstone.name",
    description: "item.starstone.desc",
    sprite: "item.starstone",
    maxStack: 64,
    tags: tagged("stone"),
    sellPrice: 6,
    places: "block.starstone",
  }),
  defineItem({
    id: "item.shifting_star",
    name: "item.shifting_star.name",
    description: "item.shifting_star.desc",
    sprite: "item.shifting_star",
    maxStack: 16,
    tags: tagged("magic", "shifting_star"),
    sellPrice: 200,
  }),
  defineItem({
    id: "item.attunement_altar",
    name: "item.attunement_altar.name",
    description: "item.attunement_altar.desc",
    sprite: "item.attunement_altar",
    maxStack: 1,
    tags: tagged("magic"),
    places: "te.attunement_altar",
  }),
  defineItem({
    id: "item.lens_pillar",
    name: "item.lens_pillar.name",
    description: "item.lens_pillar.desc",
    sprite: "item.lens_pillar",
    maxStack: 16,
    tags: tagged("magic"),
    places: "te.lens_pillar",
  }),
  defineItem({
    id: "item.brass_telescope",
    name: "item.brass_telescope.name",
    description: "item.brass_telescope.desc",
    sprite: "item.brass_telescope",
    maxStack: 1,
    tags: tagged("magic"),
    places: "te.brass_telescope",
  }),
];

export const stargazingEntities = [
  // The attunement altar (5.3): a character attunes here at night to a bright constellation traced.
  defineTileEntity({
    id: "te.attunement_altar",
    name: "te.attunement_altar.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.attunement_altar"),
    components: [
      { kind: "multiblockController", pattern: "pattern.attunement_altar" },
      { kind: "light", value: 2, color: "sky" },
    ],
    sprite: "te.attunement_altar",
    tags: tagged("magic", "attunement_altar"),
  }),
  defineTileEntity({
    id: "te.lens_pillar",
    name: "te.lens_pillar.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.lens_pillar"),
    components: [{ kind: "light", value: 1, color: "sky" }],
    sprite: "te.lens_pillar",
    tags: tagged("magic", "lens_pillar"),
  }),
  // The observatory's brass telescope (5.3): with its floor of starstone it sees dim and faint ones.
  defineTileEntity({
    id: "te.brass_telescope",
    name: "te.brass_telescope.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: lifted("item.brass_telescope"),
    components: [
      { kind: "multiblockController", pattern: "pattern.observatory" },
      { kind: "light", value: 1, color: "sky" },
    ],
    sprite: "te.brass_telescope",
    tags: tagged("magic", "telescope"),
  }),
];

const it = (item: string, count = 1) => ({ ref: { item }, count });
const workbench = (
  id: string,
  out: string,
  inputs: { ref: { item: string }; count: number }[],
  count = 1,
) =>
  defineRecipe({
    id: `recipe.${id}`,
    station: "station.workbench",
    inputs,
    outputs: [{ item: out, count }],
    timeSec: 3,
    requires: CANOPY,
    xp: { skill: "skill.arcana", amount: 8 },
  });

export const stargazingRecipes = [
  workbench("looking_glass", "item.looking_glass", [
    it("item.glass", 2),
    it("item.copper_ingot", 2),
  ]),
  workbench("starstone", "item.starstone", [it("item.cobblestone", 8), it("item.rock_crystal")], 8),
  workbench("attunement_altar", "item.attunement_altar", [
    it("item.starstone", 4),
    it("item.rock_crystal", 2),
    it("item.copper_ingot", 2),
  ]),
  workbench("lens_pillar", "item.lens_pillar", [
    it("item.starstone", 2),
    it("item.glass"),
    it("item.rock_crystal"),
  ]),
  workbench("brass_telescope", "item.brass_telescope", [
    it("item.bronze_ingot", 4),
    it("item.glass", 2),
    it("item.rock_crystal"),
  ]),
];
