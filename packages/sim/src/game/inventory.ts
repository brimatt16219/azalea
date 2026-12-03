import type { ItemDef } from "@azalea/content";
import type { ItemStack } from "../world/tileEntities";

/**
 * Pure helpers for slot arrays (a player's inventory, a chest). Nothing here
 * changes the array it is given (docs/20-milestone-v0.1-spec.md, 6.6).
 */
export type Slots = readonly (ItemStack | null)[];

export type ItemLookup = (id: string) => ItemDef | undefined;

export function emptySlots(count: number): (ItemStack | null)[] {
  return Array<ItemStack | null>(count).fill(null);
}

/** Stacks merge only when both are the same item and neither carries instance data. */
export function canMerge(a: ItemStack, b: ItemStack): boolean {
  return a.item === b.item && a.inst === undefined && b.inst === undefined;
}

/**
 * New stacks of an item, the way crafting and loot hand them out. Tools start
 * at full durability and charged items at full charges, one per stack.
 */
export function makeStacks(def: ItemDef, count: number): ItemStack[] {
  if (def.tool) {
    return Array.from({ length: count }, () => ({
      item: def.id,
      count: 1,
      inst: { durability: def.tool?.durability ?? 0 },
    }));
  }
  if (def.charges) {
    return Array.from({ length: count }, () => ({
      item: def.id,
      count: 1,
      inst: { charges: def.charges?.max ?? 0 },
    }));
  }
  const stacks: ItemStack[] = [];
  for (let left = count; left > 0; left -= def.maxStack) {
    stacks.push({ item: def.id, count: Math.min(left, def.maxStack) });
  }
  return stacks;
}

export interface AddResult {
  readonly slots: Slots;
  /** How many could not be placed. */
  readonly left: number;
}

/** Adds one stack: fills matching stacks first (lowest slot first), then the first empty slots. */
export function addStack(slots: Slots, stack: ItemStack, item: ItemLookup): AddResult {
  const next = slots.slice();
  let left = stack.count;

  if (stack.inst !== undefined) {
    const free = next.indexOf(null);
    if (free === -1) return { slots, left };
    next[free] = stack;
    return { slots: next, left: 0 };
  }

  const maxStack = item(stack.item)?.maxStack ?? 1;
  for (let i = 0; i < next.length && left > 0; i++) {
    const held = next[i];
    if (!held || !canMerge(held, stack) || held.count >= maxStack) continue;
    const moved = Math.min(left, maxStack - held.count);
    next[i] = { ...held, count: held.count + moved };
    left -= moved;
  }
  for (let i = 0; i < next.length && left > 0; i++) {
    if (next[i] !== null) continue;
    const moved = Math.min(left, maxStack);
    next[i] = { item: stack.item, count: moved };
    left -= moved;
  }
  return left === stack.count ? { slots, left } : { slots: next, left };
}

/** Adds several stacks. `left` holds whatever did not fit, as stacks. */
export function addStacks(
  slots: Slots,
  stacks: readonly ItemStack[],
  item: ItemLookup,
): { slots: Slots; left: ItemStack[] } {
  let next = slots;
  const left: ItemStack[] = [];
  for (const stack of stacks) {
    const result = addStack(next, stack, item);
    next = result.slots;
    if (result.left > 0) left.push({ ...stack, count: result.left });
  }
  return { slots: next, left };
}

/** True when at least one of the stack would fit. */
export function hasRoomFor(slots: Slots, stack: ItemStack, item: ItemLookup): boolean {
  return addStack(slots, { ...stack, count: 1 }, item).left === 0;
}

export function countWhere(slots: Slots, matches: (itemId: string) => boolean): number {
  let total = 0;
  for (const stack of slots) if (stack && matches(stack.item)) total += stack.count;
  return total;
}

/**
 * Takes `count` items that match, lowest slot first. Returns null, changing
 * nothing, when there are not enough.
 */
export function takeWhere(
  slots: Slots,
  matches: (itemId: string) => boolean,
  count: number,
): Slots | null {
  if (countWhere(slots, matches) < count) return null;
  const next = slots.slice();
  let left = count;
  for (let i = 0; i < next.length && left > 0; i++) {
    const held = next[i];
    if (!held || !matches(held.item)) continue;
    const taken = Math.min(left, held.count);
    next[i] = taken === held.count ? null : { ...held, count: held.count - taken };
    left -= taken;
  }
  return next;
}

/** Takes `count` from one slot. Returns null when the slot does not hold that many. */
export function takeFromSlot(
  slots: Slots,
  slot: number,
  count: number,
): { slots: Slots; taken: ItemStack } | null {
  const held = slots[slot];
  if (!held || count < 1 || count > held.count) return null;
  const next = slots.slice();
  next[slot] = count === held.count ? null : { ...held, count: held.count - count };
  return { slots: next, taken: { ...held, count } };
}

export function withSlot(slots: Slots, slot: number, stack: ItemStack | null): Slots {
  const next = slots.slice();
  next[slot] = stack;
  return next;
}

/** Tool uses left on a stack, or 0 when it is not a tool or is worn out. */
export function durabilityOf(stack: ItemStack | null | undefined): number {
  return stack?.inst && "durability" in stack.inst ? stack.inst.durability : 0;
}

export function chargesOf(stack: ItemStack | null | undefined): number {
  return stack?.inst && "charges" in stack.inst ? stack.inst.charges : 0;
}
