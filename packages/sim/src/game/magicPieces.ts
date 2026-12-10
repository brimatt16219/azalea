import type { TileEntityDef } from "@azalea/content";
import type { ItemInstance, ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { filterAllows } from "./cards";
import { addStack } from "./inventory";
import { reaches } from "./skills";
import type { Cell, Drop, GameReject, Player } from "./state";

/**
 * Pieces of Aspectry and the Engineer's wrench (docs/28-milestone-v0.7-spec.md,
 * 5.1 and 5.6, row 9d, D-262): the hungry chest takes drops near it into
 * itself, the warded door opens by itself for a player walking up and never
 * for a creature, and the wrench picks a machine up whole.
 */

type Outcome = GameReject | undefined;

const HUNGRY_TAG = "hungry";
const WARDED_TAG = "warded";

const wardKey = (cell: Cell) => `ward:${cell.x},${cell.y},${cell.z}`;

/** True on the ticks a hungry chest looks for drops near it. */
export function hungryLooks(draft: Draft): boolean {
  return draft.tick % ticks(draft.balance.gear.hungryEverySec) === 0;
}

/**
 * A drop no player is pulling goes into a hungry chest within
 * `gear.hungryTiles` on its layer (5.6), as much of it as fits and its
 * filter card allows. A drop rolled for one player stays theirs, and one
 * just thrown is left alone while its thrower's hold lasts. What is left
 * of the drop comes back, or null when all of it went in.
 */
export function hungryTakes(draft: Draft, zone: ZoneDraft, drop: Drop): Drop | null {
  if (drop.for !== undefined) return drop;
  if (drop.heldFrom && draft.tick < drop.heldFrom.untilTick) return drop;
  const reach = draft.balance.gear.hungryTiles;
  const z = Math.floor(drop.h / 2);
  const x0 = Math.floor(drop.x);
  const y0 = Math.floor(drop.y);
  let best: { entity: TileEntity; distance: number } | undefined;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const entity = zone.entity(x0 + dx, y0 + dy, z);
      if (!entity?.state.container) continue;
      if (!zone.entityDef(entity)?.tags.includes(HUNGRY_TAG)) continue;
      const distance = Math.hypot(entity.x + 0.5 - drop.x, entity.y + 0.5 - drop.y);
      if (distance > reach || (best && distance >= best.distance)) continue;
      if (!filterAllows(draft, entity, drop.stack.item)) continue;
      best = { entity, distance };
    }
  }
  if (!best) return drop;
  const { entity } = best;
  const slots = entity.state.container?.slots ?? [];
  const added = addStack(slots, drop.stack, draft.lookups.item);
  if (added.left === drop.stack.count) return drop;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, container: { ...entity.state.container, slots: added.slots } },
  });
  draft.count("hungry", drop.stack.item, drop.stack.count - added.left);
  return added.left > 0 ? { ...drop, stack: { ...drop.stack, count: added.left } } : null;
}

const isWarded = (zone: ZoneDraft, entity: TileEntity | undefined): entity is TileEntity =>
  entity?.state.door !== undefined && zone.entityDef(entity)?.tags.includes(WARDED_TAG) === true;

/** True when a player stands within `gear.wardTiles` of a warded door's middle. */
function playerNear(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const reach = draft.balance.gear.wardTiles + 0.5;
  return draft.sortedPlayers(zone.id).some((player) => {
    if (Math.floor(player.body.h / 2) !== cell.z) return false;
    return Math.hypot(player.body.x - (cell.x + 0.5), player.body.y - (cell.y + 0.5)) <= reach;
  });
}

/** True when a player or a creature stands in the door's cell: it never shuts on one. */
function someoneIn(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const inCell = (x: number, y: number) => Math.floor(x) === cell.x && Math.floor(y) === cell.y;
  return (
    draft.sortedPlayers(zone.id).some((player) => inCell(player.body.x, player.body.y)) ||
    zone.combat.creatures.some((one) => one.health > 0 && inCell(one.x, one.y))
  );
}

/**
 * Every tick, a warded door within `gear.wardTiles` of a player on its layer
 * opens by itself (5.6). Only players open it: a creature never does. It
 * looks again every `gear.wardSec` to shut once nobody is near or in it.
 */
export function wardTick(draft: Draft): void {
  const reach = Math.ceil(draft.balance.gear.wardTiles);
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const player of draft.sortedPlayers(zoneId)) {
      const z = Math.floor(player.body.h / 2);
      const x0 = Math.floor(player.body.x);
      const y0 = Math.floor(player.body.y);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const entity = zone.entity(x0 + dx, y0 + dy, z);
          if (!isWarded(zone, entity) || entity.state.door?.open) continue;
          const cell = { x: entity.x, y: entity.y, z: entity.z };
          if (!playerNear(draft, zone, cell)) continue;
          zone.putEntity({ ...entity, state: { ...entity.state, door: { open: true } } });
          zone.schedule({
            atTick: zone.after(draft.balance.gear.wardSec),
            key: wardKey(cell),
            kind: "ward",
            ...cell,
          });
        }
      }
    }
  }
}

/** A warded door looks again: it shuts when nobody is near or in it, else waits. */
export function wardEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!isWarded(zone, entity) || !entity.state.door?.open) return;
  if (playerNear(draft, zone, cell) || someoneIn(draft, zone, cell)) {
    zone.schedule({
      atTick: zone.after(draft.balance.gear.wardSec),
      key: wardKey(cell),
      kind: "ward",
      ...cell,
    });
    return;
  }
  zone.putEntity({ ...entity, state: { ...entity.state, door: { open: false } } });
}

/** What a machine picked up with the wrench carries in its item (5.1, D-262). */
export type MachineKept = NonNullable<Extract<ItemInstance, { machine: unknown }>["machine"]>;

/** A machine the wrench can pick up: an auto processor (D-056) that drops its own item. */
function liftable(def: TileEntityDef | undefined): string | undefined {
  if (!componentOf(def, "processor")?.auto) return undefined;
  const own = def?.breakable?.drops.rolls[0]?.item;
  return own && def?.breakable?.drops.rolls.length === 1 ? own : undefined;
}

/**
 * `lift` with the wrench in hand (5.1): a machine in reach comes up into the
 * bag whole, its slots, cards, sides and tank kept on the item, and is set
 * down again as it was. Refused while a job is under way (`busy`), and with
 * no room in the bag.
 */
export function liftMachine(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  holdsWrench: boolean,
): Outcome {
  if (!holdsWrench) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  const item = liftable(def);
  if (!entity || !item) return "wrong_target";
  const state = entity.state;
  if (state.processor?.recipe) return "busy";
  const kept: MachineKept = {
    ...(state.processor ? { in: state.processor.in, out: state.processor.out } : {}),
    ...(state.cards ? { cards: state.cards } : {}),
    ...(state.sides ? { sides: state.sides } : {}),
    ...(state.tank ? { tank: state.tank } : {}),
    ...(state.facing ? { facing: state.facing } : {}),
  };
  const stack: ItemStack = { item, count: 1, inst: { machine: kept } };
  const added = addStack(player.inventory, stack, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  zone.removeEntity(cell.x, cell.y, cell.z);
  draft.count("lifted", def?.id ?? item, 1);
  return undefined;
}

/** A machine set down from an item the wrench picked up takes back what it kept. */
export function restoreMachine(entity: TileEntity, inst: ItemInstance | undefined): TileEntity {
  if (!inst || !("machine" in inst)) return entity;
  const kept = inst.machine;
  const processor = entity.state.processor;
  return {
    ...entity,
    state: {
      ...entity.state,
      ...(processor
        ? {
            processor: {
              ...processor,
              // Its own slots as they were, capacity cards' included.
              in: kept.in ?? processor.in,
              out: kept.out ?? processor.out,
            },
          }
        : {}),
      ...(kept.cards ? { cards: kept.cards } : {}),
      ...(kept.sides ? { sides: kept.sides } : {}),
      ...(kept.tank && entity.state.tank ? { tank: kept.tank } : {}),
      ...(kept.facing ? { facing: kept.facing } : {}),
    },
  };
}
