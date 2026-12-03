import { balance } from "@azalea/content";

const HOTBAR = balance.inventory.hotbarSlots;

/** The slots of the bag: the 27 of the bag first, then the hotbar under them, as on the HUD. */
export function bagOrder(length: number): number[] {
  const all = Array.from({ length }, (_, slot) => slot);
  return [...all.slice(HOTBAR), ...all.slice(0, HOTBAR)];
}
