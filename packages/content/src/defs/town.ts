import { balance } from "../balance";
import {
  defineItem,
  defineLicense,
  defineMilestone,
  defineModifier,
  defineProject,
  defineRecipe,
  defineService,
  defineStructure,
  defineTileEntity,
} from "../define";
import type { ComponentDef, LootTable, Objective, ServiceKind, StructureDef } from "../schema";

/**
 * v0.4 stage C, the Town (docs/25-milestone-v0.4-spec.md, 5.4 to 5.6, 5.17
 * and 5.18): the notice board and the locker, Merit's milestones, the six
 * licenses, the five community projects and their structures, the three
 * house kits and the villagers' services. The rules that use them are
 * packages/sim (row 10).
 */

const AFTER_BLOOM = { flag: "bloom.1" } as const;

const one = (item: string) => ({ rolls: [{ item, min: 1, max: 1, chance: 1 }] });
const input = (item: string, count: number) => ({ ref: { item }, count });

// Structures. Their origin is the ground cell aimed at: layer 0 is the ground
// itself, filled only where it is empty (a floor over a gap), and layer 1 is
// where a player stands. Nothing is ever replaced (6.6, D-059).

type Cell = StructureDef["cells"][number];
type Piece = NonNullable<StructureDef["pieces"]>[number];

const PLANKS = "block.heartwood_planks";
const BRICKS = "block.bricks";
const COBBLE = "block.cobblestone";
const GLASS = "block.glass";

/** Every cell of a w by h rectangle at one layer. */
function layer(w: number, h: number, dz: number, block: string, from: [number, number] = [0, 0]) {
  const cells: Cell[] = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) cells.push({ dx: from[0] + dx, dy: from[1] + dy, dz, block });
  }
  return cells;
}

/** The ring of a w by h rectangle at one layer, leaving out the cells in `gaps`. */
function ring(w: number, h: number, dz: number, block: string, gaps: [number, number][] = []) {
  return layer(w, h, dz, block).filter(
    (cell) =>
      (cell.dx === 0 || cell.dy === 0 || cell.dx === w - 1 || cell.dy === h - 1) &&
      !gaps.some(([x, y]) => x === cell.dx && y === cell.dy),
  );
}

/**
 * A room of `inside` floor tiles with walls two high, a door in the middle of
 * its front, a lintel over it, a roof and a floor laid into any gap. A bed, a
 * light and a seat make it a home (v0.2, 6.11).
 */
function room(inside: [number, number], wall: string, windows = false) {
  const w = inside[0] + 2;
  const h = inside[1] + 2;
  const door: [number, number] = [Math.floor(w / 2), h - 1];
  const glass: [number, number][] = windows
    ? [
        [2, 0],
        [w - 3, 0],
      ]
    : [];
  return {
    door,
    cells: [
      ...layer(w, h, 0, PLANKS),
      ...ring(w, h, 1, wall, [door]),
      // The door is two cells high, so a body (two layers tall) walks through it.
      ...ring(w, h, 2, wall, [...glass, door]),
      ...glass.map(([dx, dy]) => ({ dx, dy, dz: 2, block: GLASS })),
      ...layer(w, h, 3, PLANKS),
    ],
  };
}

function structure<const Name extends string>(name: Name, cells: Cell[], pieces: Piece[]) {
  return defineStructure({ id: `structure.${name}`, cells, pieces, rotates: true });
}

const cottage = room([5, 5], PLANKS, true);
const extraRoom = room([4, 4], PLANKS);
const bakery = room([5, 4], BRICKS, true);
const museum = room([7, 5], BRICKS, true);
const museumWing = room([5, 4], BRICKS, true);
/** Each wing's display piece (v0.8, 5.10). */
const WING_PIECE = {
  fish: "museum_tank",
  bugs: "museum_case",
  relics: "museum_relic_case",
  crafts: "museum_frame",
} as const;

export const townStructures = [
  // House kits (5.6): a cottage, an extra room and a porch.
  structure("kit_cottage", cottage.cells, [
    { dx: cottage.door[0], dy: cottage.door[1], dz: 1, te: "te.door" },
  ]),
  structure("kit_room", extraRoom.cells, [
    { dx: extraRoom.door[0], dy: extraRoom.door[1], dz: 1, te: "te.door" },
  ]),
  structure(
    "kit_porch",
    [
      ...layer(5, 2, 0, PLANKS),
      ...ring(5, 2, 1, "block.plank_fence", [
        [1, 0],
        [2, 0],
        [3, 0],
        [2, 1],
      ]),
    ],
    [],
  ),
  // The community projects (5.6).
  structure(
    "town_hearth",
    [
      ...layer(7, 5, 0, COBBLE),
      ...layer(7, 1, 1, BRICKS),
      ...layer(7, 1, 2, BRICKS),
      { dx: 3, dy: 0, dz: 3, block: BRICKS },
      { dx: 3, dy: 0, dz: 4, block: BRICKS },
      ...[1, 2, 4, 5].map((dx) => ({ dx, dy: 3, dz: 1, block: "block.plank_slab" })),
    ],
    [{ dx: 3, dy: 1, dz: 1, te: "te.communal_oven" }],
  ),
  structure("bakery", bakery.cells, [
    { dx: bakery.door[0], dy: bakery.door[1], dz: 1, te: "te.door" },
    { dx: 3, dy: 2, dz: 1, te: "te.bread_basket" },
  ]),
  structure(
    "clock_tower",
    [
      ...layer(3, 3, 0, COBBLE),
      ...[1, 2, 3, 4, 5].flatMap((dz) => layer(3, 3, dz, COBBLE)),
      ...ring(3, 3, 6, GLASS),
      { dx: 1, dy: 1, dz: 6, block: COBBLE },
      ...layer(3, 3, 7, COBBLE),
    ],
    [{ dx: 1, dy: 3, dz: 1, te: "te.town_clock" }],
  ),
  structure(
    "bathhouse",
    [
      ...layer(7, 6, 0, PLANKS),
      ...ring(7, 6, 1, BRICKS, [[3, 5]]),
      ...layer(5, 2, 1, "block.water", [1, 1]),
    ],
    [{ dx: 3, dy: 3, dz: 1, te: "te.warm_bath" }],
  ),
  structure(
    "fishing_pier",
    [
      ...layer(3, 8, 0, PLANKS),
      ...[2, 3, 4, 5, 6, 7].flatMap((dy) => [
        { dx: 0, dy, dz: 1, block: "block.plank_fence" },
        { dx: 2, dy, dz: 1, block: "block.plank_fence" },
      ]),
    ],
    [{ dx: 1, dy: 7, dz: 1, te: "te.pier_post" }],
  ),
  // The museum and its four wings (v0.8, 5.10, D-280).
  structure("museum", museum.cells, [
    { dx: museum.door[0], dy: museum.door[1], dz: 1, te: "te.door" },
    { dx: 4, dy: 1, dz: 1, te: "te.museum_desk" },
    { dx: 2, dy: 2, dz: 1, te: "te.museum_pedestal" },
    { dx: 6, dy: 2, dz: 1, te: "te.museum_pedestal" },
  ]),
  ...(["fish", "bugs", "relics", "crafts"] as const).map((wing) =>
    structure(`museum_${wing}`, museumWing.cells, [
      { dx: museumWing.door[0], dy: museumWing.door[1], dz: 1, te: "te.door" },
      { dx: 2, dy: 1, dz: 1, te: `te.${WING_PIECE[wing]}` },
      { dx: 4, dy: 1, dz: 1, te: `te.${WING_PIECE[wing]}` },
    ]),
  ),
] as const;

// The pieces that stand in the world.

/** A function piece of a project: it stands as scaffolding until the opening, and is never broken. */
function functionPiece<const Name extends string>(name: Name, components: ComponentDef[]) {
  return defineTileEntity({
    id: `te.${name}`,
    name: `te.${name}.name`,
    footprint: [1, 1],
    blocksMovement: true,
    components,
    sprite: `te.${name}.idle`,
    tags: ["project"],
  });
}

export const townTileEntities = [
  // A project's site (6.6): scaffolding where its function piece will stand, given to until it opens.
  functionPiece("project_site", []),
  defineTileEntity({
    id: "te.notice_board",
    name: "te.notice_board.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.notice_board") },
    components: [{ kind: "noticeBoard" }],
    sprite: "te.notice_board.idle",
    tags: [],
  }),
  defineTileEntity({
    id: "te.locker",
    name: "te.locker.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: { hardness: 1, tool: "axe", minTier: 0, drops: one("item.locker") },
    components: [{ kind: "locker" }],
    sprite: "te.locker.idle",
    tags: [],
  }),
  // Cooks like an oven, for everyone (5.6). The Hearth is its own fire.
  functionPiece("communal_oven", [
    {
      kind: "cooking",
      station: "station.oven",
      slots: balance.cooking.slots,
      sec: balance.cooking.ovenSec,
      plain: "item.plain_bake",
    },
  ]),
  functionPiece("bread_basket", [{ kind: "basket", item: "item.bread", perDay: 1 }]),
  functionPiece("town_clock", []),
  functionPiece("warm_bath", [
    { kind: "seat", gives: { modifier: "modifier.refreshed", minutes: 10 } },
  ]),
  functionPiece("pier_post", []),
] as const;

export const townModifiers = [
  defineModifier({
    id: "modifier.refreshed",
    name: "modifier.refreshed.name",
    effects: [{ stat: "moveSpeed", op: "mul", value: 1.1 }],
  }),
  defineModifier({
    id: "modifier.feast",
    name: "modifier.feast.name",
    effects: [{ stat: "maxHealth", op: "add", value: balance.feast.maxHealth }],
  }),
] as const;

const KITS = ["cottage", "room", "porch"] as const;

const simple = <const Id extends string>(id: Id, sprite: string) => ({
  id,
  name: `${id}.name`,
  description: `${id}.desc`,
  sprite,
  maxStack: 16,
  tags: [] as string[],
});

export const townItems = [
  defineItem({ ...simple("item.notice_board", "te.notice_board.idle"), places: "te.notice_board" }),
  defineItem({ ...simple("item.locker", "te.locker.idle"), places: "te.locker" }),
  ...KITS.map((kit) =>
    defineItem({
      ...simple(`item.kit_${kit}`, kit === "cottage" ? "item.house_kit" : `item.house_kit@${kit}`),
      use: { kind: "kit", structure: `structure.kit_${kit}` },
    }),
  ),
] as const;

/** What a kit costs at Linden's (5.6): materials and Pels. */
const KIT_COST: Record<(typeof KITS)[number], { inputs: [string, number][]; pels: number }> = {
  cottage: {
    inputs: [
      ["item.heartwood_planks", 80],
      ["item.glass", 2],
      ["item.door", 1],
    ],
    pels: 300,
  },
  room: {
    inputs: [
      ["item.heartwood_planks", 60],
      ["item.door", 1],
    ],
    pels: 200,
  },
  porch: { inputs: [["item.heartwood_planks", 24]], pels: 80 },
};

export const townRecipes = [
  defineRecipe({
    id: "recipe.notice_board",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 12), input("item.linen", 2)],
    outputs: [{ item: "item.notice_board", count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  }),
  defineRecipe({
    id: "recipe.locker",
    station: "station.workbench",
    inputs: [input("item.heartwood_planks", 8), input("item.copper_ingot", 2)],
    outputs: [{ item: "item.locker", count: 1 }],
    timeSec: 2,
    requires: AFTER_BLOOM,
  }),
  ...KITS.map((kit) =>
    defineRecipe({
      id: `recipe.trade.linden.kit_${kit}`,
      station: "station.villager.linden",
      inputs: KIT_COST[kit].inputs.map(([item, count]) => input(item, count)),
      outputs: [{ item: `item.kit_${kit}`, count: 1 }],
      timeSec: 0,
      dailyLimit: 2,
      pels: KIT_COST[kit].pels,
    }),
  ),
] as const;

// Merit (5.5).

const counted = (count: string, atLeast: number): Objective => ({ count, atLeast });

/** Twenty kinds of daily milestone, each `balance.merit.daily`. */
const DAILY: Record<string, Objective> = {
  harvest: counted("harvested", 20),
  cook: counted("cooked", 3),
  talk: counted("talked", 5),
  fish: counted("fished", 3),
  place: counted("placed", 30),
  break: counted("broken", 40),
  ship: counted("shipped", 5),
  request: counted("requests", 1),
  gift: counted("gifted", 1),
  eat: counted("eaten", 2),
  craft: counted("crafted", 10),
  pick: counted("picked", 10),
  earn: counted("earned", 200),
  donate: counted("donated", 20),
  order: counted("orders", 5),
  soothe: counted("soothed", 5),
  cloud_fish: counted("fished_at:cloud", 1),
  three_stars: counted("stars:3", 1),
  grow: counted("grown", 1),
  sleep: counted("slept", 1),
};

/** Twenty-four lifetime milestones, from 25 to 100 Merit. */
const LIFETIME: Record<string, [Objective, number]> = {
  place_1000: [counted("placed", 1000), 100],
  break_1000: [counted("broken", 1000), 75],
  harvest_200: [counted("harvested", 200), 50],
  harvest_1000: [counted("harvested", 1000), 100],
  cook_50: [counted("cooked", 50), 50],
  eat_50: [counted("eaten", 50), 25],
  fish_100: [counted("fished", 100), 50],
  fish_kinds: [counted("fish_found", 10), 100],
  craft_500: [counted("crafted", 500), 50],
  three_stars_25: [counted("stars:3", 25), 50],
  ship_100: [counted("shipped", 100), 50],
  earn_10000: [counted("earned", 10000), 75],
  sleep_30: [counted("slept", 30), 25],
  talk_100: [counted("talked", 100), 25],
  gift_25: [counted("gifted", 25), 25],
  requests_10: [counted("requests", 10), 25],
  requests_50: [counted("requests", 50), 75],
  soothe_50: [counted("soothed", 50), 50],
  donate_500: [counted("donated", 500), 75],
  orders_100: [counted("orders", 100), 50],
  kits_3: [counted("kits", 3), 50],
  projects_3: [{ projects: 3 }, 100],
  friends_5: [{ befriended: 5, hearts: 2 }, 50],
  best_friend: [{ befriended: 1, hearts: 10 }, 100],
};

export const milestones = [
  ...Object.entries(DAILY).map(([key, objective]) =>
    defineMilestone({
      id: `milestone.daily.${key}`,
      kind: "daily",
      name: `milestone.daily.${key}.name`,
      objective,
      merit: balance.merit.daily,
    }),
  ),
  ...Object.entries(LIFETIME).map(([key, [objective, merit]]) =>
    defineMilestone({
      id: `milestone.lifetime.${key}`,
      kind: "lifetime",
      name: `milestone.lifetime.${key}.name`,
      objective,
      merit,
    }),
  ),
];

const SECOND_PETAL: Objective = { flag: "bloom.2" };

function license<const Name extends string>(name: Name, merit: number, requires: Objective[] = []) {
  return defineLicense({
    id: `license.${name}`,
    name: `license.${name}.name`,
    text: `license.${name}.text`,
    merit,
    requires,
    grants: [`license.${name}`],
    icon: name === "backpack_plus" ? "item.backpack" : `ui.license@${name}`,
  });
}

/**
 * The six licenses (5.5). The larger backpack also needs the backpack worn,
 * which the rule checks on the character (`backpack` in its state).
 */
export const licenses = [
  license("backpack_plus", 250),
  license("ranch", 300, [SECOND_PETAL]),
  license("cafe", 300, [SECOND_PETAL]),
  license("helper_slot", 200),
  license("shop_stock", 200),
  license("cozy_bench", 150),
] as const;

// Community projects (5.6).

const AFTER_HEARTH: Objective[] = [{ project: "project.town_hearth" }];

function project<const Name extends string>(
  name: Name,
  def: {
    needs: Record<string, number>;
    fluids?: { fluid: string; mb: number }[];
    requires: Objective[];
    piece: string;
    /** When the piece is drawn as another's look. */
    icon?: string;
  },
) {
  return defineProject({
    id: `project.${name}`,
    name: `project.${name}.name`,
    text: `project.${name}.text`,
    structure: `structure.${name}`,
    needs: Object.entries(def.needs).map(([item, count]) => ({ item, count })),
    ...(def.fluids ? { fluids: def.fluids } : {}),
    requires: def.requires,
    piece: def.piece,
    perk: `project.${name}`,
    icon: def.icon ?? `${def.piece}.idle`,
  });
}

export const projects = [
  // The signature structure of Hearth, proposed once Linden is on the island.
  project("town_hearth", {
    needs: {
      "item.cobblestone": 200,
      "item.brick": 60,
      "item.heartwood_planks": 40,
      "item.copper_ingot": 10,
      "item.turnip_soup": 1,
    },
    requires: [{ count: "met:villager.linden", atLeast: 1 }],
    piece: "te.communal_oven",
  }),
  project("bakery", {
    needs: {
      "item.heartwood_planks": 120,
      "item.brick": 40,
      "item.glass": 20,
      "item.flour": 30,
    },
    requires: AFTER_HEARTH,
    piece: "te.bread_basket",
  }),
  project("clock_tower", {
    needs: {
      "item.cobblestone": 150,
      "item.bronze_ingot": 20,
      "item.glass": 10,
      "item.iron_ingot": 1,
    },
    requires: AFTER_HEARTH,
    piece: "te.town_clock",
  }),
  project("bathhouse", {
    needs: { "item.brick": 100, "item.heartwood_planks": 40, "item.linen": 10 },
    fluids: [{ fluid: "fluid.water", mb: 2000 }],
    requires: AFTER_HEARTH,
    piece: "te.warm_bath",
  }),
  project("fishing_pier", {
    needs: { "item.heartwood_planks": 120, "item.rope": 20, "item.copper_ingot": 10 },
    requires: AFTER_HEARTH,
    piece: "te.pier_post",
  }),
  // The museum, once a relic has been appraised, opens the garden wing (v0.8, 5.10).
  project("museum", {
    needs: {
      "item.cobblestone": 150,
      "item.brick": 60,
      "item.glass": 20,
      "item.heartwood_planks": 60,
    },
    requires: [{ count: "appraised", atLeast: 1 }],
    piece: "te.museum_desk",
    icon: "te.counter.idle@museum",
  }),
  // Each wing, once anyone's codex of its section is a quarter found.
  project("museum_fish", {
    needs: { "item.brick": 40, "item.glass": 30, "item.heartwood_planks": 30 },
    fluids: [{ fluid: "fluid.water", mb: 2000 }],
    requires: [{ project: "project.museum" }, { count: "codex25:fish", atLeast: 1 }],
    piece: "te.museum_tank",
    icon: "te.display_box.idle@museum_tank",
  }),
  project("museum_bugs", {
    needs: { "item.brick": 40, "item.glass": 16, "item.linen": 10 },
    requires: [{ project: "project.museum" }, { count: "codex25:bugs", atLeast: 1 }],
    piece: "te.museum_case",
    icon: "te.display_box.idle@museum_case",
  }),
  project("museum_relics", {
    needs: { "item.brick": 40, "item.glass": 16, "item.copper_ingot": 10 },
    requires: [{ project: "project.museum" }, { count: "codex25:relics", atLeast: 1 }],
    piece: "te.museum_relic_case",
    icon: "te.display_box.idle@museum_relic_case",
  }),
  project("museum_crafts", {
    needs: { "item.brick": 40, "item.glass": 16, "item.plate": 5 },
    requires: [{ project: "project.museum" }, { count: "codex25:items", atLeast: 1 }],
    piece: "te.museum_frame",
    icon: "te.display_box.idle@museum_frame",
  }),
] as const;

// Services (5.17, D-097): at 3 hearts, and a second at 6.

function service<const Who extends string, const Kind extends ServiceKind>(
  who: Who,
  kind: Kind,
  hearts: number,
  pels: number,
  perDay = 1,
  loot?: LootTable,
) {
  return defineService({
    id: `service.${who}.${kind}`,
    villager: `villager.${who}`,
    kind,
    name: `service.${kind}.name`,
    text: `service.${kind}.text`,
    hearts,
    pels,
    perDay,
    ...(loot ? { loot } : {}),
  });
}

export const services = [
  service("fern", "soil_reading", 3, 0, 3),
  service("fern", "seed_swap", 6, 0, 3),
  service("bram", "raise_plot", 3, 2500),
  service("pip", "fetch", 3, 20, 5),
  service("wren", "graft", 3, 300),
  {
    ...service("odette", "temper", 3, 250, 3),
    temper: {
      skip: "skysilver",
      levels: balance.temper.ingots.map(([item, count]) => [{ item, count }]),
    },
  },
  service("odette", "rework", 6, 150, 3),
  // v0.7 (5.11, D-239): gems come back out at Odette's anvil, never broken.
  service("odette", "unset", 3, balance.rarity.unsetPels, 5),
  service("hazel", "recipe_of_day", 3, 100),
  service("coral", "fish_of_day", 3, 0),
  // Posy dyes an outfit or a piece with a dye of her own (D-135).
  service("posy", "dye", 3, 40, 5),
  service("linden", "move_site", 3, 100, 2),
  service("tally", "thanks", 0, 0, 24),
  // v0.5 (5.1): Fennick tells a relic's story and buys it for more.
  service("fennick", "appraise", 3, 0, 3),
  // v0.5 (5.1, D-189): Tansy frames glass into windows and blows a keepsake from a flower.
  {
    ...service("tansy", "frame_window", 3, 30, 3),
    makes: {
      takes: { tag: "glass" },
      item: "item.glass_window",
      most: balance.services.framePanes,
    },
  },
  {
    ...service("tansy", "keepsake", 6, 60, 1),
    makes: { takes: { tag: "flower" }, item: "item.glass_keepsake" },
  },
  // Greta spars for Combat XP and tempers skysilver weapons, with ember coal at the top (D-194).
  service("greta", "spar", 2, 0, 1),
  {
    ...service("greta", "temper", 4, 300, 3),
    name: "service.temper_skysilver.name",
    text: "service.temper_skysilver.text",
    temper: {
      only: "skysilver",
      levels: balance.temper.skysilver.map((level) =>
        level.map(([item, count]) => ({ item, count })),
      ),
    },
  },
  // Marlow reads the wind and sings for a quicker voyage of home (5.1, D-190).
  service("marlow", "read_wind", 3, 0, 3),
  service("marlow", "sailing_song", 6, 120, 1),
  // v0.7 (5.2, D-252): Juniper reads a brew nobody has made, and presses flowers by hand.
  service("juniper", "read_brew", 3, 0, 1),
  service("juniper", "press", 6, 40, 1),
  service("sorrel", "read_crop", 3, 0, 5),
  service("sorrel", "cross_hint", 6, 0, 1),
  service("clover", "read_bee", 3, 0, 5),
  service("clover", "calm_hive", 6, 20, 3),
  service("brie", "taste", 3, 0, 5),
  service("brie", "set_ledger", 6, 0, 3),
  // v0.7 (5.2, D-255): Quill places a right hex of a puzzle, and trades research points.
  service("quill", "research_hint", 3, 0, 1),
  service("quill", "trade_points", 6, 20, 3),
  // v0.7 (5.1, D-267): Wick binds a Shared Note and lifts an enchant onto a page.
  service("wick", "copy_note", 3, 40, 3),
  service("wick", "lift_enchant", 4, 80, 1),
  service("archivist", "appraise_set", 3, 0, 5),
  service("archivist", "restore_relic", 6, 60, 2),
  // Hollis reads a stack of seeds for free and keeps a crop's line with a charm (v0.8, 5.14).
  service("hollis", "read_stack", 0, 0, 5),
  service("hollis", "keep_seed", 3, 40, 2),
  service("rowan", "read_font", 3, 0, 3),
  service("rowan", "reset_living", 2, 0, 1),
  // Astra reads tonight's sky and copies a traced constellation onto a star chart (v0.9, 5.7).
  service("astra", "tonights_sky", 0, 0, 5),
  service("astra", "copy_constellation", 3, 30, 2),
  service("sable", "read_spell", 0, 0, 5),
  service("sable", "reinscribe", 3, 40, 3),
  // Otis winds a golem and tunes its core into another body (v0.9, 5.7, D-370).
  service("otis", "wind_golem", 2, 30, 2),
  service("otis", "tune_core", 4, 60, 1),
  // Fennick's dig (D-186): a chest buried on the home island today, for a shovel.
  service("fennick", "dig", 6, 50, 1, {
    rolls: [
      { item: "item.satchel_common", min: 1, max: 1, chance: 1 },
      { item: "item.old_gear", min: 1, max: 3, chance: 0.5 },
      { item: "item.satchel_fine", min: 1, max: 1, chance: 0.2 },
    ],
  }),
] as const;
