import type { ItemStack } from "../world/tileEntities";
import { completeTileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { addStack, canMerge, takeFromSlot } from "./inventory";
import type { Cell, GameReject, Player } from "./state";
import { licensed } from "./town";

/**
 * Storage (docs/24-milestone-v0.3-spec.md, 6.11): a kit turns a chest into
 * the next one in place, a drawer holds many stacks of one thing, and a
 * backpack adds bag slots for good. Nothing here ever spills or loses a
 * thing: a stack that does not fit stays where it was.
 */

type Outcome = GameReject | undefined;

function setInventory(draft: Draft, player: Player, inventory: readonly (ItemStack | null)[]) {
  const next = { ...player, inventory };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return next;
}

/**
 * `upgrade`: the kit in hand turns the chest it names into the next one, in
 * place. Every stack keeps its slot and the new slots are empty. A kit for
 * another kind of chest is refused with `kit_tier` and kept.
 */
export function upgradeChest(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "upgrade") return "wrong_target";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return "wrong_target";
  if (entity.def !== use.from) return "kit_tier";
  const into = draft.lookups.tileEntityDef(use.into);
  const slots = componentOf(into, "container")?.slots;
  if (!into || slots === undefined) return "not_allowed";
  const old = entity.state.container?.slots ?? [];
  if (old.length > slots) return "not_allowed";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  const grown = [...old, ...Array<null>(slots - old.length).fill(null)];
  // Its cards come along, with the new chest's slots for more (v0.6, call 45).
  const cardSlots = componentOf(into, "cardSlots")?.slots ?? 0;
  const oldCards = entity.state.cards ?? [];
  const cards = [...oldCards, ...Array<null>(Math.max(0, cardSlots - oldCards.length)).fill(null)];
  const upgraded = completeTileEntity(into, {
    ...entity,
    def: into.id,
    state: {
      ...entity.state,
      container: { ...entity.state.container, slots: grown },
      ...(cardSlots > 0 ? { cards } : {}),
    },
  });
  zone.putEntity(upgraded);
  // Whoever has it open sees the new slots.
  draft.out.push({ type: "container", zoneId: zone.id, ...cell });
  draft.count("upgraded", into.id);
  return undefined;
}

/** A thing that can only be one to a slot (a tool, a bucket with charges) never goes in a drawer. */
function singular(stack: ItemStack): boolean {
  return !canMerge(stack, stack);
}

/** One of a drawer's item, to match a stack against. */
function probe(item: string, inst: ItemStack["inst"]): ItemStack {
  return inst ? { item, count: 1, inst } : { item, count: 1 };
}

/** How many of an item a drawer holds at most: its stacks of that item, or fewer for small decor. */
function capacity(draft: Draft, stacks: number, itemId: string, most?: number): number {
  const full = stacks * (draft.lookups.item(itemId)?.maxStack ?? 1);
  return most === undefined ? full : Math.min(full, most);
}

/** The drawer at a cell with its state, whole. */
function drawerAt(zone: ZoneDraft, cell: Cell) {
  const found = zone.entity(cell.x, cell.y, cell.z);
  const def = found ? zone.entityDef(found) : undefined;
  const component = componentOf(def, "drawer");
  if (!found || !def || !component) return undefined;
  const entity = completeTileEntity(def, found);
  const state = entity.state.drawer ?? { item: null, count: 0 };
  return {
    entity,
    state,
    stacks: component.stacks,
    most: component.most,
    accepts: component.accepts,
  };
}

/**
 * `store`: the stack in hand goes into a drawer, and every other stack of
 * the same thing in the bag after it, as much as fits. A drawer takes only
 * its item, set by the first one put in (6.11).
 */
export function drawerStore(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const drawer = drawerAt(zone, cell);
  if (!drawer) return "wrong_target";
  const { entity, stacks, most, accepts } = drawer;
  let { item, count, inst } = drawer.state;
  const held = player.inventory[player.selected];
  if (!held) return "missing_items";
  if (singular(held)) return "drawer_other";
  // A bug cage takes bugs, and nothing else (v0.8, 5.13).
  if (accepts !== undefined && !draft.lookups.item(held.item)?.tags.includes(accepts)) {
    return "wrong_target";
  }
  if (item !== null && !canMerge(held, probe(item, inst))) return "drawer_other";
  const fromSlots = [player.selected];
  player.inventory.forEach((stack, slot) => {
    if (slot !== player.selected && stack && canMerge(stack, held)) fromSlots.push(slot);
  });

  let inventory = player.inventory;
  for (const slot of fromSlots) {
    const stack = inventory[slot];
    if (!stack) continue;
    if (item === null) {
      item = stack.item;
      inst = stack.inst;
    }
    const room = capacity(draft, stacks, item, most) - count;
    const moved = Math.min(room, stack.count);
    if (moved <= 0) break;
    const taken = takeFromSlot(inventory, slot, moved);
    if (!taken) break;
    inventory = taken.slots;
    count += moved;
  }
  if (inventory === player.inventory) return "drawer_full";
  setInventory(draft, player, inventory);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, drawer: { item, count, ...(inst ? { inst } : {}) } },
  });
  return undefined;
}

/** `take`: one full stack (or what is left) comes out of a drawer into the bag. */
export function drawerTake(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const drawer = drawerAt(zone, cell);
  if (!drawer) return "wrong_target";
  const { entity, state } = drawer;
  if (state.item === null || state.count <= 0) return "missing_items";
  const maxStack = draft.lookups.item(state.item)?.maxStack ?? 1;
  const out: ItemStack = {
    item: state.item,
    count: Math.min(maxStack, state.count),
    ...(state.inst ? { inst: state.inst } : {}),
  };
  const added = addStack(player.inventory, out, draft.lookups.item);
  const moved = out.count - added.left;
  if (moved <= 0) return "inventory_full";
  setInventory(draft, player, added.slots);
  const count = state.count - moved;
  // An empty drawer forgets its item.
  const next = count > 0 ? { ...state, count } : { item: null, count: 0 };
  zone.putEntity({ ...entity, state: { ...entity.state, drawer: next } });
  return undefined;
}

/**
 * A backpack used from the bag: worn for good, and `backpackSlots` more bag
 * slots. A second one is refused with `backpack_worn` and kept (6.11).
 */
export function wearBackpack(draft: Draft, player: Player, slot: number): Outcome {
  if (player.backpack) return "backpack_worn";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  const extra = Array<null>(draft.balance.storage.backpackSlots).fill(null);
  // With two card slots of its own (v0.6, call 45).
  const worn = {
    ...player,
    backpack: true,
    backpackCards: Array<null>(draft.balance.cards.backpack).fill(null),
  };
  // The larger backpack's slots come with the backpack, when it was bought first (5.5).
  const more = licensed(player, "license.backpack_plus")
    ? Array<null>(draft.balance.licenses.backpackSlots).fill(null)
    : [];
  setInventory(draft, worn, [...taken.slots, ...extra, ...more]);
  return undefined;
}
