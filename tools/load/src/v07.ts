import {
  GROUND_Z,
  balance,
  checkPuzzle,
  content,
  gridHexes,
  hexKey,
  lecternOffers,
  makePuzzle,
  solvePuzzle,
  type AspectDef,
  type Placement,
} from "@azalea/content";
import { buildIslandZone, gameLookups, type TileEntity } from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { scene, timeTicks, type SceneTimes } from "./v04";

/**
 * The timed checks of the v0.7 spec (14): a Nectar network of 100 flowers
 * and 20 spreaders solving after a change, 60 functional flowers at work,
 * `checkPuzzle` on a full grid and `lecternOffers`, an infusion with the most
 * wobbles, and building Wisteria Reach's zone. Taken as in v0.4 to v0.6: one
 * untimed pass, then each at its fastest over a few runs (D-145).
 */
export interface V07Report {
  /** The step that places a Dayblossom onto a network of 100 flowers and 20 spreaders. */
  nectarMs: number;
  /** Ticks of 60 functional flowers working a field from full pools. */
  flowers: SceneTimes;
  /** `checkPuzzle` on a grid with every free hex placed, and `lecternOffers` with 15 shelves. */
  puzzleMs: number;
  offersMs: number;
  /** The slowest tick of a world whose only work is the Thaum Core's infusion (instability 8). */
  infusionMs: number;
  /** Building Wisteria Reach's zone from its map, and how many areas and rooms it has. */
  reachMs: number;
  reachRooms: number;
  /** What the scenes did, so a check that did nothing is called out. */
  did: {
    share: number;
    harvested: number;
    solved: boolean;
    offers: number;
    wobbles: number;
    infused: number;
  };
}

export const V07_BUDGET = {
  nectarMs: 1,
  meanTickMs: 2,
  worstTickMs: 10,
  puzzleMs: 0.2,
  offersMs: 0.2,
  infusionMs: 0.5,
  reachMs: 10,
} as const;

const RUNS = 3;
const SEC = 20;
const Z = GROUND_Z + 1;
const LOOKUPS = gameLookups(content);
const fastest = (values: number[]) => Math.min(...values);

type Box = Parameters<typeof World.of>[0][number];
type Piece = { def: string; at: readonly [number, number, number] };
const ground = (block: string, x0: number, y0: number, x1: number, y1: number): Box => ({
  block,
  from: [x0, y0, GROUND_Z],
  to: [x1, y1, GROUND_Z],
});

/** After the third Blooming, at noon on a clear day. */
function magicWorld(boxes: Box[], pieces: Piece[]): World {
  const world = World.of(boxes, pieces, { hour: 12 });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  return world;
}

/** Changes tile entities of home directly, to set up what would take long to make. */
function patchEntities(world: World, change: (entity: TileEntity) => TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  for (const [key, entity] of tileEntities) tileEntities.set(key, change(entity));
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
  };
}

// A Nectar network of 100 flowers and 20 spreaders (14)

const FLOWERS = 100;
const SPREADERS = 20;
const NECTAR_LAYS = 40;
/** The spreaders' row; the flowers stand two rows north of it, the new one four. */
const ROW = 10;

function timeNectar(clock: () => number): { ms: number; share: number } {
  // A pool at x 0, then a spreader every 5 tiles each bound to the one before (the first
  // to the pool), and a Dayblossom on every cell of the row two north of them.
  const pieces: Piece[] = [{ def: "te.stone_pool", at: [0, ROW, Z] }];
  for (let k = 1; k <= SPREADERS; k++)
    pieces.push({ def: "te.copper_spreader", at: [5 * k, ROW, Z] });
  for (let i = 0; i < FLOWERS; i++) pieces.push({ def: "te.dayblossom", at: [3 + i, ROW - 2, Z] });
  // A Watering Lotus at the far end, so the network has a use for what it makes.
  pieces.push({ def: "te.watering_lotus", at: [5 * SPREADERS + 1, ROW + 1, Z] });
  const world = magicWorld([ground("block.grass", -2, 0, FLOWERS + 8, ROW + 4)], pieces);
  patchEntities(world, (entity) =>
    entity.def === "te.copper_spreader"
      ? { ...entity, state: { ...entity.state, bound: { x: entity.x - 5, y: ROW, z: Z } } }
      : entity,
  );
  world.step({ type: "refresh" });
  const at = { x: 10, y: ROW - 4, z: Z };
  world.join("a", at.x + 0.5, at.y - 0.5, [{ item: "item.dayblossom", count: 64 }]);
  let ms = Infinity;
  let share = 0;
  for (let lay = 0; lay < NECTAR_LAYS; lay++) {
    world.patch("a", { body: { ...world.player("a").body, x: at.x + 0.5, y: at.y - 0.5 } });
    const from = clock();
    const refused = world.act("a", { type: "place", slot: 0, ...at });
    ms = Math.min(ms, clock() - from);
    if (refused) throw new Error(`the Dayblossom would not go down: ${refused}`);
    share = Math.max(share, world.entity(5 * SPREADERS + 1, ROW + 1, Z)?.state.nectar?.share ?? 0);
    world.act("a", { type: "breakStart", ...at });
    world.ticksUntil(() => !world.entity(at.x, at.y, at.z), 400);
    world.tick(2);
  }
  return { ms, share };
}

// 60 functional flowers at work (14)

const FUNCTIONAL = [
  "te.harvest_daisy",
  "te.watering_lotus",
  "te.growth_hyacinth",
  "te.tiller_tulip",
  "te.magnet_marigold",
] as const;
/** Two rows of flowers, each 33 cells with a full living pool at x 5, 16 and 27. */
const FLOWER_ROWS = [3, 10] as const;
const ROW_CELLS = 33;
const POOLS = [5, 16, 27] as const;
const FIELD = { y0: 0, y1: 13 } as const;

export function flowersWorld(): World {
  const pieces: Piece[] = [];
  const chests = new Set<string>();
  let n = 0;
  for (const y of FLOWER_ROWS) {
    for (let x = 0; x < ROW_CELLS; x++) {
      if ((POOLS as readonly number[]).includes(x)) {
        pieces.push({ def: "te.living_pool", at: [x, y, Z] });
        continue;
      }
      const def = FUNCTIONAL[n % FUNCTIONAL.length] ?? "te.harvest_daisy";
      n += 1;
      pieces.push({ def, at: [x, y, Z] });
      // A daisy and a marigold put what they take in a chest south of them.
      if (def === "te.harvest_daisy" || def === "te.magnet_marigold") {
        pieces.push({ def: "te.wood_chest", at: [x, y + 1, Z] });
        chests.add(`${x},${y + 1}`);
      }
    }
  }
  // Ripe turnips on every other cell of the field.
  const rows = new Set<number>(FLOWER_ROWS);
  for (let y = FIELD.y0; y <= FIELD.y1; y++) {
    if (rows.has(y)) continue;
    for (let x = 0; x < ROW_CELLS; x++) {
      if (!chests.has(`${x},${y}`)) pieces.push({ def: "te.crop_turnip", at: [x, y, Z] });
    }
  }
  const world = magicWorld(
    [ground("block.farmland", -1, FIELD.y0 - 1, ROW_CELLS, FIELD.y1 + 1)],
    pieces,
  );
  const turnip = content.species.find((one) => one.id === "species.turnip");
  const stages = turnip?.kind === "crop" ? turnip.stages : 4;
  patchEntities(world, (entity) => {
    if (entity.def === "te.living_pool") {
      return { ...entity, state: { ...entity.state, store: { stored: 100_000, rate: 0 } } };
    }
    if (entity.def === "te.crop_turnip") {
      return { ...entity, state: { ...entity.state, growable: { stage: stages, thirsty: false } } };
    }
    return entity;
  });
  world.step({ type: "refresh" });
  // Let every flower take its first turn before the scene is timed.
  world.tick(SEC * balance.nectar.flowerSec);
  return world;
}

const flowerCount = () => FLOWER_ROWS.length * (ROW_CELLS - POOLS.length);

function timeFlowers(clock: () => number): { times: Float64Array; harvested: number } {
  const world = flowersWorld();
  const before = world.state.counters["daisy_harvests"] ?? 0;
  const times = timeTicks(world, 20 * SEC, clock);
  return { times, harvested: (world.state.counters["daisy_harvests"] ?? 0) - before };
}

// The research puzzle and the lectern (14)

const ASPECTS = new Map<string, AspectDef>(content.aspects.map((one) => [one.id, one]));
const PUZZLE_RUNS = 200;

/** `checkPuzzle` with every free hex of an entry's grid placed: its solution, then filler. */
function timePuzzle(clock: () => number): { ms: number; solved: boolean } {
  const entry = content.research.find((one) => one.id === "research.thaumium");
  if (!entry) throw new Error("no thaumium entry");
  const puzzle = makePuzzle(entry, "load", ASPECTS, balance.research);
  const solution = solvePuzzle(puzzle, ASPECTS) ?? [];
  const taken = new Set<string>([
    ...puzzle.ends.map(hexKey),
    ...puzzle.blocked.map(hexKey),
    ...solution.map(hexKey),
  ]);
  const filler = content.aspects[0]?.id ?? "aspect.stone";
  const placements: Placement[] = [
    ...solution,
    ...gridHexes(puzzle.radius)
      .filter((hex) => !taken.has(hexKey(hex)))
      .map((hex) => ({ ...hex, aspect: filler })),
  ];
  let ms = Infinity;
  let solved = false;
  for (let run = 0; run < PUZZLE_RUNS; run++) {
    const from = clock();
    solved = checkPuzzle(puzzle, placements, ASPECTS);
    ms = Math.min(ms, clock() - from);
  }
  return { ms, solved };
}

/** `lecternOffers` for a sword under 15 shelves, the most a lectern counts. */
function timeOffers(clock: () => number): { ms: number; offers: number } {
  const item = LOOKUPS.item("item.iron_sword") ?? content.items.find((one) => "weapon" in one);
  const shelves = { power: 15, weights: { grove: 4, flame: 3, tide: 2 } };
  let ms = Infinity;
  let offers = 0;
  for (let run = 0; run < PUZZLE_RUNS; run++) {
    const from = clock();
    offers = lecternOffers(`load:sword:${run}:15`, item, [], shelves, content.enchants, {
      ...balance.lectern,
    }).length;
    ms = Math.min(ms, clock() - from);
  }
  return { ms, offers };
}

// An infusion with the most wobbles (14)

const ALTAR = { x: 8, y: 6, z: Z } as const;

/**
 * The Thaum Core's infusion, the least steady there is (instability 8), with
 * nothing to steady it: no candles, no mirrored pedestals, Arcana at 1. Its
 * three pedestals hold its inputs and five more stand empty, so a swap has
 * somewhere to go; twelve jars round it hold a phial of every aspect.
 */
export function infusionWorld(): World {
  const pedestals: [number, number][] = [
    [-2, 0],
    [0, -2],
    [3, 0],
    [0, 3],
    [-1, -1],
    [2, 2],
    [-2, 2],
    [1, -2],
  ];
  // Six jars four rows north of the altar and six four rows south, all within 5 tiles.
  const jars = content.aspects.map((_, i): [number, number] => [
    ALTAR.x - 3 + (i % 6),
    ALTAR.y + (i < 6 ? -4 : 4),
  ]);
  const pieces: Piece[] = [
    { def: "te.ritual_altar", at: [ALTAR.x, ALTAR.y, Z] },
    ...pedestals.map(([dx, dy]): Piece => ({
      def: "te.pedestal",
      at: [ALTAR.x + dx, ALTAR.y + dy, Z],
    })),
    ...jars.map(([x, y]): Piece => ({ def: "te.aspect_jar", at: [x, y, Z] })),
  ];
  const world = magicWorld([ground("block.grass", 0, 0, 18, 14)], pieces);
  const inputs = ["item.loose_thread", "item.tenders_ink", "item.verdant_ingot"];
  patchEntities(world, (entity) => {
    if (entity.def === "te.ritual_altar") {
      return {
        ...entity,
        state: {
          ...entity.state,
          container: { slots: [{ item: "item.thaumium_ingot", count: 1 }] },
        },
      };
    }
    if (entity.def === "te.pedestal") {
      const at = pedestals.findIndex(
        ([dx, dy]) => entity.x === ALTAR.x + dx && entity.y === ALTAR.y + dy,
      );
      const item = inputs[at];
      return {
        ...entity,
        state: { ...entity.state, container: { slots: [item ? { item, count: 1 } : null] } },
      };
    }
    if (entity.def === "te.aspect_jar") {
      const i = entity.x - (ALTAR.x - 3) + (entity.y > ALTAR.y ? 6 : 0);
      const aspect = content.aspects[i]?.id;
      return aspect
        ? { ...entity, state: { ...entity.state, jar: { aspect, count: 16 } } }
        : entity;
    }
    return entity;
  });
  world.join("a", ALTAR.x + 0.5, ALTAR.y - 0.5);
  world.patch("a", {
    research: {
      points: {},
      known: ["research.first_steps", "research.infusion", "research.thaumium"],
      scanned: [],
    },
  });
  return world;
}

function timeInfusion(clock: () => number): {
  times: Float64Array;
  wobbles: number;
  done: boolean;
} {
  const world = infusionWorld();
  const refused = world.act("a", {
    type: "ritual",
    ...ALTAR,
    ritual: "recipe.ritual_thaum_core",
  });
  if (refused) throw new Error(`the Thaum Core would not begin: ${refused}`);
  world.events = [];
  // Long enough for the infusion and every wobble that slows it; the ticks after it ends are idle.
  const times = timeTicks(world, 60 * SEC, clock);
  const wobbles = world.events.filter((event) => event.type === "wobble").length;
  const done =
    world.entity(ALTAR.x, ALTAR.y, Z)?.state.container?.slots[0]?.item === "item.thaum_core";
  return { times, wobbles, done };
}

// Building Wisteria Reach's zone (14)

function timeReach(clock: () => number): { ms: number; rooms: number } {
  const island = content.islands.find((one) => one.id === "island.wisteria_reach");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
  if (!island || !dungeon || !template) throw new Error("no Wisteria Reach");
  const from = clock();
  buildIslandZone(island, { ...dungeon }, template, LOOKUPS, 7, 0);
  const ms = clock() - from;
  const rooms = dungeon.floors.reduce((sum, floor) => sum + floor.rooms.length, 0);
  return { ms, rooms };
}

/** Runs every v0.7 check of section 14 a few times and keeps each at its fastest. */
export function runV07Checks(clock: () => number): V07Report {
  const nectars: number[] = [];
  const flowers: Float64Array[] = [];
  const puzzles: number[] = [];
  const offers: number[] = [];
  const infusions: Float64Array[] = [];
  const reaches: number[] = [];
  const did = { share: 0, harvested: 0, solved: true, offers: 0, wobbles: 0, infused: 0 };
  let reachRooms = 0;
  timeNectar(() => 0);
  timeFlowers(() => 0);
  timePuzzle(() => 0);
  timeOffers(() => 0);
  timeInfusion(() => 0);
  timeReach(() => 0);
  for (let run = 0; run < RUNS; run++) {
    const nectar = timeNectar(clock);
    nectars.push(nectar.ms);
    did.share = Math.max(did.share, nectar.share);
    const flower = timeFlowers(clock);
    flowers.push(flower.times);
    did.harvested = Math.max(did.harvested, flower.harvested);
    const puzzle = timePuzzle(clock);
    puzzles.push(puzzle.ms);
    did.solved &&= puzzle.solved;
    const offer = timeOffers(clock);
    offers.push(offer.ms);
    did.offers = Math.max(did.offers, offer.offers);
    const infusion = timeInfusion(clock);
    infusions.push(infusion.times);
    did.wobbles = Math.max(did.wobbles, infusion.wobbles);
    if (infusion.done) did.infused += 1;
    const reach = timeReach(clock);
    reaches.push(reach.ms);
    reachRooms = reach.rooms;
  }
  return {
    nectarMs: fastest(nectars),
    flowers: scene(flowers),
    puzzleMs: fastest(puzzles),
    offersMs: fastest(offers),
    infusionMs: scene(infusions).worstMs,
    reachMs: fastest(reaches),
    reachRooms,
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v07OverBudget(report: V07Report): string[] {
  const problems: string[] = [];
  const over = (what: string, value: number, budget: number) => {
    if (value > budget) problems.push(`${what}: ${value.toFixed(3)} ms, over ${budget} ms`);
  };
  over(
    `solving a Nectar network of ${FLOWERS} flowers and ${SPREADERS} spreaders`,
    report.nectarMs,
    V07_BUDGET.nectarMs,
  );
  over(
    `${flowerCount()} functional flowers, mean tick`,
    report.flowers.meanMs,
    V07_BUDGET.meanTickMs,
  );
  over(
    `${flowerCount()} functional flowers, worst tick`,
    report.flowers.worstMs,
    V07_BUDGET.worstTickMs,
  );
  over("checkPuzzle on a full grid", report.puzzleMs, V07_BUDGET.puzzleMs);
  over("lecternOffers", report.offersMs, V07_BUDGET.offersMs);
  over("a tick of the Thaum Core's infusion", report.infusionMs, V07_BUDGET.infusionMs);
  over(
    `building Wisteria Reach (${report.reachRooms} areas and rooms)`,
    report.reachMs,
    V07_BUDGET.reachMs,
  );
  const { share, harvested, solved, offers, wobbles, infused } = report.did;
  if (share <= 0 || harvested <= 0 || !solved || offers <= 0 || wobbles <= 0 || infused <= 0) {
    problems.push(
      "a scene did nothing (no Nectar, no harvest, no solved puzzle, no offer, no wobble or no infusion), so it was not really measured",
    );
  }
  return problems;
}
