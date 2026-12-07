import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { takeFromSlot } from "./inventory";
import { startGenerator, startMachine } from "./machines";
import { licensedHelpers } from "./town";
import type { Cell, GameReject, Player } from "./state";

type Outcome = GameReject | undefined;

/** A tile entity with this tag is a tiny helper itself (the silk moth). */
export const HELPER_TAG = "helper";

const napKey = ({ x, y, z }: Cell) => `nap:${x},${y},${z}`;

function eachZone(draft: Draft): ZoneDraft[] {
  return draft.zoneIds().flatMap((id) => draft.zone(id) ?? []);
}

function takeHeld(draft: Draft, player: Player): boolean {
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return false;
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return true;
}

/** Tiny helpers in the world (D-026): the ones living in a slot, and the ones that stand by themselves. */
export function helpersAtWork(draft: Draft): number {
  let count = 0;
  for (const zone of eachZone(draft)) {
    for (const entity of zone.tileEntities.values()) {
      if (entity.state.helper) count += 1;
      if (zone.entityDef(entity)?.tags.includes(HELPER_TAG)) count += 1;
    }
  }
  return count;
}

/** How many helpers the world may have, by the petals it has opened. */
export function helperCap(draft: Draft): number {
  const { cap } = draft.balance.helpers;
  return (cap[Math.min(draft.blooms, cap.length - 1)] ?? 0) + licensedHelpers(draft);
}

/** The helper in hand moves into the slot of what the player points at (6.4). */
export function putHelper(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const slot = entity ? componentOf(zone.entityDef(entity), "helperSlot") : undefined;
  const held = player.inventory[player.selected];
  if (!entity || !slot || !held || !slot.accepts.includes(held.item)) return "wrong_target";
  if (entity.state.helper) return "not_empty";
  if (helpersAtWork(draft) >= helperCap(draft)) return "helper_cap";
  if (!takeHeld(draft, player)) return "missing_items";
  zone.putEntity({ ...entity, state: { ...entity.state, helper: { id: held.item } } });
  draft.almanacDirty = true;
  return undefined;
}

/** The helper comes out again, into the bag or onto the ground. Nothing is ever lost. */
export function takeHelper(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const helper = entity?.state.helper;
  if (!entity || !helper) return "wrong_target";
  zone.putEntity({ ...entity, state: { ...entity.state, helper: null } });
  draft.give(player.profileId, draft.stacksOf(helper.id, 1));
  draft.almanacDirty = true;
  return undefined;
}

/**
 * Feeds something that needs upkeep with the thing in hand (6.4). Each item
 * keeps it going for a while, up to what it can hold. Food that would not fit
 * is not taken.
 */
export function feed(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const upkeep = entity ? componentOf(zone.entityDef(entity), "upkeep") : undefined;
  const state = entity?.state.upkeep;
  const held = player.inventory[player.selected];
  const food = held ? draft.lookups.item(held.item)?.tags.includes(upkeep?.food ?? "") : false;
  if (!entity || !upkeep || !state || !food) return "wrong_target";
  const fedUntilTick = Math.max(draft.tick, state.fedUntilTick) + ticks(upkeep.secPerItem);
  if (fedUntilTick > draft.tick + ticks(upkeep.maxSec)) return "not_empty";
  if (!takeHeld(draft, player)) return "missing_items";
  const { x, y, z } = entity;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, upkeep: { fedUntilTick, napping: false } },
  });
  zone.schedule({ atTick: fedUntilTick, key: napKey(entity), kind: "nap", x, y, z });
  startGenerator(draft, zone, entity);
  return undefined;
}

/** The food has run out: it naps until it is fed again. */
export function nap(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.upkeep;
  if (!entity || !state || state.napping || state.fedUntilTick > draft.tick) return;
  zone.putEntity({ ...entity, state: { ...entity.state, upkeep: { ...state, napping: true } } });
}

/** Each morning a helper that carries water tops up the tank it lives on (a dew bug). */
export function morningHelpers(draft: Draft): void {
  for (const zone of draft.liveZoneIds().flatMap((id) => draft.zone(id) ?? [])) {
    for (const entity of [...zone.tileEntities.values()]) {
      const helper = entity.state.helper
        ? draft.lookups.item(entity.state.helper.id)?.helper
        : undefined;
      const tankDef = componentOf(zone.entityDef(entity), "tank");
      const tank = entity.state.tank;
      if (!helper || !("fillMb" in helper) || !tankDef || !tank) continue;
      const fluid = tankDef.rain?.fluid ?? tankDef.accepts[0];
      if (fluid === undefined || (tank.mb > 0 && tank.fluid !== fluid)) continue;
      const mb = Math.min(tankDef.capacityMb, tank.mb + helper.fillMb);
      if (mb === tank.mb) continue;
      zone.putEntity({ ...entity, state: { ...entity.state, tank: { fluid, mb } } });
      startMachine(draft, zone, entity);
    }
  }
}

/** After a load: a helper that was fed finds the end of its meal again. */
export function refreshHelpers(draft: Draft): void {
  for (const zone of eachZone(draft)) {
    for (const entity of [...zone.tileEntities.values()]) {
      const state = entity.state.upkeep;
      if (!state || state.napping || zone.hasEvent(napKey(entity))) continue;
      const { x, y, z } = entity;
      const atTick = Math.max(state.fedUntilTick, draft.tick + 1);
      zone.schedule({ atTick, key: napKey(entity), kind: "nap", x, y, z });
    }
  }
}
