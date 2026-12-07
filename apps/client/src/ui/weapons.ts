import { balance, content } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { heartsFrom } from "../game/friends";
import { lookups } from "../net/WorldMirror";

/**
 * The weapon slots, the friends who can come along and the cooldown bars
 * (docs/25-milestone-v0.4-spec.md, 7.1 and 11.1, D-071, D-099). Pure, so it is
 * tested without a screen.
 */

/** Weapon slots open after this many Blooms: one, a second after the second, a third after the fourth. */
export function weaponSlotsOpen(blooms: number): number {
  const slots = balance.combat.weaponSlots;
  return slots[Math.min(Math.max(0, blooms), slots.length - 1)] ?? 1;
}

/** The Blooming that opens weapon slot `slot` (0-based), or null when none does. */
export function bloomOpening(slot: number): number | null {
  const index = balance.combat.weaponSlots.findIndex((open) => open > slot);
  return index < 0 ? null : index;
}

export function isWeapon(stack: ItemStack | null | undefined): boolean {
  return stack ? lookups.item(stack.item)?.weapon !== undefined : false;
}

export function isAccessory(stack: ItemStack | null | undefined): boolean {
  return stack ? lookups.item(stack.item)?.accessory !== undefined : false;
}

/** The first empty slot among the first `open`, or the first of them when all are full. */
export function slotFor(slots: readonly (ItemStack | null)[], open: number): number {
  for (let slot = 0; slot < open; slot++) if (!slots[slot]) return slot;
  return 0;
}

/** The first empty slot of the bag, or -1 when it is full. */
export function freeBagSlot(inventory: readonly (ItemStack | null)[]): number {
  return inventory.findIndex((stack) => !stack);
}

/** The seconds between an attack's firings, as its weapon and class set them, in ms. */
export function attackCooldownMs(weapon: string, attack: number): number {
  const def = lookups.weapon(weapon);
  if (!def) return 0;
  const sec = def.attacks[attack]?.cooldownSec ?? balance.weaponClass[def.class].cooldownSec;
  return sec * 1000;
}

/** How far along a weapon's cooldown is, from 0 just fired to 1 ready. Ready when never fired. */
export function readyShare(
  ready: { fromMs: number; untilMs: number } | undefined,
  nowMs: number,
): number {
  if (!ready || ready.untilMs <= ready.fromMs) return 1;
  return Math.min(1, Math.max(0, (nowMs - ready.fromMs) / (ready.untilMs - ready.fromMs)));
}

/** Friends who can come along: met, at the companion hearts or more, with a signature weapon. */
export function companionChoices(
  friendship: Readonly<Record<string, { points: number } | undefined>>,
): string[] {
  return content.villagers
    .filter((villager) => {
      const points = friendship[villager.id]?.points;
      if (points === undefined) return false;
      return heartsFrom(points) >= balance.villagers.companionHearts;
    })
    .map((villager) => villager.id);
}

/** Seconds left until a downed player wakes by themself. */
export function downSecondsLeft(down: { untilMs: number } | null, nowMs: number): number {
  return down ? Math.max(0, Math.ceil((down.untilMs - nowMs) / 1000)) : 0;
}
