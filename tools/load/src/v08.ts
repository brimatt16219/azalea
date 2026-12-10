import { DISTRICT_KINDS, GROUND_Z, balance, content } from "@azalea/content";
import {
  Draft,
  VILLAGER_MOOD,
  beeStack,
  districtsOf,
  type ItemStack,
  type TileEntity,
  type Villager,
} from "@azalea/sim";
import { World, house, stacks } from "@azalea/sim/testing";
import { scene, timeTicks, type SceneTimes } from "./v04";

/**
 * The timed checks of the v0.8 spec (14): 40 apiaries with working queens
 * and 100 crop sticks, bug spawning with 8 players, `districtsOf` over a home
 * with 400 qualifying pieces, and 10 workshops at work. Taken as in v0.4 to
 * v0.7: one untimed pass, then each at its fastest over a few runs (D-145).
 */
export interface V08Report {
  /** Ticks of 40 working apiaries and 100 crop sticks between ripe parents. */
  hives: SceneTimes;
  /** A banked hour of the same world. */
  hivesBankedMs: number;
  /** Ticks of a lawn with 8 players walking while bugs come out near them. */
  bugs: SceneTimes;
  /** `districtsOf` worked out afresh over a farm district of 400 qualifying pieces. */
  districtsMs: number;
  /** Ticks of 10 workshops at work, each its own villager. */
  workshops: SceneTimes;
  /** What the scenes did, so a check that did nothing is called out. */
  did: {
    queens: number;
    cycles: number;
    mostBugs: number;
    bugsSeen: number;
    points: number;
    made: number;
  };
}

export const V08_BUDGET = {
  /** What 40 apiaries and 100 crop sticks may add to a tick. */
  hivesMeanMs: 1,
  bankedHourMs: 200,
  meanTickMs: 2,
  worstTickMs: 10,
  districtsMs: 1,
  bugsPerPlayer: 12,
} as const;

const RUNS = 3;
const SEC = 20;
const Z = GROUND_Z + 1;
const fastest = (values: number[]) => Math.min(...values);

type Box = Parameters<typeof World.of>[0][number];
type Piece = { def: string; at: readonly [number, number, number] };
type Cell = { x: number; y: number; z: number };
const ground = (block: string, x0: number, y0: number, x1: number, y1: number): Box => ({
  block,
  from: [x0, y0, GROUND_Z],
  to: [x1, y1, GROUND_Z],
});

/** After the first bud, at 7:00 on a clear day. */
function budWorld(boxes: Box[], pieces: Piece[], hour = 7): World {
  const world = World.of(boxes, pieces, { hour });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true, "bud.1": true },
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

const beeStackOf = (role: "princess" | "drone"): ItemStack => {
  const stack = beeStack("bee.meadow", role);
  if (!stack) throw new Error("no meadow bee");
  return stack;
};

// 40 apiaries and 100 crop sticks (14)

const APIARIES = 40;
const STICKS = 100;
/** Apiaries in 4 rows of 10 on the west, crop sticks in 10 rows of 10 on farmland to the east. */
const hiveCell = (i: number): Cell => ({
  x: -20 + 2 * (i % 10),
  y: -20 + 4 * Math.floor(i / 10),
  z: Z,
});
const stickCell = (i: number): Cell => ({ x: 2 + (i % 10), y: -19 + 2 * Math.floor(i / 10), z: Z });

/**
 * Forty apiaries, each with a daisy behind it, a princess set in and a drone
 * moved in by hand, so each becomes a queen at work. To the east a hundred
 * crop sticks on farmland, each between two ripe turnips.
 */
export function hivesWorld(): World {
  const pieces: Piece[] = [];
  for (let i = 0; i < APIARIES; i++) {
    const { x, y } = hiveCell(i);
    pieces.push({ def: "te.apiary", at: [x, y, Z] });
    pieces.push({ def: "te.flower_daisy", at: [x, y - 1, Z] });
  }
  for (let row = 0; row <= 10; row++) {
    for (let col = 0; col < 10; col++)
      pieces.push({ def: "te.crop_turnip", at: [2 + col, -20 + 2 * row, Z] });
  }
  const world = budWorld(
    [ground("block.grass", -22, -22, 0, 0), ground("block.farmland", 1, -21, 12, 1)],
    pieces,
  );
  const turnip = content.species.find((one) => one.id === "species.turnip");
  const stages = turnip?.kind === "crop" ? turnip.stages : 4;
  const princess = beeStackOf("princess");
  patchEntities(world, (entity) => {
    if (entity.def === "te.apiary") {
      const size = entity.state.container?.slots.length ?? 12;
      const slots: (ItemStack | null)[] = Array<ItemStack | null>(size).fill(null);
      slots[0] = princess;
      return { ...entity, state: { ...entity.state, container: { slots } } };
    }
    if (entity.def === "te.crop_turnip") {
      return { ...entity, state: { ...entity.state, growable: { stage: stages, thirsty: false } } };
    }
    return entity;
  });
  world.step({ type: "refresh" });
  const drone = beeStackOf("drone");
  world.join("a", -19.5, -18.5, [
    { ...drone, count: APIARIES },
    ...stacks("item.crop_sticks", STICKS),
  ]);
  const near = (x: number, y: number) =>
    world.patch("a", { body: { ...world.player("a").body, x, y } });
  for (let i = 0; i < APIARIES; i++) {
    const cell = hiveCell(i);
    near(cell.x + 0.5, cell.y + 1.5);
    world.act("a", { type: "interact", verb: "open", ...cell });
    const from = world.player("a").inventory.findIndex((stack) => stack?.item === "item.drone");
    const refused = world.act("a", {
      type: "moveItem",
      from: { c: "inv", slot: from },
      to: { c: "container", slot: 1 },
      count: 1,
    });
    if (refused) throw new Error(`no queen at apiary ${i}: ${refused}`);
  }
  for (let i = 0; i < STICKS; i++) {
    const cell = stickCell(i);
    near(cell.x + 0.5, cell.y + 0.2);
    const slot = world
      .player("a")
      .inventory.findIndex((stack) => stack?.item === "item.crop_sticks");
    const refused = world.act("a", { type: "place", slot, ...cell });
    if (refused) throw new Error(`no crop sticks at ${i}: ${refused}`);
  }
  // Away from it all.
  near(-10.5, -2.5);
  return world;
}

const queens = (world: World) =>
  [...world.zone.tileEntities.values()].filter(
    (entity) =>
      entity.def === "te.apiary" && entity.state.container?.slots[0]?.item === "item.queen",
  ).length;

function timeHives(clock: () => number): {
  times: Float64Array;
  bankedMs: number;
  queens: number;
  cycles: number;
} {
  const world = hivesWorld();
  const before = world.state.counters["bee_cycles"] ?? 0;
  const times = timeTicks(world, 2 * balance.bees.cycleSec * SEC, clock);
  const cycles = (world.state.counters["bee_cycles"] ?? 0) - before;
  const count = queens(world);
  const banked = hivesWorld();
  const from = clock();
  banked.catchUp(72_000);
  return { times, bankedMs: clock() - from, queens: count, cycles };
}

// Bugs with 8 players (14)

const PLAYERS = 8;
const LAWN = { from: -22, to: 25 } as const;

/** A wide lawn with flowers and trees, and 8 players walking it in a ring. */
function bugsWorld(): World {
  const pieces: Piece[] = [];
  for (let x = LAWN.from + 2; x < LAWN.to; x += 4) {
    for (let y = LAWN.from + 2; y < LAWN.to; y += 4)
      pieces.push({ def: "te.flower_daisy", at: [x, y, Z] });
  }
  const world = budWorld(
    [ground("block.grass", LAWN.from, LAWN.from, LAWN.to, LAWN.to)],
    pieces,
    9,
  );
  for (let i = 0; i < PLAYERS; i++) world.join(`p${i}`, 1.5 + 2 * i, 1.5);
  return world;
}

function timeBugs(clock: () => number): { times: Float64Array; most: number; seen: number } {
  const world = bugsWorld();
  let most = 0;
  let seen = 0;
  const radius = balance.bugs.radius;
  const look = () => {
    const bugs = world.zone.bugs ?? [];
    seen = Math.max(seen, bugs.length);
    for (let i = 0; i < PLAYERS; i++) {
      const { x, y } = world.player(`p${i}`).body;
      const near = bugs.filter((bug) => Math.hypot(bug.x - x, bug.y - y) <= radius).length;
      most = Math.max(most, near);
    }
  };
  const walk = (tick: number) => {
    // Once a second, before the walk, count the bugs near each player.
    if (tick % SEC === 0) look();
    for (let i = 0; i < PLAYERS; i++) {
      const body = world.player(`p${i}`).body;
      const angle = (tick / (SEC * 20)) * Math.PI * 2 + i;
      world.patch(`p${i}`, {
        body: { ...body, x: 1.5 + 18 * Math.cos(angle), y: 1.5 + 18 * Math.sin(angle) },
      });
    }
  };
  const times = timeTicks(world, 60 * SEC, clock, walk);
  look();
  return { times, most, seen };
}

// districtsOf over 400 pieces (14)

const DISTRICT_RADIUS = balance.districts.radius;

/** A farm banner in the middle of a round of farmland, 400 cells or more inside its radius. */
function districtWorld(): World {
  const r = DISTRICT_RADIUS;
  const world = budWorld(
    [ground("block.farmland", -r, -r, r, r)],
    [{ def: "te.district_banner", at: [0, 0, Z] }],
    9,
  );
  world.join("a", 1.5, 1.5);
  const refused = world.act("a", { type: "banner", x: 0, y: 0, z: Z, kind: "farm" });
  if (refused) throw new Error(`no banner: ${refused}`);
  return world;
}

function timeDistricts(clock: () => number): { ms: number; points: number } {
  const world = districtWorld();
  let ms = Infinity;
  let points = 0;
  for (let run = 0; run < 40; run++) {
    // A fresh draft has nothing kept, as after a change.
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const home = draft.zone("home");
    if (!home) throw new Error("no home");
    const from = clock();
    const list = districtsOf(draft, home);
    ms = Math.min(ms, clock() - from);
    points = list[0]?.points ?? 0;
  }
  return { ms, points };
}

// 10 workshops at work (14)

const WORKSHOPS = 10;
const WORKERS = content.villagers.slice(0, WORKSHOPS).map((one) => one.id);

/** Ten canneries side by side, each a closed room with two jars, a board, a sign and a chest of turnips, each with its own villager at level 3. */
function workshopsWorld(): World {
  const boxes: Box[] = [ground("block.grass", -22, -22, 25, 25)];
  const pieces: Piece[] = [];
  const signs: Cell[] = [];
  const chests: Cell[] = [];
  const homes: Cell[] = [];
  for (let i = 0; i < WORKSHOPS; i++) {
    // Two rows of five shops on the north, their homes two rows on the south.
    const ox = -21 + 9 * (i % 5);
    const oy = -20 + 8 * Math.floor(i / 5);
    const shop = house({ at: [ox, oy], width: 6, without: ["torch"] });
    const home = house({ at: [ox, -2 + 8 * Math.floor(i / 5)] });
    boxes.push(...shop.boxes, ...home.boxes);
    pieces.push(...shop.entities, ...home.entities);
    const sign = { x: ox + 3, y: oy + 1, z: Z };
    const chest = { x: ox + 1, y: oy + 3, z: Z };
    pieces.push(
      { def: "te.workshop_sign", at: [sign.x, sign.y, Z] },
      { def: "te.preserves_jar", at: [ox + 4, oy + 1, Z] },
      { def: "te.preserves_jar", at: [ox + 5, oy + 1, Z] },
      { def: "te.cutting_board", at: [ox + 6, oy + 1, Z] },
      { def: "te.wood_chest", at: [chest.x, chest.y, Z] },
    );
    signs.push(sign);
    chests.push(chest);
    homes.push({ x: home.bed[0], y: home.bed[1], z: home.bed[2] });
  }
  const world = budWorld(boxes, pieces, 9);
  const villagers: Record<string, Villager> = {};
  WORKERS.forEach((id, i) => {
    const home = homes[i];
    const sign = signs[i];
    if (!home || !sign) return;
    villagers[id] = {
      arrivedOnDay: 1,
      home,
      pos: { x: sign.x + 0.5, y: sign.y + 1.5, h: 18 },
      goal: "work",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
      work: { steps: balance.jobs.levels[1] ?? 200 },
    };
  });
  world.state = { ...world.state, villagers };
  const chestCells = new Set(chests.map((cell) => `${cell.x},${cell.y},${cell.z}`));
  patchEntities(world, (entity) =>
    chestCells.has(`${entity.x},${entity.y},${entity.z}`)
      ? {
          ...entity,
          state: {
            ...entity.state,
            container: {
              slots: [
                ...stacks("item.turnip", 9 * 64),
                ...Array<null>(Math.max(0, 27 - 9)).fill(null),
              ].slice(0, 27),
            },
          },
        }
      : entity,
  );
  world.join("ada", 1.5, 14.5);
  WORKERS.forEach((villager, i) => {
    const site = signs[i];
    const chest = chests[i];
    if (!site || !chest) return;
    world.patch("ada", { body: { ...world.player("ada").body, x: site.x + 0.5, y: site.y + 1.5 } });
    const signed = world.act("ada", { type: "workshopSign", ...site, kind: "cannery" });
    if (signed) throw new Error(`no sign for ${villager}: ${signed}`);
    const refused = world.act("ada", {
      type: "jobAssign",
      villager,
      kind: "workshop",
      site,
      chest,
    });
    if (refused) throw new Error(`${villager} took no workshop: ${refused}`);
  });
  return world;
}

function timeWorkshops(clock: () => number): { times: Float64Array; made: number } {
  const world = workshopsWorld();
  const before = world.state.counters["workshop_made"] ?? 0;
  const times = timeTicks(world, 60 * SEC, clock);
  return { times, made: (world.state.counters["workshop_made"] ?? 0) - before };
}

/** Runs every scene once untimed, then each at its fastest over a few runs. */
export function runV08Checks(clock: () => number): V08Report {
  const hives: Float64Array[] = [];
  const banked: number[] = [];
  const bugs: Float64Array[] = [];
  const districts: number[] = [];
  const workshops: Float64Array[] = [];
  const did = { queens: 0, cycles: 0, mostBugs: 0, bugsSeen: 0, points: 0, made: 0 };
  timeDistricts(() => 0);
  for (let run = 0; run < RUNS; run++) {
    const hive = timeHives(clock);
    hives.push(hive.times);
    banked.push(hive.bankedMs);
    did.queens = Math.max(did.queens, hive.queens);
    did.cycles = Math.max(did.cycles, hive.cycles);
    const bug = timeBugs(clock);
    bugs.push(bug.times);
    did.mostBugs = Math.max(did.mostBugs, bug.most);
    did.bugsSeen = Math.max(did.bugsSeen, bug.seen);
    const district = timeDistricts(clock);
    districts.push(district.ms);
    did.points = Math.max(did.points, district.points);
    const shop = timeWorkshops(clock);
    workshops.push(shop.times);
    did.made = Math.max(did.made, shop.made);
  }
  return {
    hives: scene(hives),
    hivesBankedMs: fastest(banked),
    bugs: scene(bugs),
    districtsMs: fastest(districts),
    workshops: scene(workshops),
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v08OverBudget(report: V08Report): string[] {
  const problems: string[] = [];
  const over = (what: string, value: number, budget: number) => {
    if (value > budget) problems.push(`${what}: ${value.toFixed(3)} ms, over ${budget} ms`);
  };
  over(
    `${APIARIES} apiaries and ${STICKS} crop sticks, mean tick`,
    report.hives.meanMs,
    V08_BUDGET.hivesMeanMs,
  );
  over(
    `${APIARIES} apiaries and ${STICKS} crop sticks, worst tick`,
    report.hives.worstMs,
    V08_BUDGET.worstTickMs,
  );
  over(
    `a banked hour of ${APIARIES} apiaries and ${STICKS} crop sticks`,
    report.hivesBankedMs,
    V08_BUDGET.bankedHourMs,
  );
  over(`bugs with ${PLAYERS} players, mean tick`, report.bugs.meanMs, V08_BUDGET.meanTickMs);
  over(`bugs with ${PLAYERS} players, worst tick`, report.bugs.worstMs, V08_BUDGET.worstTickMs);
  over(`districtsOf over ${report.did.points} points`, report.districtsMs, V08_BUDGET.districtsMs);
  over(`${WORKSHOPS} workshops, mean tick`, report.workshops.meanMs, V08_BUDGET.meanTickMs);
  over(`${WORKSHOPS} workshops, worst tick`, report.workshops.worstMs, V08_BUDGET.worstTickMs);
  if (report.did.mostBugs > V08_BUDGET.bugsPerPlayer) {
    problems.push(`${report.did.mostBugs} bugs near one player, over ${V08_BUDGET.bugsPerPlayer}`);
  }
  const { queens: q, cycles, bugsSeen, points, made } = report.did;
  if (q < APIARIES || cycles <= 0 || bugsSeen <= 0 || points < 400 || made <= 0) {
    problems.push(
      "a scene did nothing (no queens, no cycle, no bug, too few district points or nothing made), so it was not really measured",
    );
  }
  return problems;
}

export const V08_SCENES = { APIARIES, STICKS, PLAYERS, WORKSHOPS, kinds: DISTRICT_KINDS } as const;
