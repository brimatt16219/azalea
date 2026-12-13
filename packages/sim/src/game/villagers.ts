import { districtBonus } from "./districts";
import { jobStand } from "./jobs";
import { cartKind, cartSpot, trackView, trainFrom } from "./carts";
import { isSparkEngine, isStation } from "./rails";
import {
  GROUND_Z,
  HOME_ZONE,
  balance,
  type BloomDef,
  type RecipeDef,
  type VillagerDef,
} from "@azalea/content";
import { createTileEntity } from "../world/tileEntities";
import { walkInto } from "../movement";
import type { ZoneView } from "../world/zone";
import { objectivesHold } from "./almanac";
import { awayAsCompanion } from "./combat";
import { bedAt } from "./days";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import {
  advanceScene,
  drawRequests,
  heartsOf,
  restockShops,
  sceneStepOf,
  weekOf,
} from "./friendship";
import { growHome, plotCap, plotsRaised } from "./plots";
import { cafeGuests } from "./cafe";
import { festivalNow } from "./festivals";
import { feastHours, feastStep, feastsIn } from "./hospitality";
import { findRoom } from "./rooms";
import { roomComfort } from "./home";
import { reaches } from "./skills";
import { tradeHearts } from "./town";
import type {
  Cart,
  Cell,
  GameReject,
  PathStep,
  Player,
  Villager,
  VillagerGoal,
  VillagerRide,
} from "./state";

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
/** What a villager who just moved in feels: content, unfed, ungifted, in no scene. */
export const VILLAGER_MOOD = {
  happiness: balance.happiness.base,
  fedDay: 0,
  giftedWeek: -1,
  scene: null,
  companionOf: null,
  restsUntilDay: 0,
  purse: {},
  job: null,
} as const satisfies Partial<Villager>;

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
export function villagerCap(draft: Draft): number {
  const { cap } = draft.balance.villagers;
  return cap[Math.min(draft.blooms, cap.length - 1)] ?? 0;
}

/** How many villagers live here. */
export function villagersHere(draft: Draft): number {
  // Rescued villagers live outside the cap (D-319).
  return Object.keys(draft.villagers).filter((id) => !draft.lookups.villager(id)?.rescued).length;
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
      goal: goalOf(draft, def),
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
      happiness: draft.balance.happiness.base,
    });
    draft.out.push({ type: "arrived", villager: def.id });
    draft.almanacDirty = true;
  }
}

/**
 * The morning after arrivals (6.2 and 5.4): each villager's happiness is
 * worked out, and the day's requests are drawn from those on the island.
 */
export function villagersDay(draft: Draft): void {
  const zone = home(draft);
  if (zone) {
    for (const def of draft.lookups.villagers) {
      const villager = draft.villagers[def.id];
      if (villager)
        setVillager(draft, def.id, { ...villager, happiness: happinessOf(draft, zone, def) });
    }
  }
  drawRequests(draft);
}

/**
 * Happiness at 6:00 (6.2): a base, the comfort of their home, a friend
 * living near, a favorite meal in the last few days and a gift this week,
 * from 0 to 100. Jobs add theirs in stage C.
 */
export function happinessOf(draft: Draft, zone: ZoneDraft, def: VillagerDef): number {
  const rules = draft.balance.happiness;
  const villager = draft.villagers[def.id];
  if (!villager) return rules.base;
  const day = draft.clock.day;
  let happiness = rules.base;
  if (villager.home) {
    happiness += rules.comfort * roomComfort(draft, zone, villager.home);
    const own = villager.home;
    const near = def.friends.some((friend) => {
      const other = draft.villagers[friend]?.home;
      return other && Math.hypot(other.x - own.x, other.y - own.y) <= rules.friendTiles;
    });
    if (near) happiness += rules.friendNear;
  }
  if (villager.fedDay > 0 && day - villager.fedDay <= draft.balance.villagers.fedDays) {
    happiness += rules.fed;
  }
  if (villager.giftedWeek === weekOf(day)) happiness += rules.giftThisWeek;
  if (villager.job && def.jobs?.includes(villager.job.kind)) happiness += rules.likedJob;
  // A home in a residential district: +5, 10 or 15 (v0.8, 5.8).
  if (villager.home) happiness += 100 * districtBonus(draft, zone, "residential", villager.home);
  return Math.max(0, Math.min(100, happiness));
}

/** How fast a villager works at a job for their happiness (6.2), from `workRate[0]` to `workRate[1]`. */
export function workRate(draft: Draft, happiness: number): number {
  const [low, high] = draft.balance.happiness.workRate;
  return low + ((high - low) * Math.max(0, Math.min(100, happiness))) / 100;
}

function setVillager(draft: Draft, id: string, villager: Villager): void {
  draft.villagers = { ...draft.villagers, [id]: villager };
}

// The day

/**
 * Where their schedule sends a villager at this hour (6.2): the block the
 * hour is in, its rain spot on a rainy day, the plaza during a festival.
 */
export function goalOf(draft: Draft, def: VillagerDef): VillagerGoal {
  const hour = hourOf(draft);
  const block =
    def.schedule.find((one) => one.from <= hour && hour < one.to) ?? def.schedule.at(-1);
  if (!block) return "home";
  // On a festival day the Town Hearth's plaza is everyone's spot until bedtime (5.14).
  if (block.at !== "bed" && festivalNow(draft)) return "plaza";
  return draft.raining && block.rain ? block.rain : block.at;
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
  /** In the evening, the spot beside a feast's seat each villager walks to (5.7). */
  feastSpots?: Map<string, PathStep>;
  /** The spot beside a cafe seat each guest walks to (5.7). */
  cafeSpots?: Map<string, PathStep>;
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

/**
 * Where a spot is for a villager (6.2). Home and bed are beside their bed; a
 * friend's is beside the first friend's bed. A spot that does not exist yet
 * (a work site, the cafe, the tavern), or a home they lack, is the plaza.
 */
function spotTarget(
  walk: Walking,
  def: VillagerDef,
  villager: Villager,
  spot: VillagerGoal,
): PathStep {
  const beds: (Cell | null)[] =
    spot === "home" || spot === "bed"
      ? [villager.home]
      : spot === "friend"
        ? def.friends.map((friend) => walk.draft.villagers[friend]?.home ?? null)
        : spot === "work" && villager.job
          ? [jobStand(villager.job)]
          : [];
  for (const bed of beds) {
    const beside = bed ? besideBed(walk, bed) : null;
    if (beside) return beside;
  }
  return plazaSpot(walk, def.id);
}

/**
 * The free seats of every feast laid, given out to the villagers who are up
 * in the evening in a fixed order: each walks to a standable cell beside
 * theirs. A seat a character sits on is not free.
 */
function feastSpots(walk: Walking): Map<string, PathStep> {
  if (walk.feastSpots) return walk.feastSpots;
  const spots = new Map<string, PathStep>();
  walk.feastSpots = spots;
  const { draft, zone } = walk;
  if (!feastHours(draft)) return spots;
  const sat = draft
    .sortedPlayers(zone.id)
    .flatMap((player) => (player.sitting ? [player.sitting] : []));
  const seats = feastsIn(draft, zone).flatMap((feast) =>
    feast.seats.filter((seat) => !sat.some((one) => one.x === seat.x && one.y === seat.y)),
  );
  const taken = new Set<string>();
  for (const def of draft.lookups.villagers) {
    const villager = draft.villagers[def.id];
    if (!villager?.home || villager.goal === "bed" || awayAsCompanion(draft, villager)) continue;
    for (const seat of seats) {
      const beside = besideSeat(walk, seat, taken);
      if (!beside) continue;
      taken.add(`${beside.x},${beside.y}`);
      seats.splice(seats.indexOf(seat), 1);
      spots.set(def.id, beside);
      break;
    }
  }
  return spots;
}

/** Where each cafe guest stands: beside their table's seat (5.7). */
function cafeSpots(walk: Walking): Map<string, PathStep> {
  if (walk.cafeSpots) return walk.cafeSpots;
  const spots = new Map<string, PathStep>();
  walk.cafeSpots = spots;
  const taken = new Set<string>();
  for (const [id, guest] of cafeGuests(walk.zone)) {
    const beside = besideSeat(walk, guest.seat, taken);
    if (!beside) continue;
    taken.add(`${beside.x},${beside.y}`);
    spots.set(id, beside);
  }
  return spots;
}

/** A free standable cell beside a seat, not one another guest has. */
function besideSeat(walk: Walking, seat: Cell, taken: ReadonlySet<string>): PathStep | null {
  for (const [dx, dy] of SIDES) {
    const x = seat.x + dx;
    const y = seat.y + dy;
    if (taken.has(`${x},${y}`)) continue;
    const h = walk.zone.view.walkableTop(x, y, seat.z - 1);
    if (h === null || !standable(walk, x, y, h)) continue;
    return { x, y, h };
  }
  return null;
}

/**
 * Where a villager is walking to: a scene's walk while one plays, a feast's
 * seat in the evening, else their schedule's spot.
 */
function targetOf(walk: Walking, def: VillagerDef, villager: Villager): PathStep {
  const step = sceneStepOf(walk.draft, def, villager);
  if (step && "walk" in step) return spotTarget(walk, def, villager, step.walk);
  const guest = cafeSpots(walk).get(def.id);
  if (guest) return guest;
  const feast = villager.goal === "bed" ? undefined : feastSpots(walk).get(def.id);
  if (feast) return feast;
  return spotTarget(walk, def, villager, villager.goal);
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

/**
 * A golem's walk (v0.9, 6.5): the villager planner to a spot at a cell or
 * beside it, at the cell's layer give or take a step. Spots nearer the
 * golem are tried first; the first it can reach is its goal. Null when it
 * reaches none.
 */
export function golemPath(
  draft: Draft,
  zone: ZoneDraft,
  from: PathStep,
  cell: Cell,
  beside: boolean,
): { readonly stand: PathStep; readonly steps: number } | null {
  const walk = walking(draft, zone);
  const spots: PathStep[] = [];
  const sides: readonly (readonly [number, number])[] = beside ? SIDES : [[0, 0], ...SIDES];
  for (const [dx, dy] of sides) {
    const x = cell.x + dx;
    const y = cell.y + dy;
    const h = walk.into(x, y, 2 * cell.z);
    if (h !== null && Math.abs(h - 2 * cell.z) <= 2) spots.push({ x, y, h });
  }
  const far = (spot: PathStep) => Math.abs(spot.x - from.x) + Math.abs(spot.y - from.y);
  for (const spot of spots.sort((a, b) => far(a) - far(b))) {
    if (spot.x === from.x && spot.y === from.y && spot.h === from.h)
      return { stand: spot, steps: 0 };
    const path = planPath(walk, from, spot);
    if (path) return { stand: spot, steps: path.length };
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
    // Off with a player in a dungeon: their place at home waits for them (call 40).
    if (awayAsCompanion(draft, villager)) continue;
    const id = def.id;
    // A bed that is gone: they wait at the Azalea until the morning.
    if (villager.home && !bedAt(zone, villager.home)) {
      villager = { ...villager, home: null, path: null, asleep: false };
    }
    // Aboard a train: they sit until it stops at their station (v0.6, 6.9).
    if (villager.ride?.cart !== undefined) {
      setVillager(draft, id, riding(step, id, villager));
      continue;
    }
    // A heart scene holds them to its own walks and stands (6.3).
    if (villager.scene) {
      const before = villager;
      villager = sceneStep(step, def, villager, stride, planned);
      if (before.path === null && villager.path !== null) planned = true;
      setVillager(draft, id, villager);
      continue;
    }
    const goal = goalOf(draft, def);
    if (goal !== villager.goal) {
      // Out of bed, they stand up beside it.
      const up = villager.asleep && villager.home ? besideBed(step, villager.home) : null;
      const pos = up ? { x: up.x + 0.5, y: up.y + 0.5, h: up.h } : villager.pos;
      villager = { ...noRide(villager), goal, pos, path: null, asleep: false };
    }
    if (villager.asleep) {
      setVillager(draft, id, villager);
      continue;
    }

    const here = villagerCell(villager);
    // In the evening a feast laid (or cleared) can change where they are going (5.7).
    if (villager.path?.length === 0 && feastSpots(step).size > 0) {
      const target = targetOf(step, def, villager);
      if (here.x !== target.x || here.y !== target.y) villager = { ...villager, path: null };
    }
    // The floor went from under them (or never was): straight to where they were going.
    if (!standable(step, here.x, here.y, villager.pos.h)) {
      villager = puff(draft, id, villager, targetOf(step, def, villager));
    } else if (villager.path === null && !planned) {
      const target = villager.ride?.board ?? targetOf(step, def, villager);
      if (here.x === target.x && here.y === target.y && villager.pos.h === target.h) {
        villager = { ...villager, path: [] };
      } else {
        planned = true;
        const start = { x: here.x, y: here.y, h: villager.pos.h };
        const path = planPath(step, start, target);
        // A long way with a line near both ends: they take the train (6.9).
        const ride =
          path &&
          !villager.ride &&
          path.length > draft.balance.rails.rideTiles &&
          villager.rode !== goal
            ? rideFor(step, start, target)
            : null;
        const toStation = ride ? planPath(step, start, ride.board) : null;
        if (ride && toStation) villager = { ...villager, ride, path: toStation };
        else villager = path ? { ...villager, path } : puff(draft, id, villager, target);
      }
    }

    villager = walk(step, villager, stride);
    // Beside the station: board a train of the line that stops there, or give up waiting.
    if (villager.ride && villager.path?.length === 0) villager = waitForTrain(step, id, villager);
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
  if (feastSpots(step).size > 0) feastStep(draft, zone);
}

/**
 * A villager in a heart scene: they walk where the scene says and otherwise
 * stand still, and the scene moves on or ends.
 */
function sceneStep(
  step: Walking,
  def: VillagerDef,
  start: Villager,
  stride: number,
  planned: boolean,
): Villager {
  let villager = start;
  const at = sceneStepOf(step.draft, def, villager);
  let arrived = false;
  if (at && "walk" in at) {
    const target = targetOf(step, def, villager);
    const here = villagerCell(villager);
    if (here.x === target.x && here.y === target.y && villager.pos.h === target.h) {
      villager = { ...villager, path: [] };
    } else if (villager.path === null && !planned) {
      const begin = { x: here.x, y: here.y, h: villager.pos.h };
      const path = planPath(step, begin, target);
      villager = path ? { ...villager, path } : puff(step.draft, def.id, villager, target);
    }
    villager = walk(step, villager, stride);
    arrived = villager.path?.length === 0;
  }
  return advanceScene(step.draft, def, villager, arrived);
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
export function villagerAt(draft: Draft, cell: Cell): [VillagerDef, Villager] | undefined {
  for (const def of draft.lookups.villagers) {
    const villager = draft.villagers[def.id];
    if (!villager || awayAsCompanion(draft, villager)) continue;
    const at = villagerCell(villager);
    if (at.x === cell.x && at.y === cell.y && Math.abs(at.z - cell.z) <= 1) return [def, villager];
  }
  return undefined;
}

const tradeKey = (recipe: RecipeDef) => `trade:${recipe.id}`;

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
  // A later stock tier opens with hearts, per character (6.4a).
  // Shop stock II opens every later shelf at once (5.5).
  const need = tradeHearts(draft, player, recipe.hearts ?? 0);
  if (need > heartsOf(draft, player, def.id)) return "few_hearts";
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

/**
 * Stands each piece on the free ground nearest its cell at home: solid ground
 * under it, nothing in its cell or the one above, and nobody standing there.
 * Nothing built is ever replaced, and a piece with no room within 12 tiles is
 * left for the next Blooming to try.
 */
export function standPieces(draft: Draft, pieces: NonNullable<BloomDef["stands"]>): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  const z = GROUND_Z + 1;
  const people = draft
    .sortedPlayers()
    .filter((player) => player.zoneId === HOME_ZONE)
    .map((player) => `${Math.floor(player.body.x)},${Math.floor(player.body.y)}`);
  const free = (x: number, y: number): boolean =>
    x >= home.bounds.minX &&
    x <= home.bounds.maxX &&
    y >= home.bounds.minY &&
    y <= home.bounds.maxY &&
    home.blockDef(x, y, GROUND_Z)?.walkableTop === true &&
    home.isEmpty(x, y, z) &&
    home.isEmpty(x, y, z + 1) &&
    !people.includes(`${x},${y}`);
  for (const piece of pieces) {
    const def = draft.lookups.tileEntityDef(piece.te);
    if (!def) continue;
    const [ax, ay] = piece.at;
    if (home.entity(ax, ay, z)?.def === piece.te) continue;
    let spot: [number, number] | undefined;
    for (let ring = 0; ring <= 12 && !spot; ring++) {
      for (let dy = -ring; dy <= ring && !spot; dy++) {
        for (let dx = -ring; dx <= ring && !spot; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          if (free(ax + dx, ay + dy)) spot = [ax + dx, ay + dy];
        }
      }
    }
    if (spot) home.putEntity(createTileEntity(def, spot[0], spot[1], z));
  }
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
  // The second Blooming grows the home zone (call 35).
  if (next.home) growHome(draft, next.home);
  // The third stands the Calling Stones, asleep (call 33).
  if (next.stands) standPieces(draft, next.stands);
  const fresh = next.flags.filter((flag) => !draft.flags[flag]);
  if (fresh.length > 0) {
    const flags: Record<string, true> = { ...draft.flags };
    for (const flag of fresh) flags[flag] = true;
    draft.flags = flags;
    draft.out.push({ type: "flags", set: fresh });
  }
  draft.out.push({ type: "bloom", index: next.index });
  // Every shop restocks at once (D-102).
  restockShops(draft);
  draft.almanacDirty = true;
}

// Riding (v0.6, 6.9)

/** A villager with no ride under way: off any cart, and free to ride again. */
function noRide(villager: Villager): Villager {
  const next: { -readonly [K in keyof Villager]: Villager[K] } = { ...villager };
  delete next.ride;
  delete next.rode;
  return next;
}

/**
 * A line for a long walk (6.9): a Spark engine's schedule with a station
 * within `stationReach` of the start and another within it of the end. The
 * nearest stations win.
 */
function rideFor(walk: Walking, from: PathStep, to: PathStep): VillagerRide | null {
  const { draft, zone } = walk;
  const reach = draft.balance.rails.stationReach;
  const near = (station: Cell, step: PathStep) =>
    Math.hypot(station.x - step.x, station.y - step.y);
  for (const engine of zone.carts) {
    if (!isSparkEngine(draft, engine) || (engine.schedule?.length ?? 0) < 2) continue;
    const stations = (engine.schedule ?? []).filter((stop) =>
      isStation(zone, zone.entity(stop.x, stop.y, stop.z)),
    );
    const closest = (step: PathStep, not?: Cell) =>
      stations
        .filter((one) => (!not || !sameCell(not, one)) && near(one, step) <= reach)
        .sort((a, b) => near(a, step) - near(b, step))[0];
    const first = closest(from);
    const second = first && closest(to, first);
    if (!first || !second) continue;
    const at = { x: first.x, y: first.y, z: first.z };
    const end = { x: second.x, y: second.y, z: second.z };
    const board = besideBed(walk, at);
    const off = besideBed(walk, end);
    if (!board || !off) continue;
    return { line: engine.id, at, to: end, board, off, since: draft.tick };
  }
  return null;
}

/** The train of a line, while its engine waits at a station. */
function trainAt(zone: ZoneDraft, line: number, station: Cell): readonly Cart[] | null {
  const head = zone.carts.find((cart) => cart.id === line);
  if (!head?.waiting || !sameCell(station, head)) return null;
  return trainFrom(zone.carts, head);
}

/** Beside the first station: board a seat on the line's train when it stops there, or stop waiting. */
function waitForTrain(walk: Walking, id: string, villager: Villager): Villager {
  const { draft, zone } = walk;
  const ride = villager.ride;
  if (!ride) return villager;
  // The line is gone, or they waited long enough: they walk (6.9).
  const line = zone.carts.find((cart) => cart.id === ride.line);
  const waited = draft.tick - ride.since;
  if (!line || waited > draft.balance.rails.waitHours * draft.balance.time.ticksPerHour) {
    return { ...noRide(villager), rode: villager.goal, path: null };
  }
  const train = trainAt(zone, ride.line, ride.at);
  const seat = train?.find(
    (cart) =>
      cartKind(draft, cart) === "rider" && cart.riders.length < draft.balance.carts.rider.seats,
  );
  if (!seat) return villager;
  zone.setCarts(
    zone.carts.map((cart) =>
      cart.id === seat.id ? { ...cart, riders: [...cart.riders, id] } : cart,
    ),
  );
  draft.count("rides", id);
  return riding(walk, id, { ...villager, ride: { ...ride, cart: seat.id } });
}

/** Aboard: they sit where their cart is, and get off beside their station when the train stops there. */
function riding(walk: Walking, id: string, villager: Villager): Villager {
  const { zone } = walk;
  const ride = villager.ride;
  const cart =
    ride?.cart === undefined ? undefined : zone.carts.find((one) => one.id === ride.cart);
  const off = (to: PathStep): Villager => ({
    ...noRide(villager),
    rode: villager.goal,
    pos: { x: to.x + 0.5, y: to.y + 0.5, h: to.h },
    path: null,
  });
  if (!ride) return villager;
  // The cart was picked up under them: they step down at their station.
  if (!cart?.riders.includes(id)) return off(ride.off);
  if (trainAt(zone, ride.line, ride.to)) {
    zone.setCarts(
      zone.carts.map((one) =>
        one.id === cart.id ? { ...one, riders: one.riders.filter((who) => who !== id) } : one,
      ),
    );
    return off(ride.off);
  }
  const spot = cartSpot(trackView(zone), cart);
  return { ...villager, pos: spot, path: [] };
}
