import { HOME_ZONE, balance, content } from "@azalea/content";
import {
  VILLAGER_MOOD,
  legalMoves,
  newBoard,
  openDungeon,
  playMove,
  villagerMove,
  createRng,
  type DraughtsGame,
  type GameState,
  type ItemStack,
  type TileEntity,
  type Villager,
} from "@azalea/sim";
import { World, festivalDay, house, tickOfDayAt, type House } from "@azalea/sim/testing";

/**
 * The timed checks of the v0.4 spec (14) beside the load run: a villager
 * working a field of 40 crops, a cafe with 8 guests, a festival with 8
 * players and 12 villagers, building a dungeon, and the villager's search in
 * Petal Draughts. A busy scene is timed tick by tick: its mean against the
 * tick budget and its worst against the worst a tick may take, each tick at
 * its fastest over a few runs of the same scene, and the one-off timings at
 * their fastest too. One untimed run goes first, so the engine has
 * compiled what it runs.
 */
export interface V04Report {
  /** Ticks of a field job harvesting, watering and sowing 40 crops. */
  field: SceneTimes;
  /** Ticks of a cafe open with 8 guests walking to their tables and being served. */
  cafe: SceneTimes;
  /** Ticks of the seed hunt with 8 players walking about and 12 villagers on the island. */
  festival: SceneTimes;
  /** Building the Hollow Burrow's island from its map: a surface and 27 rooms. */
  dungeonMs: number;
  dungeonRooms: number;
  /** The slowest answer of the draughts villager over a whole game. */
  draughtsMs: number;
  /** What the scenes did, so a check that did nothing is called out. */
  did: { harvested: number; served: number; pods: number; moves: number };
}

export interface SceneTimes {
  meanMs: number;
  worstMs: number;
}

export const V04_BUDGET = {
  meanTickMs: 2,
  worstTickMs: 10,
  dungeonMs: 5,
  draughtsMs: 5,
} as const;

const RUNS = 3;
const GROUND = 8;
const ON = GROUND + 1;
const PER_HOUR = balance.time.ticksPerHour;
const DAY = balance.time.hoursPerDay * PER_HOUR;

type Box = Parameters<typeof World.of>[0][number];
type Cell = { x: number; y: number; z: number };

const fastest = (values: number[]) => Math.min(...values);

const lawn = (from: number, to: number): Box => ({
  block: "block.grass",
  from: [from, from, GROUND],
  to: [to, to, GROUND],
});

function villager(home: House, x: number, y: number, goal: Villager["goal"] = "home"): Villager {
  return {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x, y, h: 2 * ON },
    goal,
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
}

function setEntity(world: World, cell: Cell, change: (entity: TileEntity) => TileEntity): void {
  const zone = world.state.zones[HOME_ZONE];
  const key = `${cell.x},${cell.y},${cell.z}`;
  const entity = zone?.tileEntities.get(key);
  if (!zone || !entity) throw new Error(`nothing at ${key}`);
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(key, change(entity));
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME_ZONE]: { ...zone, tileEntities } },
  };
}

/** Times each of `ticks` ticks, with what the players do before each. */
export function timeTicks(
  world: World,
  ticks: number,
  clock: () => number,
  before: (tick: number) => void = () => undefined,
): Float64Array {
  const times = new Float64Array(ticks);
  for (let tick = 0; tick < ticks; tick++) {
    const from = clock();
    before(tick);
    world.tick();
    times[tick] = clock() - from;
  }
  return times;
}

/**
 * A scene is the same work every run (one seed, one script), so each tick
 * is taken at its fastest over the runs: a tick that is really slow is slow
 * every time, and a moment when the machine was busy elsewhere is not.
 */
export function scene(runs: readonly Float64Array[]): SceneTimes {
  const first = runs[0];
  if (!first) return { meanMs: 0, worstMs: 0 };
  let total = 0;
  let worst = 0;
  for (let tick = 0; tick < first.length; tick++) {
    let best = Number.POSITIVE_INFINITY;
    for (const run of runs) best = Math.min(best, run[tick] ?? Number.POSITIVE_INFINITY);
    total += best;
    worst = Math.max(worst, best);
  }
  return { meanMs: total / first.length, worstMs: worst };
}

const FIELD = { x: 0, y: 0 } as const;
const FIELD_SIZE = { w: 8, h: 5 } as const;

/** Fern at work on 8 by 5 ripe turnips around her site, a chest of seeds beside it. */
function fieldWorld(): World {
  const home = house({ at: [-12, -12] });
  const chest = { x: FIELD.x - 2, y: FIELD.y, z: ON };
  const world = World.of(
    [
      lawn(-14, 14),
      {
        block: "block.farmland",
        from: [FIELD.x - 4, FIELD.y - 2, GROUND],
        to: [FIELD.x - 4 + FIELD_SIZE.w - 1, FIELD.y - 2 + FIELD_SIZE.h - 1, GROUND],
      },
      ...home.boxes,
    ],
    [...home.entities, { def: "te.wood_chest", at: [chest.x, chest.y - 3, chest.z] }],
    { hour: 9, seed: 5 },
  );
  const fern = "villager.fern";
  world.state = {
    ...world.state,
    blooms: 1,
    flags: { "bloom.1": true },
    villagers: { [fern]: villager(home, FIELD.x + 0.5, FIELD.y - 3.5, "work") },
  };
  const box = { x: chest.x, y: chest.y - 3, z: chest.z };
  setEntity(world, box, (entity) => ({
    ...entity,
    state: {
      ...entity.state,
      container: {
        slots: Array.from({ length: 27 }, (_, i) =>
          i < 4 ? { item: "item.turnip_seeds", count: 64 } : null,
        ),
      },
    },
  }));
  // Forty ripe turnips on the farmland.
  const zone = world.state.zones[HOME_ZONE];
  const turnip = content.species.find((one) => one.id === "species.turnip");
  const stages = turnip?.kind === "crop" ? turnip.stages : 4;
  if (!zone) throw new Error("no home zone");
  const tileEntities = new Map(zone.tileEntities);
  for (let dy = 0; dy < FIELD_SIZE.h; dy++) {
    for (let dx = 0; dx < FIELD_SIZE.w; dx++) {
      const x = FIELD.x - 4 + dx;
      const y = FIELD.y - 2 + dy;
      tileEntities.set(`${x},${y},${ON}`, {
        def: "te.crop_turnip",
        x,
        y,
        z: ON,
        state: { growable: { stage: stages, thirsty: false } },
      });
    }
  }
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME_ZONE]: { ...zone, tileEntities } },
  };
  world.join("ada", FIELD.x + 6.5, FIELD.y + 4.5);
  const refused = world.act("ada", {
    type: "jobAssign",
    villager: fern,
    kind: "field",
    site: { x: FIELD.x, y: FIELD.y, z: GROUND },
    chest: box,
  });
  if (refused) throw new Error(`the field job was refused: ${refused}`);
  return world;
}

const CAFE_Z = ON;
const CAFE_TABLES = 8;

/**
 * A cafe in a long house: bed, pot, fridge, counter and bell along the back,
 * eight tables with a chair each along the front, and eight villagers living
 * on the island who all come as guests.
 */
function cafeWorld(): { world: World; tables: Cell[] } {
  const width = CAFE_TABLES * 2;
  const home = house({ at: [6, 0], width, without: ["stool", "torch"] });
  const at = (x: number, y: number) => [x, y, CAFE_Z] as const;
  const bell = { x: 11, y: 1, z: CAFE_Z };
  const tables: Cell[] = [];
  const pieces: { def: string; at: readonly [number, number, number] }[] = [
    { def: "te.pot", at: at(8, 1) },
    { def: "te.fridge", at: at(9, 1) },
    { def: "te.cafe_counter", at: at(10, 1) },
    { def: "te.cafe_bell", at: at(bell.x, bell.y) },
  ];
  for (let i = 0; i < CAFE_TABLES; i++) {
    const x = 7 + i * 2;
    tables.push({ x, y: 3, z: CAFE_Z });
    pieces.push({ def: "te.cafe_table", at: at(x, 3) }, { def: "te.cafe_chair", at: at(x + 1, 3) });
  }
  const world = World.of([lawn(-6, 30), ...home.boxes], [...home.entities, ...pieces], {
    hour: 12,
    seed: 9,
  });
  const villagers: Record<string, Villager> = {};
  content.villagers.slice(0, CAFE_TABLES).forEach((def, i) => {
    villagers[def.id] = villager(home, 2.5 + i, 7.5);
  });
  world.state = {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    villagers,
  };
  const dish = (name: string): ItemStack => ({
    item: `item.${name}`,
    count: 16,
    inst: { dish: { stars: 2, heal: 20, buffs: [] } },
  });
  setEntity(world, { x: 9, y: 1, z: CAFE_Z }, (entity) => ({
    ...entity,
    state: {
      ...entity.state,
      container: {
        slots: (entity.state.container?.slots ?? []).map((_, i) =>
          i === 0 ? dish("omelette") : i === 1 ? dish("pancakes") : null,
        ),
      },
    },
  }));
  world.join("ada", 12.5, 2.5, [dish("omelette"), dish("pancakes")]);
  world.patch("ada", { licenses: ["license.cafe"] });
  const refused = world.act("ada", { type: "interact", verb: "ring", ...bell });
  if (refused) throw new Error(`the cafe would not open: ${refused}`);
  // All eight come at once: a busier cafe than the arrivals alone make.
  const ids = Object.keys(villagers);
  setEntity(world, bell, (entity) => {
    const cafe = entity.state.cafe;
    if (!cafe) throw new Error("no cafe on the bell");
    return {
      ...entity,
      state: {
        ...entity.state,
        cafe: {
          ...cafe,
          guests: tables.map((table, i) => ({
            villager: ids[i] ?? "villager.fern",
            table,
            seat: { x: table.x + 1, y: table.y, z: table.z },
            dish: i % 2 === 0 ? "item.omelette" : "item.pancakes",
            sinceTick: world.state.tick,
          })),
        },
      },
    };
  });
  return { world, tables };
}

/** Sprout Day's seed hunt about to begin, 8 players on the island and 12 villagers living there. */
function festivalWorld(): { world: World; players: string[] } {
  const homes = [-10, -4, 2].map((x) => house({ at: [x, -14] }));
  const world = World.of(
    [lawn(-16, 16), ...homes.flatMap((home) => home.boxes)],
    homes.flatMap((home) => home.entities),
    { seed: 13 },
  );
  const villagers: Record<string, Villager> = {};
  content.villagers.slice(0, 12).forEach((def, i) => {
    const home = homes[i % homes.length];
    if (home) villagers[def.id] = villager(home, -6.5 + i, 4.5);
  });
  const players = Array.from({ length: 8 }, (_, i) => `p${i}`);
  world.state = {
    ...world.state,
    blooms: 1,
    flags: { "bloom.1": true },
    villagers,
    // The evening before Sprout Day.
    clock: { day: festivalDay("festival.sprout_day") - 1, tickOfDay: DAY - 1 },
  };
  players.forEach((id, i) => world.join(id, -7.5 + i * 2, 8.5));
  // The morning of Sprout Day, then just before the hunt at 12:00.
  world.tick();
  if (!world.state.festival) throw new Error("Sprout Day did not begin");
  world.state = {
    ...world.state,
    clock: { ...world.state.clock, tickOfDay: tickOfDayAt(12) - 1 },
  };
  world.tick();
  return { world, players };
}

const DIRS = [-1, 0, 1] as const;

function timeField(clock: () => number) {
  const world = fieldWorld();
  const times = timeTicks(world, 2 * PER_HOUR, clock);
  return { times, harvested: world.state.counters["harvested"] ?? 0 };
}

function timeCafe(clock: () => number) {
  const { world, tables } = cafeWorld();
  let served = 0;
  const times = timeTicks(world, PER_HOUR, clock, (tick) => {
    // Every five seconds Ada serves the next table she has the dish for.
    if (tick === 0 || tick % 100 !== 0) return;
    const table = tables[(tick / 100 - 1) % tables.length];
    if (!table) return;
    const guest = world
      .entity(11, 1, CAFE_Z)
      ?.state.cafe?.guests.find((one) => one.table.x === table.x);
    if (!guest) return;
    const slot = world.player("ada").inventory.findIndex((stack) => stack?.item === guest.dish);
    if (slot < 0) return;
    world.patch("ada", {
      selected: slot,
      body: { ...world.player("ada").body, x: table.x + 0.5, y: table.y + 1.5 },
    });
    if (!world.act("ada", { type: "interact", verb: "serve", ...table })) served += 1;
  });
  return { times, served };
}

function timeFestival(clock: () => number) {
  const { world, players } = festivalWorld();
  const rng = createRng(17);
  const ways = new Map(players.map((id) => [id, { dx: 0 as -1 | 0 | 1, dy: 0 as -1 | 0 | 1 }]));
  const times = timeTicks(world, balance.festival.seedHuntSec * 20, clock, (tick) => {
    for (const id of players) {
      const way = ways.get(id);
      if (!way) continue;
      if (tick % 30 === 0) {
        way.dx = rng.pick(DIRS);
        way.dy = rng.pick(DIRS);
      }
      // Turned back at the edge of the lawn.
      const { x, y } = world.player(id).body;
      if (x < -14) way.dx = 1;
      if (x > 14) way.dx = -1;
      if (y < -8) way.dy = 1;
      if (y > 14) way.dy = -1;
      world.act(id, { type: "move", input: { dx: way.dx, dy: way.dy, leap: false, dtMs: 50 } });
    }
  });
  // A pod found is the finder's to keep.
  const pods = players.reduce((sum, id) => sum + world.has(id, "item.hunt_pod"), 0);
  return { times, pods };
}

function timeDungeon(clock: () => number): { ms: number; rooms: number } {
  const def = content.dungeons.find((one) => one.id === "dungeon.hollow_burrow");
  if (!def) throw new Error("no Hollow Burrow");
  const home = World.of([lawn(-4, 4)]).state;
  // A copy of the map, so nothing worked out for it before is reused.
  const fresh = { ...def };
  const from = clock();
  const state: GameState = openDungeon(
    home,
    fresh,
    { content, balance },
    { zoneId: HOME_ZONE, x: 0.5, y: 0.5, h: 2 * ON },
  );
  const ms = clock() - from;
  if (!state.zones[def.template]) throw new Error("the dungeon was not built");
  return { ms, rooms: def.floors.reduce((sum, floor) => sum + floor.rooms.length, 0) };
}

/** A whole game of the villager against itself: the slowest answer it gave. */
function timeDraughts(clock: () => number): { worst: number; moves: number } {
  const rules = balance.draughts;
  let game: DraughtsGame | null = {
    board: newBoard(rules),
    seats: [{ villager: "villager.mabel" }, { villager: "villager.fern" }],
    turn: 0,
    quiet: 0,
    result: null,
    last: null,
  };
  const rng = createRng(21);
  let worst = 0;
  let moves = 0;
  while (game && game.result === null && moves < 200) {
    if (legalMoves(game.board, game.turn, rules).length === 0) break;
    const from = clock();
    const move = villagerMove(game, rules, (count) => rng.int(0, count - 1));
    worst = Math.max(worst, clock() - from);
    if (!move) break;
    game = playMove(game, move, rules);
    moves += 1;
  }
  return { worst, moves };
}

export function runV04Checks(clock: () => number): V04Report {
  const fields: Float64Array[] = [];
  const cafes: Float64Array[] = [];
  const festivals: Float64Array[] = [];
  const dungeons: number[] = [];
  const draughts: number[] = [];
  const did = { harvested: 0, served: 0, pods: 0, moves: 0 };
  let dungeonRooms = 0;
  // One pass untimed first: the engine compiles each path the first time it runs.
  timeField(() => 0);
  timeCafe(() => 0);
  timeFestival(() => 0);
  timeDungeon(() => 0);
  timeDraughts(() => 0);
  for (let run = 0; run < RUNS; run++) {
    const field = timeField(clock);
    fields.push(field.times);
    did.harvested = Math.max(did.harvested, field.harvested);
    const cafe = timeCafe(clock);
    cafes.push(cafe.times);
    did.served = Math.max(did.served, cafe.served);
    const festival = timeFestival(clock);
    festivals.push(festival.times);
    did.pods = Math.max(did.pods, festival.pods);
    const dungeon = timeDungeon(clock);
    dungeons.push(dungeon.ms);
    dungeonRooms = dungeon.rooms;
    const game = timeDraughts(clock);
    draughts.push(game.worst);
    did.moves = Math.max(did.moves, game.moves);
  }
  return {
    field: scene(fields),
    cafe: scene(cafes),
    festival: scene(festivals),
    dungeonMs: fastest(dungeons),
    dungeonRooms,
    draughtsMs: fastest(draughts),
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v04OverBudget(report: V04Report): string[] {
  const problems: string[] = [];
  const scenes = [
    ["a field job on 40 crops", report.field],
    ["a cafe with 8 guests", report.cafe],
    ["a festival with 8 players and 12 villagers", report.festival],
  ] as const;
  for (const [name, times] of scenes) {
    if (times.meanMs > V04_BUDGET.meanTickMs) {
      problems.push(
        `${name}: mean tick ${times.meanMs.toFixed(3)} ms, over ${V04_BUDGET.meanTickMs} ms`,
      );
    }
    if (times.worstMs > V04_BUDGET.worstTickMs) {
      problems.push(
        `${name}: worst tick ${times.worstMs.toFixed(3)} ms, over ${V04_BUDGET.worstTickMs} ms`,
      );
    }
  }
  if (report.dungeonMs > V04_BUDGET.dungeonMs) {
    problems.push(
      `building a dungeon of ${report.dungeonRooms} rooms took ${report.dungeonMs.toFixed(2)} ms, over ${V04_BUDGET.dungeonMs} ms`,
    );
  }
  if (report.draughtsMs > V04_BUDGET.draughtsMs) {
    problems.push(
      `the draughts villager took ${report.draughtsMs.toFixed(2)} ms to answer, over ${V04_BUDGET.draughtsMs} ms`,
    );
  }
  const { harvested, served, pods, moves } = report.did;
  if (harvested === 0 || served === 0 || pods === 0 || moves === 0) {
    problems.push(
      "a scene did nothing (no harvest, serving, pod or move), so it was not really measured",
    );
  }
  return problems;
}
