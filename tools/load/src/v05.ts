import { GROUND_Z, balance, content, eddies } from "@azalea/content";
import { cartRecords } from "@azalea/host";
import {
  buildIslandZone,
  gameLookups,
  type Cart,
  type ItemStack,
  type TileEntity,
} from "@azalea/sim";
import { World } from "@azalea/sim/testing";
import { scene, timeTicks, type SceneTimes } from "./v04";

/**
 * The timed checks of the v0.5 spec (14): a Torque network of 200 pieces
 * solving after a change, 8 trains of 4 carts with riders (and what their
 * carts cost a client), a contraption of 64 cells moving, building each
 * island's zone and setting off on a voyage, and the busiest wave of an Eddy
 * run with 4 players at depth 3. Taken as in v0.4: one untimed pass, then each
 * tick and each one-off timing at its fastest over a few runs (D-145).
 */
export interface V05Report {
  /** The step that turns the crank of a network of 200 pieces and solves it. */
  torqueMs: number;
  /** Ticks of 8 trains of 4 carts, each driven by a player. */
  trains: SceneTimes;
  /** What the carts cost one client a second, in kilobytes as JSON, changed fields only. */
  cartKBs: number;
  /** Ticks of a 64-cell contraption moving, and the pull that starts it. */
  contraption: SceneTimes;
  pullMs: number;
  /** The slowest island zone to build from its map, and how many areas and rooms it had. */
  islandMs: number;
  islandRooms: number;
  /** Setting off on a voyage: the zone it makes. */
  voyageMs: number;
  /** Ticks of an Eddy run's busiest wave, 4 players at depth 3. */
  eddy: SceneTimes;
  /** What the scenes did, so a check that did nothing is called out. */
  did: { tiles: number; moved: number; creatures: number; shared: number };
}

export const V05_BUDGET = {
  torqueMs: 1,
  meanTickMs: 2,
  worstTickMs: 10,
  cartKBs: 2,
  islandMs: 10,
  voyageMs: 2,
} as const;

const RUNS = 3;
/** Ticks in a second of play (20 Hz). */
const TICKS_PER_SEC = 20;
const Z = GROUND_Z + 1;
const LOOKUPS = gameLookups(content);
const fastest = (values: number[]) => Math.min(...values);

type Box = Parameters<typeof World.of>[0][number];
const ground = (x0: number, y0: number, x1: number, y1: number): Box => ({
  block: "block.grass",
  from: [x0, y0, GROUND_Z],
  to: [x1, y1, GROUND_Z],
});

/** Changes tile entities of home directly, to set up what would take long to make. */
function patchEntities(world: World, change: (entity: TileEntity) => TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  for (const [key, entity] of tileEntities) tileEntities.set(key, change(entity));
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
  };
}

const afterSecond = (world: World) => {
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
};

// A Torque network of 200 pieces (14)

const TORQUE_PIECES = 200;

function timeTorque(clock: () => number): number {
  // A crank, a line of shafts, and two sieves full of dirt at its end.
  const entities: { def: string; at: readonly [number, number, number] }[] = [
    { def: "te.hand_crank", at: [0, 1, Z] },
  ];
  for (let x = 1; x < TORQUE_PIECES - 2; x++) entities.push({ def: "te.shaft", at: [x, 1, Z] });
  entities.push(
    { def: "te.auto_sieve", at: [TORQUE_PIECES - 2, 1, Z] },
    { def: "te.auto_sieve", at: [TORQUE_PIECES - 1, 1, Z] },
  );
  const world = World.of([ground(-2, -2, TORQUE_PIECES + 2, 4)], entities, { hour: 8 });
  afterSecond(world);
  patchEntities(world, (entity) =>
    entity.state.processor
      ? {
          ...entity,
          state: {
            ...entity.state,
            processor: {
              ...entity.state.processor,
              in: [
                { item: "item.dirt", count: 64 },
                { item: "item.string_mesh", count: 1 },
              ],
            },
          },
        }
      : entity,
  );
  world.step({ type: "refresh" });
  world.join("a", 0.5, 2.5);
  const from = clock();
  const refused = world.act("a", { type: "interact", verb: "work", x: 0, y: 1, z: Z });
  const ms = clock() - from;
  if (refused) throw new Error(`the crank would not turn: ${refused}`);
  const share = world.entity(TORQUE_PIECES - 1, 1, Z)?.state.torque?.share ?? 0;
  if (share <= 0) throw new Error("the network was not solved");
  return ms;
}

// 8 trains of 4 carts with riders (14)

const TRAINS = 8;
const TRACK = 160;

function trainsWorld(): World {
  const entities: { def: string; at: readonly [number, number, number] }[] = [];
  for (let line = 0; line < TRAINS; line++) {
    for (let x = 0; x < TRACK; x++)
      entities.push({ def: "te.track_straight", at: [x, line * 2, Z] });
  }
  const world = World.of([ground(-2, -2, TRACK + 2, TRAINS * 2 + 2)], entities, { hour: 8 });
  afterSecond(world);
  patchEntities(world, (entity) => ({ ...entity, state: { ...entity.state, facing: "e" } }));
  const carts: Cart[] = [];
  for (let line = 0; line < TRAINS; line++) {
    const first = line * 4 + 1;
    const items = ["item.engine_cart", "item.rider_cart", "item.rider_cart", "item.cargo_cart"];
    items.forEach((item, i) =>
      carts.push({
        id: first + i,
        item,
        x: 4 - i,
        y: line * 2,
        z: Z,
        from: "w",
        t: 0.5,
        speed: 0,
        wind: 200,
        behind: i < items.length - 1 ? first + i + 1 : null,
        slots: [],
        riders: [],
        throttle: 0,
      }),
    );
  }
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...world.zone, carts, nextCartId: carts.length + 1 } },
  };
  for (let line = 0; line < TRAINS; line++) {
    const driver = `driver${line}`;
    world.join(driver, 4.5, line * 2 + 1.5);
    const engine = line * 4 + 1;
    if (world.act(driver, { type: "cart", op: { op: "board", cart: engine } })) {
      throw new Error(`${driver} could not board`);
    }
    world.act(driver, { type: "cart", op: { op: "drive", throttle: 1 } });
    const rider = `rider${line}`;
    world.join(rider, 3.5, line * 2 + 1.5);
    world.act(rider, { type: "cart", op: { op: "board", cart: engine + 1 } });
  }
  return world;
}

/** The fields of each cart's record as the host sends it (D-199), as JSON text each. */
function cartFields(world: World): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>();
  for (const [key, record] of cartRecords(world.state.zones, LOOKUPS)) {
    out.set(
      key,
      Object.fromEntries(
        Object.entries(record).map(([field, value]) => [field, JSON.stringify(value)]),
      ),
    );
  }
  return out;
}

/** The host sends what changed this many times a second (its patch rate). */
const SYNC_EVERY = Math.max(1, Math.round(TICKS_PER_SEC / balance.net.patchHz));

function timeTrains(clock: () => number): { times: Float64Array; kbs: number; tiles: number } {
  const world = trainsWorld();
  const ticks = 20 * 20;
  let last = cartFields(world);
  let bytes = 0;
  const times = new Float64Array(ticks);
  for (let tick = 0; tick < ticks; tick++) {
    const from = clock();
    world.tick();
    times[tick] = clock() - from;
    // Measured after the timer stops (the measuring is not the host's work), on
    // the ticks the host sends a patch, as it sends them.
    if (world.state.tick % SYNC_EVERY !== 0) continue;
    const now = cartFields(world);
    for (const [key, record] of now) {
      const before = last.get(key);
      for (const [field, text] of Object.entries(record)) {
        if (before?.[field] !== text) bytes += field.length + text.length + 4;
      }
    }
    last = now;
  }
  const seconds = ticks / TICKS_PER_SEC;
  const tiles = world.state.counters["train_tiles"] ?? 0;
  return { times, kbs: bytes / 1024 / seconds, tiles };
}

// A contraption of 64 cells moving (14)

const PLANKS = "block.heartwood_planks";

function timeContraption(clock: () => number): {
  times: Float64Array;
  pullMs: number;
  moved: number;
} {
  // A piston at (1, 2) facing east, its crank north and its handle south, and an
  // 8 by 8 slab of planks glued to it, east of it, with room to move.
  const side = Math.sqrt(balance.contraptions.maxCells);
  const world = World.of(
    [ground(-2, -2, 24, 14), { block: PLANKS, from: [2, 2, Z], to: [1 + side, 1 + side, Z] }],
    [
      { def: "te.hand_crank", at: [1, 1, Z] },
      { def: "te.piston", at: [1, 2, Z] },
      { def: "te.handle", at: [0, 8, Z] },
    ],
    { hour: 8 },
  );
  afterSecond(world);
  const glued: { x: number; y: number; z: number }[] = [];
  for (let y = 2; y < 2 + side; y++) for (let x = 2; x < 2 + side; x++) glued.push({ x, y, z: Z });
  patchEntities(world, (entity) =>
    entity.def === "te.piston"
      ? { ...entity, state: { ...entity.state, facing: "e", contraption: { glued, out: 0 } } }
      : entity,
  );
  world.step({ type: "refresh" });
  world.join("a", 0.5, 0.5);
  world.act("a", { type: "interact", verb: "work", x: 1, y: 1, z: Z });
  world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 9.5 } });
  const from = clock();
  const refused = world.act("a", { type: "interact", verb: "pull", x: 0, y: 8, z: Z });
  const pullMs = clock() - from;
  if (refused) throw new Error(`the contraption would not move: ${refused}`);
  const times = timeTicks(world, balance.contraptions.cellSec * TICKS_PER_SEC + 5, clock);
  const moved = world.state.counters["contraption_moves:te.piston"] ?? 0;
  return { times, pullMs, moved };
}

// Building island zones and a voyage (14)

function timeIslands(clock: () => number): { ms: number; rooms: number } {
  let worst = 0;
  let rooms = 0;
  for (const island of content.islands) {
    const dungeon = content.dungeons.find((one) => one.id === island.dungeon);
    const template = dungeon
      ? content.zoneTemplates.find((one) => one.id === dungeon.template)
      : undefined;
    if (!dungeon || !template) throw new Error(`no map for ${island.id}`);
    // A copy of the map, so nothing worked out for it before is reused.
    const from = clock();
    buildIslandZone(island, { ...dungeon }, template, LOOKUPS, 7, 0);
    const ms = clock() - from;
    if (ms >= worst) {
      worst = ms;
      rooms = dungeon.floors.reduce((sum, floor) => sum + floor.rooms.length, 0);
    }
  }
  return { ms: worst, rooms };
}

function timeVoyage(clock: () => number): number {
  const DOCK = [3, 1, Z] as const;
  const world = World.of([ground(-4, -4, 10, 8)], [{ def: "te.sky_dock", at: DOCK }], { hour: 8 });
  afterSecond(world);
  world.join("ada", 2.5, 1.5, [{ item: "item.sky_boat", count: 1 }]);
  if (world.act("ada", { type: "place", slot: 0, x: DOCK[0], y: DOCK[1], z: DOCK[2] })) {
    throw new Error("no boat at the dock");
  }
  world.act("ada", { type: "boat", op: { op: "board", x: DOCK[0], y: DOCK[1], z: DOCK[2] } });
  const island = content.islands.find((one) => one.region === world.state.sky.region);
  if (!island) throw new Error("no island in home's region");
  const from = clock();
  const refused = world.act("ada", {
    type: "boat",
    op: { op: "set", to: { kind: "island", id: island.id } },
  });
  const ms = clock() - from;
  if (refused) throw new Error(`the boat would not sail: ${refused}`);
  if (!world.player("ada").zoneId.startsWith("voyage:")) throw new Error("no voyage");
  return ms;
}

// The Eddy's busiest wave, 4 players at depth 3 (14)

const EDDY = eddies[0];
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;

export function arenaOf(world: World): string {
  const found = Object.keys(world.state.zones).find((id) => id.startsWith("eddy:"));
  if (!found) throw new Error("no Eddy run");
  return found;
}

/** The Eddy at its busiest wave, with these players each holding this weapon (v0.9 uses foci). */
export function eddyWorld(
  players: readonly string[] = ["ada", "bea", "cal", "dot"],
  weapon: ItemStack = { item: "item.twig_blade", count: 1 },
): World {
  if (!EDDY) throw new Error("no Eddy");
  const world = World.starter();
  for (const one of players) world.join(one, 2.5, 2.5);
  afterSecond(world);
  world.step({ type: "finishQuests", quests: [...EDDY.docksAfter] });
  world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
  world.tick(1);
  for (const one of players) {
    world.patch(one, {
      zoneId: EDDY.islet,
      body: { ...world.player(one).body, x: 6.5, y: 7.5, h: 2 * Z },
      weapons: [weapon, null, null],
    });
  }
  world.act("ada", { type: "eddy", op: { kind: "start", depth: 3 } });
  world.tick(Math.round(balance.eddy.gatherSec * TICKS_PER_SEC) + 1);
  // Through the waves to the busiest before the boss, each cleared at once.
  const busiest = balance.eddy.waves - 1;
  for (let wave = 1; wave < busiest; wave++) {
    const id = arenaOf(world);
    const zone = world.state.zones[id];
    const combat = zone?.combat;
    if (!zone || !combat) throw new Error("no fight in the Eddy");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        [id]: {
          ...zone,
          combat: { ...combat, creatures: combat.creatures.map((one) => ({ ...one, health: 0 })) },
        },
      },
    };
    world.tick(Math.round(balance.eddy.minWaveSec * TICKS_PER_SEC) + 1);
  }
  return world;
}

function timeEddy(clock: () => number): { times: Float64Array; creatures: number } {
  const world = eddyWorld();
  const id = arenaOf(world);
  const creatures = (world.state.zones[id]?.combat?.creatures ?? []).filter(
    (one) => one.health > 0,
  ).length;
  const times = timeTicks(world, 20 * TICKS_PER_SEC, clock);
  return { times, creatures };
}

/** Runs every v0.5 check of section 14 a few times and keeps each at its fastest. */
export function runV05Checks(clock: () => number): V05Report {
  const torques: number[] = [];
  const trains: Float64Array[] = [];
  const contraptions: Float64Array[] = [];
  const pulls: number[] = [];
  const islands: number[] = [];
  const voyages: number[] = [];
  const eddyRuns: Float64Array[] = [];
  const did = { tiles: 0, moved: 0, creatures: 0, shared: 0 };
  let cartKBs = 0;
  let islandRooms = 0;
  // One pass untimed first: the engine compiles each path the first time it runs.
  timeTorque(() => 0);
  timeTrains(() => 0);
  timeContraption(() => 0);
  timeIslands(() => 0);
  timeVoyage(() => 0);
  timeEddy(() => 0);
  for (let run = 0; run < RUNS; run++) {
    torques.push(timeTorque(clock));
    const train = timeTrains(clock);
    trains.push(train.times);
    cartKBs = train.kbs;
    did.tiles = Math.max(did.tiles, train.tiles);
    const moving = timeContraption(clock);
    contraptions.push(moving.times);
    pulls.push(moving.pullMs);
    did.moved = Math.max(did.moved, moving.moved);
    const built = timeIslands(clock);
    islands.push(built.ms);
    islandRooms = built.rooms;
    voyages.push(timeVoyage(clock));
    const eddy = timeEddy(clock);
    eddyRuns.push(eddy.times);
    did.creatures = Math.max(did.creatures, eddy.creatures);
  }
  did.shared = cartKBs > 0 ? 1 : 0;
  return {
    torqueMs: fastest(torques),
    trains: scene(trains),
    cartKBs,
    contraption: scene(contraptions),
    pullMs: fastest(pulls),
    islandMs: fastest(islands),
    islandRooms,
    voyageMs: fastest(voyages),
    eddy: scene(eddyRuns),
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v05OverBudget(report: V05Report): string[] {
  const problems: string[] = [];
  const over = (what: string, value: number, budget: number, unit = "ms") => {
    if (value > budget) {
      problems.push(`${what}: ${value.toFixed(3)} ${unit}, over ${budget} ${unit}`);
    }
  };
  over("solving a Torque network of 200 pieces", report.torqueMs, V05_BUDGET.torqueMs);
  for (const [name, times] of [
    ["8 trains of 4 carts", report.trains],
    ["a 64-cell contraption moving", report.contraption],
    ["the Eddy's busiest wave, 4 players at depth 3", report.eddy],
  ] as const) {
    over(`${name}, mean tick`, times.meanMs, V05_BUDGET.meanTickMs);
    over(`${name}, worst tick`, times.worstMs, V05_BUDGET.worstTickMs);
  }
  over("starting a 64-cell contraption", report.pullMs, V05_BUDGET.worstTickMs);
  over("what carts cost a client", report.cartKBs, V05_BUDGET.cartKBs, "KB/s");
  over(`building an island of ${report.islandRooms} rooms`, report.islandMs, V05_BUDGET.islandMs);
  over("setting off on a voyage", report.voyageMs, V05_BUDGET.voyageMs);
  const { tiles, moved, creatures } = report.did;
  if (tiles === 0 || moved === 0 || creatures === 0) {
    problems.push(
      "a scene did nothing (no train moved, no contraption, no creature), so it was not really measured",
    );
  }
  return problems;
}
