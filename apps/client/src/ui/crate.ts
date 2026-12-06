import { balance } from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { dipAfter, stackPels, stackUnitPrice } from "@azalea/sim";
import { lookups } from "../net/WorldMirror";

type Economy = typeof balance.economy;
type PriceLookups = Parameters<typeof stackUnitPrice>[0];

/**
 * What our stacks in a crate should pay at 6:00 (6.9), worked out the way the
 * host pays: slot by slot, each stack sold lowering the price of the next of
 * its kind. Other crates and friends' crates sold first can lower it further,
 * so it is shown as "about".
 */
export function crateEstimate(
  slots: readonly (ItemStack | null)[],
  mine: readonly boolean[],
  soldToday: Readonly<Record<string, number>>,
  prices: PriceLookups = lookups,
  economy: Economy = balance.economy,
): { pels: number; dipped: boolean } {
  const sold: Record<string, number> = { ...soldToday };
  let pels = 0;
  let dipped = false;
  slots.forEach((stack, slot) => {
    if (!stack) return;
    const unit = stackUnitPrice(prices, economy, stack);
    if (unit === undefined) return;
    const before = sold[stack.item] ?? 0;
    sold[stack.item] = before + 1;
    if (!mine[slot]) return;
    const dip = dipAfter(economy, before);
    if (dip < 1) dipped = true;
    pels += stackPels(unit, stack.count, dip);
  });
  return { pels, dipped };
}

/** What one of a stack fetches from a villager today: no dip, never less than a Pel. */
export function salePrice(stack: ItemStack, prices: PriceLookups = lookups): number | undefined {
  const unit = stackUnitPrice(prices, balance.economy, stack);
  return unit === undefined ? undefined : stackPels(unit, 1);
}
