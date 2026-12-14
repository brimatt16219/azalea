import type { Draft, ZoneDraft } from "./draft";
import { perkInZone } from "./callingHooks";
import { addNectar, drawNectar, nectarHeld, nectarNode, nectarSource } from "./nectar";
import { solveSparkAround } from "./spark";
import type { Cell } from "./state";
import type { TileEntity } from "../world/tileEntities";

/**
 * The Nectar Dynamo (docs/30-milestone-v0.9-spec.md 5.6, D-331, D-364): a
 * piece on both networks. It turns Nectar from the nearest pool into Spark
 * or, turned the other way with the wrench, Spark into that pool's Nectar, at
 * `ratio` out for each one in and up to `rate` in a second, by the
 * transformer's rule: only from a network with some to spare to one short of
 * it. Its Spark side is worked out where its network is solved (`dynamoAsk`
 * and `dynamoGive`); one live event a second moves the Nectar.
 */

export const DYNAMO_TAG = "nectar_dynamo";
const keyOf = (cell: Cell) => `dynamo:${cell.x},${cell.y},${cell.z}`;

export function isDynamo(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return entity !== undefined && (zone.entityDef(entity)?.tags ?? []).includes(DYNAMO_TAG);
}

const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });

/** The pool a dynamo works with: the nearest within a spreader's reach, as the Runic Table's. */
function poolOf(draft: Draft, zone: ZoneDraft, entity: TileEntity): Cell | undefined {
  return nectarSource(draft, zone, cellOf(entity));
}

/** Whether a dynamo's pool has room for more Nectar. */
function poolRoom(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  const pool = poolOf(draft, zone, entity);
  if (!pool) return false;
  const capacity = nectarNode(zone, zone.entity(pool.x, pool.y, pool.z))?.capacity ?? 0;
  return nectarHeld(draft, zone, pool) + 1e-9 < capacity;
}

/**
 * Spark to Nectar: what a dynamo asks of its network, the spare it has and no
 * more, while its pool has room. 0 the other way.
 */
export function dynamoAsk(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  spare: number,
): number {
  if (entity.state.dynamo?.toNectar !== true) return 0;
  if (!poolRoom(draft, zone, entity)) return 0;
  return Math.max(0, Math.min(draft.balance.dynamo.rate, spare));
}

/**
 * Nectar to Spark: what a dynamo gives its network, as much as it is short
 * (all it can while a store is not full), while its pool holds the Nectar.
 */
export function dynamoGive(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  short: number,
): number {
  if (entity.state.dynamo?.toNectar === true) return 0;
  const { rate } = draft.balance.dynamo;
  const ratio = dynamoRatio(draft, zone);
  const want = Math.max(0, Math.min(rate * ratio, short));
  if (want <= 0) return 0;
  const pool = poolOf(draft, zone, entity);
  if (!pool) return 0;
  return Math.min(want, nectarHeld(draft, zone, pool) * ratio);
}

/** Notes what the solver worked out on the dynamo, for its event to move. */
export function noteDynamo(zone: ZoneDraft, entity: TileEntity, flow: number): void {
  const was = entity.state.dynamo;
  const toNectar = was?.toNectar === true;
  if (was && was.flow === flow) return;
  zone.putEntity({ ...entity, state: { ...entity.state, dynamo: { toNectar, flow } } });
}

/** A dynamo set down, or every dynamo on load: its event each second. */
export function startDynamo(zone: ZoneDraft, entity: TileEntity): void {
  if (!isDynamo(zone, entity)) return;
  const cell = cellOf(entity);
  if (zone.hasEvent(keyOf(cell))) return;
  zone.schedule({ atTick: zone.after(1), key: keyOf(cell), kind: "dynamo", ...cell });
}

/** Each second: the Nectar a dynamo's flow moves, then its network again if that changed. */
export function dynamoEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !isDynamo(zone, entity)) return;
  zone.schedule({ atTick: zone.after(1), key: keyOf(cell), kind: "dynamo", ...cell });
  const ratio = dynamoRatio(draft, zone);
  const state = entity.state.dynamo;
  const flow = state?.flow ?? 0;
  const pool = poolOf(draft, zone, entity);
  if (flow > 0 && pool) {
    if (state?.toNectar) {
      addNectar(draft, zone, pool, flow * ratio);
      draft.count("dynamo", "nectar", Math.round(flow * ratio));
    } else if (drawNectar(draft, zone, pool, flow / ratio)) {
      draft.count("dynamo", "spark", Math.round(flow));
    }
  }
  // The pool filled or ran dry, or a store filled: the network is solved again.
  solveSparkAround(draft, zone, [cell]);
}

/** The wrench turns a dynamo the other way (5.6). */
export function turnDynamo(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const toNectar = entity.state.dynamo?.toNectar !== true;
  zone.putEntity({ ...entity, state: { ...entity.state, dynamo: { toNectar, flow: 0 } } });
  solveSparkAround(draft, zone, [cellOf(entity)]);
}

/** What a dynamo keeps of what it moves: the Engineer's perk halves the loss (v0.9, 5.12). */
export function dynamoRatio(draft: Draft, zone: ZoneDraft): number {
  const loss = 1 - draft.balance.dynamo.ratio;
  return 1 - loss * perkInZone(draft, zone.id, "dynamoLoss");
}
