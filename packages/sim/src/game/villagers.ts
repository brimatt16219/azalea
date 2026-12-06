import { HOME_ZONE, type RecipeDef, type VillagerDef } from "@azalea/content";
import { walkInto } from "../movement";
import type { ZoneView } from "../world/zone";
import { objectivesHold } from "./almanac";
import { bedAt } from "./days";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { plotCap, plotsRaised } from "./plots";
import { findRoom } from "./rooms";
import { reaches } from "./skills";
import type { Cell, GameReject, PathStep, Player, Villager, VillagerGoal } from "./state";

/**
 * Villagers (docs/23-milestone-v0.2-spec.md, 6.11 and 6.12): who moves in
 * each morning, their day between home and the plaza, the way they walk,
 * talking and trading, and the Blooming at the Azalea.
 */

type Outcome = GameReject | undefined;

/** Every station of a villager starts with this. */
export const VILLAGER_STATION = "station.villager.";
/** The event key of the ritual. There is only ever one. */
const RITUAL = "ritual";
/** Villagers take a step every this many ticks. */
export const VILLAGER_STEP_TICKS = 4;

const SIDES = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
] as const;

/** The cell a villager stands in. */
export function villagerCell(villager: Pick<Villager, "pos">): Cell {
  return {
    x: Math.floor(villager.pos.x),
    y: Math.floor(villager.pos.y),
    z: Math.floor(villager.pos.h / 2),
  };
}

/** The hour on the clock, 6 to 25 (1:00 is 25). */
function hourOf(draft: Draft): number {
  const { time } = draft.balance;
  return time.dayStartHour + Math.floor(draft.clock.tickOfDay / time.ticksPerHour);
}

/** Villagers the world has room for at this many Blooms. */
function villagerCap(draft: Draft): number {
  const { cap } = draft.balance.villagers;
  return cap[Math.min(draft.blooms, cap.length - 1)] ?? 0;
}

/** How many villagers live here. */
export function villagersHere(draft: Draft): number {
  return Object.keys(draft.villagers).length;
}

function home(draft: Draft): ZoneDraft | undefined {
  return draft.zone(HOME_ZONE);
}

// Homes

/** Every bed of the home zone, in reading order: by row, then column, then layer. */
function bedsOf(zone: ZoneDraft): Cell[] {
  const beds: Cell[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (componentOf(zone.entityDef(entity), "bed")) beds.push(entity);
  }
  return beds
    .map(({ x, y, z }) => ({ x, y, z }))
    .sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
}

const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** True when a villager lives by the bed, or a player here sleeps in it. */
function bedOwned(draft: Draft, bed: Cell): boolean {
  if (Object.values(draft.villagers).some((v) => v.home && sameCell(v.home, bed))) return true;
  return [...draft.players.values()].some((player) => player.bed && sameCell(player.bed, bed));
}

/** Beds nobody has whose room is a home, in reading order. */
function freeHomeBeds(draft: Draft, zone: ZoneDraft): Cell[] {
  return bedsOf(zone).filter((bed) => !bedOwned(draft, bed) && findRoom(draft, zone, bed).valid);
}

/** Homes waiting for someone (the `freeHomes` objective). */
export function freeHomes(draft: Draft): number {
  const zone = home(draft);
  return zone ? freeHomeBeds(draft, zone).length : 0;
}

/**
 * The morning (6.11): a villager whose bed is gone takes another home, and
 * then each villager who has not come yet, whose arrival holds and who fits
 * under the cap, takes the first free home. They appear at the Azalea.
 */
export function villagersMorning(draft: Draft): void {
  const zone = home(draft);
  if (!zone) return;
  for (const def of draft.lookups.villagers) {
    const villager = draft.villagers[def.id];
    if (!villager || villager.home) continue;
    const [bed] = freeHomeBeds(draft, zone);
    if (bed) setVillager(draft, def.id, { ...villager, home: bed, path: null });
  }
  for (const def of draft.lookups.villagers) {
    if (draft.villagers[def.id]) continue;
    if (villagersHere(draft) >= villagerCap(draft)) return;
    if (!objectivesHold(draft, def.arrival)) continue;
    const [bed] = freeHomeBeds(draft, zone);
    if (!bed) return;
    const { spawn } = zone;
    setVillager(draft, def.id, {
      arrivedOnDay: draft.clock.day,
      home: bed,
      pos: { x: spawn.x, y: spawn.y, h: spawn.h },
      goal: goalOf(draft, true),
      facing: "down",
      path: null,
      asleep: false,
    });
    draft.out.push({ type: "arrived", villager: def.id });
    draft.almanacDirty = true;
  }
}

function setVillager(draft: Draft, id: string, villager: Villager): void {
  draft.villagers = { ...draft.villagers, [id]: villager };
}

// The day

/** Where the hour sends a villager: out to the plaza in the day, home in rain or the evening, bed at night. */
function goalOf(draft: Draft, hasHome: boolean): VillagerGoal {
  const rules = draft.balance.villagers;
  const hour = hourOf(draft);
  if (hour >= rules.bedHour && hasHome) return "bed";
  if (hour >= rules.outHour && hour < rules.homeHour && !draft.raining) return "plaza";
  return "home";
}

/** The view a villager walks in: they open doors as they go. */
function walkView(zone: ZoneDraft): ZoneView {
  const view = zone.view;
  return {
    ...view,
    blockedByEntity: (x, y, z) =>
      zone.entity(x, y, z)?.state.door !== undefined ? false : view.blockedByEntity(x, y, z),
  };
}

/** What one villager step looks at, worked out at most once a step. */
interface Walking {
  readonly draft: Draft;
  readonly zone: ZoneDraft;
  readonly view: ZoneView;
  /**
   * Where a body at a height lands by walking into a column, kept for the step: a
   * plan asks about the same cell from each of its sides, and nothing a villager
   * does changes a block.
   */
  readonly into: (x: number, y: number, h: number) => number | null;
  spots?: PathStep[];
}

function walking(draft: Draft, zone: ZoneDraft): Walking {
  const view = walkView(zone);
  const known = new Map<number, number | null>();
  const into = (x: number, y: number, h: number) => {
    const key = keyOf(x, y, h);
    let found = known.get(key);
    if (found === undefined) {
      found = walkInto(view, x, y, h, draft.config);
      known.set(key, found);
    }
    return found;
  };
  return { draft, zone, view, into };
}

/** True when a body could stand in a column at a height: a floor there and room above. */
function standable(walk: Walking, x: number, y: number, h: number): boolean {
  return walk.into(x, y, h) === h;
}

/** Free cells within reach of the Azalea, the closest first. */
function plazaSpots(walk: Walking): PathStep[] {
  const { draft, zone } = walk;
  const { spawn } = zone;
  const radius = draft.balance.villagers.plazaRadius;
  const sx = Math.floor(spawn.x);
  const sy = Math.floor(spawn.y);
  const spots: (PathStep & { far: number })[] = [];
  for (let y = sy - radius; y <= sy + radius; y++) {
    for (let x = sx - radius; x <= sx + radius; x++) {
      const far = Math.hypot(x - sx, y - sy);
      if (far > radius || (x === sx && y === sy)) continue;
      const h = zone.surface(x + 0.5, y + 0.5, spawn.h, 2);
      if (h === null || !standable(walk, x, y, h)) continue;
      spots.push({ x, y, h, far });
    }
  }
  spots.sort((a, b) => a.far - b.far || a.y - b.y || a.x - b.x);
  // Only cells a villager can walk to from outside the plaza: a pit someone dug or a
  // ring of blocks someone set near the Azalea would otherwise be a goal no search can
  // reach, and a search that fails looks at every cell of the island before it gives up.
  // One small flood over the plaza square, in from every cell of its edge.
  const reached = new Set<number>();
  const queue: PathStep[] = [];
  for (let y = sy - radius; y <= sy + radius; y++) {
    for (let x = sx - radius; x <= sx + radius; x++) {
      if (Math.abs(x - sx) < radius && Math.abs(y - sy) < radius) continue;
      const h = zone.surface(x + 0.5, y + 0.5, spawn.h, 2);
      if (h === null || !standable(walk, x, y, h)) continue;
      reached.add(stepKey({ x, y, h }));
      queue.push({ x, y, h });
    }
  }
  for (let at = queue.shift(); at; at = queue.shift()) {
    for (const [dx, dy] of SIDES) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (Math.abs(x - sx) > radius || Math.abs(y - sy) > radius) continue;
      const h = walk.into(x, y, at.h);
      if (h === null) continue;
      const next = { x, y, h };
      const key = stepKey(next);
      if (reached.has(key)) continue;
      reached.add(key);
      queue.push(next);
    }
  }
  return spots.filter((spot) => reached.has(stepKey(spot))).map(({ x, y, h }) => ({ x, y, h }));
}

/**
 * Plaza spots by the blocks and tile entities they were found in. Both are
 * replaced, never changed, so the spots stay right until either is: villagers
 * look them up every step, the island changes far less often.
 */
const spotsFound = new WeakMap<object, WeakMap<object, PathStep[]>>();

function knownPlazaSpots(walk: Walking): PathStep[] {
  const { grid, tileEntities } = walk.zone;
  let byEntities = spotsFound.get(grid);
  if (!byEntities) {
    byEntities = new WeakMap();
    spotsFound.set(grid, byEntities);
  }
  let spots = byEntities.get(tileEntities);
  if (!spots) {
    spots = plazaSpots(walk);
    byEntities.set(tileEntities, spots);
  }
  return spots;
}

/** A villager's spot in the plaza: one for each villager, in the order they are defined. */
function plazaSpot(walk: Walking, id: string): PathStep {
  walk.spots ??= knownPlazaSpots(walk);
  const { draft, zone } = walk;
  const index = Math.max(
    0,
    draft.lookups.villagers.findIndex((def) => def.id === id),
  );
  const spot = walk.spots[index % Math.max(1, walk.spots.length)];
  return spot ?? { x: Math.floor(zone.spawn.x), y: Math.floor(zone.spawn.y), h: zone.spawn.h };
}

/** The free cell beside a bed a villager walks to, or null when the bed is walled in. */
function besideBed(walk: Walking, bed: Cell): PathStep | null {
  for (const [dx, dy] of SIDES) {
    const x = bed.x + dx;
    const y = bed.y + dy;
    const h = walk.zone.view.walkableTop(x, y, bed.z - 1);
    if (h === null || !standable(walk, x, y, h)) continue;
    return { x, y, h };
  }
  return null;
}

/** Where a villager is walking to. Without a home they wait in the plaza. */
function targetOf(walk: Walking, id: string, villager: Villager): PathStep {
  if (villager.goal !== "plaza" && villager.home) {
    const beside = besideBed(walk, villager.home);
    if (beside) return beside;
  }
  return plazaSpot(walk, id);
}

/**
 * A cell and height as one number, for the maps a search keeps. Zones are far
 * smaller than 2,048 cells a side and 64 half layers high, so no two collide.
 */
const keyOf = (x: number, y: number, h: number) => ((x + 1024) * 2048 + (y + 1024)) * 64 + h;
const stepKey = (step: PathStep) => keyOf(step.x, step.y, step.h);

/**
 * A* over standable cells with the walking rules (half steps, stairs, hops
 * down, doors). Gives up after `pathNodes` cells. The path leaves out the
 * cell it starts in.
 */
function planPath(walk: Walking, from: PathStep, to: PathStep): PathStep[] | null {
  const limit = walk.draft.balance.villagers.pathNodes;
  const guess = (step: PathStep) => Math.abs(step.x - to.x) + Math.abs(step.y - to.y);
  const came = new Map<number, PathStep | null>([[stepKey(from), null]]);
  const cost = new Map<number, number>([[stepKey(from), 0]]);
  // A small binary heap on cost plus guess. Of two cells with the same total, the one
  // further along comes first: on open ground the search then runs straight at the goal
  // instead of filling the whole rectangle between (the path is just as short).
  // Last, the order cells were found, so a plan is always the same.
  const heap: { step: PathStep; f: number; g: number; n: number }[] = [];
  let found = 0;
  type Entry = (typeof heap)[number];
  const before = (a: Entry, b: Entry) =>
    a.f < b.f || (a.f === b.f && (a.g > b.g || (a.g === b.g && a.n < b.n)));
  const push = (step: PathStep, g: number) => {
    heap.push({ step, f: g + guess(step), g, n: found++ });
    for (let i = heap.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      const a = heap[i];
      const b = heap[parent];
      if (!a || !b || !before(a, b)) break;
      heap[i] = b;
      heap[parent] = a;
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      for (let i = 0; ;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let best = i;
        for (const child of [left, right]) {
          const c = heap[child];
          const s = heap[best];
          if (c && s && before(c, s)) best = child;
        }
        if (best === i) break;
        const a = heap[i];
        const b = heap[best];
        if (!a || !b) break;
        heap[i] = b;
        heap[best] = a;
        i = best;
      }
    }
    return top;
  };

  push(from, 0);
  let expanded = 0;
  while (heap.length > 0) {
    const node = pop();
    if (!node) break;
    const { step } = node;
    if (step.x === to.x && step.y === to.y && step.h === to.h) {
      const path: PathStep[] = [];
      for (let at: PathStep | null = step; at && stepKey(at) !== stepKey(from);) {
        path.push(at);
        at = came.get(stepKey(at)) ?? null;
      }
      return path.reverse();
    }
    if (++expanded > limit) return null;
    const base = cost.get(stepKey(step)) ?? 0;
    for (const [dx, dy] of SIDES) {
      const x = step.x + dx;
      const y = step.y + dy;
      const h = walk.into(x, y, step.h);
      if (h === null) continue;
      const next = { x, y, h };
      const key = stepKey(next);
      const known = cost.get(key);
      if (known !== undefined && known <= base + 1) continue;
      cost.set(key, base + 1);
      came.set(key, step);
      push(next, base + 1);
    }
  }
  return null;
}

/** Which way a villager looks when moving by this much. */
function facingOf(dx: number, dy: number, was: Villager["facing"]): Villager["facing"] {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  if (dy !== 0) return dy > 0 ? "down" : "up";
  return was;
}

/** A shortcut: a small puff, and they are there. */
function puff(draft: Draft, id: string, villager: Villager, to: PathStep): Villager {
  draft.out.push({ type: "puff", villager: id, x: to.x + 0.5, y: to.y + 0.5 });
  return { ...villager, pos: { x: to.x + 0.5, y: to.y + 0.5, h: to.h }, path: [] };
}

/**
 * One step of every villager (every `VILLAGER_STEP_TICKS` ticks): they look at
 * the clock, plan a walk when they have none (at most one plan a step), and
 * walk on. With no way to go they take a shortcut. Nobody ever stands in the void.
 */
export function villagerStep(draft: Draft): void {
  const zone = home(draft);
  if (!zone || villagersHere(draft) === 0) return;
  const rules = draft.balance.villagers;
  const stride = (rules.moveSpeed * VILLAGER_STEP_TICKS) / ticks(1);
  const step = walking(draft, zone);
  let planned = false;
  for (const def of draft.lookups.villagers) {
    let villager = draft.villagers[def.id];
    if (!villager) continue;
    const id = def.id;
    // A bed that is gone: they wait at the Azalea until the morning.
    if (villager.home && !bedAt(zone, villager.home)) {
      villager = { ...villager, home: null, path: null, asleep: false };
    }
    const goal = goalOf(draft, villager.home !== null);
    if (goal !== villager.goal) {
      // Out of bed, they stand up beside it.
      const up = villager.asleep && villager.home ? besideBed(step, villager.home) : null;
      const pos = up ? { x: up.x + 0.5, y: up.y + 0.5, h: up.h } : villager.pos;
      villager = { ...villager, goal, pos, path: null, asleep: false };
    }
    if (villager.asleep) {
      setVillager(draft, id, villager);
      continue;
    }

    const here = villagerCell(villager);
    // The floor went from under them (or never was): straight to where they were going.
    if (!standable(step, here.x, here.y, villager.pos.h)) {
      villager = puff(draft, id, villager, targetOf(step, id, villager));
    } else if (villager.path === null && !planned) {
      const target = targetOf(step, id, villager);
      if (here.x === target.x && here.y === target.y && villager.pos.h === target.h) {
        villager = { ...villager, path: [] };
      } else {
        planned = true;
        const start = { x: here.x, y: here.y, h: villager.pos.h };
        const path = planPath(step, start, target);
        villager = path ? { ...villager, path } : puff(draft, id, villager, target);
      }
    }

    villager = walk(step, villager, stride);
    // At the bed at bedtime: in they go.
    if (villager.goal === "bed" && villager.home && villager.path?.length === 0) {
      const bed = villager.home;
      villager = {
        ...villager,
        asleep: true,
        facing: "down",
        pos: { x: bed.x + 0.5, y: bed.y + 0.5, h: 2 * bed.z },
      };
    }
    setVillager(draft, id, villager);
  }
}

/** Walks a villager along their path by up to `stride` tiles. A blocked step means a new plan. */
function walk(step: Walking, start: Villager, stride: number): Villager {
  let villager = start;
  let left = stride;
  while (left > 0 && villager.path && villager.path.length > 0) {
    const [next, ...rest] = villager.path;
    if (!next) break;
    const here = villagerCell(villager);
    if (here.x !== next.x || here.y !== next.y) {
      // Something was built in the way since the plan: plan again.
      if (step.into(next.x, next.y, villager.pos.h) !== next.h) {
        return { ...villager, path: null };
      }
    }
    const dx = next.x + 0.5 - villager.pos.x;
    const dy = next.y + 0.5 - villager.pos.y;
    const far = Math.hypot(dx, dy);
    const facing = facingOf(dx, dy, villager.facing);
    if (far <= left) {
      villager = {
        ...villager,
        facing,
        pos: { x: next.x + 0.5, y: next.y + 0.5, h: next.h },
        path: rest,
      };
      left -= far;
    } else {
      const x = villager.pos.x + (dx / far) * left;
      const y = villager.pos.y + (dy / far) * left;
      // The height changes the moment they cross into the next cell.
      const inNext = Math.floor(x) === next.x && Math.floor(y) === next.y;
      villager = { ...villager, facing, pos: { x, y, h: inNext ? next.h : villager.pos.h } };
      left = 0;
    }
  }
  return villager;
}

// Talking and trading

/** The villager standing in (or lying at) a cell, if any. */
function villagerAt(draft: Draft, cell: Cell): [VillagerDef, Villager] | undefined {
  for (const def of draft.lookups.villagers) {
    const villager = draft.villagers[def.id];
    if (!villager) continue;
    const at = villagerCell(villager);
    if (at.x === cell.x && at.y === cell.y && Math.abs(at.z - cell.z) <= 1) return [def, villager];
  }
  return undefined;
}

const tradeKey = (recipe: RecipeDef) => `trade:${recipe.id}`;

function tradesLeft(draft: Draft, def: VillagerDef) {
  return draft.lookups.recipesAt(def.station).map((recipe) => ({
    recipeId: recipe.id,
    left: Math.max(0, (recipe.dailyLimit ?? 0) - (draft.daily[tradeKey(recipe)] ?? 0)),
  }));
}

/**
 * `interact talk` (6.11): a line for the hour and the weather, or about a home
 * that needs fixing, their trades with what is left today, and what the home lacks.
 */
export function talk(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const found = villagerAt(draft, cell);
  if (!found) return "wrong_target";
  const [def, villager] = found;
  const room = villager.home ? findRoom(draft, zone, villager.home) : null;
  const hour = hourOf(draft);
  const mood =
    room && !room.valid
      ? "home_broken"
      : draft.raining
        ? "rain"
        : hour < 12
          ? "morning"
          : hour < draft.balance.villagers.homeHour
            ? "day"
            : "evening";
  const lines = def.lines[mood];
  const line = lines[draft.rng.int(0, lines.length - 1)] ?? lines[0] ?? "";
  draft.out.push({
    type: "talk",
    profileId: player.profileId,
    villager: def.id,
    line,
    trades: tradesLeft(draft, def),
    missing: room && !room.valid ? room.missing : [],
    buysLeft: buysLeft(draft, def.id),
  });
  return undefined;
}

/** The daily count of things a villager has bought from the world. */
export const buyKey = (villager: string) => `buy:${villager}`;

/** How many more things a villager buys today (5.10). */
export function buysLeft(draft: Draft, villager: string): number {
  const def = draft.lookups.villager(villager);
  return Math.max(0, (def?.buys?.perDay ?? 0) - (draft.daily[buyKey(villager)] ?? 0));
}

/**
 * Whether a trade can be made: with a villager who lives here and is within
 * reach, under its limit for the day, and a Land Seed only while a plot can
 * still rise.
 */
export function checkTrade(
  draft: Draft,
  player: Player,
  recipe: RecipeDef,
  villagerId: string | undefined,
  count: number,
): Outcome {
  const def = villagerId ? draft.lookups.villager(villagerId) : undefined;
  const villager = def ? draft.villagers[def.id] : undefined;
  if (!def || !villager || def.station !== recipe.station) return "wrong_target";
  const at = villagerCell(villager);
  if (!reaches(draft, player, at)) return "too_far";
  const used = draft.daily[tradeKey(recipe)] ?? 0;
  if (used + count > (recipe.dailyLimit ?? Infinity)) return "sold_out";
  const landSeed = recipe.outputs.some(
    (output) => draft.lookups.item(output.item)?.use?.kind === "plot",
  );
  if (landSeed && plotsRaised(draft) >= plotCap(draft)) return "plot_cap";
  return undefined;
}

/** Counts a trade against today's limit. */
export function countTrade(draft: Draft, recipe: RecipeDef, count: number): void {
  const key = tradeKey(recipe);
  draft.daily = { ...draft.daily, [key]: (draft.daily[key] ?? 0) + count };
}

// The Blooming (6.12)

/** True when a tile entity is the Azalea: the one that holds the lost and found. */
function isAzalea(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return (
    componentOf(entity ? zone.entityDef(entity) : undefined, "container")?.lostAndFound === true
  );
}

/** `interact bloom`: the ritual starts once the next Bloom's capstone is done. Nothing stops it. */
export function startBloom(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  if (!isAzalea(zone, cell)) return "wrong_target";
  const next = draft.lookups.bloom(draft.blooms + 1);
  if (!next || !draft.quests[next.capstone]) return "not_ready";
  if (zone.hasEvent(RITUAL)) return "busy";
  zone.schedule({
    atTick: zone.after(draft.balance.bloom.ritualSec),
    key: RITUAL,
    kind: "ritual",
    ...cell,
  });
  draft.out.push({ type: "ritual", seconds: draft.balance.bloom.ritualSec, ...cell });
  return undefined;
}

/** The ritual ends: a petal opens, the Bloom's flags are set, and everyone is told. */
export function finishBloom(draft: Draft): void {
  const next = draft.lookups.bloom(draft.blooms + 1);
  if (!next || !draft.quests[next.capstone]) return;
  draft.blooms = next.index;
  const fresh = next.flags.filter((flag) => !draft.flags[flag]);
  if (fresh.length > 0) {
    const flags: Record<string, true> = { ...draft.flags };
    for (const flag of fresh) flags[flag] = true;
    draft.flags = flags;
    draft.out.push({ type: "flags", set: fresh });
  }
  draft.out.push({ type: "bloom", index: next.index });
  draft.almanacDirty = true;
}
