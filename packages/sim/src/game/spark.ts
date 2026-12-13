import type { ComponentDef } from "@azalea/content";
import { dynamoAsk, dynamoGive, isDynamo as isNectarDynamo, noteDynamo } from "./dynamo";
import { SIM_TICK_RATE } from "../context";
import { cellKey } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { cardSpark } from "./cards";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { settleFluidsAround } from "./fluids";
import { patternCells } from "./foundry";
import { hourNow, inHours } from "./fields";
import { addStack, takeFromSlot } from "./inventory";
import { reaches } from "./skills";
import { placeOf, regionOf } from "./sky";
import type { Cell, GameReject, Player } from "./state";

/**
 * Spark, the second network of engine 4 (docs/27-milestone-v0.6-spec.md, 5.2,
 * 6.1 and 6.2, D-205). Generators, cables, connectors, transformers,
 * capacitors and machines are tile entities with a `networkNode` on
 * `network.spark`. A piece joins the Spark pieces on its four sides; a
 * connector also joins the connectors its wires run to, and the pieces beside
 * the poles it stands on. A transformer joins nothing by itself: it passes
 * Spark between the networks beside it, up to the lower of its two caps.
 *
 * A network is solved only when something about it changes, as Torque is
 * (D-155), and nothing here keeps a tick: a capacitor's fill is read from the
 * time of its event, and a stirling burns while its event is due, so a frozen
 * zone counts no gap (D-110).
 */

export const SPARK = "network.spark";

type NodeDef = Extract<ComponentDef, { kind: "networkNode" }>;
type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const keyOf = (prefix: string, cell: Cell) => `${prefix}:${cell.x},${cell.y},${cell.z}`;
const storeKey = (cell: Cell) => keyOf("spark", cell);
const burnKey = (cell: Cell) => keyOf("burn", cell);
const steamKey = (cell: Cell) => keyOf("steam", cell);
const procKey = (cell: Cell) => keyOf("proc", cell);
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** The Spark node of a tile entity (a dynamo also has a Torque one), if it has one. */
export function sparkNode(zone: ZoneDraft, entity: TileEntity | undefined): NodeDef | undefined {
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!def) return undefined;
  // Defs never change, so each one's node is found once (a network walk asks for every piece's).
  let node = nodeOfDef.get(def);
  if (node === undefined) {
    node =
      def.components.find(
        (one): one is NodeDef => one.kind === "networkNode" && one.network === SPARK,
      ) ?? null;
    nodeOfDef.set(def, node);
  }
  return node ?? undefined;
}
const nodeOfDef = new WeakMap<object, NodeDef | null>();

/** True for a machine that draws Spark while it runs. */
export function onSpark(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return sparkNode(zone, entity)?.role === "consumer";
}

/** True for a dynamo: a Torque sink that always draws, and a Spark source. */
export function isDynamo(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return sparkNode(zone, entity)?.drive === "torque";
}

/** What a network walk asks of a piece's def, found once per def: a pole, a connector. */
const shapeOfDef = new WeakMap<object, { pole: boolean; connector: boolean }>();
function shapeOf(zone: ZoneDraft, entity: TileEntity | undefined) {
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!def) return undefined;
  let shape = shapeOfDef.get(def);
  if (!shape) {
    shape = {
      pole: def.tags.includes("pole"),
      connector: def.tags.includes("connector") && sparkNode(zone, entity) !== undefined,
    };
    shapeOfDef.set(def, shape);
  }
  return shape;
}
const isPole = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  shapeOf(zone, entity)?.pole === true;
const isConnector = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  shapeOf(zone, entity)?.connector === true;
const isTransformer = (node: NodeDef | undefined) => node?.joins !== undefined;

/** The connector at the top of a column of poles, from any pole in it. */
function poleTop(zone: ZoneDraft, pole: TileEntity): TileEntity | undefined {
  let z = pole.z + 1;
  while (isPole(zone, zone.entity(pole.x, pole.y, z))) z++;
  const top = zone.entity(pole.x, pole.y, z);
  return isConnector(zone, top) ? top : undefined;
}

/** The Spark pieces one piece joins: its sides, its wires, and through poles. */
function joined(zone: ZoneDraft, entity: TileEntity): TileEntity[] {
  const out: TileEntity[] = [];
  const beside = (cell: Cell) => {
    for (const [dx, dy] of SIDES) {
      const next = zone.entity(cell.x + dx, cell.y + dy, cell.z);
      if (!next) continue;
      if (sparkNode(zone, next)) out.push(next);
      else if (isPole(zone, next)) {
        const top = poleTop(zone, next);
        if (top && !sameCell(top, entity)) out.push(top);
      }
    }
  };
  beside(entity);
  if (isConnector(zone, entity)) {
    for (const wire of entity.state.wires ?? []) {
      const end = zone.entity(wire.x, wire.y, wire.z);
      if (isConnector(zone, end) && end) out.push(end);
    }
    // A connector on a pole carries the line down to what stands beside the pole.
    for (let z = entity.z - 1; isPole(zone, zone.entity(entity.x, entity.y, z)); z--) {
      beside({ x: entity.x, y: entity.y, z });
    }
  }
  return out;
}

interface Net {
  readonly members: readonly TileEntity[];
  /** Transformers beside the network, by their cell key. */
  readonly transformers: readonly TileEntity[];
}

/**
 * The networks a zone draft has found, by the cell key of each member, kept
 * while no tile entity in the zone comes, goes or changes kind and no wire is
 * strung or cut (a wire counts as a change of shape).
 */
const found = new WeakMap<ZoneDraft, { shapes: number; nets: Map<string, Net> }>();

/** Every Spark piece joined to a first one that is not a transformer. */
function networkOf(zone: ZoneDraft, first: TileEntity): Net {
  let known = found.get(zone);
  if (!known || known.shapes !== zone.entityShapes) {
    known = { shapes: zone.entityShapes, nets: new Map() };
    found.set(zone, known);
  }
  const firstKey = cellKey(first.x, first.y, first.z);
  const cached = known.nets.get(firstKey);
  if (cached) return cached;
  const members: TileEntity[] = [first];
  const transformers: TileEntity[] = [];
  const seen = new Set([firstKey]);
  for (let at = 0; at < members.length; at++) {
    for (const next of joined(zone, members[at] as TileEntity)) {
      const key = cellKey(next.x, next.y, next.z);
      if (seen.has(key)) continue;
      seen.add(key);
      if (isTransformer(sparkNode(zone, next))) transformers.push(next);
      else members.push(next);
    }
  }
  const net: Net = { members, transformers };
  for (const member of members) known.nets.set(cellKey(member.x, member.y, member.z), net);
  return net;
}

/** The cells of the Spark network a piece is on (the Engineer's Overdrive, v0.7). */
export function sparkMembers(zone: ZoneDraft, entity: TileEntity): Cell[] {
  return networkOf(zone, entity).members.map(cellOf);
}

// What each piece gives and holds (5.2)

/** Seconds a stirling burns one of an item. */
function burnSecOf(draft: Draft, item: string): number {
  return draft.balance.spark.burn[item] ?? draft.balance.spark.burnSec;
}

/** A solar panel's share of its rate now: daylight, the weather and the region (5.2). */
function sunOf(draft: Draft, zone: ZoneDraft): number {
  const rules = draft.balance.spark;
  if (!inHours(hourNow(draft), rules.solarHours)) return 0;
  const weather = rules.solarWeather[draft.weather.today] ?? rules.solarWeather["weather.windy"];
  const region =
    regionOf(draft, placeOf(zone)) === rules.solarRegion.region ? rules.solarRegion.mul : 1;
  return (weather ?? 0) * region;
}

/** The Storm Engine's share now: doubled in rain and in the Storm Belt (5.6). */
function stormOf(draft: Draft, zone: ZoneDraft): number {
  const rules = draft.balance.stormEngine;
  const stormy =
    draft.weather.today === "weather.rain" || regionOf(draft, placeOf(zone)) === rules.region;
  return stormy ? rules.stormMul : 1;
}

/**
 * A formed Steam Turbine starts its next cycle of steam (5.6, D-223): its
 * boiler's inlet gives a cycle's water and its firebox a cycle's magma, or a
 * fuel burning or lit now. Returns true when it steams.
 */
function steamUp(draft: Draft, zone: ZoneDraft, turbine: TileEntity): boolean {
  const formed = turbine.state.formed;
  const controller = componentOf(zone.entityDef(turbine), "multiblockController");
  const pattern = controller ? draft.lookups.pattern(controller.pattern) : undefined;
  if (!formed || !pattern) return false;
  const rules = draft.balance.turbine;
  const pieces = patternCells(pattern, turbine, formed.rotation)
    .map(({ cell }) => zone.entity(cell.x, cell.y, cell.z))
    .filter((one): one is TileEntity => one !== undefined);
  const accepts = (entity: TileEntity, fluid: string) =>
    componentOf(zone.entityDef(entity), "tank")?.accepts.includes(fluid) === true;
  const inlet = pieces.find((one) => accepts(one, "fluid.water"));
  const firebox = pieces.find((one) => accepts(one, "fluid.magma"));
  if (!inlet || !firebox) return false;
  const water = Math.round((rules.waterPerMin * rules.cycleSec) / 60);
  const tank = inlet.state.tank;
  if (!tank || tank.fluid !== "fluid.water" || tank.mb < water) return false;
  const magma = firebox.state.tank;
  const molten = magma?.fluid === "fluid.magma" && magma.mb >= rules.magmaPerCycle;
  if (molten) {
    const mb = magma.mb - rules.magmaPerCycle;
    zone.putEntity({
      ...firebox,
      state: { ...firebox.state, tank: { fluid: mb > 0 ? magma.fluid : null, mb } },
    });
  } else if (!zone.hasEvent(burnKey(firebox)) && !light(draft, zone, firebox)) {
    return false;
  }
  const left = tank.mb - water;
  zone.putEntity({
    ...inlet,
    state: { ...inlet.state, tank: { fluid: left > 0 ? tank.fluid : null, mb: left } },
  });
  zone.schedule({
    atTick: zone.after(rules.cycleSec),
    key: steamKey(turbine),
    kind: "spark",
    ...cellOf(turbine),
  });
  // The inlet, and the firebox if magma left it, fill again from their pipes (6.4).
  settleFluidsAround(draft, zone, [cellOf(inlet), cellOf(firebox)]);
  return true;
}

/** What a generator gives now, in SP. */
export function sparkOutput(draft: Draft, zone: ZoneDraft, entity: TileEntity): number {
  const node = sparkNode(zone, entity);
  if (node?.role !== "producer") return 0;
  const rate = node.rate ?? 0;
  switch (node.drive) {
    case "torque":
      return rate * (entity.state.torque?.share ?? 0);
    case "fuel":
      return zone.hasEvent(burnKey(entity)) ? rate : 0;
    case "sun":
      return rate * sunOf(draft, zone);
    // A turbine turns through a cycle of steam; the Storm Engine whenever it stands (5.6).
    case "steam":
      return entity.state.formed && zone.hasEvent(steamKey(entity)) ? rate : 0;
    case "storm":
      return entity.state.formed ? rate * stormOf(draft, zone) : 0;
    default:
      return rate;
  }
}

/** A capacitor's SP-seconds now: read from when its event says it is full or empty. */
export function storedNow(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  capacity: number,
): number {
  const store = entity.state.store;
  if (!store) return 0;
  const clamp = (value: number) => Math.min(capacity, Math.max(0, value));
  if (store.rate === 0) return clamp(store.stored);
  const due = zone.eventTick(storeKey(entity));
  if (due === undefined) return clamp(store.stored);
  const sec = Math.max(0, due - draft.tick) / SIM_TICK_RATE;
  return clamp(store.rate > 0 ? capacity - store.rate * sec : -store.rate * sec);
}

/** A stirling lights its next fuel, if it holds some. Returns true when it did. */
function light(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const slots = entity.state.container?.slots ?? [];
  const index = slots.findIndex((stack) => stack !== null);
  const stack = slots[index];
  if (!stack) return false;
  const taken = takeFromSlot(slots, index, 1);
  if (!taken) return false;
  zone.putEntity(
    { ...entity, state: { ...entity.state, container: { slots: taken.slots } } },
    "container",
  );
  zone.schedule({
    atTick: zone.after(burnSecOf(draft, stack.item)),
    key: burnKey(entity),
    kind: "spark",
    ...cellOf(entity),
  });
  return true;
}

// Solving (6.1)

interface Solved {
  readonly net: Net;
  supply: number;
  demand: number;
  readonly cap: number;
  readonly given: Map<TileEntity, number>;
  readonly stores: { entity: TileEntity; capacity: number }[];
  readonly capacity: number;
  readonly held: number;
}

/** Supply, demand, caps and stores of one network, lighting a stirling it needs. */
function measure(draft: Draft, zone: ZoneDraft, net: Net): Solved {
  let demand = 0;
  let cap = Infinity;
  const stores: { entity: TileEntity; capacity: number }[] = [];
  const stirlings: TileEntity[] = [];
  const turbines: TileEntity[] = [];
  // Read every piece as it is now: a network found earlier in the step keeps old copies.
  for (const listed of net.members) {
    const entity = zone.entity(listed.x, listed.y, listed.z) ?? listed;
    const node = sparkNode(zone, entity);
    if (!node) continue;
    if (node.tier !== undefined) {
      cap = Math.min(cap, draft.balance.spark.tierCap[node.tier - 1] ?? Infinity);
    }
    // A machine asks while it works, a pump while it fills (v0.6, 6.4), a
    // Foundry socket always; a machine the Charge Glove powered asks nothing (6.11).
    const asking =
      entity.state.processor?.recipe != null ||
      entity.state.pumping === true ||
      componentOf(zone.entityDef(entity), "fixture")?.role === "socket_power";
    if (node.role === "consumer" && asking && !charged(draft, entity)) {
      // Speed cards ask more, efficiency cards less (v0.6, 6.3).
      demand += (node.rate ?? 0) * cardSpark(draft, entity);
    }
    if (node.role === "storage") stores.push({ entity, capacity: node.capacity ?? 0 });
    if (node.drive === "fuel") stirlings.push(entity);
    if (node.drive === "steam") turbines.push(entity);
  }
  const capacity = stores.reduce((sum, one) => sum + one.capacity, 0);
  const held = stores.reduce(
    (sum, one) => sum + storedNow(draft, zone, one.entity, one.capacity),
    0,
  );
  // A stirling lights only while something on its network wants Spark, so no
  // fuel burns for nothing; a piece already burning burns out.
  if (demand > 0 || held < capacity) {
    for (const stirling of stirlings) {
      if (!zone.hasEvent(burnKey(stirling))) light(draft, zone, stirling);
    }
    // A turbine steams only while it is wanted, so no water or fuel goes for nothing.
    for (const turbine of turbines) {
      if (!zone.hasEvent(steamKey(turbine))) steamUp(draft, zone, turbine);
    }
  }
  let supply = 0;
  const given = new Map<TileEntity, number>();
  for (const listed of net.members) {
    const entity = zone.entity(listed.x, listed.y, listed.z) ?? listed;
    if (sparkNode(zone, entity)?.role !== "producer") continue;
    const sp = sparkOutput(draft, zone, entity);
    given.set(listed, sp);
    supply += sp;
  }
  // A Nectar Dynamo gives what its network is short, or takes what it has to spare (5.6).
  for (const listed of net.members) {
    const entity = zone.entity(listed.x, listed.y, listed.z) ?? listed;
    if (!isNectarDynamo(zone, entity)) continue;
    if (entity.state.dynamo?.toNectar === true) {
      const ask = dynamoAsk(draft, zone, entity, Math.min(supply, cap) - demand);
      demand += ask;
      noteDynamo(zone, entity, ask);
    } else {
      const short = Math.max(0, demand - supply) + (held < capacity ? Infinity : 0);
      const give = dynamoGive(draft, zone, entity, short);
      supply += give;
      noteDynamo(zone, entity, give);
    }
  }
  return { net, supply, demand, cap, given, stores, capacity, held };
}

/**
 * Solves the networks of the Spark pieces in or beside some cells, with the
 * networks they reach through transformers.
 */
export function solveSparkAround(draft: Draft, zone: ZoneDraft, cells: readonly Cell[]): void {
  const seeds: TileEntity[] = [];
  const looked = new Set<string>();
  const look = (x: number, y: number, z: number) => {
    const key = cellKey(x, y, z);
    if (looked.has(key)) return;
    looked.add(key);
    const entity = zone.entity(x, y, z);
    if (!entity) return;
    if (sparkNode(zone, entity)) seeds.push(entity);
    else if (isPole(zone, entity)) {
      const top = poleTop(zone, entity);
      if (top) seeds.push(top);
    }
  };
  for (const cell of cells) {
    look(cell.x, cell.y, cell.z);
    for (const [dx, dy] of SIDES) look(cell.x + dx, cell.y + dy, cell.z);
    // A connector set on a pole, or the pole under one, changes the line below or above it.
    look(cell.x, cell.y, cell.z + 1);
  }
  const done = new Set<string>();
  for (const seed of seeds) {
    const now = zone.entity(seed.x, seed.y, seed.z);
    if (!now || done.has(cellKey(now.x, now.y, now.z))) continue;
    solveGroup(draft, zone, now, done);
  }
}

/** The networks a seed reaches, through transformers, solved together. */
function solveGroup(draft: Draft, zone: ZoneDraft, seed: TileEntity, done: Set<string>): void {
  const nets: Net[] = [];
  const links: { a: number; b: number; cap: number }[] = [];
  const indexOf = new Map<Net, number>();
  const add = (entity: TileEntity): number | undefined => {
    if (isTransformer(sparkNode(zone, entity))) return undefined;
    const net = networkOf(zone, entity);
    const known = indexOf.get(net);
    if (known !== undefined) return known;
    indexOf.set(net, nets.length);
    nets.push(net);
    for (const member of net.members) done.add(cellKey(member.x, member.y, member.z));
    return nets.length - 1;
  };
  const transformersSeen = new Set<string>();
  const queue: TileEntity[] = [];
  if (isTransformer(sparkNode(zone, seed))) queue.push(seed);
  else add(seed);
  for (let at = 0; at < nets.length || queue.length > 0;) {
    if (queue.length === 0) {
      queue.push(...(nets[at] as Net).transformers);
      at++;
      continue;
    }
    const transformer = queue.shift() as TileEntity;
    const key = cellKey(transformer.x, transformer.y, transformer.z);
    if (transformersSeen.has(key)) continue;
    transformersSeen.add(key);
    done.add(key);
    const joins = sparkNode(zone, transformer)?.joins ?? [1, 1];
    const cap = draft.balance.spark.tierCap[Math.min(...joins) - 1] ?? 0;
    const sides: number[] = [];
    for (const next of joined(zone, transformer)) {
      const index = add(next);
      if (index !== undefined && !sides.includes(index)) sides.push(index);
    }
    for (let i = 1; i < sides.length; i++) {
      links.push({ a: sides[i - 1] as number, b: sides[i] as number, cap });
    }
  }

  const solved = nets.map((net) => measure(draft, zone, net));
  // A transformer passes Spark from a network with some to spare to one short
  // of it, up to its cap: a sink on one side and a source on the other.
  const room = links.map((link) => link.cap);
  for (let pass = 0; pass < links.length + 1; pass++) {
    let moved = false;
    links.forEach((link, index) => {
      for (const [from, to] of [
        [link.a, link.b],
        [link.b, link.a],
      ] as const) {
        const giver = solved[from] as Solved;
        const taker = solved[to] as Solved;
        const spare = Math.min(giver.supply, giver.cap) - giver.demand;
        const short = taker.demand - taker.supply;
        const flow = Math.min(room[index] ?? 0, spare, short);
        if (flow <= 1e-9) continue;
        room[index] = (room[index] ?? 0) - flow;
        // A sink on the giver's side, a source on the taker's.
        giver.demand += flow;
        taker.supply += flow;
        moved = true;
      }
    });
    if (!moved) break;
  }
  for (const one of solved) apply(draft, zone, one);
}

/**
 * One network (6.1): `share = min(1, (supply + drain) / demand, cap / demand)`.
 * A surplus fills the capacitors, a deficit drains them before shares fall.
 */
function apply(draft: Draft, zone: ZoneDraft, one: Solved): void {
  const { supply, demand, cap, stores, capacity, held } = one;
  let share: number;
  let rate = 0;
  const carried = Math.min(demand, cap);
  if (supply >= demand) {
    // With nothing to give and nothing stored, a machine at rest waits too, and says so.
    share = demand > 0 ? carried / demand : supply > 0 || held > 0 ? 1 : 0;
    rate = held < capacity ? Math.max(0, Math.min(supply, cap) - carried) : 0;
  } else if (held > 0) {
    share = demand > 0 ? carried / demand : 1;
    rate = Math.min(0, supply - carried);
  } else {
    share = demand > 0 ? Math.min(supply, cap) / demand : 1;
  }
  const flowing = supply > 0 || rate < 0;

  // The capacitors share the pool by their size, so all fill and empty together.
  const sec = rate > 0 ? (capacity - held) / rate : rate < 0 ? held / -rate : 0;
  const dueAt = draft.tick + Math.max(1, Math.ceil(sec * SIM_TICK_RATE));
  for (const { entity, capacity: size } of stores) {
    const part = capacity > 0 ? size / capacity : 0;
    const store = { stored: held * part, rate: rate * part };
    const was = entity.state.store;
    // What went into the capacitors since they were last solved: what Volt counts.
    const gained = store.stored - Math.min(size, Math.max(0, was?.stored ?? 0));
    if (gained >= 1) draft.count("spark_stored", entity.def, Math.floor(gained));
    const key = storeKey(entity);
    if (store.rate === 0) zone.cancel(key);
    else zone.schedule({ atTick: dueAt, key, kind: "spark", ...cellOf(entity) });
    const giving = held > 0 || store.rate > 0 ? 1 : 0;
    if (
      was?.stored === store.stored &&
      was.rate === store.rate &&
      entity.state.spark?.share === giving
    ) {
      continue;
    }
    zone.putEntity({ ...entity, state: { ...entity.state, store, spark: { share: giving } } });
  }

  for (const listed of one.net.members) {
    const entity = zone.entity(listed.x, listed.y, listed.z);
    const node = sparkNode(zone, entity);
    if (!entity || !node || node.role === "storage") continue;
    if (node.role === "consumer") {
      applyShare(
        draft,
        zone,
        entity,
        overdriven(draft, entity, charged(draft, entity) ? 1 : share),
      );
      continue;
    }
    if (node.role === "producer") {
      const mine = (one.given.get(listed) ?? 0) > 0 ? 1 : 0;
      // A generator that starts giving has run: what Volt waits for (5.1).
      if (mine === 1 && entity.state.spark?.share !== 1) draft.count("spark_runs", entity.def);
      if (entity.state.spark?.share !== mine) withShare(zone, entity, mine);
      continue;
    }
    const mine = flowing ? share : 0;
    if (entity.state.spark?.share !== mine) withShare(zone, entity, mine);
  }
}

/** A machine the Charge Glove powered runs at full share for a while (6.11). */
function charged(draft: Draft, entity: TileEntity): boolean {
  return (entity.state.charged ?? -1) > draft.tick;
}

/**
 * A Charge Glove throw at home (6.11): the machine it hits runs at full
 * share for `gloveHomeSec` with no network, and is solved again after.
 */
export function chargeMachine(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  if (sparkNode(zone, entity)?.role !== "consumer" || !entity.state.processor) return false;
  const until = draft.tick + Math.round(draft.balance.foundryIsland.gloveHomeSec * SIM_TICK_RATE);
  zone.putEntity({ ...entity, state: { ...entity.state, charged: until } });
  zone.schedule({
    atTick: until,
    key: keyOf("charge", cellOf(entity)),
    kind: "spark",
    ...cellOf(entity),
  });
  solveSparkAround(draft, zone, [cellOf(entity)]);
  return true;
}

/**
 * The share a machine works at under the Engineer's Overdrive (v0.7, 6.1):
 * half again as fast for a while, with nothing more drawn from the network.
 */
export function overdriven(draft: Draft, entity: TileEntity, share: number): number {
  const on = entity.state.processor && (entity.state.overdrive ?? -1) > draft.tick;
  return on ? share * draft.balance.callings.capstone.overdriveMul : share;
}

function withShare(zone: ZoneDraft, entity: TileEntity, share: number): TileEntity {
  const next = { ...entity, state: { ...entity.state, spark: { share } } };
  zone.putEntity(next);
  return next;
}

/**
 * A machine's share changes (6.1): the work left at the old share is worked
 * out from its done event, and its finish is set again at the new one. At
 * share 0 it waits, holding what it was making.
 */
function applyShare(draft: Draft, zone: ZoneDraft, entity: TileEntity, share: number): void {
  const proc = entity.state.processor;
  const was = entity.state.spark?.share ?? 0;
  if (!proc) {
    if (entity.state.spark?.share !== share) withShare(zone, entity, share);
    return;
  }
  const key = procKey(entity);
  const due = zone.eventTick(key);
  const known = entity.state.spark !== undefined;
  if (proc.recipe === null || (known && share === was && (due !== undefined || share === 0))) {
    if (share !== was || !known) withShare(zone, entity, share);
    return;
  }
  const left = due !== undefined ? Math.max(0, due - draft.tick) * was : (proc.left ?? 0);
  let doneAtTick: number | null = null;
  if (share > 0) {
    doneAtTick = draft.tick + Math.max(1, Math.ceil(left / share));
    zone.schedule({ atTick: doneAtTick, key, kind: "processDone", ...cellOf(entity) });
  } else {
    zone.cancel(key);
  }
  zone.putEntity({
    ...entity,
    state: { ...entity.state, spark: { share }, processor: { ...proc, left, doneAtTick } },
  });
}

/** Solves every Spark network of every zone (after a load, and as the hour or weather turns). */
export function solveAllSpark(draft: Draft, only?: (node: NodeDef) => boolean): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const cells: Cell[] = [];
    for (const entity of zone.tileEntities.values()) {
      const node = sparkNode(zone, entity);
      if (node && (!only || only(node))) cells.push(cellOf(entity));
    }
    if (cells.length > 0) solveSparkAround(draft, zone, cells);
  }
}

/** A `spark` event: a capacitor full or empty, or a stirling's fuel burnt out. */
export function sparkEvent(draft: Draft, zone: ZoneDraft, cell: Cell, key: string): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const store = entity?.state.store;
  if (entity && store && key === storeKey(cell) && store.rate !== 0) {
    const stored = store.rate > 0 ? (sparkNode(zone, entity)?.capacity ?? 0) : 0;
    zone.putEntity({ ...entity, state: { ...entity.state, store: { stored, rate: 0 } } });
  }
  solveSparkAround(draft, zone, [cell]);
}

/** After a step: the networks beside every cell whose block or tile entity changed. */
export function settleSpark(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.edited.size === 0) continue;
    const cells: Cell[] = [];
    for (const key of zone.edited) {
      const [x, y, z] = key.split(",").map(Number) as [number, number, number];
      cells.push({ x, y, z });
    }
    solveSparkAround(draft, zone, cells);
  }
}

// Wires (6.2)

/** The tier of the spool in a player's hand, if they hold one. */
function spoolTier(draft: Draft, player: Player): number | undefined {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  return use?.kind === "spool" ? use.tier : undefined;
}

/** The spool item of a tier, the first the content lists. */
function spoolOf(draft: Draft, tier: number): string | undefined {
  return draft.lookups.items.find((item) => item.use?.kind === "spool" && item.use.tier === tier)
    ?.id;
}

/** True when no solid block stands on the straight line between two connectors' tops. */
function clearLine(zone: ZoneDraft, a: Cell, b: Cell): boolean {
  const from = { x: a.x + 0.5, y: a.y + 0.5, z: a.z + 1 };
  const to = { x: b.x + 0.5, y: b.y + 0.5, z: b.z + 1 };
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(from.x + (to.x - from.x) * t);
    const y = Math.floor(from.y + (to.y - from.y) * t);
    const z = Math.floor(from.z + (to.z - from.z) * t - 1e-6);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    if (zone.blockDef(x, y, z)?.solid) return false;
  }
  return true;
}

function setWires(zone: ZoneDraft, entity: TileEntity, wires: readonly Cell[]): void {
  const state = { ...entity.state, wires };
  if (wires.length === 0) delete (state as { wires?: readonly Cell[] }).wires;
  zone.putEntity({ ...entity, state });
  // A wire changes which pieces are joined, as a piece placed does.
  zone.entityShapes++;
}

function giveBack(draft: Draft, player: Player, zone: ZoneDraft, stack: ItemStack): void {
  const me = draft.player(player.profileId) ?? player;
  const added = addStack(me.inventory, stack, draft.lookups.item);
  if (added.left < stack.count) {
    draft.setPlayer({ ...me, inventory: added.slots });
    draft.out.push({ type: "inventory", profileId: me.profileId });
  }
  if (added.left > 0) {
    zone.spawnDrops([{ ...stack, count: added.left }], me.body.x, me.body.y, me.body.h);
  }
}

/**
 * `wire` (6.2): with a spool of a tier in hand, from a connector to one of
 * the same tier within its span with a clear line between their tops. A wire
 * already between them is cut instead, and its spool comes back.
 */
export function stringWire(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  from: Cell,
  to: Cell,
): Outcome {
  const a = zone.entity(from.x, from.y, from.z);
  const b = zone.entity(to.x, to.y, to.z);
  if (!a || !b || !isConnector(zone, a) || !isConnector(zone, b) || sameCell(a, b)) {
    return "wrong_target";
  }
  if (!reaches(draft, player, to)) return "too_far";
  const tier = spoolTier(draft, player);
  if (tier === undefined) return "missing";
  const nodeA = sparkNode(zone, a);
  const nodeB = sparkNode(zone, b);
  const already = (a.state.wires ?? []).some((one) => sameCell(one, b));
  if (already) {
    setWires(
      zone,
      a,
      (a.state.wires ?? []).filter((one) => !sameCell(one, b)),
    );
    const after = zone.entity(b.x, b.y, b.z) ?? b;
    setWires(
      zone,
      after,
      (after.state.wires ?? []).filter((one) => !sameCell(one, a)),
    );
    const spool = spoolOf(draft, nodeA?.tier ?? tier);
    if (spool) giveBack(draft, player, zone, { item: spool, count: 1 });
    solveSparkAround(draft, zone, [cellOf(a), cellOf(b)]);
    return undefined;
  }
  if (nodeA?.tier !== tier || nodeB?.tier !== tier) return "wrong_tier";
  const span = nodeA.span ?? draft.balance.spark.span[tier - 1] ?? 0;
  if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > span) return "too_far";
  const most = draft.balance.spark.wiresPerConnector;
  if ((a.state.wires?.length ?? 0) >= most || (b.state.wires?.length ?? 0) >= most) {
    return "blocked";
  }
  if (!clearLine(zone, a, b)) return "no_line";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  setWires(zone, a, [...(a.state.wires ?? []), cellOf(b)]);
  const after = zone.entity(b.x, b.y, b.z) ?? b;
  setWires(zone, after, [...(after.state.wires ?? []), cellOf(a)]);
  draft.tally("wires");
  solveSparkAround(draft, zone, [cellOf(a), cellOf(b)]);
  return undefined;
}

/**
 * A connector broken: each of its wires is cut at the far end too, and gives
 * back one spool. Returns the spools, for the break to drop.
 */
export function cutWires(draft: Draft, zone: ZoneDraft, entity: TileEntity): ItemStack[] {
  const wires = entity.state.wires ?? [];
  if (wires.length === 0) return [];
  for (const wire of wires) {
    const end = zone.entity(wire.x, wire.y, wire.z);
    if (!end) continue;
    setWires(
      zone,
      end,
      (end.state.wires ?? []).filter((one) => !sameCell(one, entity)),
    );
  }
  const spool = spoolOf(draft, sparkNode(zone, entity)?.tier ?? 1);
  return spool ? [{ item: spool, count: wires.length }] : [];
}

/** Connectors and poles: true when a piece may stand on top of a pole below it (5.2). */
export function standsOnPole(
  zone: ZoneDraft,
  def: { readonly tags: readonly string[] },
  cell: Cell,
): boolean {
  if (!def.tags.includes("connector") && !def.tags.includes("pole")) return false;
  return isPole(zone, zone.entity(cell.x, cell.y, cell.z - 1));
}
