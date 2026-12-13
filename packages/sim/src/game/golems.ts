import {
  bodyItem,
  bodyOfItem,
  coreItem,
  coreOfItem,
  golemBody,
  type GolemBody,
} from "@azalea/content";

import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { sells } from "./economy";
import { hourOf } from "./friendship";
import { growCrop, harvestCropInto, startGrowth } from "./growing";
import { addStack, addStacks, emptySlots, takeFromSlot } from "./inventory";
import { drawNectar, nectarHeld, nectarNode } from "./nectar";
import { reaches } from "./skills";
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

/** `golemSet`: the flags a golem works round and the chests it takes from and puts into. */
export function golemSet(
  draft: Draft,
  player: Player,
  id: string,
  flags: readonly Cell[],
  take: readonly Cell[],
  put: readonly Cell[],
): Outcome {
  void player;
  const golem = draft.golems.find((one) => one.id === id);
  const zone = golem ? draft.zone(golem.zone) : undefined;
  if (!golem || !zone) return "wrong_target";
  const { golems } = draft.balance;
  if (flags.length > golems.flags || take.length > golems.chests || put.length > golems.chests)
    return "not_allowed";
  if (!flags.every((cell) => zone.entity(cell.x, cell.y, cell.z)?.def === FLAG))
    return "wrong_target";
  if (![...take, ...put].every((cell) => chestAt(zone, cell) !== undefined)) return "wrong_target";
  setGolem(draft, { ...golem, flags, take, put, task: undefined }, id);
  zone.schedule({ atTick: draft.tick + 1, key: golemKey(id), kind: "golem", golem: id });
  return undefined;
}

/** `golemRecall`: its body, its core and its load back into the bag, from beside its bench. */
export function golemRecall(draft: Draft, player: Player, id: string): Outcome {
  const golem = draft.golems.find((one) => one.id === id);
  const zone = golem ? draft.zone(golem.zone) : undefined;
  if (!golem || !zone) return "wrong_target";
  if (player.zoneId !== zone.id || !reaches(draft, player, golem.bench)) return "too_far";
  const back = [...golemParts(golem), ...golem.carry.filter((stack) => stack !== null)];
  const added = addStacks(player.inventory, back, draft.lookups.item);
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
  const range = draft.balance.golems.powerTiles;
  const { bench } = golem;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const cell = { x: bench.x + dx, y: bench.y + dy, z: bench.z + dz };
        const entity = zone.entity(cell.x, cell.y, cell.z);
        if (!entity) continue;
        if (golem.power === "nectar") {
          if (nectarNode(zone, entity)?.role !== "storage") continue;
          if (nectarHeld(draft, zone, cell) < cost) continue;
          return take ? drawNectar(draft, zone, cell, cost) : true;
        }
        if (entity.state.starlight === undefined || starlightHeld(zone, cell) < cost) continue;
        if (take) drawStarlight(zone, cell, cost);
        return true;
      }
    }
  }
  return false;
}

// The work (5.5)

/** The cells round a golem's flags, out to its reach, nearest to where it stands first. */
function areaOf(golem: Golem, body: GolemBody): Cell[] {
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

type Plan = { readonly kind: GolemTask["kind"]; readonly cell: Cell } | { readonly why: GolemWhy };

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
    default:
      // Crafting, building and guarding come with 13b.
      return { why: "nothing" };
  }
}

/** Does the task it walked to. False when the cell no longer needs it. */
function doTask(draft: Draft, zone: ZoneDraft, golem: Golem, task: GolemTask): Golem | undefined {
  const { cell } = task;
  const lookup = draft.lookups.item;
  if (task.kind === "take") {
    const chest = chestAt(zone, cell);
    const slots = chest?.state.container?.slots ?? [];
    const wants =
      golem.job === "plant"
        ? (stack: ItemStack | null) => plants(draft, stack)
        : golem.job === "feed"
          ? tagged(draft, "feed")
          : golem.job === "chop"
            ? (stack: ItemStack | null) => sapling(draft, stack)
            : (stack: ItemStack | null) => stack !== null;
    const slot = slots.findIndex(wants);
    const stack = slots[slot];
    if (!chest || !stack) return undefined;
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
    const carried = golem.carry.filter((stack) => stack !== null);
    const added = addStacks(chest.state.container?.slots ?? [], carried, lookup);
    if (
      added.left.length === carried.length &&
      carried.every((s, i) => s.count === added.left[i]?.count)
    )
      return undefined;
    putSlots(zone, chest, added.slots);
    const carry = addStacks(emptySlots(golem.carry.length), added.left, lookup).slots;
    return { ...golem, carry };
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
    zone.spawnDrops(
      [...golemParts(golem), ...golem.carry.filter((stack) => stack !== null)],
      bench.x + 0.5,
      bench.y + 0.5,
      2 * bench.z,
    );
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
  const plan = nextPlan(draft, zone, golem, body);
  if ("why" in plan) return rest(draft, zone, golem, plan.why, idle);
  if (plan.kind === "work" && !power(draft, zone, golem, false))
    return rest(draft, zone, golem, "no_power", idle);
  // It works from beside the cell: a crop, a trunk or a chest stands in it.
  const path = golemPath(draft, zone, golem.at, plan.cell, true);
  if (!path) return rest(draft, zone, golem, "no_path", idle);
  const sec = (path.steps / body.speed + golems.workSec) / golemLevel(draft, golem);
  const task: GolemTask = { kind: plan.kind, cell: plan.cell, stand: path.stand };
  setGolem(draft, { ...golem, task, why: undefined }, id);
  zone.schedule({
    atTick: draft.tick + Math.max(1, ticks(sec)),
    key: golemKey(id),
    kind: "golem",
    golem: id,
  });
}
