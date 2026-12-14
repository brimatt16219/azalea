import {
  HOME_ZONE,
  PROGRAM_OPS,
  PROGRAM_STEPS,
  bodyItem,
  bodyOfItem,
  coreItem,
  coreOfItem,
  golemBody,
  type GolemBody,
  type ProgramStep,
} from "@azalea/content";

import { perkInZone } from "./callingHooks";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { sells } from "./economy";
import { hourOf } from "./friendship";
import { growCrop, harvestCropInto, startGrowth } from "./growing";
import { addStack, addStacks, countWhere, emptySlots, takeFromSlot, takeWhere } from "./inventory";
import { craftOutputs } from "./machines";
import { factorOf, itemMatcher, reaches } from "./skills";
import { crafterRefusal } from "./arms";
import { draftSource, ghostMissing, turnedSize } from "./blueprints";
import { blockAt } from "../world/grid";
import { bodyOverlapsCell } from "../movement";
import { drawNectar, nectarHeld, nectarNode } from "./nectar";
import { drawStarlight, starlightHeld } from "./starlight";
import type { Cell, GameReject, Golem, GolemTask, GolemWhy, Player } from "./state";
import { golemPath } from "./villagers";

/**
 * Golems (docs/30-milestone-v0.9-spec.md 5.5 and 6.5, D-329, D-362). A body
 * and a core set on a bench make a golem. It works the cells round its field
 * flags, out to its body's reach, and takes from and puts into the chests its
 * screen names. Each step is one live event: it plans a path with the villager
 * planner, and the work is done when the walk would end. With no power, no
 * path or nothing to do it rests at its bench and says why; it sleeps there
 * from 22:00. Nothing it carries is ever lost: a bench broken under it lets
 * its body, its core and its load fall where the bench stood.
 */

type Outcome = GameReject | undefined;
type Slots = readonly (ItemStack | null)[];
type Spot = { readonly x: number; readonly y: number; readonly h: number };

const BENCH = "te.golem_bench";
const FLAG = "te.field_flag";
const golemKey = (id: string) => `golem:${id}`;

/** Golems a world may keep (call 33): 8 in Canopy, 16 after the second bud, 24 after the third. */
export function golemCap(draft: Draft): number {
  const caps = draft.balance.golems.caps;
  const at = draft.buds >= 3 ? 2 : draft.buds >= 2 ? 1 : 0;
  return caps[Math.min(at, caps.length - 1)] ?? 0;
}

/**
 * How much faster than plain a golem works: its level, and the golemancer's
 * gloves its builder wears while they are here (v0.9, 5.9).
 */
function golemPace(draft: Draft, golem: Golem): number {
  const builder = draft.player(golem.by);
  const gloves = builder ? Math.max(1, factorOf(draft, builder, "golemSpeed")) : 1;
  // Wound by Otis, it works twice as fast for a game hour (v0.9, 5.7, D-370).
  const wound = (golem.woundUntil ?? 0) > draft.tick ? draft.balance.starwatch.windMul : 1;
  return golemLevel(draft, golem) * gloves * wound;
}

/** A golem's job level (1 to 3) from its steps of work. */
export function golemLevel(draft: Draft, golem: Pick<Golem, "steps">): number {
  const levels = draft.balance.golems.levels;
  let level = 1;
  for (const at of levels) if (golem.steps >= at) level++;
  return level;
}

function setGolem(draft: Draft, golem: Golem | null, id: string): void {
  draft.golems = golem
    ? draft.golems.map((one) => (one.id === id ? golem : one))
    : draft.golems.filter((one) => one.id !== id);
  draft.out.push({ type: "golems" });
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** A chest a golem may use: a container that is not a crate or the lost and found. */
function chestAt(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const container = componentOf(entity ? zone.entityDef(entity) : undefined, "container");
  if (!entity || !container || container.lostAndFound || sells(zone, entity)) return undefined;
  return entity.state.container ? entity : undefined;
}

function putSlots(zone: ZoneDraft, entity: TileEntity, slots: Slots): void {
  zone.putEntity({ ...entity, state: { ...entity.state, container: { slots } } });
}

/** Where a golem stands at its bench: beside it, or on it when nothing beside is open. */
function benchStand(draft: Draft, zone: ZoneDraft, bench: Cell): Spot {
  const from = { x: bench.x, y: bench.y, h: 2 * bench.z };
  return golemPath(draft, zone, from, bench, true)?.stand ?? from;
}

// Building, setting and recalling (6.5)

/** `golemBuild`: a body and a core from the bag on a free bench in reach. */
export function golemBuild(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  bodySlot: number,
  coreSlot: number,
): Outcome {
  if (zone.entity(cell.x, cell.y, cell.z)?.def !== BENCH) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (draft.golems.some((one) => one.zone === zone.id && same(one.bench, cell))) return "busy";
  const bodyStack = player.inventory[bodySlot];
  const coreStack = player.inventory[coreSlot];
  const body = bodyStack ? bodyOfItem(bodyStack.item) : undefined;
  const core = coreStack ? coreOfItem(coreStack.item) : undefined;
  if (!body || !core || bodySlot === coreSlot) return "missing";
  if (!body.jobs.includes(core.job)) return "wrong_body";
  if (draft.golems.length >= golemCap(draft)) return "golem_cap";
  let inventory: Slots = player.inventory;
  for (const slot of [bodySlot, coreSlot]) {
    const taken = takeFromSlot(inventory, slot, 1);
    if (!taken) return "missing";
    inventory = taken.slots;
  }
  draft.setPlayer({ ...player, inventory });
  const id = nextId(draft);
  const golem: Golem = {
    id,
    by: player.profileId,
    body: body.name,
    job: core.job,
    power: core.power,
    zone: zone.id,
    bench: cell,
    flags: [],
    take: [],
    put: [],
    carry: emptySlots(body.carry),
    at: benchStand(draft, zone, cell),
    steps: 0,
    why: "nothing",
  };
  draft.golems = [...draft.golems, golem];
  draft.count("golems", body.name);
  draft.out.push({ type: "golems" });
  zone.schedule({ atTick: draft.tick + 1, key: golemKey(id), kind: "golem", golem: id });
  return undefined;
}

function nextId(draft: Draft): string {
  let most = 0;
  for (const one of draft.golems) {
    const n = Number(one.id.slice("golem.".length));
    if (Number.isFinite(n)) most = Math.max(most, n);
  }
  return `golem.${most + 1}`;
}

/** What `golemSet` may change besides flags and chests (D-363). */
export interface GolemSetMore {
  /** A craft golem's workbench recipe; null takes it away. */
  readonly recipe?: string | null | undefined;
  /** A program card from the bag; null gives its card back. */
  readonly card?: number | null | undefined;
}

/**
 * `golemSet`: the flags a golem works round, the chests it takes from and
 * puts into, a craft golem's recipe and the program card it holds.
 */
export function golemSet(
  draft: Draft,
  player: Player,
  id: string,
  flags: readonly Cell[],
  take: readonly Cell[],
  put: readonly Cell[],
  more: GolemSetMore = {},
): Outcome {
  const golem = draft.golems.find((one) => one.id === id);
  const zone = golem ? draft.zone(golem.zone) : undefined;
  if (!golem || !zone) return "wrong_target";
  const { golems } = draft.balance;
  if (flags.length > golems.flags || take.length > golems.chests || put.length > golems.chests)
    return "not_allowed";
  if (!flags.every((cell) => zone.entity(cell.x, cell.y, cell.z)?.def === FLAG))
    return "wrong_target";
  if (![...take, ...put].every((cell) => chestAt(zone, cell) !== undefined)) return "wrong_target";
  let next: Golem = { ...golem, flags, take, put, task: undefined };
  if (more.recipe !== undefined) {
    if (more.recipe === null) next = { ...next, recipe: undefined };
    else {
      if (golem.job !== "craft") return "not_allowed";
      const refused = crafterRefusal(draft, player, more.recipe);
      if (refused) return refused;
      next = { ...next, recipe: more.recipe };
    }
  }
  if (more.card !== undefined) {
    let inventory: Slots = player.inventory;
    let card: ItemStack | undefined;
    if (more.card !== null) {
      const stack = inventory[more.card];
      if (stack?.item !== CARD || !programOf(stack)?.length) return "missing";
      const taken = takeFromSlot(inventory, more.card, 1);
      if (!taken) return "missing";
      inventory = taken.slots;
      card = taken.taken;
    }
    if (golem.card) {
      const back = addStack(inventory, golem.card, draft.lookups.item);
      if (back.left > 0) return "inventory_full";
      inventory = back.slots;
    }
    draft.setPlayer({ ...player, inventory });
    next = { ...next, card, pc: 0 };
  }
  setGolem(draft, next, id);
  zone.schedule({ atTick: draft.tick + 1, key: golemKey(id), kind: "golem", golem: id });
  return undefined;
}

const CARD = "item.program_card";

/** The steps a program card holds. */
export function programOf(stack: ItemStack | null | undefined): readonly ProgramStep[] | undefined {
  const inst = stack?.inst;
  return inst && "program" in inst ? inst.program : undefined;
}

/** True when a step reads right: a known op and numbers in range (D-363). */
function stepOk(draft: Draft, step: ProgramStep): boolean {
  if (!PROGRAM_OPS.includes(step.op)) return false;
  const known = (item: string) => draft.lookups.item(item) !== undefined;
  if (step.if?.kind === "count") {
    if (!known(step.if.item) || step.if.below < 1 || step.if.below > 9999) return false;
  }
  switch (step.op) {
    case "go":
      return (
        Number.isInteger(step.flag) && step.flag >= 0 && step.flag < draft.balance.golems.flags
      );
    case "take":
      return (
        known(step.item) && Number.isInteger(step.count) && step.count >= 1 && step.count <= 64
      );
    case "wait":
      return step.sec >= 1 && step.sec <= 600;
    default:
      return true;
  }
}

/** `programWrite`: a program card in the bag takes its steps at a Scribe's Table in reach. */
export function programWrite(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  slot: number,
  steps: readonly ProgramStep[],
): Outcome {
  const table = zone.entity(cell.x, cell.y, cell.z);
  if (!table || !zone.entityDef(table)?.tags.includes("scribes_table")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const stack = player.inventory[slot];
  if (stack?.item !== CARD) return "missing";
  if (steps.length === 0 || steps.length > PROGRAM_STEPS) return "not_allowed";
  if (!steps.every((step) => stepOk(draft, step))) return "not_allowed";
  const inventory = player.inventory.slice();
  inventory[slot] = { item: CARD, count: 1, inst: { program: steps } };
  draft.setPlayer({ ...player, inventory });
  draft.count("programs", "written");
  return undefined;
}

/** The golem on a bench of a zone, at any distance (Otis's services, v0.9, 5.7). */
function golemAtBench(draft: Draft, zone: ZoneDraft, cell: Cell): Golem | undefined {
  return draft.golems.find((one) => one.zone === zone.id && same(one.bench, cell));
}

/** Otis winds a golem (D-370): it works twice as fast for a game hour. */
export function windGolemService(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  const golem = golemAtBench(draft, zone, cell);
  if (!golem) return "wrong_target";
  if ((golem.woundUntil ?? 0) > draft.tick) return "already_claimed";
  const hour = draft.balance.time.ticksPerHour;
  setGolem(draft, { ...golem, woundUntil: draft.tick + hour }, golem.id);
  draft.out.push({ type: "golems" });
  return undefined;
}

/**
 * Otis moves a golem's core into a body from the bag (D-370): the old body
 * comes back to the bag, its load and steps stay. A body that cannot take
 * the core's job is refused.
 */
export function tuneCore(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  slot: number | undefined,
): Outcome {
  const golem = golemAtBench(draft, zone, cell);
  if (!golem) return "wrong_target";
  const stack = slot === undefined ? undefined : player.inventory[slot];
  const body = stack ? bodyOfItem(stack.item) : undefined;
  if (!body || slot === undefined) return "missing";
  if (body.name === golem.body) return "already_known";
  if (!body.jobs.includes(golem.job as never)) return "wrong_body";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing";
  const old = { item: bodyItem(golem.body), count: 1 };
  const added = addStack(taken.slots, old, draft.lookups.item);
  if (added.left) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  // Its load stays: what the new body cannot carry falls by its bench.
  const carry = emptySlots(body.carry);
  const left: ItemStack[] = [];
  golem.carry.forEach((one, i) => {
    if (!one) return;
    if (i < carry.length) carry[i] = one;
    else left.push(one);
  });
  if (left.length > 0) zone.spawnDrops(left, golem.at.x, golem.at.y, golem.at.h);
  setGolem(draft, { ...golem, body: body.name, carry }, golem.id);
  draft.out.push({ type: "golems" });
  return undefined;
}

/** `golemRecall`: its body, its core and its load back into the bag, from beside its bench. */
export function golemRecall(draft: Draft, player: Player, id: string): Outcome {
  const golem = draft.golems.find((one) => one.id === id);
  const zone = golem ? draft.zone(golem.zone) : undefined;
  if (!golem || !zone) return "wrong_target";
  if (player.zoneId !== zone.id || !reaches(draft, player, golem.bench)) return "too_far";
  const added = addStacks(player.inventory, everything(golem), draft.lookups.item);
  draft.setPlayer({ ...player, inventory: added.slots });
  if (added.left.length > 0)
    zone.spawnDrops(added.left, player.body.x, player.body.y, player.body.h);
  zone.cancel(golemKey(id));
  setGolem(draft, null, id);
  return undefined;
}

function golemParts(golem: Golem): ItemStack[] {
  return [
    { item: bodyItem(golem.body), count: 1 },
    { item: coreItem(golem.job as never, golem.power as never), count: 1 },
  ];
}

/** Its body, its core, its card and its load: all a golem is made of and holds. */
function everything(golem: Golem): ItemStack[] {
  return [
    ...golemParts(golem),
    ...(golem.card ? [golem.card] : []),
    ...golem.carry.filter((stack) => stack !== null),
  ];
}

// Power (call 34)

/**
 * A golem's power for one step: a Nectar core from a pool within reach of its
 * bench, a Vitality core from its builder's Wellspring while they are here,
 * a Starlight core from a Starlight store near its bench. With `take`, it is
 * drawn. False when there is not enough, taking nothing.
 */
function power(draft: Draft, zone: ZoneDraft, golem: Golem, take: boolean): boolean {
  const cost = draft.balance.golems.drawPerStep;
  if (golem.power === "vitality") {
    const builder = draft.player(golem.by);
    const stored = builder?.vitality?.stored ?? 0;
    if (!builder || stored < cost) return false;
    if (take) {
      draft.setPlayer({
        ...builder,
        vitality: { stored: stored - cost, orb: builder.vitality?.orb ?? 0 },
      });
      draft.out.push({ type: "vitality", profileId: builder.profileId });
    }
    return true;
  }
  const { bench } = golem;
  const key = `${bench.x},${bench.y},${bench.z}`;
  // The store it drew from last, while it still serves.
  const last = zone.golemStores.get(key);
  if (last && serves(draft, zone, golem, last, cost)) {
    return drawFrom(draft, zone, golem, last, cost, take);
  }
  const range = draft.balance.golems.powerTiles;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const cell = { x: bench.x + dx, y: bench.y + dy, z: bench.z + dz };
        if (!serves(draft, zone, golem, cell, cost)) continue;
        zone.golemStores.set(key, cell);
        return drawFrom(draft, zone, golem, cell, cost, take);
      }
    }
  }
  zone.golemStores.delete(key);
  return false;
}

/** Whether a cell holds a store of the golem's power with a step's worth in it. */
function serves(draft: Draft, zone: ZoneDraft, golem: Golem, cell: Cell, cost: number): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return false;
  if (golem.power === "nectar") {
    return nectarNode(zone, entity)?.role === "storage" && nectarHeld(draft, zone, cell) >= cost;
  }
  return entity.state.starlight !== undefined && starlightHeld(zone, cell) >= cost;
}

function drawFrom(
  draft: Draft,
  zone: ZoneDraft,
  golem: Golem,
  cell: Cell,
  cost: number,
  take: boolean,
): boolean {
  if (!take) return true;
  if (golem.power === "nectar") return drawNectar(draft, zone, cell, cost);
  drawStarlight(zone, cell, cost);
  return true;
}

// The work (5.5)

/** The cells round a golem's flags, out to its reach, nearest to where it stands first. */
/**
 * The areas worked out lately, by flags, reach and where the golem stood: a
 * golem resting at its bench plans from the same spot each time (pure, so a
 * cache across worlds is safe; it is dropped whole when it grows large).
 */
const AREAS = new Map<string, readonly Cell[]>();

function areaOf(golem: Golem, body: GolemBody): readonly Cell[] {
  const key = `${golem.flags.map((f) => `${f.x},${f.y},${f.z}`).join(";")}|${body.reach}|${golem.at.x},${golem.at.y}`;
  const kept = AREAS.get(key);
  if (kept) return kept;
  if (AREAS.size >= 512) AREAS.clear();
  const area = workArea(golem, body);
  AREAS.set(key, area);
  return area;
}

function workArea(golem: Golem, body: GolemBody): Cell[] {
  const seen = new Set<string>();
  const cells: Cell[] = [];
  for (const flag of golem.flags) {
    for (let dy = -body.reach; dy <= body.reach; dy++) {
      for (let dx = -body.reach; dx <= body.reach; dx++) {
        const cell = { x: flag.x + dx, y: flag.y + dy, z: flag.z };
        const key = `${cell.x},${cell.y},${cell.z}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cells.push(cell);
      }
    }
  }
  const far = (cell: Cell) => Math.abs(cell.x - golem.at.x) + Math.abs(cell.y - golem.at.y);
  return cells.sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x);
}

type Plan =
  | {
      readonly kind: GolemTask["kind"];
      readonly cell: Cell;
      readonly item?: string | undefined;
      readonly count?: number | undefined;
    }
  | { readonly why: GolemWhy };

const isFarmland = (zone: ZoneDraft, cell: Cell) =>
  zone.blockDef(cell.x, cell.y, cell.z - 1)?.tags.includes("farmland") === true;

function ripeCrop(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity?.state.growable || entity.state.planter !== undefined) return false;
  if (!isFarmland(zone, cell)) return false;
  return zone.entityLoot(entity).ripe === true;
}

function dryCrop(zone: ZoneDraft, cell: Cell): boolean {
  if (!zone.entity(cell.x, cell.y, cell.z)?.state.growable || !isFarmland(zone, cell)) return false;
  return zone.blockDef(cell.x, cell.y, cell.z - 1)?.becomes?.water !== undefined;
}

const emptyFarmland = (zone: ZoneDraft, cell: Cell) =>
  isFarmland(zone, cell) && zone.isEmpty(cell.x, cell.y, cell.z);

/** The base of a grown tree: a log with no log under it. */
function trunk(zone: ZoneDraft, cell: Cell): boolean {
  const log = (z: number) => zone.blockDef(cell.x, cell.y, z)?.tags.includes("log") === true;
  return log(cell.z) && !log(cell.z - 1) && log(cell.z + 1);
}

function feederWithRoom(draft: Draft, zone: ZoneDraft, cell: Cell, stack: ItemStack): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes("feeder")) return false;
  const slots = entity.state.container?.slots;
  return (
    slots !== undefined && addStack(slots, { ...stack, count: 1 }, draft.lookups.item).left === 0
  );
}

const tagged = (draft: Draft, tag: string) => (stack: ItemStack | null) =>
  stack !== null && draft.lookups.item(stack.item)?.tags.includes(tag) === true;

/** A seed that plants a crop: tagged seed, and it places a growable piece. */
function plants(draft: Draft, stack: ItemStack | null): boolean {
  if (!stack || !tagged(draft, "seed")(stack)) return false;
  const places = draft.lookups.item(stack.item)?.places;
  return places !== undefined && draft.lookups.tileEntityDef(places) !== undefined;
}

function sapling(draft: Draft, stack: ItemStack | null): boolean {
  if (!stack) return false;
  const places = draft.lookups.item(stack.item)?.places;
  return places !== undefined && places.includes("sapling");
}

const full = (carry: Slots) => carry.every((stack) => stack !== null);
const holding = (carry: Slots) => carry.some((stack) => stack !== null);

/** The first take chest holding a stack that matches, as a plan. */
function takePlan(
  zone: ZoneDraft,
  golem: Golem,
  wants: (stack: ItemStack | null) => boolean,
): Plan | undefined {
  for (const cell of golem.take) {
    const slots = chestAt(zone, cell)?.state.container?.slots ?? [];
    if (slots.some((stack) => stack !== null && wants(stack))) return { kind: "take", cell };
  }
  return undefined;
}

/** The first put chest with room for something carried, as a plan. */
function putPlan(draft: Draft, zone: ZoneDraft, golem: Golem): Plan {
  for (const cell of golem.put) {
    const slots = chestAt(zone, cell)?.state.container?.slots;
    if (!slots) continue;
    const room = golem.carry.some(
      (stack) =>
        stack !== null && addStack(slots, { ...stack, count: 1 }, draft.lookups.item).left === 0,
    );
    if (room) return { kind: "put", cell };
  }
  return { why: "full" };
}

/** What a golem does next (5.5), or why it rests. */
function nextPlan(draft: Draft, zone: ZoneDraft, golem: Golem, body: GolemBody): Plan {
  const area = areaOf(golem, body);
  const find = (test: (cell: Cell) => boolean): Plan | undefined => {
    const cell = area.find(test);
    return cell ? { kind: "work", cell } : undefined;
  };
  const { carry } = golem;
  switch (golem.job) {
    case "harvest": {
      // A harvest gives a crop and its seeds: two free stacks, or it empties first.
      if (carry.filter((stack) => stack === null).length < 2) return putPlan(draft, zone, golem);
      const work = find((cell) => ripeCrop(draft, zone, cell));
      if (work) return work;
      return holding(carry) ? putPlan(draft, zone, golem) : { why: "nothing" };
    }
    case "plant": {
      if (!area.some((cell) => emptyFarmland(zone, cell))) return { why: "nothing" };
      if (!carry.some((stack) => plants(draft, stack))) {
        return takePlan(zone, golem, (stack) => plants(draft, stack)) ?? { why: "empty" };
      }
      return find((cell) => emptyFarmland(zone, cell)) ?? { why: "nothing" };
    }
    case "water":
      return find((cell) => dryCrop(zone, cell)) ?? { why: "nothing" };
    case "chop": {
      if (carry.filter((stack) => stack === null).length < 2) return putPlan(draft, zone, golem);
      const tree = area.find((cell) => trunk(zone, cell));
      if (!tree) return holding(carry) ? putPlan(draft, zone, golem) : { why: "nothing" };
      if (!carry.some((stack) => sapling(draft, stack))) {
        const take = takePlan(zone, golem, (stack) => sapling(draft, stack));
        if (take && !full(carry)) return take;
      }
      return { kind: "work", cell: tree };
    }
    case "feed": {
      const feed = carry.find(tagged(draft, "feed")) ?? null;
      if (!feed) return takePlan(zone, golem, tagged(draft, "feed")) ?? { why: "empty" };
      return find((cell) => feederWithRoom(draft, zone, cell, feed)) ?? { why: "nothing" };
    }
    case "carry": {
      if (!full(carry)) {
        const take = takePlan(zone, golem, () => true);
        if (take) return take;
      }
      return holding(carry) ? putPlan(draft, zone, golem) : { why: "empty" };
    }
    case "craft":
      return craftPlan(draft, zone, golem);
    case "build":
      return buildPlan(draft, zone, golem);
    default:
      // A guard works beside its builder in a dungeon (combat.ts), not at home.
      return { why: "nothing" };
  }
}

// Crafting (D-363): a workbench recipe from the take chests into the put chests.

/** True when the take chests together hold every input of a recipe. */
function inputsHeld(draft: Draft, zone: ZoneDraft, golem: Golem, recipe: string): boolean {
  const def = draft.lookups.recipe(recipe);
  if (!def) return false;
  return def.inputs.every((input) => {
    const matches = itemMatcher(draft, input.ref);
    const have = golem.take.reduce(
      (sum, cell) => sum + countWhere(chestAt(zone, cell)?.state.container?.slots ?? [], matches),
      0,
    );
    return have >= input.count;
  });
}

function craftPlan(draft: Draft, zone: ZoneDraft, golem: Golem): Plan {
  const { carry, recipe } = golem;
  const first = golem.take[0];
  if (!recipe || !first) return { why: "nothing" };
  if (!full(carry) && inputsHeld(draft, zone, golem, recipe)) return { kind: "work", cell: first };
  return holding(carry) ? putPlan(draft, zone, golem) : { why: "empty" };
}

/** Makes its recipe once: the inputs from the take chests, what it makes into its load. */
function craftOnce(draft: Draft, zone: ZoneDraft, golem: Golem, carry: Slots): Slots | undefined {
  const recipe = golem.recipe ? draft.lookups.recipe(golem.recipe) : undefined;
  if (!recipe || !inputsHeld(draft, zone, golem, recipe.id)) return undefined;
  const made = craftOutputs(draft, recipe, 1, true);
  const added = addStacks(carry, made, draft.lookups.item);
  if (added.left.length > 0) return undefined;
  for (const input of recipe.inputs) {
    const matches = itemMatcher(draft, input.ref);
    let need = input.count;
    for (const cell of golem.take) {
      if (need <= 0) break;
      const chest = chestAt(zone, cell);
      const slots = chest?.state.container?.slots ?? [];
      const take = Math.min(need, countWhere(slots, matches));
      const next = take > 0 ? takeWhere(slots, matches, take) : null;
      if (!chest || !next) continue;
      putSlots(zone, chest, next);
      need -= take;
    }
  }
  for (const stack of made) draft.count("crafted", stack.item, stack.count);
  return added.slots;
}

// Building (D-363): a home ghost's missing blocks, lowest first, as Raise does (D-244).

const AROUND = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** The ghost at home whose box stands over one of its flags. */
function ghostOf(draft: Draft, golem: Golem) {
  if (golem.zone !== HOME_ZONE) return undefined;
  return draft.ghosts.find((ghost) => {
    if (ghost.filled || ghost.zone !== HOME_ZONE) return false;
    const [w, d] = turnedSize(ghost.data, ghost.turn);
    return golem.flags.some(
      (flag) =>
        flag.x >= ghost.at.x &&
        flag.y >= ghost.at.y &&
        flag.x < ghost.at.x + w &&
        flag.y < ghost.at.y + d,
    );
  });
}

/** The item that places a block: the first in content order. */
function placerOf(draft: Draft, block: string): string | undefined {
  const base = block.split("@")[0];
  return draft.lookups.items.find((item) => item.places === base)?.id;
}

/** The cells a ghost still lacks that a golem could lay now, lowest first, with their item. */
function buildable(draft: Draft, zone: ZoneDraft, golem: Golem): { cell: Cell; item: string }[] {
  const ghost = ghostOf(draft, golem);
  const source = ghost ? draftSource(draft, HOME_ZONE) : undefined;
  if (!ghost || !source) return [];
  const found: { cell: Cell; item: string }[] = [];
  const missing = ghostMissing(source, ghost)
    .filter((one) => one.block !== undefined)
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  for (const one of missing) {
    const item = placerOf(draft, one.block as string);
    if (!item || !zone.isEmpty(one.x, one.y, one.z)) continue;
    const held = AROUND.some(
      ([dx, dy, dz]) => blockAt(zone.grid, one.x + dx, one.y + dy, one.z + dz) !== 0,
    );
    if (!held) continue;
    const cell = { x: one.x, y: one.y, z: one.z };
    if (
      draft
        .sortedPlayers(zone.id)
        .some((p) => bodyOverlapsCell(p.body, cell.x, cell.y, cell.z, draft.config))
    )
      continue;
    found.push({ cell, item });
  }
  return found;
}

function buildPlan(draft: Draft, zone: ZoneDraft, golem: Golem): Plan {
  const cells = buildable(draft, zone, golem);
  if (cells.length === 0) return { why: "nothing" };
  for (const one of cells) {
    if (golem.carry.some((stack) => stack?.item === one.item))
      return { kind: "work", cell: one.cell };
  }
  if (full(golem.carry)) return putPlan(draft, zone, golem);
  for (const one of cells) {
    const take = takePlan(zone, golem, (stack) => stack?.item === one.item);
    if (take && "cell" in take) return { ...take, item: one.item, count: 64 };
  }
  return { why: "empty" };
}

/** Lays one missing block of its ghost at the cell from its load. */
function buildOnce(
  draft: Draft,
  zone: ZoneDraft,
  golem: Golem,
  cell: Cell,
  carry: Slots,
): Slots | undefined {
  const one = buildable(draft, zone, golem).find(
    (found) => found.cell.x === cell.x && found.cell.y === cell.y && found.cell.z === cell.z,
  );
  if (!one) return undefined;
  const left = takeWhere(carry, (id) => id === one.item, 1);
  const ghost = ghostOf(draft, golem);
  const source = ghost ? draftSource(draft, HOME_ZONE) : undefined;
  const block =
    ghost && source
      ? ghostMissing(source, ghost).find((c) => c.x === cell.x && c.y === cell.y && c.z === cell.z)
          ?.block
      : undefined;
  if (!left || !block) return undefined;
  zone.setBlock(cell.x, cell.y, cell.z, block);
  draft.count("placed", one.item);
  return left;
}

// Program cards (call 37, D-363)

/** Whether a step's condition holds: a signal beside the bench, or a stock run low. */
function stepHolds(draft: Draft, zone: ZoneDraft, golem: Golem, step: ProgramStep): boolean {
  const cond = step.if;
  if (!cond) return true;
  if (cond.kind === "signal") {
    const { bench } = golem;
    return AROUND.some(([dx, dy, dz]) => {
      const piece = zone.entity(bench.x + dx, bench.y + dy, bench.z + dz);
      return (piece?.state.signal?.value ?? 0) > 0;
    });
  }
  const have = golem.put.reduce(
    (sum, cell) =>
      sum + countWhere(chestAt(zone, cell)?.state.container?.slots ?? [], (id) => id === cond.item),
    0,
  );
  return have < cond.below;
}

/**
 * The next step of a golem's program (D-363): what to walk to, a wait, or why
 * it rests. The step counter moves on as a step is planned, so a step that
 * cannot be done never holds the loop up for good.
 */
function programPlan(
  draft: Draft,
  zone: ZoneDraft,
  golem: Golem,
  body: GolemBody,
  steps: readonly ProgramStep[],
): { plan: Plan | { wait: number }; pc: number } {
  let pc = golem.pc ?? 0;
  for (let tries = 0; tries < steps.length; tries++) {
    const step = steps[pc % steps.length];
    pc = (pc + 1) % steps.length;
    if (!step || !stepHolds(draft, zone, golem, step)) continue;
    switch (step.op) {
      case "go": {
        const flag = golem.flags[step.flag];
        if (flag) return { plan: { kind: "go", cell: flag }, pc };
        continue;
      }
      case "take": {
        if (full(golem.carry)) continue;
        const take = takePlan(zone, golem, (stack) => stack?.item === step.item);
        if (take && "cell" in take)
          return { plan: { ...take, item: step.item, count: step.count }, pc };
        continue;
      }
      case "put":
        if (!holding(golem.carry)) continue;
        return { plan: putPlan(draft, zone, golem), pc };
      case "job":
        return { plan: nextPlan(draft, zone, golem, body), pc };
      case "wait":
        return { plan: { wait: ticks(step.sec) }, pc };
    }
  }
  return { plan: { why: "nothing" }, pc };
}

/** Does the task it walked to. False when the cell no longer needs it. */
function doTask(draft: Draft, zone: ZoneDraft, golem: Golem, task: GolemTask): Golem | undefined {
  const { cell } = task;
  const lookup = draft.lookups.item;
  if (task.kind === "go") return golem;
  if (task.kind === "take") {
    const chest = chestAt(zone, cell);
    const slots = chest?.state.container?.slots ?? [];
    const wants = task.item
      ? (stack: ItemStack | null) => stack?.item === task.item
      : golem.job === "plant"
        ? (stack: ItemStack | null) => plants(draft, stack)
        : golem.job === "feed"
          ? tagged(draft, "feed")
          : golem.job === "chop"
            ? (stack: ItemStack | null) => sapling(draft, stack)
            : (stack: ItemStack | null) => stack !== null;
    const slot = slots.findIndex(wants);
    const found = slots[slot];
    if (!chest || !found) return undefined;
    const stack = { ...found, count: Math.min(found.count, task.count ?? found.count) };
    const added = addStack(golem.carry, stack, lookup);
    const moved = stack.count - added.left;
    if (moved <= 0) return undefined;
    const taken = takeFromSlot(slots, slot, moved);
    if (!taken) return undefined;
    putSlots(zone, chest, taken.slots);
    return { ...golem, carry: added.slots };
  }
  if (task.kind === "put") {
    const chest = chestAt(zone, cell);
    if (!chest) return undefined;
    // A carry golem's delivery is its step of work: it draws power and counts (D-373).
    const carrying = golem.job === "carry" && !golem.card;
    if (carrying && !power(draft, zone, golem, true)) return undefined;
    const carried = golem.carry.filter((stack) => stack !== null);
    const added = addStacks(chest.state.container?.slots ?? [], carried, lookup);
    if (
      added.left.length === carried.length &&
      carried.every((s, i) => s.count === added.left[i]?.count)
    )
      return undefined;
    putSlots(zone, chest, added.slots);
    const carry = addStacks(emptySlots(golem.carry.length), added.left, lookup).slots;
    if (!carrying) return { ...golem, carry };
    draft.count("golem_jobs", "carry");
    return { ...golem, carry, steps: golem.steps + 1 };
  }
  // A step of work draws its power.
  if (!power(draft, zone, golem, true)) return undefined;
  let carry = golem.carry;
  const store = (stacks: ItemStack[]) => {
    const added = addStacks(carry, stacks, lookup);
    if (added.left.length > 0) return false;
    carry = added.slots;
    return true;
  };
  switch (golem.job) {
    case "harvest":
      if (!ripeCrop(draft, zone, cell) || !harvestCropInto(draft, zone, cell, store))
        return undefined;
      break;
    case "plant": {
      const slot = carry.findIndex((stack) => plants(draft, stack));
      const seed = carry[slot];
      const places = seed ? draft.lookups.item(seed.item)?.places : undefined;
      const te = places ? draft.lookups.tileEntityDef(places) : undefined;
      if (!seed || !te || !emptyFarmland(zone, cell)) return undefined;
      const taken = takeFromSlot(carry, slot, 1);
      if (!taken) return undefined;
      carry = taken.slots;
      const planted = createTileEntity(te, cell.x, cell.y, cell.z);
      zone.putEntity(planted);
      startGrowth(draft, zone, planted);
      draft.count("planted", seed.item);
      break;
    }
    case "water": {
      const wet = zone.blockDef(cell.x, cell.y, cell.z - 1)?.becomes?.water;
      if (!wet || !dryCrop(zone, cell)) return undefined;
      zone.setBlock(cell.x, cell.y, cell.z - 1, wet);
      const crop = zone.entity(cell.x, cell.y, cell.z);
      if (crop?.state.growable?.thirsty) growCrop(draft, zone, crop);
      break;
    }
    case "chop": {
      if (!trunk(zone, cell)) return undefined;
      const drops: ItemStack[] = [];
      for (let z = cell.z; z < cell.z + 16; z++) {
        const def = zone.blockDef(cell.x, cell.y, z);
        if (!def?.tags.includes("log")) break;
        zone.removeBlock(cell.x, cell.y, z);
        draft.count("broken", def.id);
        drops.push(...zone.roll(def.drops, def.id));
      }
      const added = addStacks(carry, drops, lookup);
      carry = added.slots;
      // What does not fit falls where the tree stood: nothing is lost.
      if (added.left.length > 0)
        zone.spawnDrops(added.left, cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
      const slot = carry.findIndex((stack) => sapling(draft, stack));
      const held = carry[slot];
      const places = held ? draft.lookups.item(held.item)?.places : undefined;
      const te = places ? draft.lookups.tileEntityDef(places) : undefined;
      if (held && te && zone.isEmpty(cell.x, cell.y, cell.z)) {
        const taken = takeFromSlot(carry, slot, 1);
        if (taken) {
          carry = taken.slots;
          const planted = createTileEntity(te, cell.x, cell.y, cell.z);
          zone.putEntity(planted);
          startGrowth(draft, zone, planted);
        }
      }
      break;
    }
    case "feed": {
      const slot = carry.findIndex(tagged(draft, "feed"));
      const feed = carry[slot];
      const feeder = zone.entity(cell.x, cell.y, cell.z);
      const slots = feeder?.state.container?.slots;
      if (!feed || !feeder || !slots) return undefined;
      const added = addStack(slots, feed, lookup);
      const moved = feed.count - added.left;
      if (moved <= 0) return undefined;
      putSlots(zone, feeder, added.slots);
      const taken = takeFromSlot(carry, slot, moved);
      if (taken) carry = taken.slots;
      break;
    }
    case "craft": {
      const made = craftOnce(draft, zone, golem, carry);
      if (!made) return undefined;
      carry = made;
      break;
    }
    case "build": {
      const left = buildOnce(draft, zone, golem, cell, carry);
      if (!left) return undefined;
      carry = left;
      break;
    }
    default:
      return undefined;
  }
  draft.count("golem_jobs", golem.job);
  return { ...golem, carry, steps: golem.steps + 1 };
}

/** Puts a golem at its bench to rest, saying why, and looks again later. */
function rest(draft: Draft, zone: ZoneDraft, golem: Golem, why: GolemWhy, wait: number): void {
  const at = benchStand(draft, zone, golem.bench);
  const changed =
    golem.why !== why || golem.at.x !== at.x || golem.at.y !== at.y || golem.at.h !== at.h;
  const next: Golem = { ...golem, why, at, task: undefined };
  if (changed || golem.task) setGolem(draft, next, golem.id);
  zone.schedule({
    atTick: draft.tick + wait,
    key: golemKey(golem.id),
    kind: "golem",
    golem: golem.id,
  });
}

/** A golem's event (6.5): it does what it walked to do, then plans and walks to the next. */
export function golemEvent(draft: Draft, zone: ZoneDraft, id: string): void {
  const found = draft.golems.find((one) => one.id === id);
  if (!found || found.zone !== zone.id) return;
  let golem: Golem = found;
  const body = golemBody(golem.body);
  // A bench broken under it: its body, its core and its load fall where the bench stood.
  if (zone.entity(golem.bench.x, golem.bench.y, golem.bench.z)?.def !== BENCH || !body) {
    const { bench } = golem;
    zone.spawnDrops(everything(golem), bench.x + 0.5, bench.y + 0.5, 2 * bench.z);
    setGolem(draft, null, id);
    return;
  }
  if (golem.task) {
    const task = golem.task;
    const done = doTask(draft, zone, golem, task);
    golem = { ...(done ?? golem), at: task.stand, task: undefined };
    setGolem(draft, golem, id);
  }
  const { golems, time } = draft.balance;
  const idle = ticks(golems.idleSec);
  const hour = hourOf(draft);
  if (hour >= golems.sleep[0] || hour < golems.sleep[1]) {
    const dayEnds = time.hoursPerDay * time.ticksPerHour;
    const wait = Math.max(idle, dayEnds - draft.clock.tickOfDay);
    return rest(draft, zone, golem, "asleep", draft.catchUpEnd !== null ? idle : wait);
  }
  const steps = programOf(golem.card);
  let plan: Plan;
  if (steps?.length) {
    const next = programPlan(draft, zone, golem, body, steps);
    golem = { ...golem, pc: next.pc };
    setGolem(draft, golem, id);
    if ("wait" in next.plan) {
      zone.schedule({
        atTick: draft.tick + Math.max(1, next.plan.wait),
        key: golemKey(id),
        kind: "golem",
        golem: id,
      });
      return;
    }
    plan = next.plan;
  } else plan = nextPlan(draft, zone, golem, body);
  if ("why" in plan) return rest(draft, zone, golem, plan.why, idle);
  if (plan.kind === "work" && !power(draft, zone, golem, false))
    return rest(draft, zone, golem, "no_power", idle);
  // It works from beside the cell: a crop, a trunk or a chest stands in it.
  const path = golemPath(draft, zone, golem.at, plan.cell, true);
  if (!path) return rest(draft, zone, golem, "no_path", idle);
  // The Mason's perk: build jobs a quarter faster while one is in the zone (v0.9, 5.12).
  const mason = golem.job === "build" ? perkInZone(draft, zone.id, "golemBuild") : 1;
  const sec = (path.steps / body.speed + golems.workSec) / (golemPace(draft, golem) * mason);
  const task: GolemTask = {
    kind: plan.kind,
    cell: plan.cell,
    stand: path.stand,
    ...(plan.item ? { item: plan.item, count: plan.count } : {}),
  };
  setGolem(draft, { ...golem, task, why: undefined }, id);
  zone.schedule({
    atTick: draft.tick + Math.max(1, ticks(sec)),
    key: golemKey(id),
    kind: "golem",
    golem: id,
  });
}
