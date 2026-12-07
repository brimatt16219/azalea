import { describe, expect, test } from "vitest";
import {
  attackCooldownMs,
  bloomOpening,
  companionChoices,
  downSecondsLeft,
  freeBagSlot,
  isAccessory,
  isWeapon,
  readyShare,
  slotFor,
  weaponSlotsOpen,
} from "./weapons";

const blade = { item: "item.twig_blade", count: 1 };
const dirt = { item: "item.dirt", count: 3 };

/** Weapon slots, friends along and cooldown bars (docs/25-milestone-v0.4-spec.md, 7.1, 11.1). */
describe("the fight tab and bars", () => {
  test("one weapon slot to start, a second after the second Blooming, a third after the fourth", () => {
    expect(weaponSlotsOpen(0)).toBe(1);
    expect(weaponSlotsOpen(2)).toBe(2);
    expect(weaponSlotsOpen(4)).toBe(3);
    expect(weaponSlotsOpen(9)).toBe(3);
    expect(bloomOpening(0)).toBe(0);
    expect(bloomOpening(1)).toBe(2);
    expect(bloomOpening(2)).toBe(4);
    expect(bloomOpening(3)).toBeNull();
  });

  test("a weapon goes to the first empty open slot, and comes back to the first empty bag slot", () => {
    expect(isWeapon(blade)).toBe(true);
    expect(isWeapon(dirt)).toBe(false);
    expect(isAccessory(blade)).toBe(false);
    expect(slotFor([null, null, null], 1)).toBe(0);
    expect(slotFor([blade, null, null], 2)).toBe(1);
    // All open slots full: the first is swapped.
    expect(slotFor([blade, null, null], 1)).toBe(0);
    expect(freeBagSlot([dirt, null, dirt])).toBe(1);
    expect(freeBagSlot([dirt])).toBe(-1);
  });

  test("a bar fills over the attack's cooldown, the class's when the attack sets none", () => {
    // The twig blade is a sword, 0.9 seconds between swings.
    expect(attackCooldownMs("weapon.twig_blade", 0)).toBe(900);
    expect(attackCooldownMs("weapon.nothing", 0)).toBe(0);
    expect(readyShare(undefined, 5)).toBe(1);
    expect(readyShare({ fromMs: 0, untilMs: 900 }, 450)).toBe(0.5);
    expect(readyShare({ fromMs: 0, untilMs: 900 }, 2000)).toBe(1);
  });

  test("only friends at the companion hearts can come along", () => {
    expect(companionChoices({})).toEqual([]);
    expect(companionChoices({ "villager.fern": { points: 0 } })).toEqual([]);
    expect(companionChoices({ "villager.fern": { points: 2500 } })).toEqual(["villager.fern"]);
  });

  test("a downed player counts down to waking", () => {
    expect(downSecondsLeft(null, 0)).toBe(0);
    expect(downSecondsLeft({ untilMs: 20_000 }, 0)).toBe(20);
    expect(downSecondsLeft({ untilMs: 20_000 }, 19_100)).toBe(1);
    expect(downSecondsLeft({ untilMs: 20_000 }, 30_000)).toBe(0);
  });
});
