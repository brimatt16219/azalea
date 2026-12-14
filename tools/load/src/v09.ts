import {
  CONSTELLATIONS,
  GROUND_Z,
  balance,
  checkTrace,
  content,
  skyTonight,
  type Spell,
} from "@azalea/content";
import type { ItemStack, TileEntity } from "@azalea/sim";
import { World, stacks } from "@azalea/sim/testing";
import { scene, timeTicks, type SceneTimes } from "./v04";
import { eddyWorld, arenaOf } from "./v05";

/**
 * The timed checks of the v0.9 spec (14): 24 golems working with paths, a
 * Starlight network of 40 collectors and 20 lenses, `checkTrace` and
 * `skyTonight`, and 8 players fighting with foci. Building Starwatch's zone is
 * the v0.5 check of every island zone. Taken as in v0.4 to v0.8: one untimed
 * pass, then each at its fastest over a few runs (D-145).
 */
export interface V09Report {
  /** Ticks of 24 golems tending six fields. */
  golems: SceneTimes;
  /** A banked hour of the same world. */
  golemsBankedMs: number;
  /** What a night hour's tick costs over a plain tick, when 40 collectors send their Starlight. */
  starlightMs: number;
  /** One `checkTrace` and one `skyTonight`, each at its fastest. */
  traceMs: number;
  skyMs: number;
  /** Ticks of the Eddy's busiest wave with 8 players fighting with foci. */
  foci: SceneTimes;
  did: { golems: number; jobs: number; starlight: number; casts: number };
}

export const V09_BUDGET = {
  /** What 24 golems may add to a tick. */
  golemsMeanMs: 1,
  bankedHourMs: 200,
  starlightMs: 1,
  pureMs: 0.1,
  meanTickMs: 2,
  worstTickMs: 10,
} as const;

const RUNS = 3;
const SEC = 20;
const Z = GROUND_Z + 1;
const fastest = (values: number[]) => Math.min(...values);
type Cell = { x: number; y: number; z: number };
type Piece = { def: string; at: readonly [number, number, number] };

/** After the third bud is not in v0.9, so the second, with every flag the scenes ask for. */
function canopyWorld(boxes: Parameters<typeof World.of>[0], pieces: Piece[], hour: number): World {
  const world = World.of(boxes, pieces, { hour });
  world.state = {
    ...world.state,
    blooms: 3,
    buds: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true, "bud.1": true, "bud.2": true },
  };
  return world;
}

function setEntity(world: World, cell: Cell, change: (entity: TileEntity) => TileEntity): void {
  const key = `${cell.x},${cell.y},${cell.z}`;
  const entity = world.zone.tileEntities.get(key);
  if (!entity) throw new Error(`nothing at ${key}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(key, change(entity));
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, home: { ...world.zone, tileEntities } },
  };
}

// 24 golems working with paths (14)

const GOLEMS = 24;
const FIELDS = 6;
const TURNIP = content.species.find((one) => one.id === "species.turnip");
const STAGES = TURNIP?.kind === "crop" ? TURNIP.stages : 4;

/**
 * Six fields of 5 by 5 ripe turnips, each with four benches beside it, a
 * flag in its corner, a chest to put the harvest in, a chest of seeds and a
 * pool. Of each four, two harvest and two plant, so the crew keeps working.
 */
export function golemsWorld(): World {
  const pieces: Piece[] = [];
  const fields: { flag: Cell; put: Cell; take: Cell; benches: Cell[] }[] = [];
  for (let f = 0; f < FIELDS; f++) {
    const ox = -24 + 16 * (f % 3);
    const oy = -20 + 16 * Math.floor(f / 3);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) pieces.push({ def: "te.crop_turnip", at: [ox + x, oy + y, Z] });
    const flag = { x: ox, y: oy - 1, z: Z };
    const put = { x: ox + 6, y: oy, z: Z };
    const take = { x: ox + 6, y: oy + 2, z: Z };
    const benches = [0, 1, 2, 3].map((i) => ({ x: ox + i, y: oy + 7, z: Z }));
    pieces.push(
      { def: "te.field_flag", at: [flag.x, flag.y, Z] },
      { def: "te.wood_chest", at: [put.x, put.y, Z] },
      { def: "te.wood_chest", at: [take.x, take.y, Z] },
      { def: "te.stone_pool", at: [ox + 5, oy + 6, Z] },
      ...benches.map((bench) => ({ def: "te.golem_bench", at: [bench.x, bench.y, Z] as const })),
    );
    fields.push({ flag, put, take, benches });
  }
  const world = canopyWorld(
    [
      { block: "block.grass", from: [-28, -24, GROUND_Z], to: [28, 20, GROUND_Z] },
      ...Array.from({ length: FIELDS }, (_, f) => {
        const ox = -24 + 16 * (f % 3);
        const oy = -20 + 16 * Math.floor(f / 3);
        return {
          block: "block.farmland",
          from: [ox, oy, GROUND_Z] as [number, number, number],
          to: [ox + 4, oy + 4, GROUND_Z] as [number, number, number],
        };
      }),
    ],
    pieces,
    8,
  );
  for (const entity of world.zone.tileEntities.values()) {
    if (entity.def === "te.crop_turnip") {
      setEntity(world, entity, (one) => ({
        ...one,
        state: { ...one.state, growable: { stage: STAGES, thirsty: false } },
      }));
    } else if (entity.def === "te.stone_pool") {
      setEntity(world, entity, (one) => ({
        ...one,
        state: { ...one.state, store: { stored: 50_000, rate: 0 } },
      }));
    }
  }
  for (const field of fields) {
    setEntity(world, field.take, (one) => ({
      ...one,
      state: { ...one.state, container: { slots: [...stacks("item.turnip_seeds", 128)] } },
    }));
  }
  world.join("a", 0.5, 18.5);
  fields.forEach((field) =>
    field.benches.forEach((bench, i) => {
      const job = i < 2 ? "harvest" : "plant";
      const inventory = world.player("a").inventory.slice();
      inventory[0] = { item: "item.golem_body_clay", count: 1 };
      inventory[1] = { item: `item.golem_core_${job}_nectar`, count: 1 };
      world.patch("a", {
        inventory,
        body: { ...world.player("a").body, x: bench.x + 0.5, y: bench.y + 1.5 },
      });
      const built = world.act("a", { type: "golemBuild", ...bench, body: 0, core: 1 });
      if (built) throw new Error(`no golem at a bench: ${built}`);
      const golem = world.state.golems?.at(-1);
      if (!golem) throw new Error("no golem");
      const set = world.act("a", {
        type: "golemSet",
        golem: golem.id,
        flags: [field.flag],
        take: [field.take],
        put: [field.put],
      });
      if (set) throw new Error(`golem not set: ${set}`);
    }),
  );
  world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 18.5 } });
  return world;
}

function timeGolems(clock: () => number): {
  times: Float64Array;
  bankedMs: number;
  golems: number;
  jobs: number;
} {
  const world = golemsWorld();
  const before = world.state.counters["golem_jobs"] ?? 0;
  const times = timeTicks(world, 60 * SEC, clock);
  const jobs = (world.state.counters["golem_jobs"] ?? 0) - before;
  const banked = golemsWorld();
  const from = clock();
  banked.catchUp(balance.time.ticksPerHour);
  return { times, bankedMs: clock() - from, golems: world.state.golems?.length ?? 0, jobs };
}

// A Starlight network of 40 collectors and 20 lenses (14)

const COLLECTORS = 40;
const LENSES = 20;
const crystal = (): ItemStack => ({
  item: "item.rock_crystal",
  count: 1,
  inst: { crystal: { size: 5, purity: 5, collectivity: 5 } },
});

/**
 * Two lines of ten lenses, each ending at a starlight altar, and forty
 * collectors four tiles apart, two to each lens, every one with a crystal.
 */
export function starlightWorld(): World {
  const pieces: Piece[] = [];
  const lenses: Cell[] = [];
  const collectors: { at: Cell; lens: Cell }[] = [];
  const altars: Cell[] = [];
  for (let line = 0; line < 2; line++) {
    const y = -12 + 24 * line;
    const altar = { x: 22, y, z: Z };
    altars.push(altar);
    pieces.push({ def: "te.starlight_altar", at: [altar.x, altar.y, Z] });
    for (let i = 0; i < LENSES / 2; i++) {
      const lens = { x: -18 + 4 * i, y, z: Z };
      lenses.push(lens);
      pieces.push({ def: "te.star_lens", at: [lens.x, lens.y, Z] });
      for (const dy of [-4, 4]) {
        const at = { x: lens.x, y: y + dy, z: Z };
        collectors.push({ at, lens });
        pieces.push({ def: "te.collector_crystal", at: [at.x, at.y, Z] });
      }
    }
  }
  const world = canopyWorld(
    [{ block: "block.grass", from: [-24, -24, GROUND_Z], to: [26, 24, GROUND_Z] }],
    pieces,
    20,
  );
  const holding = (one: TileEntity, bound?: Cell): TileEntity => ({
    ...one,
    state: { ...one.state, container: { slots: [crystal()] }, ...(bound ? { bound } : {}) },
  });
  lenses.forEach((lens, i) => {
    const last = i % (LENSES / 2) === LENSES / 2 - 1;
    const next = last ? altars[Math.floor(i / (LENSES / 2))] : lenses[i + 1];
    setEntity(world, lens, (one) => holding(one, next));
  });
  for (const one of collectors) setEntity(world, one.at, (entity) => holding(entity, one.lens));
  world.step({ type: "refresh" });
  return world;
}

const stored = (world: World) =>
  [...world.zone.tileEntities.values()]
    .filter((one) => one.def === "te.starlight_altar")
    .reduce((sum, one) => sum + (one.state.starlight?.stored ?? 0), 0);

function timeStarlight(clock: () => number): { ms: number; starlight: number } {
  const world = starlightWorld();
  // Every collector's hour falls on one tick: time the ticks round it, and
  // count the hour's tick less the plain ticks beside it, which every world pays.
  world.tick(balance.time.ticksPerHour - 3);
  const times = [...timeTicks(world, 6, clock)];
  const plain = Math.min(...times);
  return { ms: Math.max(...times) - plain, starlight: stored(world) };
}

// checkTrace and skyTonight (14)

function timePure(clock: () => number): { traceMs: number; skyMs: number } {
  const shape = CONSTELLATIONS.reduce((a, b) => (b.lines.length > a.lines.length ? b : a));
  const pairs = shape.lines.map(([a, b]) => [a, b] as [number, number]);
  let traceMs = Infinity;
  let skyMs = Infinity;
  for (let run = 0; run < 200; run++) {
    let from = clock();
    checkTrace(shape.id, pairs);
    traceMs = Math.min(traceMs, clock() - from);
    from = clock();
    skyTonight(run + 1);
    skyMs = Math.min(skyMs, clock() - from);
  }
  return { traceMs, skyMs };
}

// 8 players fighting with foci (14)

const FOCI_PLAYERS = ["ada", "bea", "cal", "dot", "eli", "fay", "gus", "hal"];
const BOLT: Spell = {
  name: "Bolt",
  color: 0,
  form: "glyph.projectile",
  effects: [{ glyph: "glyph.harm", augments: [] }],
};

function timeFoci(clock: () => number): { times: Float64Array; casts: number } {
  const world = eddyWorld(FOCI_PLAYERS, {
    item: "item.focus_apprentice",
    count: 1,
    inst: { spell: BOLT },
  });
  for (const one of FOCI_PLAYERS) {
    world.patch(one, { spells: { aether: 100_000, max: 100_000, glyphs: [], kept: [] } });
  }
  arenaOf(world);
  const before = world.state.counters["spells_cast"] ?? 0;
  const times = timeTicks(world, 20 * SEC, clock);
  return { times, casts: (world.state.counters["spells_cast"] ?? 0) - before };
}

/** Runs every scene once untimed, then each at its fastest over a few runs. */
export function runV09Checks(clock: () => number): V09Report {
  const golems: Float64Array[] = [];
  const banked: number[] = [];
  const starlight: number[] = [];
  const foci: Float64Array[] = [];
  const did = { golems: 0, jobs: 0, starlight: 0, casts: 0 };
  timePure(() => 0);
  let pure = { traceMs: Infinity, skyMs: Infinity };
  for (let run = 0; run < RUNS; run++) {
    const crew = timeGolems(clock);
    golems.push(crew.times);
    banked.push(crew.bankedMs);
    did.golems = Math.max(did.golems, crew.golems);
    did.jobs = Math.max(did.jobs, crew.jobs);
    const light = timeStarlight(clock);
    starlight.push(light.ms);
    did.starlight = Math.max(did.starlight, light.starlight);
    const once = timePure(clock);
    pure = {
      traceMs: Math.min(pure.traceMs, once.traceMs),
      skyMs: Math.min(pure.skyMs, once.skyMs),
    };
    const fight = timeFoci(clock);
    foci.push(fight.times);
    did.casts = Math.max(did.casts, fight.casts);
  }
  return {
    golems: scene(golems),
    golemsBankedMs: fastest(banked),
    starlightMs: fastest(starlight),
    traceMs: pure.traceMs,
    skyMs: pure.skyMs,
    foci: scene(foci),
    did,
  };
}

/** What is over the budget of section 14, or an empty list. */
export function v09OverBudget(report: V09Report): string[] {
  const problems: string[] = [];
  const over = (what: string, value: number, budget: number) => {
    if (value > budget) problems.push(`${what}: ${value.toFixed(3)} ms, over ${budget} ms`);
  };
  over(`${GOLEMS} golems, mean tick`, report.golems.meanMs, V09_BUDGET.golemsMeanMs);
  over(`${GOLEMS} golems, worst tick`, report.golems.worstMs, V09_BUDGET.worstTickMs);
  over(`a banked hour of ${GOLEMS} golems`, report.golemsBankedMs, V09_BUDGET.bankedHourMs);
  over(`${COLLECTORS} collectors and ${LENSES} lenses`, report.starlightMs, V09_BUDGET.starlightMs);
  over("checkTrace", report.traceMs, V09_BUDGET.pureMs);
  over("skyTonight", report.skyMs, V09_BUDGET.pureMs);
  over(
    `${FOCI_PLAYERS.length} players with foci, mean tick`,
    report.foci.meanMs,
    V09_BUDGET.meanTickMs,
  );
  over(
    `${FOCI_PLAYERS.length} players with foci, worst tick`,
    report.foci.worstMs,
    V09_BUDGET.worstTickMs,
  );
  const { golems, jobs, starlight, casts } = report.did;
  if (golems < GOLEMS || jobs <= 0 || starlight <= 0 || casts <= 0) {
    problems.push(
      "a scene did nothing (too few golems, no golem job, no Starlight stored or no spell cast), so it was not really measured",
    );
  }
  return problems;
}

export const V09_SCENES = {
  GOLEMS,
  COLLECTORS,
  LENSES,
  FOCI: FOCI_PLAYERS.length,
} as const;
