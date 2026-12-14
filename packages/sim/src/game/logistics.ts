import { startArm } from "./arms";
import { startDynamo } from "./dynamo";
import type { Facing } from "@azalea/content";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { addStack } from "./inventory";
import { filterAllows, sideAllows } from "./cards";
import { machineAt, machineTakes, startMachine } from "./machines";
import { chestAt, insertInto } from "./torque";
import type { Cell, GameReject } from "./state";

/**
 * Item ducts (docs/27-milestone-v0.6-spec.md, 5.4 and 6.4, call 22, D-215).
 * An extractor faces the container it pulls from and joins the ducts on its
 * other three sides. Every `extractSec` it pulls the first stack its filter
 * allows that some container along its ducts will take, and sends it: the
 * stack is kept on the extractor while it travels, and arrives as one event
 * after its duct distance at `transitSpeed`. A target is a chest or machine
 * beside a duct, chosen by the duct end's filter, then the highest priority,
 * then the nearest, then in turn. A stack whose target filled on the way goes
 * to the next, then back to where it came from, and otherwise waits in the
 * duct and tries again: nothing is ever dropped.
 */

type Outcome = GameReject | undefined;

export interface Transit {
  readonly id: number;
  readonly stack: ItemStack;
  readonly to: Cell;
}

const FACINGS: readonly Facing[] = ["n", "e", "s", "w"];
const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };

const ahead = (cell: Cell, facing: Facing): Cell => {
  const [dx, dy] = STEP[facing];
  return { x: cell.x + dx, y: cell.y + dy, z: cell.z };
};
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
const keyOf = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
export const extractKey = (cell: Cell) => `extract:${keyOf(cell)}`;
const ductKey = (cell: Cell, id: number) => `duct:${keyOf(cell)}:${id}`;

const isDuct = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "duct") !== undefined;
export const isExtractor = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "extractor") !== undefined;

/** A list that lets a stack through: none set lets everything through. */
function listAllows(entity: TileEntity, item: string): boolean {
  const filter = entity.state.filter;
  return !filter || filter.items.includes(item) === filter.allow;
}

/** A chest or machine an extractor's ducts can deliver to. */
interface Target {
  readonly cell: Cell;
  /** The side of the container the duct touches. */
  readonly side: Facing;
  readonly duct: TileEntity;
  readonly priority: number;
  readonly distance: number;
}

/**
 * A zone's ducts as a graph of indexes, and for each duct the chests and
 * machines beside it, worked out once per step and kept until a tile entity
 * comes, goes or changes kind (D-228). An extractor's walk then reads arrays,
 * not the zone: 40 extractors pulling on one tick walked the whole network
 * through the zone 40 times.
 */
interface DuctGraph {
  /** Each extractor's walk, by its cell and the way it faces: what its targets are made from. */
  readonly walks: Map<string, readonly Reach[]>;
  readonly index: ReadonlyMap<string, number>;
  readonly cells: readonly Cell[];
  readonly next: readonly (readonly number[])[];
  readonly ends: readonly (readonly { cell: Cell; key: string; side: Facing }[])[];
}

/** A container an extractor's ducts reach: through which duct, from which side, how far. */
interface Reach {
  readonly cell: Cell;
  readonly side: Facing;
  readonly duct: number;
  readonly distance: number;
}

const graphs = new WeakMap<ZoneDraft, { shapes: number; graph: DuctGraph }>();

function ductGraph(zone: ZoneDraft): DuctGraph {
  const known = graphs.get(zone);
  if (known && known.shapes === zone.entityShapes) return known.graph;
  const index = new Map<string, number>();
  const cells: Cell[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (!isDuct(zone, entity)) continue;
    index.set(keyOf(entity), cells.length);
    cells.push(cellOf(entity));
  }
  const next: number[][] = [];
  const ends: { cell: Cell; key: string; side: Facing }[][] = [];
  for (const cell of cells) {
    const joined: number[] = [];
    const beside: { cell: Cell; key: string; side: Facing }[] = [];
    for (const facing of FACINGS) {
      const to = ahead(cell, facing);
      const key = keyOf(to);
      const duct = index.get(key);
      if (duct !== undefined) joined.push(duct);
      else if (machineAt(zone, to) || chestAt(zone, to)) {
        beside.push({ cell: to, key, side: BACK[facing] });
      }
    }
    next.push(joined);
    ends.push(beside);
  }
  const graph = { walks: new Map<string, readonly Reach[]>(), index, cells, next, ends };
  graphs.set(zone, { shapes: zone.entityShapes, graph });
  return graph;
}

/**
 * The ducts joined to an extractor, by breadth first walk, and every chest or
 * machine beside them but the one it pulls from, best first by priority and
 * then nearness.
 */
function targetsOf(zone: ZoneDraft, extractor: TileEntity): Target[] {
  const graph = ductGraph(zone);
  const facing = extractor.state.facing ?? "s";
  const walkKey = `${keyOf(extractor)}:${facing}`;
  let reach = graph.walks.get(walkKey);
  if (!reach) {
    reach = walkFrom(graph, cellOf(extractor), facing);
    graph.walks.set(walkKey, reach);
  }
  // The ducts are read as they are now, for their filter lists and priorities.
  const targets: Target[] = [];
  for (const one of reach) {
    const cell = graph.cells[one.duct] as Cell;
    const duct = zone.entity(cell.x, cell.y, cell.z);
    if (!duct) continue;
    targets.push({
      cell: one.cell,
      side: one.side,
      duct,
      priority: duct.state.priority ?? 0,
      distance: one.distance,
    });
  }
  return targets.sort((a, b) => b.priority - a.priority || a.distance - b.distance);
}

/** The containers an extractor at `start` facing `facing` reaches, nearest first. */
function walkFrom(graph: DuctGraph, start: Cell, facing: Facing): Reach[] {
  const source = ahead(start, facing);
  const distance = new Map<number, number>();
  const queue: number[] = [];
  for (const way of FACINGS) {
    const next = ahead(start, way);
    if (same(next, source)) continue;
    const duct = graph.index.get(keyOf(next));
    if (duct === undefined || distance.has(duct)) continue;
    distance.set(duct, 1);
    queue.push(duct);
  }
  const out: Reach[] = [];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i] as number;
    const steps = distance.get(at) ?? 1;
    for (const next of graph.next[at] ?? []) {
      if (distance.has(next)) continue;
      distance.set(next, steps + 1);
      queue.push(next);
    }
    for (const end of graph.ends[at] ?? []) {
      if (same(end.cell, source) || same(end.cell, start)) continue;
      out.push({ cell: end.cell, side: end.side, duct: at, distance: steps + 1 });
    }
  }
  return out;
}

function roomFor(draft: Draft, zone: ZoneDraft, target: Target, stack: ItemStack): number {
  if (!listAllows(target.duct, stack.item)) return 0;
  const machine = machineAt(zone, target.cell);
  if (machine) {
    if (!sideAllows(machine.entity, machine.def, target.side, "in")) return 0;
    if (!machineTakes(draft, machine, stack.item)) return 0;
    return stack.count - addStack(machine.state.in, stack, draft.lookups.item).left;
  }
  const chest = chestAt(zone, target.cell);
  const slots = chest?.state.container?.slots;
  if (!chest || !slots || !filterAllows(draft, chest, stack.item)) return 0;
  return stack.count - addStack(slots, stack, draft.lookups.item).left;
}

/** The targets that take some of a stack, the best first, turning among equals. */
function takers(
  draft: Draft,
  zone: ZoneDraft,
  extractor: TileEntity,
  stack: ItemStack,
): { target: Target; room: number }[] {
  const open = targetsOf(zone, extractor)
    .map((target) => ({ target, room: roomFor(draft, zone, target, stack) }))
    .filter((one) => one.room > 0);
  const first = open[0];
  if (!first) return open;
  // Round robin among the targets as good as the best.
  const equal = open.filter(
    (one) =>
      one.target.priority === first.target.priority &&
      one.target.distance === first.target.distance,
  );
  const turn = (extractor.state.turn ?? 0) % equal.length;
  return [...equal.slice(turn), ...equal.slice(0, turn), ...open.slice(equal.length)];
}

/**
 * The one target `takers` would put first, working out room only among the
 * targets as good as the first that has any (a pull needs no more).
 */
function bestTaker(
  draft: Draft,
  zone: ZoneDraft,
  extractor: TileEntity,
  stack: ItemStack,
): { target: Target; room: number } | undefined {
  const targets = targetsOf(zone, extractor);
  let at = 0;
  let first: { target: Target; room: number } | undefined;
  for (; at < targets.length && !first; at++) {
    const target = targets[at] as Target;
    const room = roomFor(draft, zone, target, stack);
    if (room > 0) first = { target, room };
  }
  if (!first) return undefined;
  const equal = [first];
  for (; at < targets.length; at++) {
    const target = targets[at] as Target;
    if (target.priority !== first.target.priority || target.distance !== first.target.distance) {
      break;
    }
    const room = roomFor(draft, zone, target, stack);
    if (room > 0) equal.push({ target, room });
  }
  return equal[(extractor.state.turn ?? 0) % equal.length];
}

function putExtractor(zone: ZoneDraft, extractor: TileEntity): void {
  zone.putEntity(extractor, "container");
}

const transitOf = (extractor: TileEntity): readonly Transit[] => extractor.state.transit ?? [];

/** What an extractor is carrying comes out when it is broken: nothing is lost (rule 5). */
export function transitContents(entity: TileEntity): readonly ItemStack[] {
  return transitOf(entity).map((one) => one.stack);
}

/** The first stack its source can give that its filter allows and something takes. */
function pull(
  draft: Draft,
  zone: ZoneDraft,
  extractor: TileEntity,
): { stack: ItemStack; to: Target } | undefined {
  const facing = extractor.state.facing ?? "s";
  const source = ahead(cellOf(extractor), facing);
  const side = BACK[facing];
  const machine = machineAt(zone, source);
  const chest = machine ? undefined : chestAt(zone, source);
  if (machine && !sideAllows(machine.entity, machine.def, side, "out")) return undefined;
  const slots = machine ? machine.state.out : (chest?.state.container?.slots ?? []);
  for (let index = 0; index < slots.length; index++) {
    const stack = slots[index];
    if (!stack || !listAllows(extractor, stack.item)) continue;
    const best = bestTaker(draft, zone, extractor, stack);
    if (!best) continue;
    const count = Math.min(stack.count, best.room);
    const left = stack.count - count;
    const after = slots.map((one, at) =>
      at === index ? (left > 0 ? { ...stack, count: left } : null) : one,
    );
    if (machine) {
      zone.putEntity(
        {
          ...machine.entity,
          state: { ...machine.entity.state, processor: { ...machine.state, out: after } },
        },
        "container",
      );
      // A machine that stopped on a full output can go again.
      startMachine(draft, zone, source);
    } else if (chest?.state.container) {
      zone.putEntity(
        {
          ...chest,
          state: { ...chest.state, container: { ...chest.state.container, slots: after } },
        },
        "container",
      );
    }
    return { stack: { ...stack, count }, to: best.target };
  }
  return undefined;
}

/** An `extract` event: the extractor pulls a stack and sends it, then waits its time again. */
export function extractStep(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const extractor = zone.entity(cell.x, cell.y, cell.z);
  if (!isExtractor(zone, extractor) || !extractor) return;
  const { extractSec, transitSpeed } = draft.balance.logistics;
  const sent = pull(draft, zone, extractor);
  if (sent) {
    const now = zone.entity(cell.x, cell.y, cell.z) ?? extractor;
    const id = now.state.nextTransit ?? 0;
    const equalTurn = (now.state.turn ?? 0) + 1;
    putExtractor(zone, {
      ...now,
      state: {
        ...now.state,
        nextTransit: id + 1,
        turn: equalTurn,
        transit: [...transitOf(now), { id, stack: sent.stack, to: sent.to.cell }],
      },
    });
    zone.schedule({
      atTick: zone.after(sent.to.distance / transitSpeed),
      key: ductKey(cell, id),
      kind: "duct",
      ...cell,
    });
  }
  zone.schedule({
    atTick: zone.after(extractSec),
    key: extractKey(cell),
    kind: "extract",
    ...cell,
  });
}

/** Puts what it can of a stack into a target; what did not fit comes back. */
function deliver(
  draft: Draft,
  zone: ZoneDraft,
  target: Target,
  stack: ItemStack,
): ItemStack | null {
  if (!listAllows(target.duct, stack.item)) return stack;
  return insertInto(draft, zone, target.cell, stack, target.side);
}

/**
 * A `duct` event: a stack arrives. It goes into its target, then into the
 * others in order, then back to where it came from; what is left waits in the
 * duct and tries again (6.4).
 */
export function ductStep(draft: Draft, zone: ZoneDraft, cell: Cell, key: string): void {
  const extractor = zone.entity(cell.x, cell.y, cell.z);
  if (!extractor || !isExtractor(zone, extractor)) return;
  const id = Number(key.slice(key.lastIndexOf(":") + 1));
  const carried = transitOf(extractor).find((one) => one.id === id);
  if (!carried) return;
  let left: ItemStack | null = carried.stack;
  const targets = targetsOf(zone, extractor);
  const planned = targets.find((one) => same(one.cell, carried.to));
  if (planned) left = deliver(draft, zone, planned, left);
  // Only a stack its target could not take all of looks for the others.
  if (left) {
    for (const { target } of takers(draft, zone, extractor, left)) {
      if (!left) break;
      left = deliver(draft, zone, target, left);
    }
  }
  if (left) {
    // Back to where it came from (a chest; a machine's output takes nothing back).
    const facing = extractor.state.facing ?? "s";
    const source = ahead(cell, facing);
    if (!machineAt(zone, source) && chestAt(zone, source)) {
      left = insertInto(draft, zone, source, left, BACK[facing]);
    }
  }
  const delivered = carried.stack.count - (left?.count ?? 0);
  if (delivered > 0) draft.count("ducted", carried.stack.item, delivered);
  const now = zone.entity(cell.x, cell.y, cell.z) ?? extractor;
  const rest = transitOf(now).filter((one) => one.id !== id);
  const transit = left ? [...rest, { ...carried, stack: left }] : rest;
  putExtractor(zone, { ...now, state: { ...now.state, transit } });
  if (left) {
    zone.schedule({
      atTick: zone.after(draft.balance.logistics.retrySec),
      key,
      kind: "duct",
      ...cell,
    });
  }
}

/** After a step: an extractor that was placed starts pulling. */
export function settleLogistics(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    for (const cell of zone.reshaped) {
      const entity = zone.entity(cell.x, cell.y, cell.z);
      if (entity) startArm(draft, zone, entity);
      if (entity) startDynamo(zone, entity);
      if (!entity || !isExtractor(zone, entity) || zone.hasEvent(extractKey(cell))) continue;
      zone.schedule({
        atTick: zone.after(draft.balance.logistics.extractSec),
        key: extractKey(cell),
        kind: "extract",
        ...cell,
      });
    }
  }
}

/** Sets a duct end's priority (6.4). */
export function setDuctPriority(
  zone: ZoneDraft,
  cell: Cell,
  priority: number,
  range: readonly [number, number],
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !isDuct(zone, entity)) return "wrong_target";
  if (!Number.isInteger(priority) || priority < range[0] || priority > range[1])
    return "not_allowed";
  zone.putEntity({ ...entity, state: { ...entity.state, priority } });
  return undefined;
}

/** Whether a piece takes a filter list: a filter duct or an extractor (5.4). */
export function takesFilterList(zone: ZoneDraft, entity: TileEntity): boolean {
  return componentOf(zone.entityDef(entity), "duct")?.filter === true || isExtractor(zone, entity);
}

/**
 * On load: every extractor pulls again, and every stack it carries arrives
 * again, after the retry time (3.3, nothing in a duct is lost to a restart).
 */
export function refreshLogistics(draft: Draft): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const entity of [...zone.tileEntities.values()]) {
      startArm(draft, zone, entity);
      startDynamo(zone, entity);
      if (!isExtractor(zone, entity)) continue;
      const cell = cellOf(entity);
      if (!zone.hasEvent(extractKey(cell))) {
        zone.schedule({
          atTick: zone.after(draft.balance.logistics.extractSec),
          key: extractKey(cell),
          kind: "extract",
          ...cell,
        });
      }
      for (const carried of transitOf(entity)) {
        const key = ductKey(cell, carried.id);
        if (zone.hasEvent(key)) continue;
        zone.schedule({
          atTick: zone.after(draft.balance.logistics.retrySec),
          key,
          kind: "duct",
          ...cell,
        });
      }
    }
  }
}
