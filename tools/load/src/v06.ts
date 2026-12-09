import { GROUND_Z, balance, content } from "@azalea/content";
import {
  VILLAGER_MOOD,
  buildIslandZone,
  gameLookups,
  type Cart,
  type Stop,
  type TileEntity,
  type Villager,
} from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { scene, timeTicks, type SceneTimes } from "./v04";

/**
 * The timed checks of the v0.6 spec (14): a Spark network of 300 pieces
 * solving after a change, a signal network of 200 pieces evaluating its pass,
 * 40 extractors moving stacks on one duct network, 4 scheduled trains of 4
 * carts with villagers riding, and building the Silent Foundry's zone. Taken
 * as in v0.4 and v0.5: one untimed pass, then each at its fastest over a few
 * runs (D-145).
 */
export interface V06Report {
  /** The step that places the cable joining a generator to a network of 300 pieces. */
  sparkMs: number;
  /** The slowest tick of a world whose only work is a signal network of 200 pieces. */
  signalMs: number;
  /** Ticks of 40 extractors moving stacks round one duct network. */
  ducts: SceneTimes;
  /** Ticks of 4 scheduled Spark engines of 4 carts, with villagers aboard. */
  trains: SceneTimes;
  /** Building the Silent Foundry's zone from its map, and how many areas and rooms it has. */
  foundryMs: number;
  foundryRooms: number;
  /** What the scenes did, so a check that did nothing is called out. */
  did: { share: number; lit: number; ducted: number; tiles: number; riders: number };
}

export const V06_BUDGET = {
  sparkMs: 1,
  signalMs: 1,
  meanTickMs: 2,
  worstTickMs: 10,
  foundryMs: 10,
} as const;

const RUNS = 3;
const TICKS_PER_SEC = 20;
const Z = GROUND_Z + 1;
const LOOKUPS = gameLookups(content);
const fastest = (values: number[]) => Math.min(...values);

type Box = Parameters<typeof World.of>[0][number];
type Piece = { def: string; at: readonly [number, number, number] };
const ground = (x0: number, y0: number, x1: number, y1: number): Box => ({
  block: "block.grass",
  from: [x0, y0, GROUND_Z],
  to: [x1, y1, GROUND_Z],
});

/** After the third Blooming, at noon on a clear day. */
function sparkWorld(boxes: Box[], pieces: Piece[]): World {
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

// A Spark network of 300 pieces (14)

const SPARK_PIECES = 300;
const SPARK_LAYS = 40;

function timeSpark(clock: () => number): { ms: number; share: number } {
  // A solar panel, a gap at x 1, then cables, and two pulverizers full of cobblestone.
  const pieces: Piece[] = [{ def: "te.solar_panel", at: [0, 1, Z] }];
  for (let x = 2; x < SPARK_PIECES - 2; x++) pieces.push({ def: "te.copper_cable", at: [x, 1, Z] });
  pieces.push(
    { def: "te.pulverizer", at: [SPARK_PIECES - 2, 1, Z] },
    { def: "te.pulverizer", at: [SPARK_PIECES - 1, 1, Z] },
  );
  const world = sparkWorld([ground(-2, -2, SPARK_PIECES + 2, 4)], pieces);
  patchEntities(world, (entity) =>
    entity.state.processor
      ? {
          ...entity,
          state: {
            ...entity.state,
            processor: { ...entity.state.processor, in: [{ item: "item.cobblestone", count: 64 }] },
          },
        }
      : entity,
  );
  world.step({ type: "refresh" });
  world.join("a", 1.5, 2.5, [{ item: "item.copper_cable", count: 64 }]);
  // The joining cable laid and taken up a few times, as on a server that has run a while;
  // each lay is timed and the fastest kept, as every other check here is.
  let ms = Infinity;
  let share = 0;
  for (let lay = 0; lay < SPARK_LAYS; lay++) {
    world.patch("a", { body: { ...world.player("a").body, x: 1.5, y: 2.5 } });
    const from = clock();
    const refused = world.act("a", { type: "place", slot: 0, x: 1, y: 1, z: Z });
    ms = Math.min(ms, clock() - from);
    if (refused) throw new Error(`the cable would not go down: ${refused}`);
    share = Math.max(share, world.entity(SPARK_PIECES - 1, 1, Z)?.state.spark?.share ?? 0);
    world.act("a", { type: "breakStart", x: 1, y: 1, z: Z });
    world.ticksUntil(() => !world.entity(1, 1, Z), 400);
    world.tick(2);
  }
  return { ms, share };
}

// A signal network of 200 pieces (14)

const SIGNAL_PIECES = 200;

function timeSignals(clock: () => number): { ms: number; lit: number } {
  // A lever thrown on, 198 wire in a line, and a lamp at its end.
  const pieces: Piece[] = [{ def: "te.lever", at: [0, 1, Z] }];
  for (let x = 1; x < SIGNAL_PIECES - 1; x++) pieces.push({ def: "te.signal_wire", at: [x, 1, Z] });
  pieces.push({ def: "te.lamp", at: [SIGNAL_PIECES - 1, 1, Z] });
  const world = sparkWorld([ground(-2, -2, SIGNAL_PIECES + 2, 4)], pieces);
  patchEntities(world, (entity) =>
    entity.def === "te.lever"
      ? { ...entity, state: { ...entity.state, signal: { value: 0, mem: 1 } } }
      : entity,
  );
  world.step({ type: "refresh" });
  // Ten passes untimed, then three timed; the slowest tick is the one a pass runs on.
  world.tick(10 * TICKS_PER_SEC * balance.signals.everySec);
  const times = timeTicks(world, 3 * TICKS_PER_SEC * balance.signals.everySec + 1, clock);
  const lit = world.entity(SIGNAL_PIECES - 1, 1, Z)?.state.signal?.value ?? 0;
  return { ms: Math.max(...times), lit };
}

// 40 extractors on one duct network (14)

const EXTRACTORS = 40;

/**
 * A row of 40 chests under a row of ducts, each with an extractor south of it
 * pulling from it into a second row of ducts joined to the first. Every chest
 * touches the ducts, so what one sends lands in another and the stacks go
 * round for as long as the scene runs.
 */
function ductsWorld(): World {
  const pieces: Piece[] = [];
  for (let x = 0; x < EXTRACTORS; x++) {
    pieces.push(
      { def: "te.item_duct", at: [x, 0, Z] },
      { def: "te.wood_chest", at: [x, 1, Z] },
      { def: "te.extractor", at: [x, 2, Z] },
      { def: "te.item_duct", at: [x, 3, Z] },
    );
  }
  for (const y of [0, 1, 2, 3]) pieces.push({ def: "te.item_duct", at: [EXTRACTORS, y, Z] });
  const world = sparkWorld([ground(-2, -2, EXTRACTORS + 3, 6)], pieces);
  patchEntities(world, (entity) => {
    if (entity.def === "te.extractor") {
      return { ...entity, state: { ...entity.state, facing: "n" } };
    }
    const slots = entity.state.container?.slots;
    if (entity.def !== "te.wood_chest" || !slots) return entity;
    // Half full, so there is always room somewhere.
    const filled = slots.map((_, i) =>
      i < slots.length / 2 ? { item: "item.cobblestone", count: 64 } : null,
    );
    return { ...entity, state: { ...entity.state, container: { slots: filled } } };
  });
  world.step({ type: "refresh" });
  // Let the first stacks set off before the scene is timed.
  world.tick(TICKS_PER_SEC * 3);
  return world;
}

function timeDucts(clock: () => number): { times: Float64Array; ducted: number } {
  const world = ductsWorld();
  const before = world.state.counters["ducted"] ?? 0;
  const times = timeTicks(world, 20 * TICKS_PER_SEC, clock);
  return { times, ducted: (world.state.counters["ducted"] ?? 0) - before };
}

// 4 scheduled trains of 4 carts, with villagers riding (14)

const LINES = 4;
/** Loops inside home's bounds (-22 to 25), one above another. */
const LOOP = { x0: -12, w: 30, h: 4, y0: -14 };
const RIDERS = 2;

/** A loop of track going round clockwise, with a station on each long side. */
function loopPieces(y0: number): { def: string; at: readonly [number, number]; facing: string }[] {
  const x0 = LOOP.x0;
  const x1 = LOOP.x0 + LOOP.w;
  const y1 = y0 + LOOP.h;
  const out: { def: string; at: readonly [number, number]; facing: string }[] = [];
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

const stop = (x: number, y: number): Stop => ({ x, y, z: Z, wait: "seconds", n: 3 });

function trainsWorld(): World {
  const track = Array.from({ length: LINES }, (_, line) =>
    loopPieces(LOOP.y0 + line * (LOOP.h + 2)),
  );
  const pieces = track
    .flat()
    .map((one) => ({ def: one.def, at: [one.at[0], one.at[1], Z] as const }));
  const height = LINES * (LOOP.h + 2);
  const world = sparkWorld(
    [ground(LOOP.x0 - 3, LOOP.y0 - 3, LOOP.x0 + LOOP.w + 3, LOOP.y0 + height + 3)],
    pieces,
  );
  const facings = new Map(
    track.flat().map((one) => [`${one.at[0]},${one.at[1]},${Z}`, one.facing]),
  );
  patchEntities(world, (entity) => {
    const facing = facings.get(`${entity.x},${entity.y},${entity.z}`);
    return facing ? { ...entity, state: { ...entity.state, facing: facing as "e" } } : entity;
  });
  world.step({ type: "refresh" });

  const villagerIds = content.villagers.slice(0, LINES * RIDERS).map((one) => one.id);
  const carts: Cart[] = [];
  const villagers: Record<string, Villager> = {};
  for (let line = 0; line < LINES; line++) {
    const y0 = LOOP.y0 + line * (LOOP.h + 2);
    const y1 = y0 + LOOP.h;
    const x0 = LOOP.x0;
    const x1 = LOOP.x0 + LOOP.w;
    const first = line * 4 + 1;
    const schedule = [stop(x0 + 3, y0), stop(x1 - 3, y1)];
    const riders = villagerIds.slice(line * RIDERS, (line + 1) * RIDERS);
    ["item.spark_engine_cart", "item.rider_cart", "item.rider_cart", "item.rider_cart"].forEach(
      (item, i) => {
        const engine = i === 0;
        const aboard = i === 1 ? riders : [];
        carts.push({
          id: first + i,
          item,
          x: x0 + 8 - i,
          y: y0,
          z: Z,
          from: "w",
          t: 0.5,
          speed: engine ? 4 : 0,
          wind: 0,
          behind: i < 3 ? first + i + 1 : null,
          slots: [],
          riders: aboard,
          throttle: 0,
          ...(engine ? { charge: balance.rails.battery, schedule, stop: 1 } : {}),
        });
        for (const id of aboard) {
          villagers[id] = {
            arrivedOnDay: 1,
            home: null,
            pos: { x: x0 + 8 - i + 0.5, y: y0 + 0.5, h: 2 * Z },
            goal: "plaza",
            facing: "down",
            path: [],
            asleep: false,
            ...VILLAGER_MOOD,
            ride: {
              line: first,
              at: { x: x0 + 3, y: y0, z: Z },
              to: { x: x1 - 3, y: y1, z: Z },
              board: { x: x0 + 3, y: y0 - 1, h: 2 * Z },
              off: { x: x1 - 3, y: y1 + 1, h: 2 * Z },
              cart: first + i,
              since: 0,
            },
          };
        }
      },
    );
  }
  world.state = {
    ...world.state,
    villagers,
    zones: { ...world.state.zones, home: { ...world.zone, carts, nextCartId: carts.length + 1 } },
  };
  return world;
}

function timeTrains(clock: () => number): { times: Float64Array; tiles: number; riders: number } {
  const world = trainsWorld();
  let riders = 0;
  const times = timeTicks(world, 20 * TICKS_PER_SEC, clock, () => {
    const aboard = (world.zone.carts ?? []).reduce((sum, cart) => sum + cart.riders.length, 0);
    riders = Math.max(riders, aboard);
  });
  return { times, tiles: world.state.counters["train_tiles"] ?? 0, riders };
}

// Building the Silent Foundry's zone (14)

function timeFoundry(clock: () => number): { ms: number; rooms: number } {
  const island = content.islands.find((one) => one.id === "island.silent_foundry");
  const dungeon = content.dungeons.find((one) => one.id === island?.dungeon);
  const template = content.zoneTemplates.find((one) => one.id === dungeon?.template);
  if (!island || !dungeon || !template) throw new Error("no Silent Foundry");
  const from = clock();
  buildIslandZone(island, { ...dungeon }, template, LOOKUPS, 7, 0);
  const ms = clock() - from;
  const rooms = dungeon.floors.reduce((sum, floor) => sum + floor.rooms.length, 0);
  return { ms, rooms };
}

/** Runs every v0.6 check of section 14 a few times and keeps each at its fastest. */
export function runV06Checks(clock: () => number): V06Report {
  const sparks: number[] = [];
  const signals: number[] = [];
  const ducts: Float64Array[] = [];
  const trains: Float64Array[] = [];
  const foundries: number[] = [];
  const did = { share: 0, lit: 0, ducted: 0, tiles: 0, riders: 0 };
  let foundryRooms = 0;
  timeSpark(() => 0);
  timeSignals(() => 0);
  timeDucts(() => 0);
  timeTrains(() => 0);
  timeFoundry(() => 0);
  for (let run = 0; run < RUNS; run++) {
    const spark = timeSpark(clock);
    sparks.push(spark.ms);
    did.share = Math.max(did.share, spark.share);
    const signal = timeSignals(clock);
    signals.push(signal.ms);
    did.lit = Math.max(did.lit, signal.lit);
    const duct = timeDucts(clock);
    ducts.push(duct.times);
    did.ducted = Math.max(did.ducted, duct.ducted);
    const train = timeTrains(clock);
    trains.push(train.times);
    did.tiles = Math.max(did.tiles, train.tiles);
    did.riders = Math.max(did.riders, train.riders);
    const foundry = timeFoundry(clock);
    foundries.push(foundry.ms);
    foundryRooms = foundry.rooms;
  }
  return {
    sparkMs: fastest(sparks),
    signalMs: fastest(signals),
    ducts: scene(ducts),
    trains: scene(trains),
    foundryMs: fastest(foundries),
    foundryRooms,
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v06OverBudget(report: V06Report): string[] {
  const problems: string[] = [];
  const over = (what: string, value: number, budget: number) => {
    if (value > budget) problems.push(`${what}: ${value.toFixed(3)} ms, over ${budget} ms`);
  };
  over("solving a Spark network of 300 pieces", report.sparkMs, V06_BUDGET.sparkMs);
  over("a pass of a signal network of 200 pieces", report.signalMs, V06_BUDGET.signalMs);
  for (const [name, times] of [
    ["40 extractors on one duct network", report.ducts],
    ["4 scheduled trains with villagers riding", report.trains],
  ] as const) {
    over(`${name}, mean tick`, times.meanMs, V06_BUDGET.meanTickMs);
    over(`${name}, worst tick`, times.worstMs, V06_BUDGET.worstTickMs);
  }
  over(
    `building the Silent Foundry (${report.foundryRooms} areas and rooms)`,
    report.foundryMs,
    V06_BUDGET.foundryMs,
  );
  const { share, lit, ducted, tiles, riders } = report.did;
  if (share <= 0 || lit <= 0 || ducted <= 0 || tiles <= 0 || riders <= 0) {
    problems.push(
      "a scene did nothing (no Spark, no lamp lit, nothing ducted, no train or no rider), so it was not really measured",
    );
  }
  return problems;
}
