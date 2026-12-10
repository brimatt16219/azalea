import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import {
  enchantedGear,
  graftable,
  movableSites,
  seedsInSeason,
  serviceAsk,
  servicesOf,
  swapSlots,
  workables,
} from "./services";

const at = { x: 0, y: 0, z: 8, rotation: 0, mul: 1, given: {}, full: false };

describe("the services in the dialogue (5.17)", () => {
  test("Odette offers tempering, unsetting gems, then reworking, fewest hearts first", () => {
    const kinds = servicesOf("villager.odette").map((def) => def.kind);
    expect(kinds).toEqual(["temper", "unset", "rework"]);
    expect(servicesOf("villager.nobody")).toEqual([]);
  });

  test("each service asks for what its rule needs", () => {
    const ask = (villager: string) => servicesOf(villager).map(serviceAsk);
    expect(ask("villager.fern")).toEqual(["field", "seeds"]);
    expect(ask("villager.pip")).toEqual(["chest"]);
    expect(ask("villager.tally")).toEqual(["ask"]);
    expect(ask("villager.posy")).toEqual(["dye"]);
  });

  test("Fern swaps only stacks of three plain seeds, for seeds of the season", () => {
    const need = balance.services.seedSwap;
    const slots = swapSlots([
      { item: "item.turnip_seeds", count: need },
      { item: "item.turnip_seeds", count: need - 1 },
      { item: "item.dirt", count: 20 },
      null,
    ]);
    expect(slots).toEqual([0]);
    const spring = seedsInSeason(1);
    expect(spring).toContain("item.turnip_seeds");
    for (const item of spring) expect(lookups.item(item)?.tags).toContain("seed");
  });

  test("Wren offers resource saplings only", () => {
    const saplings = graftable();
    expect(saplings.length).toBeGreaterThan(0);
    for (const item of saplings) expect(lookups.item(item)?.tags).not.toContain("seed");
  });

  test("Odette tempers weapons below the top level, with the next level's ingots", () => {
    const top = balance.temper.maxLevel;
    const found = workables(
      "temper",
      [{ item: "item.twig_blade", count: 1 }],
      [
        { item: "item.twig_blade", count: 1, inst: { weapon: { stars: 0, temper: top } } },
        { item: "item.dirt", count: 3 },
      ],
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.at).toEqual({ weaponSlot: 0 });
    expect(found[0]?.ingots).toEqual([balance.temper.ingots[0]]);
  });

  test("Greta tempers only skysilver, and her top levels ask ember coal (D-194)", () => {
    const greta = content.services.find((one) => one.id === "service.greta.temper");
    const odette = content.services.find((one) => one.id === "service.odette.temper");
    const sabre = { item: "item.skysilver_sabre", count: 1 };
    const high = { ...sabre, inst: { weapon: { stars: 0 as const, temper: 3 } } };
    expect(workables("temper", [], [sabre], odette)).toEqual([]);
    expect(workables("temper", [], [{ item: "item.twig_blade", count: 1 }], greta)).toEqual([]);
    const found = workables("temper", [], [high], greta);
    expect(found[0]?.ingots).toEqual([
      ["item.skysilver_ingot", 6],
      ["item.ember_coal", 4],
    ]);
  });

  test("Odette reworks weapons below three stars", () => {
    const most = balance.services.reworkStars;
    const found = workables(
      "rework",
      [],
      [
        { item: "item.twig_blade", count: 1, inst: { weapon: { stars: most, temper: 0 } } },
        { item: "item.twig_blade", count: 1 },
      ],
    );
    expect(found.map((one) => one.at)).toEqual([{ slot: 1 }]);
  });

  test("Linden moves only sites that have not opened", () => {
    expect(
      movableSites({
        "project.bakery": { ...at, done: false },
        "project.town_hearth": { ...at, done: true },
      }),
    ).toEqual(["project.bakery"]);
  });
});

describe("Wick's services (D-267)", () => {
  test("Wick binds a known entry and lifts an enchant of a piece we carry", () => {
    expect(servicesOf("villager.wick").map((def) => serviceAsk(def))).toEqual([
      "known",
      "enchanted",
    ]);
    const sword = {
      item: "item.twig_blade",
      count: 1,
      inst: { gear: { enchants: [{ id: "enchant.keen", level: 1 }] } },
    };
    const found = enchantedGear([sword, null, null], [null, { item: "item.dirt", count: 1 }]);
    expect(found).toEqual([
      { at: { weaponSlot: 0 }, stack: sword, enchants: [{ id: "enchant.keen", level: 1 }] },
    ]);
  });
});
