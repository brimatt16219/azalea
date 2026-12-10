import { describe, expect, test } from "vitest";
import type { ItemStack } from "@azalea/protocol";
import {
  armorSlotOf,
  defenseOf,
  gearLines,
  isEnchanted,
  isGem,
  rarityFrame,
  roman,
  shimmers,
  socketables,
} from "./gear";

const blade = (gear: object): ItemStack =>
  ({
    item: "item.gale_cutlass",
    count: 1,
    inst: { weapon: { stars: 0, temper: 0 }, gear },
  }) as ItemStack;
const hat = (gear?: object): ItemStack =>
  ({ item: "item.iron_hat", count: 1, ...(gear ? { inst: { gear } } : {}) }) as ItemStack;

/** Gear on screen (docs/28-milestone-v0.7-spec.md, 11.1, D-263). */
describe("gear in the bag and the Fight tab (v0.7, 11.1)", () => {
  test("a rarity draws its frame, and only a wondrous find shimmers", () => {
    expect(rarityFrame(blade({ rarity: "common" }))).toBeUndefined();
    expect(rarityFrame(blade({}))).toBeUndefined();
    expect(rarityFrame(blade({ rarity: "fine" }))).toBe("ui.hotbar_highlight@fine");
    expect(rarityFrame(blade({ rarity: "wondrous" }))).toBe("ui.hotbar_highlight@wondrous");
    expect(shimmers(blade({ rarity: "rare" }))).toBe(false);
    expect(shimmers(blade({ rarity: "wondrous" }))).toBe(true);
  });

  test("a piece says its rarity, enchants, quirks and sockets", () => {
    const lines = gearLines(
      blade({
        rarity: "rare",
        enchants: [{ id: "enchant.mighty", level: 2 }],
        quirks: ["quirk.glowing"],
        sockets: ["item.ruby", null],
      }),
    );
    expect(lines[0]).toBe("Rare");
    expect(lines[1]).toMatch(/^Mighty II: /);
    expect(lines[2]).toMatch(/^Glowing: /);
    expect(lines.slice(3)).toEqual(["Socket: Ruby", "Empty socket"]);
    expect(isEnchanted(blade({ enchants: [{ id: "enchant.mighty", level: 1 }] }))).toBe(true);
    expect(isEnchanted(blade({ rarity: "fine" }))).toBe(false);
    expect(gearLines({ item: "item.dirt", count: 3 })).toEqual([]);
  });

  test("armor goes in the slot of its kind and counts its defense, Guarded too", () => {
    expect(armorSlotOf(hat())).toBe(0);
    expect(armorSlotOf({ item: "item.iron_top", count: 1 })).toBe(1);
    expect(armorSlotOf({ item: "item.travel_boots", count: 1 })).toBe(2);
    expect(armorSlotOf(blade({}))).toBe(-1);
    expect(gearLines(hat())).toEqual(["Defense 2"]);
    // Iron 2 + 3 + 2, and Guarded II adds 2.
    const worn = [
      hat({ enchants: [{ id: "enchant.guarded", level: 2 }] }),
      { item: "item.iron_top", count: 1 },
      { item: "item.iron_boots", count: 1 },
    ];
    expect(defenseOf(worn)).toBe(9);
    expect(defenseOf([null, null, null])).toBe(0);
  });

  test("a gem lists every piece with a free socket, worn first, never itself", () => {
    const gem: ItemStack = { item: "item.ruby", count: 2 };
    expect(isGem(gem)).toBe(true);
    expect(isGem(hat())).toBe(false);
    const found = socketables(
      {
        weapons: [blade({ sockets: [null] }), null, null],
        accessories: [null, null],
        armor: [null, null, null],
        inventory: [
          gem,
          blade({ sockets: ["item.ruby"] }),
          blade({ sockets: ["item.opal", null] }),
        ],
      },
      0,
    );
    expect(found.map((one) => one.at)).toEqual([
      { c: "weapon", slot: 0 },
      { c: "inv", slot: 2 },
    ]);
    expect(roman(3)).toBe("III");
  });
});
