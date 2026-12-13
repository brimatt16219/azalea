import { isStation, sendOn } from "./rails";
import { castTurret } from "./spells";
import type { ComponentDef, Facing, TileEntityDef } from "@azalea/content";
import type { TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { pullBy } from "./contraptions";
import { hourOf } from "./friendship";
import { toggleValve } from "./fluids";
import { startMachine } from "./machines";
import { refreshBelt } from "./torque";
import type { Cell, GameReject, Player } from "./state";

/**
 * Signals and logic (docs/27-milestone-v0.6-spec.md, 5.5, 6.5, D-218).
 *
 * Once a second, a zone with signal pieces runs one pass: every sensor reads
 * the world, gates work in order of their distance from the sensors (a gate
 * whose input comes from a later gate reads that gate's value from the last
 * pass, so a loop settles), wire carries the strongest value it touches, and
 * actuators act. A holding actuator (a door, a lamp, a machine switch, a
 * switch driver) follows its input; the others act on its edges. A signal
 * never breaks or places anything.
 */

type Outcome = GameReject | undefined;
type Signal = Extract<ComponentDef, { kind: "signal" }>;

const WAYS: readonly Facing[] = ["n", "e", "s", "w"];
const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const LEFT: Readonly<Record<Facing, Facing>> = { n: "w", w: "s", s: "e", e: "n" };
const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };

const SIGNALS_KEY = "signals";
const keyOf = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
const toward = (cell: Cell, way: Facing): Cell => ({
  x: cell.x + STEP[way][0],
  y: cell.y + STEP[way][1],
  z: cell.z,
});
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });

/** Reads a zone's tile entities and their defs: a draft or a saved zone alike. */
export interface SignalView {
  entity(x: number, y: number, z: number): TileEntity | undefined;
  entityDef(entity: TileEntity): TileEntityDef | undefined;
  readonly tileEntities: ReadonlyMap<string, TileEntity>;
}

export function signalOf(
  zone: Pick<SignalView, "entityDef">,
  entity: TileEntity | undefined,
): Signal | undefined {
  return entity ? componentOf(zone.entityDef(entity), "signal") : undefined;
}

/** The pieces of a zone that take part in signals. */
function piecesOf(zone: SignalView): TileEntity[] {
  return [...zone.tileEntities.values()].filter((entity) => signalOf(zone, entity));
}

const facingOf = (entity: TileEntity): Facing => entity.state.facing ?? "s";

/** The cell a gate gives its output to. */
const frontOf = (entity: TileEntity) => toward(cellOf(entity), facingOf(entity));

/**
 * One pass's reading of the network: what each source gives, worked out on
 * demand so gates can read each other in order.
 */
class Pass {
  /** Outputs worked out this pass, of sensors and gates. */
  private readonly out = new Map<string, number>();
  /** Each wire's value, kept until an output changes (a wire of n cells read n times was n squared). */
  private readonly wireValues = new Map<number, number>();
  private readonly wireOf = new Map<string, number>();
  private readonly wires: Cell[][] = [];

  /** The zone's signal pieces by cell, so the pass reads them without the zone's lookups. */
  private readonly byKey = new Map<string, { entity: TileEntity; signal: Signal }>();

  constructor(
    readonly zone: SignalView,
    pieces: readonly TileEntity[] = piecesOf(zone),
  ) {
    for (const entity of pieces) {
      const signal = signalOf(zone, entity);
      if (signal) this.byKey.set(keyOf(entity), { entity, signal });
    }
    // Wire cells joined on their four sides on one layer are one wire.
    for (const [start, { entity, signal }] of this.byKey) {
      if (signal.role !== "wire" || this.wireOf.has(start)) continue;
      const id = this.wires.length;
      const cells: Cell[] = [];
      const queue = [cellOf(entity)];
      this.wireOf.set(start, id);
      while (queue.length > 0) {
        const cell = queue.pop() as Cell;
        cells.push(cell);
        for (const way of WAYS) {
          const next = toward(cell, way);
          const key = keyOf(next);
          if (this.wireOf.has(key)) continue;
          if (this.byKey.get(key)?.signal.role !== "wire") continue;
          this.wireOf.set(key, id);
          queue.push(next);
        }
      }
      this.wires.push(cells);
    }
  }

  /** The signal piece at a cell, if any. */
  at(cell: Cell): { entity: TileEntity; signal: Signal } | undefined {
    return this.byKey.get(keyOf(cell));
  }

  /** A sensor's or gate's output: this pass's if worked out, else the last. */
  outputOf(entity: TileEntity): number {
    return this.out.get(keyOf(entity)) ?? entity.state.signal?.value ?? 0;
  }

  /** Sets a sensor's or gate's output this pass. */
  setOut(key: string, value: number): void {
    this.out.set(key, value);
    this.wireValues.clear();
  }

  outOf(key: string): number | undefined {
    return this.out.get(key);
  }

  /** The strongest value a wire touches. */
  wireValue(id: number): number {
    const kept = this.wireValues.get(id);
    if (kept !== undefined) return kept;
    let best = 0;
    for (const cell of this.wires[id] ?? []) {
      for (const way of WAYS) {
        const found = this.at(toward(cell, way));
        if (!found) continue;
        const { entity, signal } = found;
        if (signal.role === "sensor") best = Math.max(best, this.outputOf(entity));
        else if (signal.role === "gate" && keyOf(frontOf(entity)) === keyOf(cell)) {
          best = Math.max(best, this.outputOf(entity));
        }
      }
    }
    this.wireValues.set(id, best);
    return best;
  }

  wireAt(cell: Cell): number | undefined {
    return this.wireOf.get(keyOf(cell));
  }

  /** What the piece at `from` gives to the piece at `to`, or undefined if it gives it nothing. */
  into(from: Cell, to: Cell): number | undefined {
    const found = this.at(from);
    if (!found) return undefined;
    const { entity, signal } = found;
    if (signal.role === "sensor") return this.outputOf(entity);
    if (signal.role === "wire") return this.wireValue(this.wireAt(from) ?? -1);
    if (signal.role === "gate" && keyOf(frontOf(entity)) === keyOf(to)) {
      return this.outputOf(entity);
    }
    return undefined;
  }

  /** The strongest value given to a piece from all four sides. */
  around(entity: TileEntity): number {
    const at = cellOf(entity);
    return Math.max(0, ...WAYS.map((way) => this.into(toward(at, way), at) ?? 0));
  }
}

/** A gate's inputs: behind it, on its left and on its right (undefined when nothing feeds it). */
function gateInputs(pass: Pass, gate: TileEntity) {
  const at = cellOf(gate);
  const facing = facingOf(gate);
  return {
    back: pass.into(toward(at, BACK[facing]), at),
    left: pass.into(toward(at, LEFT[facing]), at),
    right: pass.into(toward(at, RIGHT[facing]), at),
  };
}

const on = (value: number | undefined) => (value ?? 0) > 0;

/** A gate's output and memory for one pass (the table of 5.5). */
function gateStep(
  draft: Draft,
  pass: Pass,
  gate: TileEntity,
  kind: NonNullable<Signal["gate"]>,
): { value: number; mem?: number; prev?: number } {
  const max = draft.balance.signals.max;
  const { back, left, right } = gateInputs(pass, gate);
  const fed = [back, left, right].filter((one): one is number => one !== undefined);
  const set = gate.state.signalSet ?? {};
  const mem = gate.state.signal?.mem ?? 0;
  const prev = gate.state.signal?.prev ?? 0;
  const side = Math.max(left ?? 0, right ?? 0);
  switch (kind) {
    case "and":
      return { value: fed.length > 0 && fed.every((one) => one > 0) ? max : 0 };
    case "or":
      return { value: fed.some((one) => one > 0) ? max : 0 };
    case "not":
      return { value: on(back) ? 0 : max };
    case "compare": {
      const main = back ?? 0;
      const mode = set.mode ?? "greater";
      if (mode === "equal") return { value: main > 0 && main === side ? max : 0 };
      if (mode === "subtract") return { value: Math.max(0, main - side) };
      return { value: main >= side && main > 0 ? main : 0 };
    }
    case "latch": {
      // Set from the left, reset from the right; a reset wins.
      const next = on(right) ? 0 : on(left) ? 1 : mem;
      return { value: next ? max : 0, mem: next };
    }
    case "timer": {
      const period = set.period ?? draft.balance.signals.periodDefault;
      const count = (mem + 1) % period;
      return { value: count === 0 ? max : 0, mem: count };
    }
    case "counter": {
      const target = set.target ?? draft.balance.signals.targetDefault;
      const input = back ?? 0;
      const rose = input > 0 && prev === 0;
      const count = side > 0 ? 0 : Math.min(target, mem + (rose ? 1 : 0));
      return { value: count >= target ? max : 0, mem: count, prev: input };
    }
    case "pulse": {
      const input = back ?? 0;
      return { value: input > 0 && prev === 0 ? max : 0, prev: input };
    }
  }
}

/** What a sensor reads of the world this pass (5.5). */
function readSensor(
  draft: Draft,
  zone: ZoneDraft,
  sensor: TileEntity,
  reads: NonNullable<Signal["reads"]>,
): number {
  const max = draft.balance.signals.max;
  const set = sensor.state.signalSet ?? {};
  const beside = WAYS.map((way) => {
    const cell = toward(cellOf(sensor), way);
    return zone.entity(cell.x, cell.y, cell.z);
  }).filter((one): one is TileEntity => one !== undefined);
  switch (reads) {
    case "lever":
    case "button":
      return (sensor.state.signal?.mem ?? 0) > 0 ? max : 0;
    case "container": {
      let best = 0;
      for (const entity of beside) {
        const slots = entity.state.container?.slots;
        if (!slots || slots.length === 0) continue;
        const fill =
          slots.reduce((sum, stack) => {
            if (!stack) return sum;
            const most = draft.lookups.item(stack.item)?.maxStack ?? 1;
            return sum + stack.count / most;
          }, 0) / slots.length;
        best = Math.max(best, fill > 0 ? Math.max(1, Math.floor(fill * max)) : 0);
      }
      return best;
    }
    case "items": {
      if (!set.item) return 0;
      const want = set.count ?? 1;
      const held = beside.some(
        (entity) =>
          (entity.state.container?.slots ?? []).reduce(
            (sum, stack) => sum + (stack && stack.item === set.item ? stack.count : 0),
            0,
          ) >= want,
      );
      return held ? max : 0;
    }
    case "clock": {
      const [from, until] = set.hours ?? draft.balance.signals.hoursDefault;
      const hour = hourOf(draft) % 24;
      const inside = from <= until ? hour >= from && hour < until : hour >= from || hour < until;
      return inside ? max : 0;
    }
    case "weather":
      return set.weather && draft.weather.today === set.weather ? max : 0;
    case "player": {
      const reach = draft.balance.signals.playerTiles;
      const near = draft
        .sortedPlayers(zone.id)
        .some(
          (player) =>
            Math.hypot(player.body.x - (sensor.x + 0.5), player.body.y - (sensor.y + 0.5)) <= reach,
        );
      return near ? max : 0;
    }
    case "network": {
      let best = 0;
      for (const entity of beside) {
        const share = entity.state.spark?.share ?? entity.state.torque?.share;
        if (share !== undefined) best = Math.max(best, Math.round(share * max));
        const tank = entity.state.tank;
        const def = componentOf(zone.entityDef(entity), "tank");
        if (tank && def) best = Math.max(best, Math.round((tank.mb / def.capacityMb) * max));
      }
      return best;
    }
    case "crop":
      return beside.some((entity) => entity.state.growable && zone.entityLoot(entity).ripe)
        ? max
        : 0;
    case "cart": {
      const cells = new Set(WAYS.map((way) => keyOf(toward(cellOf(sensor), way))));
      return zone.carts.some((cart) => cells.has(keyOf(cart))) ? max : 0;
    }
  }
}

/** Whether a player stands in a cell. */
function someoneIn(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((one) => Math.floor(one.body.x) === cell.x && Math.floor(one.body.y) === cell.y);
}

/** What an actuator does with its input, given the last pass's (6.5). */
function act(
  draft: Draft,
  zone: ZoneDraft,
  actuator: TileEntity,
  acts: NonNullable<Signal["acts"]>,
  input: number,
  was: number,
): void {
  const at = cellOf(actuator);
  const rose = input > 0 && was === 0;
  const fell = input === 0 && was > 0;
  const beside = WAYS.map((way) => toward(at, way));
  switch (acts) {
    case "machine":
      // Holds: the machines beside it may start only while it is on.
      for (const cell of beside) {
        const machine = zone.entity(cell.x, cell.y, cell.z);
        if (!machine?.state.processor) continue;
        const off = input === 0;
        if ((machine.state.switchedOff ?? false) === off) continue;
        zone.putEntity({ ...machine, state: { ...machine.state, switchedOff: off } });
        if (!off) startMachine(draft, zone, cell);
      }
      return;
    case "reverse":
      if (!rose && !fell) return;
      for (const cell of beside) {
        const piece = zone.entity(cell.x, cell.y, cell.z);
        const def = piece ? zone.entityDef(piece) : undefined;
        if (!piece?.state.facing) continue;
        if (!componentOf(def, "belt") && !componentOf(def, "extractor")) continue;
        const turned = { ...piece, state: { ...piece.state, facing: BACK[piece.state.facing] } };
        zone.putEntity(turned);
        refreshBelt(draft, zone, turned);
      }
      return;
    case "door": {
      // Holds, but never shuts on someone standing in it.
      const open = input > 0;
      const now = zone.entity(at.x, at.y, at.z) ?? actuator;
      if ((now.state.door?.open ?? false) === open) return;
      if (!open && someoneIn(draft, zone, at)) return;
      // A Foundry logic door that has opened stays open (6.11, D-224).
      if (!open && now.state.fixture?.look === "open") return;
      zone.putEntity({ ...now, state: { ...now.state, door: { open } } });
      return;
    }
    case "lamp":
      // Its value is its light: the client draws it lit while above 0.
      return;
    case "note":
      if (rose) {
        const now = zone.entity(at.x, at.y, at.z) ?? actuator;
        zone.putEntity({ ...now, state: { ...now.state, played: (now.state.played ?? 0) + 1 } });
        draft.count("notes", actuator.def);
      }
      return;
    case "spell":
      // A spell turret casts on a rising signal (v0.9, 5.4).
      if (rose) castTurret(draft, zone, at);
      return;
    case "handle":
      if (!rose) return;
      for (const cell of beside) {
        const piece = zone.entity(cell.x, cell.y, cell.z);
        if (piece && componentOf(zone.entityDef(piece), "handle")) {
          pullBy(draft, zone, cell, "signal");
          return;
        }
      }
      return;
    case "switch":
      // Holds: straight while off, the branch while on.
      for (const cell of beside) {
        const piece = zone.entity(cell.x, cell.y, cell.z);
        if (componentOf(piece ? zone.entityDef(piece) : undefined, "track")?.shape !== "junction") {
          continue;
        }
        const branch = input > 0;
        if (!piece || (piece.state.branch ?? false) === branch) continue;
        zone.putEntity({ ...piece, state: { ...piece.state, branch } });
      }
      return;
    case "station":
      // Sends the train waiting at the station beside it on, on a rise (5.5).
      if (!rose) return;
      for (const cell of beside) {
        if (isStation(zone, zone.entity(cell.x, cell.y, cell.z))) sendOn(zone, cell);
      }
      return;
    case "valve": {
      // Opens on a rise and shuts on a fall; a hand may still turn it between.
      const now = zone.entity(at.x, at.y, at.z) ?? actuator;
      const shut = now.state.valveShut === true;
      if ((rose && shut) || (fell && !shut)) toggleValve(draft, zone, at);
      return;
    }
  }
}

/** The gates of a zone in order of their distance from the sensors, nearest first. */
function gateOrder(pass: Pass, zone: ZoneDraft, pieces: readonly TileEntity[]): TileEntity[] {
  const gates = pieces.filter((piece) => signalOf(zone, piece)?.role === "gate");
  if (gates.length === 0) return gates;
  const far = new Map<string, number>();
  const queue: Cell[] = [];
  for (const piece of pieces) {
    if (signalOf(zone, piece)?.role !== "sensor") continue;
    far.set(keyOf(piece), 0);
    queue.push(cellOf(piece));
  }
  for (let at = 0; at < queue.length; at++) {
    const cell = queue[at] as Cell;
    const steps = far.get(keyOf(cell)) ?? 0;
    for (const way of WAYS) {
      const next = toward(cell, way);
      const key = keyOf(next);
      if (far.has(key) || !pass.at(next)) continue;
      far.set(key, steps + 1);
      queue.push(next);
    }
  }
  return gates.sort((a, b) => {
    const da = far.get(keyOf(a)) ?? Infinity;
    const db = far.get(keyOf(b)) ?? Infinity;
    return da - db || a.y - b.y || a.x - b.x || a.z - b.z;
  });
}

/** One signal pass over a zone (6.5). */
export function evaluateSignals(draft: Draft, zone: ZoneDraft): number {
  const pieces = piecesOf(zone);
  if (pieces.length === 0) return 0;
  const pass = new Pass(zone, pieces);
  const memory = new Map<string, { mem?: number; prev?: number }>();

  for (const sensor of pieces) {
    const signal = signalOf(zone, sensor);
    if (signal?.role !== "sensor" || !signal.reads) continue;
    pass.setOut(keyOf(sensor), readSensor(draft, zone, sensor, signal.reads));
    // A button is pressed for one pass.
    if (signal.reads === "button" && (sensor.state.signal?.mem ?? 0) > 0) {
      memory.set(keyOf(sensor), { mem: 0 });
    }
  }
  for (const gate of gateOrder(pass, zone, pieces)) {
    const kind = signalOf(zone, gate)?.gate;
    if (!kind) continue;
    const { value, ...rest } = gateStep(draft, pass, gate, kind);
    pass.setOut(keyOf(gate), value);
    memory.set(keyOf(gate), rest);
  }

  // Every piece keeps what it holds now, for the client and the next pass.
  const acting: { entity: TileEntity; acts: NonNullable<Signal["acts"]>; input: number }[] = [];
  for (const piece of pieces) {
    const signal = signalOf(zone, piece);
    if (!signal) continue;
    const key = keyOf(piece);
    const value =
      signal.role === "wire"
        ? pass.wireValue(pass.wireAt(cellOf(piece)) ?? -1)
        : signal.role === "actuator"
          ? pass.around(piece)
          : (pass.outOf(key) ?? 0);
    const was = piece.state.signal;
    const kept = memory.get(key);
    const mem = kept?.mem ?? was?.mem;
    const prev = kept?.prev ?? was?.prev;
    const next = {
      value,
      ...(mem !== undefined ? { mem } : {}),
      ...(prev !== undefined ? { prev } : {}),
    };
    if (signal.role === "actuator" && signal.acts) {
      acting.push({ entity: piece, acts: signal.acts, input: value });
    }
    if (was?.value === next.value && was.mem === next.mem && was.prev === next.prev) continue;
    const now = zone.entity(piece.x, piece.y, piece.z) ?? piece;
    zone.putEntity({ ...now, state: { ...now.state, signal: next } });
  }
  for (const { entity, acts, input } of acting) {
    act(draft, zone, entity, acts, input, entity.state.signal?.value ?? 0);
  }
  return pieces.length;
}

/** The `signals` event: one pass, then the next a second later while pieces stand. */
export function signalsStep(draft: Draft, zone: ZoneDraft): void {
  const pieces = evaluateSignals(draft, zone);
  // An actuator may have taken a piece away; only then is the zone looked at again.
  scheduleSignals(draft, zone, pieces > 0 && zone.reshaped.length === 0);
}

function scheduleSignals(draft: Draft, zone: ZoneDraft, known = false): void {
  if (zone.hasEvent(SIGNALS_KEY)) return;
  if (!known && !piecesOf(zone).length) return;
  zone.schedule({
    atTick: zone.after(draft.balance.signals.everySec),
    key: SIGNALS_KEY,
    kind: "signals",
    x: 0,
    y: 0,
    z: 0,
  });
}

/** After a step, a zone that gained a signal piece starts its passes. */
export function settleSignals(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.reshaped.length === 0 || zone.hasEvent(SIGNALS_KEY)) continue;
    if (zone.reshaped.some((cell) => signalOf(zone, zone.entity(cell.x, cell.y, cell.z)))) {
      scheduleSignals(draft, zone);
    }
  }
}

/** On load, every zone with signal pieces runs its passes. */
export function refreshSignals(draft: Draft): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (zone) scheduleSignals(draft, zone);
  }
}

/** A lever is flipped and a button pressed by hand (5.5). */
export function flipSignal(zone: ZoneDraft, cell: Cell): Outcome {
  const piece = zone.entity(cell.x, cell.y, cell.z);
  const reads = signalOf(zone, piece)?.reads;
  if (!piece || (reads !== "lever" && reads !== "button")) return "wrong_target";
  const mem = reads === "button" ? 1 : (piece.state.signal?.mem ?? 0) > 0 ? 0 : 1;
  zone.putEntity({
    ...piece,
    state: { ...piece.state, signal: { value: piece.state.signal?.value ?? 0, mem } },
  });
  return undefined;
}

export const isFlippable = (zone: ZoneDraft, entity: TileEntity | undefined) => {
  const reads = signalOf(zone, entity)?.reads;
  return reads === "lever" || reads === "button";
};

/** Sets a sensor's or gate's settings (5.5), each in its own range. */
export function setSignal(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  change: Readonly<Record<string, unknown>>,
): Outcome {
  const piece = zone.entity(cell.x, cell.y, cell.z);
  const signal = signalOf(zone, piece);
  if (!piece || !signal) return "wrong_target";
  const balance = draft.balance.signals;
  const int = (value: unknown, low: number, high: number) =>
    typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
  const set = { ...piece.state.signalSet };
  if ("mode" in change) {
    if (signal.gate !== "compare") return "not_allowed";
    if (
      change["mode"] !== "greater" &&
      change["mode"] !== "equal" &&
      change["mode"] !== "subtract"
    ) {
      return "not_allowed";
    }
    set.mode = change["mode"];
  }
  if ("period" in change) {
    if (signal.gate !== "timer" || !int(change["period"], ...balance.period)) return "not_allowed";
    set.period = change["period"] as number;
  }
  if ("target" in change) {
    if (signal.gate !== "counter" || !int(change["target"], 1, balance.targetMax)) {
      return "not_allowed";
    }
    set.target = change["target"] as number;
  }
  if ("item" in change || "count" in change) {
    if (signal.reads !== "items") return "not_allowed";
    const item = change["item"];
    if (item !== undefined && (typeof item !== "string" || !draft.lookups.item(item))) {
      return "not_allowed";
    }
    if ("count" in change && !int(change["count"], 1, balance.countMax)) return "not_allowed";
    if (typeof item === "string") set.item = item;
    if ("count" in change) set.count = change["count"] as number;
  }
  if ("hours" in change) {
    const hours = change["hours"];
    if (signal.reads !== "clock" || !Array.isArray(hours) || hours.length !== 2) {
      return "not_allowed";
    }
    if (!int(hours[0], 0, 23) || !int(hours[1], 0, 23)) return "not_allowed";
    set.hours = [hours[0] as number, hours[1] as number];
  }
  if ("weather" in change) {
    const weather = change["weather"];
    if (
      signal.reads !== "weather" ||
      typeof weather !== "string" ||
      !draft.lookups.weather(weather)
    ) {
      return "not_allowed";
    }
    set.weather = weather;
  }
  if ("note" in change) {
    if (signal.acts !== "note" || !int(change["note"], 0, balance.notes)) return "not_allowed";
    set.note = change["note"] as number;
  }
  zone.putEntity({ ...piece, state: { ...piece.state, signalSet: set } });
  return undefined;
}

/** One piece of a network, as the probe shows it (5.5). */
export interface ProbedPiece {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly def: string;
  readonly value: number;
  /** A gate's inputs behind, left and right (null where nothing feeds it). */
  readonly inputs: readonly (number | null)[];
}

/**
 * The probe (5.5): every piece of the signal network a cell is part of,
 * joined on their four sides, with its value from the last pass and a
 * gate's inputs, nearest first. A pure read of the zone.
 */
export function probeSignals(zone: SignalView, at: Cell, most = 64): ProbedPiece[] {
  const cell = { x: at.x, y: at.y, z: at.z };
  const start = zone.entity(cell.x, cell.y, cell.z);
  if (!signalOf(zone, start)) return [];
  const pass = new Pass(zone);
  const seen = new Set([keyOf(cell)]);
  const queue: Cell[] = [cell];
  const found: ProbedPiece[] = [];
  for (let at = 0; at < queue.length && found.length < most; at++) {
    const here = queue[at] as Cell;
    const entity = zone.entity(here.x, here.y, here.z);
    const signal = signalOf(zone, entity);
    if (!entity || !signal) continue;
    const inputs =
      signal.role === "gate"
        ? Object.values(gateInputs(pass, entity)).map((one) => one ?? null)
        : signal.role === "actuator"
          ? [pass.around(entity)]
          : [];
    found.push({ ...here, def: entity.def, value: entity.state.signal?.value ?? 0, inputs });
    for (const way of WAYS) {
      const next = toward(here, way);
      const key = keyOf(next);
      if (seen.has(key) || !signalOf(zone, zone.entity(next.x, next.y, next.z))) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return found;
}

/**
 * Whether a machine is run by logic (the Logistics capstone, 5.11): a machine
 * switch beside it whose signal network holds at least one gate and one sensor.
 */
export function logicControls(zone: SignalView, at: Cell): boolean {
  for (const way of WAYS) {
    const cell = toward(at, way);
    const piece = zone.entity(cell.x, cell.y, cell.z);
    if (signalOf(zone, piece)?.acts !== "machine") continue;
    const roles = new Set(
      probeSignals(zone, cell).map((one) => {
        const entity = zone.entity(one.x, one.y, one.z);
        return signalOf(zone, entity)?.role;
      }),
    );
    if (roles.has("gate") && roles.has("sensor")) return true;
  }
  return false;
}

/** Uses the probe on a piece: the host tells only whoever looked (5.5). */
export function probe(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const pieces = probeSignals(zone, cell);
  if (pieces.length === 0) return "wrong_target";
  draft.out.push({ type: "probed", profileId: player.profileId, pieces });
  return undefined;
}
