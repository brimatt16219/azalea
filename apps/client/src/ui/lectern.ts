import type { ItemStack } from "@azalea/protocol";
import type { LecternOffers } from "../net/WorldMirror";

type Offer = LecternOffers["offers"][number];

/** One thing an offer takes from the bag, and how much of it we carry. */
export interface OfferCost {
  readonly item: string;
  readonly need: number;
  readonly have: number;
}

/** How many of an item the bag holds, across its stacks. */
function carried(inventory: readonly (ItemStack | null)[], item: string): number {
  return inventory.reduce((sum, stack) => sum + (stack?.item === item ? stack.count : 0), 0);
}

/**
 * What an offer takes from the bag (5.7): its essences and, from level III,
 * a rune, each with what we carry. Its Nectar comes from the pools near the
 * lectern, which the host counts.
 */
export function offerCosts(offer: Offer, inventory: readonly (ItemStack | null)[]): OfferCost[] {
  const costs: OfferCost[] = [];
  if (offer.essences > 0) {
    costs.push({
      item: offer.essence,
      need: offer.essences,
      have: carried(inventory, offer.essence),
    });
  }
  if (offer.rune) costs.push({ item: offer.rune, need: 1, have: carried(inventory, offer.rune) });
  return costs;
}
