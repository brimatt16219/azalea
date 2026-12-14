import { DISTRICT_KINDS, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { World } from "../testing/game";
import { objectivesHold } from "./almanac";
import { Draft } from "./draft";

/** The three Life capstones of the Canopy tab (docs/29-milestone-v0.8-spec.md, 5.17, D-311; acceptance 364). */

const quest = (id: string) => {
  const found = content.quests.find((one) => one.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

const holds = (world: World, id: string, counts: Readonly<Record<string, number>>): boolean => {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  for (const [key, by] of Object.entries(counts)) draft.tally(key, by);
  return objectivesHold(draft, quest(id).objectives);
};

describe("the Life capstones (acceptance 364)", () => {
  const world = World.of([], [], { hour: 9 });

  test("364: the perfect herd asks for an animal at the top and a skysilver bee", () => {
    const id = "quest.canopy.the_perfect_herd";
    expect(quest(id).capstone).toBe(true);
    expect(holds(world, id, {})).toBe(false);
    expect(holds(world, id, { perfect_animals: 1 })).toBe(false);
    expect(holds(world, id, { "bees_bred:bee.iron": 1 })).toBe(false);
    expect(holds(world, id, { perfect_animals: 1, "bees_bred:bee.skysilver": 1 })).toBe(true);
  });

  test("364: a skysilver harvest asks for the essence of a tier 4 resource crop", () => {
    const id = "quest.canopy.a_skysilver_harvest";
    expect(quest(id).capstone).toBe(true);
    expect(quest(id).objectives).toContainEqual({
      have: { item: "item.skysilver_essence" },
      count: 1,
    });
  });

  test("364: a five-star town asks for a five-star cafe and a district of each kind", () => {
    const id = "quest.canopy.a_five_star_town";
    expect(quest(id).capstone).toBe(true);
    const districts = Object.fromEntries(DISTRICT_KINDS.map((kind) => [`district:${kind}`, 1]));
    expect(holds(world, id, { cafe_rating: 5 })).toBe(false);
    expect(holds(world, id, { cafe_rating: 4, ...districts })).toBe(false);
    const allButOne = { ...districts, "district:harbor": 0 };
    expect(holds(world, id, { cafe_rating: 5, ...allButOne })).toBe(false);
    expect(holds(world, id, { cafe_rating: 5, ...districts })).toBe(true);
  });

  test("364: Collections has no capstone, so v0.8 left seven Canopy capstones (v0.9 adds two)", () => {
    const capstones = content.quests.filter((one) => one.tab === "canopy" && one.capstone);
    expect(capstones.map((one) => one.chapter)).not.toContain("collections");
    // v0.9's Heartcraft and Stargazing capstones (5.11, D-366) bring it to nine.
    expect(
      capstones.filter((one) => !["heartcraft", "stargazing"].includes(one.chapter)),
    ).toHaveLength(7);
    expect(capstones).toHaveLength(9);
  });
});
