import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { crateEstimate, salePrice } from "./crate";

/** The crate screen's guess at tomorrow's pay (6.9), the same rules as the host's payout. */
describe("crate estimate", () => {
  const sellable = lookups.items.find((item) => item.sellPrice !== undefined);
  if (!sellable?.sellPrice) throw new Error("nothing sells");
  const price = sellable.sellPrice;
  const one = { item: sellable.id, count: 1 };

  test("only our own stacks count, at full price on a fresh day", () => {
    const estimate = crateEstimate([one, one, null], [true, false, false], {});
    expect(estimate).toEqual({ pels: Math.max(1, Math.round(price)), dipped: false });
  });

  test("each stack sold before ours lowers it, today's sales included", () => {
    const { dipPerStack } = balance.economy;
    const later = crateEstimate([one, one], [false, true], {});
    expect(later.dipped).toBe(true);
    expect(later.pels).toBe(Math.max(1, Math.round(price * (1 - dipPerStack))));
    const afterSales = crateEstimate([one], [true], { [one.item]: 2 });
    expect(afterSales.pels).toBe(Math.max(1, Math.round(price * (1 - 2 * dipPerStack))));
  });

  test("a villager pays the plain price for one", () => {
    expect(salePrice(one)).toBe(Math.max(1, Math.round(price)));
    expect(salePrice({ item: "item.nothing_at_all", count: 1 })).toBeUndefined();
  });
});
