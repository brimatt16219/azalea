import { balance } from "../balance";
import { defineBlock, defineItem, defineRecipe, defineTileEntity } from "../define";
import type { CartKind, ComponentDef, TrackShape } from "../schema";

/**
 * v0.5 stage B, Works and Rails (docs/26-milestone-v0.5-spec.md, 5.3, 5.4 and
 * 5.8, D-156): contraption bases with glue and a handle, track and carts with a
 * winder, and the rope bridge kit and the zipline. Everything here opens with
 * the second Blooming, as Torque does.
 */

const AFTER_HEARTH = { flag: "bloom.2" } as const;
const ENGINEERING = (amount: number) => ({ skill: "skill.engineering", amount }) as const;
const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });
const NETWORK = "network.torque";

/** Wood and metal pieces: any tool picks them up, and they give themselves back. */
const machine = (item: string) => ({
  hardness: 1,
  tool: "any" as const,
  minTier: 0,
  drops: one(item),
});

/** A plain piece with one look, or an idle and a working look. */
function piece<const Name extends string>(
  name: Name,
  components: ComponentDef[],
  opts: { looks?: Record<string, string>; blocks?: boolean; tags?: string[] } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: opts.blocks ?? true,
    breakable: machine(`item.${name}`),
    components,
    sprite: `te.${name}.idle`,
    ...(opts.looks ? { looks: opts.looks } : {}),
    tags: opts.tags ?? ["works"],
  });
}

/** A piece that takes the way its player faced, with a look for each way. */
function faced<const Name extends string>(
  name: Name,
  components: ComponentDef[],
  looks: Record<"n" | "e" | "s" | "w", string>,
  opts: { blocks?: boolean; tags?: string[] } = {},
) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: opts.blocks ?? true,
    breakable: machine(`item.${name}`),
    components,
    faces: true,
    sprite: looks.s,
    looks,
    tags: opts.tags ?? ["works"],
  });
}

/** A base draws Torque while it moves (6.3). */
const base = (kind: "bearing" | "piston" | "pulley"): ComponentDef[] => [
  { kind: "contraption", base: kind },
  { kind: "networkNode", network: NETWORK, role: "consumer", rate: balance.contraptions.tu },
];

/** The four looks of a piece that turns with its facing. */
const fourWays = (name: string) => ({
  n: `te.${name}.n`,
  e: `te.${name}.e`,
  s: `te.${name}.s`,
  w: `te.${name}.w`,
});
/** A piece that looks the same both ways along its line. */
const twoWays = (name: string) => ({
  n: `te.${name}.ns`,
  e: `te.${name}.ew`,
  s: `te.${name}.ns`,
  w: `te.${name}.ew`,
});

/** Track shapes with a look per way, and those that look alike end to end. */
const TRACK: readonly (readonly [TrackShape, "four" | "two"])[] = [
  ["straight", "two"],
  ["curve", "four"],
  ["slope", "four"],
  ["junction", "four"],
  ["booster", "two"],
  ["brake", "two"],
  ["buffer", "four"],
  ["trestle", "two"],
];

/** Carts are walked over and ridden, never placed as pieces: an item sets one on track. */
const CARTS: readonly CartKind[] = ["hand", "engine", "rider", "cargo"];

export const worksTileEntities = [
  piece("bearing", base("bearing"), {
    looks: { working: "te.bearing.working" },
    tags: ["works", "torque"],
  }),
  faced("piston", base("piston"), fourWays("piston"), { tags: ["works", "torque"] }),
  faced("piston_pole", [{ kind: "pistonPole" }], twoWays("piston_pole")),
  piece("pulley", base("pulley"), {
    looks: { working: "te.pulley.working" },
    tags: ["works", "torque"],
  }),
  piece("handle", [{ kind: "handle" }], { looks: { open: "te.handle.on" } }),
  piece(
    "winder",
    [
      { kind: "winder" },
      { kind: "networkNode", network: NETWORK, role: "consumer", rate: balance.carts.winderTu },
    ],
    { looks: { working: "te.winder.working" }, tags: ["works", "torque"] },
  ),
  piece("zipline_post", [{ kind: "zipline" }]),
  // Track is walked over, and faces the way it was laid (5.4).
  ...TRACK.map(([shape, ways]) =>
    faced(
      `track_${shape}`,
      [{ kind: "track", shape }],
      ways === "four" ? fourWays(`track_${shape}`) : twoWays(`track_${shape}`),
      { blocks: false, tags: ["works", "track"] },
    ),
  ),
] as const;

export const worksBlocks = [
  // Laid by the kit over empty sky (5.8): walked on like a slab, broken by any tool.
  defineBlock({
    id: "block.rope_bridge",
    name: "block.rope_bridge.name",
    solid: true,
    walkableTop: true,
    shape: "slab",
    hardness: 0.5,
    tool: "any",
    minTier: 0,
    drops: one("item.rope"),
    sprite: "block.rope_bridge",
    // Planks and rope over the sky: drawn as it is, with no edge (issue 167).
    edges: "none",
    tags: ["wood"],
  }),
] as const;

/** A plain item. Names and descriptions follow the id. */
function basic<const Id extends string>(id: Id, sprite: string, maxStack = 99) {
  const key = id.slice("item.".length);
  return {
    id,
    name: `item.${key}.name`,
    description: `item.${key}.desc`,
    maxStack,
    sprite,
    tags: ["works"],
  };
}

/** Each placed piece, with its tile entity's look as its icon. */
const PLACED: readonly (readonly [string, string])[] = [
  ["bearing", "idle"],
  ["piston", "e"],
  ["piston_pole", "ew"],
  ["pulley", "idle"],
  ["handle", "idle"],
  ["winder", "idle"],
  ["zipline_post", "idle"],
  ...TRACK.map(([shape, ways]): readonly [string, string] => [
    `track_${shape}`,
    ways === "four" ? "e" : "ew",
  ]),
];

export const worksItems = [
  ...PLACED.map(([name, look]) =>
    defineItem({ ...basic(`item.${name}`, `te.${name}.${look}`), places: `te.${name}` }),
  ),
  defineItem({
    ...basic("item.glue", "item.glue", 1),
    use: { kind: "glue", range: balance.contraptions.glueRange },
  }),
  defineItem({
    ...basic("item.rope_bridge_kit", "item.rope_bridge_kit", 16),
    use: { kind: "bridge", block: "block.rope_bridge", span: balance.traversal.bridge },
  }),
  ...CARTS.map((cart) =>
    defineItem({
      ...basic(`item.${cart}_cart`, `te.cart_${cart}.ew`, 1),
      use: {
        kind: "cart",
        cart,
        sprites: { ew: `te.cart_${cart}.ew`, ns: `te.cart_${cart}.ns` },
      },
    }),
  ),
] as const;

const workbench = <const Id extends string>(
  id: Id,
  from: readonly (readonly [string, number])[],
  makes: string,
  count = 1,
) =>
  defineRecipe({
    id,
    station: "station.workbench",
    inputs: from.map(([item, n]) => input(item, n)),
    outputs: [{ item: makes, count }],
    timeSec: 2,
    requires: AFTER_HEARTH,
    xp: ENGINEERING(4),
  });

export const worksRecipes = [
  workbench(
    "recipe.glue",
    [
      ["item.clay", 2],
      ["item.fiber", 4],
      ["item.copper_ingot", 1],
    ],
    "item.glue",
  ),
  workbench(
    "recipe.bearing",
    [
      ["item.iron_ingot", 2],
      ["item.copper_gear", 2],
      ["item.heartwood_planks", 2],
    ],
    "item.bearing",
  ),
  workbench(
    "recipe.piston",
    [
      ["item.iron_sheet", 2],
      ["item.copper_gear", 1],
      ["item.heartwood_planks", 3],
    ],
    "item.piston",
  ),
  workbench("recipe.piston_pole", [["item.iron_ingot", 1]], "item.piston_pole", 2),
  workbench(
    "recipe.pulley",
    [
      ["item.iron_ingot", 2],
      ["item.rope", 8],
      ["item.copper_gear", 1],
    ],
    "item.pulley",
  ),
  workbench(
    "recipe.handle",
    [
      ["item.heartwood_planks", 1],
      ["item.copper_ingot", 1],
    ],
    "item.handle",
  ),
  workbench(
    "recipe.winder",
    [
      ["item.iron_ingot", 3],
      ["item.copper_gear", 2],
    ],
    "item.winder",
  ),
  workbench(
    "recipe.zipline_post",
    [
      ["item.heartwood_planks", 4],
      ["item.rope", 4],
    ],
    "item.zipline_post",
  ),
  workbench(
    "recipe.rope_bridge_kit",
    [
      ["item.heartwood_planks", 6],
      ["item.rope", 6],
    ],
    "item.rope_bridge_kit",
  ),
  // Track: a straight run is cheap, the special pieces take a little metal.
  workbench(
    "recipe.track_straight",
    [
      ["item.iron_ingot", 1],
      ["item.heartwood_planks", 1],
    ],
    "item.track_straight",
    8,
  ),
  workbench("recipe.track_curve", [["item.track_straight", 2]], "item.track_curve", 2),
  workbench("recipe.track_slope", [["item.track_straight", 2]], "item.track_slope", 2),
  workbench(
    "recipe.track_junction",
    [
      ["item.track_straight", 3],
      ["item.copper_gear", 1],
    ],
    "item.track_junction",
  ),
  workbench(
    "recipe.track_booster",
    [
      ["item.track_straight", 1],
      ["item.copper_gear", 1],
      ["item.copper_ingot", 1],
    ],
    "item.track_booster",
  ),
  workbench(
    "recipe.track_brake",
    [
      ["item.track_straight", 1],
      ["item.heartwood_planks", 2],
    ],
    "item.track_brake",
  ),
  workbench(
    "recipe.track_buffer",
    [
      ["item.track_straight", 1],
      ["item.heartwood_planks", 3],
    ],
    "item.track_buffer",
  ),
  workbench(
    "recipe.track_trestle",
    [
      ["item.track_straight", 1],
      ["item.heartwood_planks", 4],
    ],
    "item.track_trestle",
  ),
  // Carts (5.4).
  workbench(
    "recipe.hand_cart",
    [
      ["item.heartwood_planks", 6],
      ["item.iron_ingot", 2],
    ],
    "item.hand_cart",
  ),
  workbench(
    "recipe.engine_cart",
    [
      ["item.iron_sheet", 4],
      ["item.copper_gear", 4],
      ["item.flywheel", 1],
    ],
    "item.engine_cart",
  ),
  workbench(
    "recipe.rider_cart",
    [
      ["item.heartwood_planks", 8],
      ["item.iron_ingot", 2],
      ["item.linen", 2],
    ],
    "item.rider_cart",
  ),
  workbench(
    "recipe.cargo_cart",
    [
      ["item.heartwood_planks", 6],
      ["item.iron_ingot", 2],
      ["item.wood_chest", 1],
    ],
    "item.cargo_cart",
  ),
] as const;
