import { GROUND_Z, HOME_ZONE, balance, content, type PlacedRoom } from "@azalea/content";
import type { CharacterState } from "@azalea/host";
import {
  VILLAGER_MOOD,
  NEW_CHARACTER,
  beeStack,
  blockAt,
  gameLookups,
  openDungeon,
  roomsOf,
  type GameState,
  type ItemStack,
  type Cart,
  type TileEntity,
  type ScheduledEvent,
  type Golem,
  type Villager,
} from "@azalea/sim";
import { World, house, type House } from "@azalea/sim/testing";

const LOOKUPS = gameLookups(content);

type Box = Parameters<typeof World.of>[0][number];
type Entity = { def: string; at: readonly [number, number, number] };

/** The lawn of the load island: most of the zone, a dirt layer under grass. */
const LAWN = { from: -20, to: 23 } as const;
const GROUND = 8;
const ON = GROUND + 1;

const CROPS = ["turnip", "carrot", "potato", "bean", "flax", "onion", "strawberry"] as const;
const FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"] as const;
const GRAFTS = ["claybark", "flintthorn", "sandwillow"] as const;
const VILLAGERS = ["villager.fern", "villager.bram", "villager.pip", "villager.wren"] as const;
/** Every machine and station of v0.2, each with a campfire beside it for those that need heat. */
const MACHINES = [
  "te.kiln",
  "te.crucible",
  "te.rain_barrel",
  "te.stone_spring",
  "te.compost_barrel",
  "te.bonsai_pot",
  "te.sieve",
  "te.workbench",
  "te.grafting_bench",
  "te.wood_chest",
] as const;

export interface IslandCounts {
  machines: number;
  /** The v0.5 Torque line: its machines, and the trains on their loop. */
  torque: number;
  trains: number;
  /** The v0.6 Spark base: machines on Spark, extractors, signal pieces, scheduled trains. */
  spark: number;
  extractors: number;
  signals: number;
  scheduled: number;
  /** The v0.7 flower farm and ritual circle: generating flowers, spreaders, functional flowers, altars. */
  magicFlowers: number;
  spreaders: number;
  functional: number;
  altars: number;
  crops: number;
  nets: number;
  villagers: number;
  kitchen: number;
  sprinklers: number;
  /** The v0.8 corner: working apiaries, crop sticks, workshops at work and the farm district. */
  apiaries: number;
  sticks: number;
  workshops: number;
  /** The v0.9 corner: the Font's tier, Starlight collectors, golems and spell turrets. */
  fontTier: number;
  collectors: number;
  golems: number;
  turrets: number;
}

type Cell = readonly [number, number];

/** Where the bots with a job stand, and what they aim at (v0.3 spec, 8). */
export interface Jobs {
  /** A bot ships turnips into it. */
  crate: Cell;
  /** A bot cooks turnip soup here from the kitchen's pantry, takes it out and eats it. */
  pot: Cell;
  /** A bot casts from the east edge into the open sky beyond it. */
  fishFrom: Cell;
  fishAt: Cell;
  /** The dungeon's zone, and a spot in each of its busiest fight rooms, one per fighting bot. */
  dungeonZone: string;
  fights: readonly Fight[];
}

/** Where a fighting bot stands, and the creatures its room brings out. */
export interface Fight {
  at: Cell;
  creatures: readonly string[];
}

export type Job = "wander" | "ship" | "cook" | "fish" | "fight";
/**
 * Among eight, four stay home at a job each and four fight in the dungeon
 * (v0.4 spec, 14). Fewer bots take the home jobs first.
 */
export const JOBS: readonly Job[] = [
  "wander",
  "ship",
  "cook",
  "fish",
  "fight",
  "fight",
  "fight",
  "fight",
];

/** The docked dungeon of the load island. */
export const LOAD_DUNGEON = "dungeon.hollow_burrow";

/** The v0.3 corner of the island (v0.3 spec, 8): a Foundry, two furnaces, a kitchen, a crate. */
const V3 = {
  foundry: [13, 13],
  table: [13, 10],
  furnaces: [
    [6, 10],
    [8, 10],
  ],
  /** Six kitchen pieces in a row, with a campfire under the pot and the skillet. */
  kitchen: ["te.pot", "te.skillet", "te.mixing_bowl", "te.sink", "te.counter", "te.pantry"],
  kitchenAt: [6, 16],
  crate: [16, 16],
  sprinklers: [
    [-16, 12],
    [-11, 12],
    [-6, 12],
    [-1, 12],
  ],
} as const;

/**
 * The v0.5 works (v0.5 spec, 14): a Torque line of 40 machines along the
 * south edge, turned by two waterwheels, and a loop of track north of the
 * plaza with two trains of four rolling round it, kept going by boosters.
 */
const V5 = {
  line: { from: -18, to: 21, machines: 21, shafts: 22 },
  machines: ["te.auto_sieve", "te.crusher", "te.press"],
  wheels: [
    [-19, 22],
    [-19, 20],
  ],
  wheelShaft: [-19, 21],
  water: [
    [-20, 22],
    [-19, 23],
    [-20, 20],
    [-19, 19],
  ],
  loop: { x0: -18, x1: -4, y0: -11, y1: -7 },
  boosters: [
    [-15, -11],
    [-7, -7],
    [-18, -9],
    [-4, -9],
  ],
} as const;

/**
 * The v0.6 Spark base (v0.6 spec, 14): a Steam Turbine north-east, watered
 * from a tank by a pipe and heated by magma, feeding a row of cable under 20
 * Spark machines, the ore ladder among them; 10 extractors taking what the
 * first ten make into storage chests; a signal network of 60 pieces (a lever, wire and a lamp);
 * and two Spark engines of three carts each on their own loops with two
 * stations, on a schedule.
 */
const V6 = {
  turbine: [14, -12],
  pipe: [12, -18],
  tank: [12, -19],
  cable: { y: -11, from: -1, to: 21 },
  machines: { y: -10, from: 0, count: 20 },
  sparkMachines: [
    "te.pulverizer",
    "te.washer",
    "te.chemical_bath",
    "te.electric_furnace",
    "te.alloy_smelter",
    "te.centrifuge",
    "te.compressor",
    "te.electric_sieve",
  ],
  /** Under the first 10 machines: an extractor each, a row of ducts, and storage chests. */
  ducts: { from: 0, count: 10, extractors: -9, ducts: -8, chests: -7 },
  signals: { y: -13, from: -20, to: 11, back: -12, lamp: -16 },
  loops: [
    { x0: -18, x1: -3, y0: 1, y1: 5 },
    { x0: 3, x1: 18, y0: 1, y1: 5 },
  ],
} as const;

/**
 * The v0.7 flower farm and ritual circle (v0.7 spec, 14): six functional
 * flowers south of the field of 40 crops (three Harvest Daisies with a chest
 * each, a Watering Lotus, a Growth Hyacinth and a Tiller Tulip), a row of 8
 * spreaders chained to a stone pool, and 40 Dayblossoms and Nightshade
 * Lilies two rows south of them; and east of them an altar with iron on it and jars of Craft and Change, where
 * the cooking bot begins thaumium every game hour. The field starts ripe.
 */
const V7 = {
  functional: [
    [-16, "te.harvest_daisy"],
    [-13, "te.watering_lotus"],
    [-10, "te.growth_hyacinth"],
    [-7, "te.harvest_daisy"],
    [-4, "te.tiller_tulip"],
    [-1, "te.harvest_daisy"],
  ],
  functionalY: 15,
  spreaderY: 17,
  /** Spreaders bound one to the next toward the pool, from each end. */
  spreaders: [-18, -16, -14, -12, -6, -4, -2, 0],
  pool: [-9, 17],
  generators: { from: -18, to: 1, rows: [19, 20] },
  altar: [4, 18],
  jars: [
    [3, 16, "aspect.craft"],
    [4, 16, "aspect.change"],
  ],
} as const;

/** The flower farm and the ritual circle, and what each spreader is bound to. */
function magicCorner(): { entities: Entity[]; bound: Map<string, readonly [number, number]> } {
  const entities: Entity[] = [];
  const bound = new Map<string, readonly [number, number]>();
  for (const [x, def] of V7.functional) {
    entities.push({ def, at: [x, V7.functionalY, ON] });
    if (def === "te.harvest_daisy")
      entities.push({ def: "te.wood_chest", at: [x, V7.functionalY + 1, ON] });
  }
  const [px, py] = V7.pool;
  entities.push({ def: "te.stone_pool", at: [px, py, ON] });
  for (const x of V7.spreaders) {
    entities.push({ def: "te.copper_spreader", at: [x, V7.spreaderY, ON] });
    // Toward the pool: the next spreader on the way, or the pool itself.
    const step = x < px ? 2 : -2;
    const next = x + step;
    const to = (V7.spreaders as readonly number[]).includes(next) ? next : px;
    bound.set(`${x},${V7.spreaderY},${ON}`, [to, V7.spreaderY]);
  }
  const { generators } = V7;
  for (const y of generators.rows) {
    for (let x = generators.from; x <= generators.to; x++) {
      const def = (x + y) % 2 === 0 ? "te.dayblossom" : "te.nightshade_lily";
      entities.push({ def, at: [x, y, ON] });
    }
  }
  entities.push({ def: "te.ritual_altar", at: [V7.altar[0], V7.altar[1], ON] });
  for (const [x, y] of V7.jars) entities.push({ def: "te.aspect_jar", at: [x, y, ON] });
  return { entities, bound };
}

/** The ritual circle's altar, where the cooking bot begins thaumium. */
export const ISLAND_ALTAR = V7.altar;

/** A loop going round clockwise with a station on each long side, piece by piece (D-157). */
function stationLoop(loop: (typeof V6.loops)[number]): { def: string; at: Cell; facing: Way }[] {
  const { x0, x1, y0, y1 } = loop;
  const out: { def: string; at: Cell; facing: Way }[] = [];
  const station = (x: number, y: number) =>
    (y === y0 && x === x0 + 3) || (y === y1 && x === x1 - 3);
  for (let x = x0 + 1; x < x1; x++) {
    for (const y of [y0, y1]) {
      out.push({
        def: station(x, y) ? "te.station" : "te.track_straight",
        at: [x, y],
        facing: "e",
      });
    }
  }
  for (let y = y0 + 1; y < y1; y++) {
    out.push({ def: "te.track_straight", at: [x0, y], facing: "s" });
    out.push({ def: "te.track_straight", at: [x1, y], facing: "s" });
  }
  out.push(
    { def: "te.track_curve", at: [x0, y0], facing: "e" },
    { def: "te.track_curve", at: [x1, y0], facing: "s" },
    { def: "te.track_curve", at: [x1, y1], facing: "w" },
    { def: "te.track_curve", at: [x0, y1], facing: "n" },
  );
  return out;
}

/** A Spark engine of three rider carts on each loop, on a schedule of its two stations. */
function scheduledTrains(first: number): Cart[] {
  return V6.loops.flatMap((loop, line) => {
    const id = first + line * 4;
    const items = [
      "item.spark_engine_cart",
      "item.rider_cart",
      "item.rider_cart",
      "item.rider_cart",
    ];
    const stop = (x: number, y: number) => ({ x, y, z: ON, wait: "seconds" as const, n: 5 });
    return items.map((item, i): Cart => ({
      id: id + i,
      item,
      x: loop.x0 + 8 - i,
      y: loop.y0,
      z: ON,
      from: "w",
      t: 0.5,
      speed: 0,
      wind: 0,
      behind: i < items.length - 1 ? id + i + 1 : null,
      slots: [],
      riders: [],
      throttle: 0,
      ...(i === 0
        ? {
            charge: balance.rails.battery,
            schedule: [stop(loop.x0 + 3, loop.y0), stop(loop.x1 - 3, loop.y1)],
            stop: 1,
          }
        : {}),
    }));
  });
}

/** The Spark base's pieces, and what each needs to be set to once standing. */
function sparkBase(): { boxes: Box[]; entities: Entity[]; facings: Map<string, Way> } {
  const boxes: Box[] = [];
  const entities: Entity[] = [];
  const facings = new Map<string, Way>();
  const [tx, ty] = V6.turbine;
  // The turbine: its controller, four shafts north of it, then a boiler of steel plating.
  entities.push({ def: "te.steam_turbine", at: [tx, ty, ON] });
  for (let dy = 1; dy <= 4; dy++) entities.push({ def: "te.turbine_shaft", at: [tx, ty - dy, ON] });
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = 5; dy <= 7; dy++) {
      for (const z of [ON, ON + 1]) {
        const x = tx + dx;
        const y = ty - dy;
        if (z === ON && dy === 6 && dx !== 0) {
          entities.push({ def: dx > 0 ? "te.turbine_firebox" : "te.boiler_inlet", at: [x, y, z] });
        } else {
          boxes.push({ block: "block.steel_plating", from: [x, y, z] });
        }
      }
    }
  }
  entities.push(
    { def: "te.fluid_pipe", at: [V6.pipe[0], V6.pipe[1], ON] },
    { def: "te.fluid_tank", at: [V6.tank[0], V6.tank[1], ON] },
  );
  for (let x = V6.cable.from; x <= V6.cable.to; x++) {
    entities.push({ def: "te.copper_cable", at: [x, V6.cable.y, ON] });
  }
  for (let i = 0; i < V6.machines.count; i++) {
    const def = V6.sparkMachines[i % V6.sparkMachines.length] ?? "te.pulverizer";
    entities.push({ def, at: [V6.machines.from + i, V6.machines.y, ON] });
  }
  // An extractor south of each of the first ten machines, ducts under them, chests under those.
  const { ducts } = V6;
  const end = ducts.from + ducts.count;
  for (let x = ducts.from; x < end; x++) {
    entities.push(
      { def: "te.extractor", at: [x, ducts.extractors, ON] },
      { def: "te.item_duct", at: [x, ducts.ducts, ON] },
      { def: "te.wood_chest", at: [x, ducts.chests, ON] },
    );
    facings.set(`${x},${ducts.extractors},${ON}`, "n");
  }
  // A lever, wire east along one row and back west along the next, and a lamp.
  const { signals } = V6;
  entities.push({ def: "te.lever", at: [signals.from, signals.y, ON] });
  for (let x = signals.from + 1; x <= signals.to; x++) {
    entities.push({ def: "te.signal_wire", at: [x, signals.y, ON] });
  }
  for (let x = signals.to; x > signals.lamp; x--) {
    entities.push({ def: "te.signal_wire", at: [x, signals.back, ON] });
  }
  entities.push({ def: "te.lamp", at: [signals.lamp, signals.back, ON] });
  for (const loop of V6.loops) {
    for (const piece of stationLoop(loop)) {
      entities.push({ def: piece.def, at: [piece.at[0], piece.at[1], ON] });
      facings.set(`${piece.at[0]},${piece.at[1]},${ON}`, piece.facing);
    }
  }
  return { boxes, entities, facings };
}

type Way = "n" | "e" | "s" | "w";

/** The loop's track, piece by piece with the way each faces (D-157). */
function loopTrack(): { def: string; at: Cell; facing: Way }[] {
  const { x0, x1, y0, y1 } = V5.loop;
  const out: { def: string; at: Cell; facing: Way }[] = [];
  const boosted = (x: number, y: number) => V5.boosters.some(([bx, by]) => bx === x && by === y);
  const piece = (x: number, y: number, facing: Way, curve = false) =>
    out.push({
      def: curve ? "te.track_curve" : boosted(x, y) ? "te.track_booster" : "te.track_straight",
      at: [x, y],
      facing,
    });
  piece(x0, y0, "e", true);
  piece(x1, y0, "s", true);
  piece(x1, y1, "w", true);
  piece(x0, y1, "n", true);
  for (let x = x0 + 1; x < x1; x++) {
    piece(x, y0, "e");
    piece(x, y1, "e");
  }
  for (let y = y0 + 1; y < y1; y++) {
    piece(x0, y, "n");
    piece(x1, y, "n");
  }
  return out;
}

/** Two trains of four rider carts, one on each long side, already rolling. */
function loopTrains(): Cart[] {
  const { y0, y1 } = V5.loop;
  const train = (first: number, xs: number[], y: number, from: Way): Cart[] =>
    xs.map((x, i) => ({
      id: first + i,
      item: "item.rider_cart",
      x,
      y,
      z: ON,
      from,
      t: 0.5,
      speed: 4,
      wind: 0,
      behind: i < xs.length - 1 ? first + i + 1 : null,
      slots: [],
      riders: [],
      throttle: 0,
    }));
  return [...train(1, [-9, -10, -11, -12], y0, "w"), ...train(5, [-13, -12, -11, -10], y1, "e")];
}

export const ISLAND_JOBS: Omit<Jobs, "dungeonZone" | "fights"> = {
  crate: V3.crate,
  pot: V3.kitchenAt,
  fishFrom: [LAWN.to, 7],
  fishAt: [LAWN.to + 1, 7],
};

/**
 * The fight rooms with the most creatures, not the trial or a boss's room, and
 * in each the first spawn cell with open ground under it: where a fighting
 * bot stands, so the room brings its creatures out around it.
 */
function fightSpots(state: GameState): { zoneId: string; spots: Fight[] } {
  const dungeon = content.dungeons.find((one) => one.id === LOAD_DUNGEON);
  if (!dungeon) throw new Error(`no ${LOAD_DUNGEON}`);
  const zone = state.zones[dungeon.template];
  if (!zone) throw new Error("the dungeon did not open");
  const fighters = (room: PlacedRoom) =>
    (room.def.spawns ?? []).filter((one) => {
      const def = LOOKUPS.creature(one.creature);
      return def && def.behavior !== "boss" && !def.brittle;
    });
  const rooms = roomsOf(dungeon, LOOKUPS)
    .filter((room) =>
      (room.def.spawns ?? []).every((one) => LOOKUPS.creature(one.creature)?.behavior !== "boss"),
    )
    .sort((a, b) => fighters(b).length - fighters(a).length || a.x - b.x);
  const spots: Fight[] = [];
  for (const room of rooms) {
    for (const spawn of fighters(room)) {
      const x = room.x + spawn.at[0];
      const y = room.y + spawn.at[1] + 1;
      const open =
        blockAt(zone.grid, x, y, GROUND_Z) !== 0 && blockAt(zone.grid, x, y, GROUND_Z + 1) === 0;
      if (open) {
        spots.push({ at: [x, y], creatures: fighters(room).map((one) => one.creature) });
        break;
      }
    }
  }
  return { zoneId: dungeon.template, spots };
}

/**
 * A full v0.2 island for the load check (docs/23-milestone-v0.2-spec.md, 14):
 * every machine stocked with a recipe's worth of inputs, 40 crops, six flowers
 * and three grafted saplings, six sky nets on the edge, a silk moth, four
 * homes with their villagers, and the first Blooming done. The bots arrive in
 * the middle of it, at the zone's spawn.
 */
// The v0.8 corner (14): an apiary row, a crop stick field, two workshops and a farm district.

const V8 = {
  /** Ten apiaries along the middle of the island, a daisy behind each. */
  apiaries: { y: -5, xs: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22] },
  /** Ten crop sticks between two rows of ripe turnips, on farmland east of the north homes. */
  sticks: { y: -8, from: 12, to: 21 },
  /** Two canneries in the west of the middle band, worked by Fern and Bram. */
  shops: [-20, -12],
  shopY: -6,
  workers: ["villager.fern", "villager.bram"],
  /** A farm banner by the farm. */
  banner: [-8, 11],
} as const;

// The v0.9 corner (14): a Font at tier 3, a Starlight field, a golem crew and spell turrets.

const V9 = {
  /** The Font west of the Foundry, its runes in the ground round it, clear of the cook's spot. */
  font: [9, 13],
  /** Four collectors round a lens east of the field, sending to a starlight altar. */
  collectors: [
    [2, 11],
    [5, 11],
    [2, 15],
    [5, 15],
  ],
  lens: [3, 13],
  altar: [5, 13],
  /** Four golems on benches by the flower farm's pool: two harvest the field, two plant it again. */
  benches: [
    [-15, 16, "harvest"],
    [-14, 16, "harvest"],
    [-12, 16, "plant"],
    [-11, 16, "plant"],
  ],
  take: [-13, 16],
  put: [-10, 16],
  flag: [-12, 11],
  /** Two turrets facing the field, casting Grow every few seconds from their own pool. */
  turrets: [
    [-14, 12],
    [-13, 12],
  ],
  turretPool: [-15, 11],
  turretSec: 5,
} as const;

const FONT_RING_3 = [-1, 0, 1].flatMap((dy) =>
  [-1, 0, 1].filter((dx) => dx !== 0 || dy !== 0).map((dx) => [dx, dy] as const),
);
const FONT_RING_5 = [
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
] as const;
const FONT_PILLARS = [
  [-2, -2],
  [2, -2],
  [-2, 2],
  [2, 2],
] as const;

function deepCorner(): { boxes: Box[]; entities: Entity[] } {
  const boxes: Box[] = [];
  const entities: Entity[] = [];
  const [fx, fy] = V9.font;
  for (const [dx, dy] of [...FONT_RING_3, ...FONT_RING_5]) {
    boxes.push({ block: "block.heart_rune_capacity", from: [fx + dx, fy + dy, GROUND] });
  }
  for (const [dx, dy] of FONT_PILLARS) {
    boxes.push({
      block: "block.sapwood_pillar",
      from: [fx + dx, fy + dy, ON],
      to: [fx + dx, fy + dy, ON + 1],
    });
  }
  entities.push({ def: "te.vitality_font", at: [fx, fy, ON] });
  for (const [x, y] of V9.collectors)
    entities.push({ def: "te.collector_crystal", at: [x, y, ON] });
  entities.push({ def: "te.star_lens", at: [V9.lens[0], V9.lens[1], ON] });
  entities.push({ def: "te.starlight_altar", at: [V9.altar[0], V9.altar[1], ON] });
  for (const [x, y] of V9.benches) entities.push({ def: "te.golem_bench", at: [x, y, ON] });
  entities.push(
    { def: "te.wood_chest", at: [V9.take[0], V9.take[1], ON] },
    { def: "te.wood_chest", at: [V9.put[0], V9.put[1], ON] },
    { def: "te.field_flag", at: [V9.flag[0], V9.flag[1], ON] },
    { def: "te.stone_pool", at: [V9.turretPool[0], V9.turretPool[1], ON] },
  );
  for (const [x, y] of V9.turrets) entities.push({ def: "te.spell_turret", at: [x, y, ON] });
  return { boxes, entities };
}

const GROW_PARCHMENT: ItemStack = {
  item: "item.spell_parchment",
  count: 1,
  inst: {
    spell: {
      name: "Grow",
      color: 2,
      form: "glyph.touch",
      effects: [{ glyph: "glyph.grow", augments: [] }],
    },
  },
};

/**
 * The v0.9 corner set going: the Font holding Vitality, crystals in the
 * collectors and the lens with the beam bound, seeds for the planters, the
 * turrets' parchments and timers, and the four golems with their first events.
 */
function stockDeep(entities: Map<string, TileEntity>): {
  events: ScheduledEvent[];
  golems: Golem[];
} {
  const events: ScheduledEvent[] = [];
  const at = (x: number, y: number) => `${x},${y},${ON}`;
  const cell = (x: number, y: number) => ({ x, y, z: ON });
  const change = (x: number, y: number, state: Partial<TileEntity["state"]>) => {
    const entity = entities.get(at(x, y));
    if (!entity) throw new Error(`nothing at ${at(x, y)}`);
    entities.set(at(x, y), { ...entity, state: { ...entity.state, ...state } });
  };
  const crystal: ItemStack = {
    item: "item.rock_crystal",
    count: 1,
    inst: { crystal: { size: 5, purity: 6, collectivity: 6 } },
  };
  change(V9.font[0], V9.font[1], { font: { vt: 5_000, tier: 3 } });
  for (const [x, y] of V9.collectors) {
    change(x, y, { container: { slots: [crystal] }, bound: cell(V9.lens[0], V9.lens[1]) });
  }
  change(V9.lens[0], V9.lens[1], {
    container: { slots: [crystal] },
    bound: cell(V9.altar[0], V9.altar[1]),
  });
  change(V9.take[0], V9.take[1], {
    container: {
      slots: Array.from({ length: 27 }, (_, i) =>
        i < 8 ? { item: "item.turnip_seeds", count: 64 } : null,
      ),
    },
  });
  change(V9.turretPool[0], V9.turretPool[1], { store: { stored: 100_000, rate: 0 } });
  for (const [x, y] of V9.turrets) {
    change(x, y, {
      container: { slots: [GROW_PARCHMENT] },
      facing: "s",
      turret: { every: V9.turretSec },
    });
    events.push({ atTick: 40 - x, key: `turret:${x},${y},${ON}`, kind: "turret", x, y, z: ON });
  }
  const golems: Golem[] = V9.benches.map(([x, y, job], i) => {
    const id = `golem.${i + 1}`;
    events.push({ atTick: 30 + i, key: `golem:${id}`, kind: "golem", golem: id });
    return {
      id,
      by: "bot0",
      body: "clay",
      job,
      power: "nectar",
      zone: HOME_ZONE,
      bench: cell(x, y),
      flags: [cell(V9.flag[0], V9.flag[1])],
      take: [cell(V9.take[0], V9.take[1])],
      put: [cell(V9.put[0], V9.put[1])],
      carry: [null, null],
      at: { x: x + 0.5, y: y - 0.5, h: 2 * ON },
      steps: 0,
      why: "nothing",
    };
  });
  return { events, golems };
}

/** A queen that lives the whole load: the meadow bee, mated to its own kind. */
function loadQueen(): ItemStack {
  const princess = beeStack("bee.meadow", "princess");
  const bee = princess?.inst && "bee" in princess.inst ? princess.inst.bee : undefined;
  if (!bee) throw new Error("no meadow bee");
  return {
    item: "item.queen",
    count: 1,
    inst: { bee: { role: "queen", genes: bee.genes, mate: bee.genes, cycles: 10_000 } },
  };
}

function lifeCorner(): { boxes: Box[]; entities: Entity[] } {
  const boxes: Box[] = [];
  const entities: Entity[] = [];
  for (const x of V8.apiaries.xs) {
    entities.push({ def: "te.apiary", at: [x, V8.apiaries.y, ON] });
    entities.push({ def: "te.flower_daisy", at: [x, V8.apiaries.y - 1, ON] });
  }
  const { sticks } = V8;
  boxes.push({
    block: "block.farmland",
    from: [sticks.from, sticks.y - 1, GROUND],
    to: [sticks.to, sticks.y + 1, GROUND],
  });
  for (let x = sticks.from; x <= sticks.to; x++) {
    entities.push({ def: "te.crop_sticks", at: [x, sticks.y, ON] });
    entities.push({ def: "te.crop_turnip", at: [x, sticks.y - 1, ON] });
    entities.push({ def: "te.crop_turnip", at: [x, sticks.y + 1, ON] });
  }
  for (const ox of V8.shops) {
    const shop = house({ at: [ox, V8.shopY], width: 6, without: ["torch"] });
    boxes.push(...shop.boxes);
    entities.push(
      ...shop.entities,
      { def: "te.workshop_sign", at: [ox + 3, V8.shopY + 1, ON] },
      { def: "te.preserves_jar", at: [ox + 4, V8.shopY + 1, ON] },
      { def: "te.preserves_jar", at: [ox + 5, V8.shopY + 1, ON] },
      { def: "te.cutting_board", at: [ox + 6, V8.shopY + 1, ON] },
      { def: "te.wood_chest", at: [ox + 1, V8.shopY + 3, ON] },
    );
  }
  entities.push({ def: "te.district_banner", at: [V8.banner[0], V8.banner[1], ON] });
  return { boxes, entities };
}

/** The v0.8 corner set going: queens in the apiaries, ripe turnips, the signs, the banner and turnips to can. */
function stockLife(entities: Map<string, TileEntity>): ScheduledEvent[] {
  const events: ScheduledEvent[] = [];
  const turnip = content.species.find((one) => one.id === "species.turnip");
  const stages = turnip?.kind === "crop" ? turnip.stages : 4;
  const queen = loadQueen();
  for (const [key, entity] of entities) {
    const { x, y, z } = entity;
    if (entity.def === "te.apiary") {
      const size = entity.state.container?.slots.length ?? 12;
      const slots: (ItemStack | null)[] = Array<ItemStack | null>(size).fill(null);
      slots[0] = queen;
      entities.set(key, { ...entity, state: { ...entity.state, container: { slots } } });
      events.push({ atTick: 20, key: `hive:${x},${y},${z}`, kind: "hive", x, y, z });
    } else if (entity.def === "te.crop_turnip" && y !== V8.sticks.y && x >= V8.sticks.from) {
      entities.set(key, {
        ...entity,
        state: { ...entity.state, growable: { stage: stages, thirsty: false } },
      });
    } else if (entity.def === "te.crop_sticks") {
      events.push({ atTick: 40, key: `sticks:${x},${y},${z}`, kind: "sticks", x, y, z });
    } else if (entity.def === "te.workshop_sign") {
      entities.set(key, { ...entity, state: { ...entity.state, workshop: { kind: "cannery" } } });
    } else if (entity.def === "te.district_banner") {
      entities.set(key, { ...entity, state: { ...entity.state, banner: "farm" } });
    } else if (entity.def === "te.wood_chest" && y === V8.shopY + 3) {
      const slots = (entity.state.container?.slots ?? []).map((_, i) =>
        i < 12 ? { item: "item.turnip", count: 64 } : null,
      );
      entities.set(key, { ...entity, state: { ...entity.state, container: { slots } } });
    }
  }
  return events;
}

export function fullIsland(seed: number): {
  state: GameState;
  counts: IslandCounts;
  jobs: Jobs;
} {
  const boxes: Box[] = [
    {
      block: "block.dirt",
      from: [LAWN.from, LAWN.from, GROUND - 1],
      to: [LAWN.to, LAWN.to, GROUND - 1],
    },
    { block: "block.grass", from: [LAWN.from, LAWN.from, GROUND], to: [LAWN.to, LAWN.to, GROUND] },
  ];
  const entities: Entity[] = [{ def: "te.azalea", at: [2, -3, ON] }];

  // Four homes along the north side.
  const homes: House[] = [-18, -10, -2, 6].map((x) => house({ at: [x, -18] }));
  for (const home of homes) {
    boxes.push(...home.boxes);
    entities.push(...home.entities);
  }

  // Machines in a row, a campfire to the east of each.
  MACHINES.forEach((def, i) => {
    const x = -18 + i * 3;
    entities.push({ def, at: [x, 8, ON] }, { def: "te.campfire", at: [x + 1, 8, ON] });
  });

  // Forty crops on wet farmland, two rows of twenty.
  let crops = 0;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 20; i++) {
      const at = [-18 + i, 13 + row, GROUND] as const;
      boxes.push({ block: "block.farmland_wet", from: at });
      entities.push({ def: `te.crop_${CROPS[crops % CROPS.length]}`, at: [at[0], at[1], ON] });
      crops += 1;
    }
  }
  FLOWERS.forEach((name, i) => entities.push({ def: `te.flower_${name}`, at: [-18 + i, 18, ON] }));
  GRAFTS.forEach((name, i) =>
    entities.push({ def: `te.sapling_${name}`, at: [-10 + i * 2, 18, ON] }),
  );

  // Six nets on the east edge, open to the sky beyond.
  const nets = 6;
  for (let i = 0; i < nets; i++) {
    entities.push({ def: i % 2 ? "te.silk_net" : "te.twine_net", at: [LAWN.to, -6 + i * 2, ON] });
  }
  // A silk moth on a leaf block.
  boxes.push({ block: "block.heartwood_leaves", from: [20, 20, ON] });
  entities.push({ def: "te.silk_moth", at: [20, 20, ON + 1] });

  // The Foundry: a brick floor in the lawn, its ring on top, a casting table at the faucet.
  const [fx, fy] = V3.foundry;
  for (let dy = -2; dy <= 0; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      boxes.push({ block: "block.foundry_brick", from: [fx + dx, fy + dy, GROUND] });
      if (dx === 0 && dy >= -1) continue;
      if (dx === 1 && dy === -1)
        entities.push({ def: "te.foundry_drain", at: [fx + dx, fy + dy, ON] });
      else if (dx === 0) entities.push({ def: "te.foundry_faucet", at: [fx, fy + dy, ON] });
      else boxes.push({ block: "block.foundry_brick", from: [fx + dx, fy + dy, ON] });
    }
  }
  entities.push({ def: "te.foundry", at: [fx, fy, ON] });
  entities.push({ def: "te.casting_table", at: [V3.table[0], V3.table[1], ON] });
  for (const [x, y] of V3.furnaces) entities.push({ def: "te.furnace", at: [x, y, ON] });
  V3.kitchen.forEach((def, i) =>
    entities.push({ def, at: [V3.kitchenAt[0] + i, V3.kitchenAt[1], ON] }),
  );
  for (const dx of [0, 1]) {
    entities.push({ def: "te.campfire", at: [V3.kitchenAt[0] + dx, V3.kitchenAt[1] + 1, ON] });
  }
  entities.push({ def: "te.shipping_crate", at: [V3.crate[0], V3.crate[1], ON] });
  for (const [x, y] of V3.sprinklers) entities.push({ def: "te.sprinkler_copper", at: [x, y, ON] });

  // The v0.5 works: the Torque line and the loop of track.
  const { line } = V5;
  for (let x = line.from; x <= line.to; x++) {
    const def = V5.machines[(x - line.from) % V5.machines.length] ?? "te.auto_sieve";
    entities.push(
      { def, at: [x, line.machines, ON] },
      { def: "te.shaft", at: [x, line.shafts, ON] },
    );
  }
  for (const [x, y] of V5.wheels) entities.push({ def: "te.waterwheel", at: [x, y, ON] });
  entities.push({ def: "te.shaft", at: [V5.wheelShaft[0], V5.wheelShaft[1], ON] });
  for (const [x, y] of V5.water) boxes.push({ block: "block.water", from: [x, y, ON] });
  const track = loopTrack();
  for (const piece of track) entities.push({ def: piece.def, at: [piece.at[0], piece.at[1], ON] });
  // The v0.6 Spark base.
  const base = sparkBase();
  boxes.push(...base.boxes);
  entities.push(...base.entities);
  // The v0.7 flower farm and ritual circle.
  const magic = magicCorner();
  entities.push(...magic.entities);
  // The v0.8 corner.
  const life = lifeCorner();
  boxes.push(...life.boxes);
  entities.push(...life.entities);
  // The v0.9 corner.
  const deep = deepCorner();
  boxes.push(...deep.boxes);
  entities.push(...deep.entities);

  const world = World.of(boxes, entities, { rules: true, seed });
  const zoneId = Object.keys(world.state.zones)[0] ?? "home";
  const zone = world.state.zones[zoneId];
  if (!zone) throw new Error("no zone");

  // Stock every machine that works by itself with the inputs of its first recipe.
  const stocked = new Map(zone.tileEntities);
  for (const [key, entity] of zone.tileEntities) stocked.set(key, stock(entity));
  const patch = (x: number, y: number, change: (entity: TileEntity) => TileEntity) => {
    const key = `${x},${y},${ON}`;
    const entity = stocked.get(key);
    if (!entity) throw new Error(`nothing at ${key}`);
    stocked.set(key, change(entity));
  };
  // Formed and fed: copper chunks melting on magma, the faucet open onto an ingot cast.
  patch(fx, fy, (entity) => ({
    ...entity,
    state: {
      ...entity.state,
      foundry: {
        formed: true,
        rotation: 0,
        tank: [],
        magmaMb: balance.foundry.magmaMb,
        melting: [],
        doneAtTick: null,
        pausedTicks: null,
      },
      ...(entity.state.processor
        ? {
            processor: {
              ...entity.state.processor,
              in: entity.state.processor.in.map(() => ({ item: "item.copper_chunk", count: 16 })),
            },
          }
        : {}),
    },
  }));
  patch(fx, fy - 2, (entity) => ({
    ...entity,
    state: { ...entity.state, faucet: { open: true } },
  }));
  for (const piece of track) {
    patch(piece.at[0], piece.at[1], (entity) => ({
      ...entity,
      state: { ...entity.state, facing: piece.facing },
    }));
  }
  for (const [key, facing] of base.facings) {
    const entity = stocked.get(key);
    if (entity) stocked.set(key, { ...entity, state: { ...entity.state, facing } });
  }
  stockSparkBase(stocked);
  stockMagic(stocked, magic.bound);
  const lifeEvents = stockLife(stocked);
  const deepWorks = stockDeep(stocked);
  lifeEvents.push(...deepWorks.events);
  patch(V3.table[0], V3.table[1], (entity) =>
    entity.state.processor
      ? {
          ...entity,
          state: {
            ...entity.state,
            processor: { ...entity.state.processor, in: [{ item: "item.cast_ingot", count: 1 }] },
          },
        }
      : entity,
  );
  // The pantry holds what the soup takes.
  patch(V3.kitchenAt[0] + V3.kitchen.indexOf("te.pantry"), V3.kitchenAt[1], (entity) => {
    const slots = entity.state.container?.slots ?? [];
    const filled = slots.map((_, i) =>
      i % 2 === 0 ? { item: "item.turnip", count: 64 } : { item: "item.water_cup", count: 64 },
    );
    return { ...entity, state: { ...entity.state, container: { slots: filled } } };
  });

  const villagers: Record<string, Villager> = {};
  VILLAGERS.forEach((id, i) => {
    const home = homes[i];
    if (!home) return;
    const [x, y, z] = home.bed;
    villagers[id] = {
      arrivedOnDay: 1,
      home: { x, y, z },
      pos: { x: 2.5 + i, y: -1.5, h: 2 * ON },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
  });
  // Fern and Bram can turnips in the two workshops, at the level that works one (5.7).
  V8.workers.forEach((id, i) => {
    const villager = villagers[id];
    const ox = V8.shops[i];
    if (!villager || ox === undefined) return;
    villagers[id] = {
      ...villager,
      work: { steps: balance.jobs.levels[1] ?? 200 },
      job: {
        kind: "workshop",
        site: { x: ox + 3, y: V8.shopY + 1, z: ON },
        chest: { x: ox + 1, y: V8.shopY + 3, z: ON },
        waiting: null,
      },
    };
    lifeEvents.push({ atTick: 60, key: `job:${id}`, kind: "job", villager: id });
  });

  const island: GameState = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [zoneId]: {
        ...zone,
        tileEntities: stocked,
        events: [...zone.events, ...lifeEvents].sort((a, b) => a.atTick - b.atTick),
        carts: [...loopTrains(), ...scheduledTrains(9)],
        nextCartId: 9 + V6.loops.length * 4,
      },
    },
    blooms: 1,
    flags: { ...world.state.flags, "bloom.1": true },
    villagers,
    golems: deepWorks.golems,
  };
  // The Hollow Burrow docked at the island's edge (v0.4 spec, 14).
  const dungeon = content.dungeons.find((one) => one.id === LOAD_DUNGEON);
  if (!dungeon) throw new Error(`no ${LOAD_DUNGEON}`);
  const state = openDungeon(
    island,
    dungeon,
    { content, balance },
    { zoneId, x: LAWN.from + 0.5, y: 0.5, h: 2 * ON },
  );
  const fights = fightSpots(state);
  return {
    state,
    jobs: { ...ISLAND_JOBS, dungeonZone: fights.zoneId, fights: fights.spots },
    counts: {
      machines: MACHINES.length + 1 + V3.furnaces.length,
      torque: line.to - line.from + 1,
      trains: 2,
      spark: V6.machines.count,
      extractors: V6.ducts.count,
      signals: 2 + (V6.signals.to - V6.signals.from) + (V6.signals.to - V6.signals.lamp),
      scheduled: V6.loops.length,
      magicFlowers: (V7.generators.to - V7.generators.from + 1) * V7.generators.rows.length,
      spreaders: V7.spreaders.length,
      functional: V7.functional.length,
      altars: 1,
      crops,
      nets,
      villagers: Object.keys(villagers).length,
      kitchen: V3.kitchen.length,
      sprinklers: V3.sprinklers.length,
      apiaries: V8.apiaries.xs.length,
      sticks: V8.sticks.to - V8.sticks.from + 1,
      workshops: V8.shops.length,
      fontTier: 3,
      collectors: V9.collectors.length,
      golems: V9.benches.length,
      turrets: V9.turrets.length,
    },
  };
}

/**
 * The Spark base set going: the turbine formed with a full tank and magma,
 * the ladder's washers and baths with their fluid, and the lever thrown on.
 */
function stockSparkBase(entities: Map<string, TileEntity>): void {
  const set = (x: number, y: number, change: (entity: TileEntity) => TileEntity) => {
    const key = `${x},${y},${ON}`;
    const entity = entities.get(key);
    if (!entity) throw new Error(`nothing at ${key}`);
    entities.set(key, change(entity));
  };
  const state = (x: number, y: number, more: Partial<TileEntity["state"]>) =>
    set(x, y, (entity) => ({ ...entity, state: { ...entity.state, ...more } }));
  const [tx, ty] = V6.turbine;
  state(tx, ty, { formed: { rotation: 0 } });
  state(tx - 1, ty - 6, { tank: { fluid: "fluid.water", mb: balance.turbine.waterMb } });
  state(tx + 1, ty - 6, { tank: { fluid: "fluid.magma", mb: balance.turbine.magmaMb } });
  state(V6.tank[0], V6.tank[1], { tank: { fluid: "fluid.water", mb: 16_000 } });
  const fluid: Record<string, string> = {
    "te.washer": "fluid.water",
    "te.chemical_bath": "fluid.brine",
  };
  for (let i = 0; i < V6.machines.count; i++) {
    const x = V6.machines.from + i;
    set(x, V6.machines.y, (entity) => {
      const tank = fluid[entity.def];
      if (!tank || !entity.state.processor) return entity;
      return {
        ...entity,
        state: {
          ...entity.state,
          tank: { fluid: tank, mb: 4000 },
          processor: {
            ...entity.state.processor,
            in: entity.state.processor.in.map(() => ({ item: "item.copper_chunk", count: 64 })),
          },
        },
      };
    });
  }
  state(V6.signals.from, V6.signals.y, { signal: { value: 0, mem: 1 } });
}

/**
 * The flower farm and circle set going: each spreader bound toward the pool,
 * the pool full, iron on the altar and the jars full of Craft and Change.
 */
function stockMagic(
  entities: Map<string, TileEntity>,
  bound: ReadonlyMap<string, readonly [number, number]>,
): void {
  const set = (x: number, y: number, more: Partial<TileEntity["state"]>) => {
    const key = `${x},${y},${ON}`;
    const entity = entities.get(key);
    if (!entity) throw new Error(`nothing at ${key}`);
    entities.set(key, { ...entity, state: { ...entity.state, ...more } });
  };
  for (const [key, [x, y]] of bound) {
    const [sx, sy] = key.split(",").map(Number) as [number, number];
    set(sx, sy, { bound: { x, y, z: ON } });
  }
  set(V7.pool[0], V7.pool[1], { store: { stored: balance.nectar.pool.stone, rate: 0 } });
  set(V7.altar[0], V7.altar[1], {
    container: { slots: [{ item: "item.iron_ingot", count: 64 }] },
  });
  for (const [x, y, aspect] of V7.jars) set(x, y, { jar: { aspect, count: 256 } });
  // The field is ripe, so the daisies have work from the start.
  for (const [key, entity] of entities) {
    const species = content.species.find((one) => `te.crop_${one.id.slice(8)}` === entity.def);
    if (species?.kind !== "crop" || !entity.state.growable) continue;
    entities.set(key, {
      ...entity,
      state: { ...entity.state, growable: { ...entity.state.growable, stage: species.stages } },
    });
  }
}

/** A machine that works by itself, filled with what its first all-item recipe needs, many times over. */
function stock(entity: TileEntity): TileEntity {
  const def = LOOKUPS.tileEntityDef(entity.def);
  const processor = def?.components.find((c) => c.kind === "processor");
  if (!processor || processor.kind !== "processor" || !processor.auto || !entity.state.processor) {
    return entity;
  }
  const { inSlots } = processor.auto;
  // A tag (fuel) is filled with the first thing that has it.
  const itemFor = (ref: { item: string } | { tag: string }) =>
    "item" in ref ? ref.item : content.items.find((item) => item.tags.includes(ref.tag))?.id;
  const recipe = LOOKUPS.recipesAt(processor.station).find(
    (one) => one.inputs.length > 0 && one.inputs.length <= inSlots && !one.fluidIn,
  );
  if (!recipe) return entity;
  const slots = entity.state.processor.in.map((_, slot) => {
    const input = recipe.inputs[slot];
    const item = input && itemFor(input.ref);
    if (!item) return null;
    return { item, count: LOOKUPS.item(item)?.maxStack ?? 1 };
  });
  return {
    ...entity,
    state: { ...entity.state, processor: { ...entity.state.processor, in: slots } },
  };
}

/**
 * A bot's saved character, so it comes in where its job is, with what the job
 * takes: turnips to ship, a rod to fish, soup already in its cookbook.
 */
export function botCharacter(profileId: string, job: Job, jobs: Jobs, index = 0): CharacterState {
  const fightAt = jobs.fights[index % Math.max(1, jobs.fights.length)];
  if (job === "fight" && !fightAt) throw new Error("the dungeon has no fight room to stand in");
  const at: Cell =
    job === "fight" && fightAt
      ? fightAt.at
      : job === "ship"
        ? [jobs.crate[0], jobs.crate[1] - 1]
        : job === "cook"
          ? [jobs.pot[0], jobs.pot[1] - 1]
          : job === "fish"
            ? jobs.fishFrom
            : [2, 0];
  const size = balance.inventory.hotbarSlots + balance.inventory.bagSlots;
  const items: ItemStack[] = [
    { item: "item.wood_rod", count: 1 },
    { item: "item.turnip", count: 64 },
    { item: "item.cobblestone", count: 64 },
  ];
  // A shipper's bag is full of turnips, a stack for each trip to the crate.
  if (job === "ship") {
    while (items.length < size) items.push({ item: "item.turnip", count: 64 });
  }
  // A fighter carries the twig blade and stands in a room of the dungeon.
  const weapons = NEW_CHARACTER.weapons.map((slot, i) =>
    job === "fight" && i === 0 ? { item: "item.twig_blade", count: 1 } : slot,
  );
  return {
    ...NEW_CHARACTER,
    profileId,
    name: profileId,
    appearance: { hair: 0, outfit: 0 },
    zoneId: job === "fight" ? jobs.dungeonZone : HOME_ZONE,
    weapons,
    pos: { x: at[0] + 0.5, y: at[1] + 0.5, h: 2 * ON },
    inventory: Array.from({ length: size }, (_, slot) => items[slot] ?? null),
    selected: 0,
    activity: null,
    cookbook: ["item.turnip_soup"],
    // The cook also begins thaumium at the ritual circle every game hour (v0.7 spec, 14).
    ...(job === "cook"
      ? {
          research: {
            points: {},
            known: ["research.first_steps", "research.infusion", "research.thaumium"],
            scanned: [],
          },
        }
      : {}),
  };
}

/** What the Spark base did over a run, so a base that stood still is called out (v0.6 spec, 14). */
/** What the flower farm and the circle did over a run (v0.7 spec, 14). */
/** What the v0.8 corner did over the load: cycles the queens worked and what the workshops canned. */
export interface LifeWork {
  cycles: number;
  canned: number;
}

export function lifeWork(state: GameState): LifeWork {
  return {
    cycles: state.counters["bee_cycles"] ?? 0,
    canned: state.counters["workshop_made"] ?? 0,
  };
}

/** What the v0.9 corner did over the load: golem steps, turret casts, the Starlight stored and the Font's tier. */
export interface DeepWork {
  golemJobs: number;
  turretCasts: number;
  starlight: number;
  fontTier: number;
}

export function deepWork(state: GameState): DeepWork {
  const zone = state.zones[HOME_ZONE];
  const entity = (x: number, y: number) => zone?.tileEntities.get(`${x},${y},${ON}`);
  return {
    golemJobs: state.counters["golem_jobs"] ?? 0,
    turretCasts: state.counters["spells_cast:turret"] ?? 0,
    starlight: entity(V9.altar[0], V9.altar[1])?.state.starlight?.stored ?? 0,
    fontTier: entity(V9.font[0], V9.font[1])?.state.font?.tier ?? 0,
  };
}

export interface MagicWork {
  /** What the Harvest Daisies took, infusions done, and the farm's share. */
  harvests: number;
  infusions: number;
  share: number;
}

export function magicWork(state: GameState): MagicWork {
  const zone = state.zones[HOME_ZONE];
  const [dx] = V7.functional[0];
  const daisy = zone?.tileEntities.get(`${dx},${V7.functionalY},${ON}`);
  // What the daisies put in their chests (the Torque line is near, so the farm's own count stays still).
  let harvests = 0;
  for (const [x, def] of V7.functional) {
    if (def !== "te.harvest_daisy") continue;
    const chest = zone?.tileEntities.get(`${x},${V7.functionalY + 1},${ON}`);
    for (const stack of chest?.state.container?.slots ?? []) harvests += stack?.count ?? 0;
  }
  return {
    harvests,
    infusions: state.counters["infusions"] ?? 0,
    share: daisy?.state.nectar?.share ?? 0,
  };
}

export interface SparkBaseWork {
  /** Things the Spark machines made and still hold. */
  made: number;
  ducted: number;
  stops: number;
  /** The lamp at the end of the signal network. */
  lit: number;
}

export function sparkBaseWork(state: GameState): SparkBaseWork {
  const zone = state.zones[HOME_ZONE];
  let made = 0;
  for (let i = 0; i < V6.machines.count; i++) {
    const entity = zone?.tileEntities.get(`${V6.machines.from + i},${V6.machines.y},${ON}`);
    for (const stack of entity?.state.processor?.out ?? []) made += stack?.count ?? 0;
  }
  const lamp = zone?.tileEntities.get(`${V6.signals.lamp},${V6.signals.back},${ON}`);
  return {
    made,
    ducted: state.counters["ducted"] ?? 0,
    stops: state.counters["train_stops"] ?? 0,
    lit: lamp?.state.signal?.value ?? 0,
  };
}
