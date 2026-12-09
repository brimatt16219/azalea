import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import {
  BREW_SLOTS,
  allBases,
  brewsOfBase,
  isSplash,
  lackText,
  pageOf,
  ritualDone,
  ritualName,
  stirBlock,
} from "./brewing";

const stack = (item: string, count = 1) => ({ item, count });
const first = <T>(list: readonly T[]): T => {
  const one = list[0];
  if (one === undefined) throw new Error("empty");
  return one;
};

describe("the cauldron screen (v0.7, 11.1, D-254)", () => {
  test("every base has brews, and the book's page splits them into known and unknown", () => {
    const bases = allBases();
    expect(bases.length).toBeGreaterThan(0);
    for (const base of bases) expect(brewsOfBase(base).length).toBeGreaterThan(0);
    const base = first(bases);
    const brews = brewsOfBase(base);
    const one = first(brews);
    const page = pageOf({ known: [one.id], hints: [] }, base);
    expect(page.known.map((recipe) => recipe.id)).toEqual([one.id]);
    expect(page.unknown).toBe(brews.length - 1);
  });

  test("a hint toward a brew already known is not shown", () => {
    const base = first(allBases());
    const one = first(brewsOfBase(base));
    const hint = {
      recipe: one.id,
      base,
      slots: [],
      marks: [],
      stirs: "right" as const,
    };
    expect(pageOf({ known: [], hints: [hint] }, base).hints).toHaveLength(1);
    expect(pageOf({ known: [one.id], hints: [hint] }, base).hints).toHaveLength(0);
  });

  test("a stir is refused on screen as the host would refuse it", () => {
    const slots: (ReturnType<typeof stack> | null)[] = Array.from({ length: 7 }, () => null);
    expect(stirBlock(slots, 3)).toBe("ui.cauldron.needBase");
    slots[BREW_SLOTS.base] = stack("item.sugar");
    expect(stirBlock(slots, 3)).toBe("ui.cauldron.needReagent");
    slots[2] = stack("item.sugar");
    expect(stirBlock(slots, 3)).toBe("ui.cauldron.needBottles");
    slots[BREW_SLOTS.bottles] = stack("item.bottle", 3);
    expect(stirBlock(slots, 3)).toBeNull();
    slots[BREW_SLOTS.out] = stack("item.cloudy_brew");
    expect(stirBlock(slots, 3)).toBe("ui.cauldron.takeOut");
  });

  test("a splash tonic is thrown and a potion drunk", () => {
    expect(isSplash("item.splash_mending")).toBe(true);
    expect(isSplash("item.potion_swiftness")).toBe(false);
    expect(isSplash("item.sugar")).toBe(false);
  });
});

describe("the ritual altar screen (v0.7, 11.1, D-254)", () => {
  test("a ritual has a name and its lacks read as words", () => {
    expect(ritualName("recipe.ritual_blossoming")).not.toBe("recipe.ritual_blossoming");
    expect(lackText("nectar")).not.toBe("nectar");
    expect(lackText("once_a_day")).not.toBe("once_a_day");
    expect(lackText("item.sugar")).not.toBe("item.sugar");
  });

  test("progress runs from 0 to 1 over the ritual's time", () => {
    const total = lookups.recipe("recipe.ritual_blossoming")?.timeSec ?? 0;
    expect(total).toBeGreaterThan(0);
    expect(ritualDone("recipe.ritual_blossoming", total)).toBe(0);
    expect(ritualDone("recipe.ritual_blossoming", total / 2)).toBeCloseTo(0.5);
    expect(ritualDone("recipe.ritual_blossoming", 0)).toBe(1);
  });
});
