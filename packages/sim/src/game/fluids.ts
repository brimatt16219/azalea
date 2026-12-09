import type { TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { startMachine } from "./machines";
import { solveSparkAround } from "./spark";
import type { Cell, GameReject } from "./state";

/**
 * Fluid pipes, tanks and pumps (docs/27-milestone-v0.6-spec.md, 5.4, 6.4,
 * D-216). Pipes join on their four sides; a shut valve parts them. Every
 * vessel (a tile entity with a tank) beside a pipe is on its network, and
 * fluid tanks stacked on each other join, up to `tankStack`. A network holds
 * one fluid: whenever something about it changes it is shared out again,
 * machines filled first and the rest spread over the other vessels by size,
 * so tanks across a pipe always stand level. A pump beside water puts water
 * in every `pumpSec` while its network has room, as fast as its Spark allows;
 * the water block is never used up (D-054).
 */

type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const keyOf = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
export const pumpKey = (cell: Cell) => `pump:${keyOf(cell)}`;

const pipeOf = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "pipe");
/** A pipe that passes: any pipe, or a valve that is open. */
const passes = (zone: ZoneDraft, entity: TileEntity | undefined): boolean => {
  const pipe = pipeOf(zone, entity);
  return pipe !== undefined && !(pipe.valve && entity?.state.valveShut === true);
};
const tankOf = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "tank");
const pumpOf = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "pump");
const stacks = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  entity?.def === "te.fluid_tank" && tankOf(zone, entity) !== undefined;

interface Network {
  readonly vessels: TileEntity[];
  readonly pumps: TileEntity[];
  readonly keys: Set<string>;
}

/** The fluid tanks stacked over and under one, as far as `tankStack` allows. */
function stackOf(draft: Draft, zone: ZoneDraft, tank: TileEntity): TileEntity[] {
  const most = draft.balance.logistics.tankStack;
  const found = [tank];
  for (const dz of [1, -1]) {
    for (let z = tank.z + dz; found.length < most; z += dz) {
      const next = zone.entity(tank.x, tank.y, z);
      if (!stacks(zone, next) || !next) break;
      found.push(next);
    }
  }
  return found;
}

/** The network a cell belongs to: its pipes, the vessels and pumps beside them, and tank stacks. */
function networkFrom(draft: Draft, zone: ZoneDraft, start: Cell): Network | undefined {
  const first = zone.entity(start.x, start.y, start.z);
  if (!first) return undefined;
  const keys = new Set<string>();
  const vessels: TileEntity[] = [];
  const pumps: TileEntity[] = [];
  const pipes: Cell[] = [];
  const addVessel = (entity: TileEntity): void => {
    for (const one of stacks(zone, entity) ? stackOf(draft, zone, entity) : [entity]) {
      const key = keyOf(one);
      if (keys.has(key)) continue;
      keys.add(key);
      vessels.push(one);
      // A vessel joins the pipes beside it too, and a pump beside it fills it
      // with no pipe between (D-229): a machine has only four sides.
      for (const [dx, dy] of SIDES) {
        const next = { x: one.x + dx, y: one.y + dy, z: one.z };
        if (keys.has(keyOf(next))) continue;
        const beside = zone.entity(next.x, next.y, next.z);
        if (passes(zone, beside)) {
          keys.add(keyOf(next));
          pipes.push(next);
        } else if (beside && pumpOf(zone, beside)) {
          keys.add(keyOf(next));
          pumps.push(beside);
        }
      }
    }
  };
  if (passes(zone, first)) {
    keys.add(keyOf(start));
    pipes.push(start);
  } else if (tankOf(zone, first)) {
    addVessel(first);
  } else {
    return undefined;
  }
  for (let i = 0; i < pipes.length; i++) {
    const at = pipes[i];
    if (!at) break;
    for (const [dx, dy] of SIDES) {
      const next = { x: at.x + dx, y: at.y + dy, z: at.z };
      const key = keyOf(next);
      if (keys.has(key)) continue;
      const entity = zone.entity(next.x, next.y, next.z);
      if (!entity) continue;
      if (passes(zone, entity)) {
        keys.add(key);
        pipes.push(next);
      } else if (tankOf(zone, entity)) {
        addVessel(entity);
      } else if (pumpOf(zone, entity)) {
        keys.add(key);
        pumps.push(entity);
      }
    }
  }
  return { vessels, pumps, keys };
}

/** The fluids a network holds now. More than one means it cannot share. */
function fluidsOf(zone: ZoneDraft, vessels: readonly TileEntity[]): Set<string> {
  const fluids = new Set<string>();
  for (const listed of vessels) {
    const tank = zone.entity(listed.x, listed.y, listed.z)?.state.tank;
    if (tank?.fluid && tank.mb > 0) fluids.add(tank.fluid);
  }
  return fluids;
}

/**
 * Shares a network's fluid out again, with `add` more of `adding` (a pump's
 * water). Returns how much of `add` found room.
 */
function share(
  draft: Draft,
  zone: ZoneDraft,
  net: Network,
  add = 0,
  adding: string | null = null,
): number {
  const vessels = net.vessels.map((one) => zone.entity(one.x, one.y, one.z) ?? one);
  const fluids = fluidsOf(zone, vessels);
  if (fluids.size > 1) return 0;
  const fluid = [...fluids][0] ?? (add > 0 ? adding : null);
  if (fluid === null) return 0;
  if (adding !== null && adding !== fluid) add = 0;
  const takers = vessels.filter((one) => tankOf(zone, one)?.accepts.includes(fluid));
  const capacity = takers.reduce((sum, one) => sum + (tankOf(zone, one)?.capacityMb ?? 0), 0);
  const held = takers.reduce((sum, one) => sum + (one.state.tank?.mb ?? 0), 0);
  const added = Math.max(0, Math.min(add, capacity - held));
  let pool = held + added;
  const amounts = new Map<string, number>();
  // Machines first: they work from their tanks.
  const machines = takers.filter((one) => componentOf(zone.entityDef(one), "processor"));
  for (const one of machines) {
    const room = tankOf(zone, one)?.capacityMb ?? 0;
    const given = Math.min(room, pool);
    amounts.set(keyOf(one), given);
    pool -= given;
  }
  // The rest stand level by size.
  const rest = takers.filter((one) => !componentOf(zone.entityDef(one), "processor"));
  const size = rest.reduce((sum, one) => sum + (tankOf(zone, one)?.capacityMb ?? 0), 0);
  let left = pool;
  for (const one of rest) {
    const cap = tankOf(zone, one)?.capacityMb ?? 0;
    const given = size > 0 ? Math.min(cap, Math.floor((pool * cap) / size)) : 0;
    amounts.set(keyOf(one), given);
    left -= given;
  }
  for (const one of rest) {
    if (left <= 0) break;
    const cap = tankOf(zone, one)?.capacityMb ?? 0;
    const now = amounts.get(keyOf(one)) ?? 0;
    const more = Math.min(cap - now, left);
    amounts.set(keyOf(one), now + more);
    left -= more;
  }
  const changed: Cell[] = [];
  for (const one of takers) {
    const mb = amounts.get(keyOf(one)) ?? 0;
    const was = one.state.tank;
    if ((was?.mb ?? 0) === mb && (mb === 0 || was?.fluid === fluid)) continue;
    zone.putEntity(
      { ...one, state: { ...one.state, tank: { fluid: mb > 0 ? fluid : null, mb } } },
      "container",
    );
    if (componentOf(zone.entityDef(one), "processor")) changed.push(cellOf(one));
  }
  for (const cell of changed) startMachine(draft, zone, cell);
  return added;
}

/** Whether a network has room for water and its pumps should run. */
function wantsWater(zone: ZoneDraft, net: Network): boolean {
  const vessels = net.vessels.map((one) => zone.entity(one.x, one.y, one.z) ?? one);
  const fluids = fluidsOf(zone, vessels);
  if (fluids.size > 1 || (fluids.size === 1 && !fluids.has("fluid.water"))) return false;
  return vessels.some((one) => {
    const tank = tankOf(zone, one);
    return tank?.accepts.includes("fluid.water") && (one.state.tank?.mb ?? 0) < tank.capacityMb;
  });
}

/**
 * Whether water stands on one of a cell's four sides, where a pump draws: at
 * its own layer, or a layer down, as a pond lies in the ground beside a pump
 * standing on it (D-229).
 */
export function waterNear(zone: ZoneDraft, cell: Cell): boolean {
  return SIDES.some(([dx, dy]) =>
    [cell.z, cell.z - 1].some((z) =>
      zone.blockDef(cell.x + dx, cell.y + dy, z)?.tags.includes("water"),
    ),
  );
}

/** Starts or stops a network's pumps, asking Spark for them while they run. */
function setPumps(draft: Draft, zone: ZoneDraft, net: Network): void {
  const want = wantsWater(zone, net);
  for (const listed of net.pumps) {
    const pump = zone.entity(listed.x, listed.y, listed.z);
    if (!pump) continue;
    const cell = cellOf(pump);
    const pumping = want && waterNear(zone, cell);
    if ((pump.state.pumping === true) !== pumping) {
      zone.putEntity({ ...pump, state: { ...pump.state, pumping } });
      solveSparkAround(draft, zone, [cell]);
    }
    if (pumping && !zone.hasEvent(pumpKey(cell))) {
      zone.schedule({
        atTick: zone.after(draft.balance.logistics.pumpSec),
        key: pumpKey(cell),
        kind: "pump",
        ...cell,
      });
    }
  }
}

const settling = new WeakMap<Draft, Cell[]>();

/**
 * Shares out every network beside these cells again. A machine refilled by
 * it may start and take from its tank, which asks again: those wait in a
 * queue rather than nesting.
 */
export function settleFluidsAround(draft: Draft, zone: ZoneDraft, cells: readonly Cell[]): void {
  const queued = settling.get(draft);
  if (queued) {
    queued.push(...cells);
    return;
  }
  const queue = [...cells];
  settling.set(draft, queue);
  try {
    for (let i = 0; i < queue.length && i < 4096; i++) {
      const cell = queue[i];
      if (!cell) break;
      const done = new Set<string>();
      for (const at of [
        cell,
        ...SIDES.map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy, z: cell.z })),
      ]) {
        if (done.has(keyOf(at))) continue;
        const net = networkFrom(draft, zone, at);
        if (!net || (net.vessels.length === 0 && net.pumps.length === 0)) continue;
        for (const key of net.keys) done.add(key);
        share(draft, zone, net);
        setPumps(draft, zone, net);
      }
    }
  } finally {
    settling.delete(draft);
  }
}

/** After a step: the networks beside every cell whose block or tile entity changed. */
export function settleFluids(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    if (zone.reshaped.length > 0) settleFluidsAround(draft, zone, zone.reshaped);
  }
}

/** A `pump` event: water goes in as far as Spark allows, and the pump waits its time again. */
export function pumpStep(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const pump = zone.entity(cell.x, cell.y, cell.z);
  const def = pumpOf(zone, pump);
  if (!pump || !def || pump.state.pumping !== true) return;
  const { pumpSec } = draft.balance.logistics;
  const mb = Math.floor(def.mbPerSec * (pump.state.spark?.share ?? 0) * pumpSec);
  let pumped = 0;
  for (const [dx, dy] of SIDES) {
    if (pumped >= mb) break;
    const net = networkFrom(draft, zone, { x: cell.x + dx, y: cell.y + dy, z: cell.z });
    if (!net || !net.pumps.some((one) => one.x === cell.x && one.y === cell.y)) continue;
    pumped += share(draft, zone, net, mb - pumped, "fluid.water");
    setPumps(draft, zone, net);
  }
  if (pumped > 0) draft.count("pumped", "fluid.water", pumped);
  const now = zone.entity(cell.x, cell.y, cell.z);
  if (now?.state.pumping === true && !zone.hasEvent(pumpKey(cell))) {
    zone.schedule({ atTick: zone.after(pumpSec), key: pumpKey(cell), kind: "pump", ...cell });
  }
}

/** The fluids around a cell that a piece placed or opened there would join. */
function fluidsAround(draft: Draft, zone: ZoneDraft, cell: Cell, asTank: boolean): Set<string> {
  const fluids = new Set<string>();
  const near = [
    ...SIDES.map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy, z: cell.z })),
    ...(asTank
      ? [
          { ...cell, z: cell.z + 1 },
          { ...cell, z: cell.z - 1 },
        ]
      : []),
  ];
  for (const at of near) {
    const entity = zone.entity(at.x, at.y, at.z);
    if (!entity) continue;
    const vertical = at.z !== cell.z;
    if (vertical && !stacks(zone, entity)) continue;
    // Beside a pipe the whole network counts; beside a vessel, its own fluid.
    if (!vertical && !passes(zone, entity) && !(tankOf(zone, entity) && !asTank)) continue;
    const net = networkFrom(draft, zone, at);
    for (const fluid of net ? fluidsOf(zone, net.vessels) : []) fluids.add(fluid);
  }
  return fluids;
}

/**
 * Whether a pipe or a fluid tank set down here would join two fluids
 * (6.4): such a piece is refused, so a network never holds two.
 */
export function joinsTwoFluids(draft: Draft, zone: ZoneDraft, defId: string, cell: Cell): boolean {
  const def = draft.lookups.tileEntityDef(defId);
  if (!def) return false;
  const pipe = componentOf(def, "pipe");
  const tank = componentOf(def, "tank");
  if (!pipe && !(tank && defId === "te.fluid_tank")) return false;
  return fluidsAround(draft, zone, cell, defId === "te.fluid_tank").size > 1;
}

/** Opens or shuts a valve (`toggle`); opening one between two fluids is refused. */
export function toggleValve(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  const valve = zone.entity(cell.x, cell.y, cell.z);
  if (!valve || !pipeOf(zone, valve)?.valve) return "wrong_target";
  const shut = valve.state.valveShut === true;
  if (shut && fluidsAround(draft, zone, cell, false).size > 1) return "wrong_fluid";
  zone.putEntity({ ...valve, state: { ...valve.state, valveShut: !shut } });
  settleFluidsAround(draft, zone, [cell]);
  return undefined;
}

/** Whether a tile entity is a valve, for the `toggle` verb. */
export function isValve(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return pipeOf(zone, entity)?.valve === true;
}

/** On load: every pump that could be filling starts again (3.3). */
export function refreshFluids(draft: Draft): void {
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const pumps = [...zone.tileEntities.values()].filter((one) => pumpOf(zone, one));
    if (pumps.length > 0) settleFluidsAround(draft, zone, pumps.map(cellOf));
  }
}
