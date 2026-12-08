import { content, type RecipeDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { GROUPS, groupOf, groupOfItem, grouped, matches } from "./recipeGroups";

const recipes: readonly RecipeDef[] = content.recipes;

describe("recipe groups (issues #176, #178)", () => {
  test("things land in the group a player would look in", () => {
    expect(groupOfItem("item.wood_pickaxe")).toBe("tools");
    expect(groupOfItem("item.plank_slab")).toBe("blocks");
    expect(groupOfItem("item.wood_chest")).toBe("stations");
    expect(groupOfItem("item.turnip_seeds")).toBe("farming");
    expect(groupOfItem("item.fiber")).toBe("materials");
  });

  test("the bag's own recipes are their own group, first", () => {
    const hand = recipes.filter((recipe) => recipe.station === "hand");
    expect(hand.length).toBeGreaterThan(0);
    for (const recipe of hand) expect(groupOf(recipe)).toBe("hand");
    expect(GROUPS[0]).toBe("hand");
  });

  test("every workbench recipe has a group, and more than one group is used", () => {
    const bench = recipes.filter((recipe) => recipe.station === "station.workbench");
    const groups = grouped(bench, groupOf);
    expect(groups.reduce((sum, one) => sum + one.entries.length, 0)).toBe(bench.length);
    expect(groups.length).toBeGreaterThan(3);
    expect(groups.map((one) => one.group)).toEqual(
      GROUPS.filter((group) => groups.some((one) => one.group === group)),
    );
  });

  test("a search needs every word somewhere in the names, any case, and an empty one finds all", () => {
    expect(matches("", ["Wooden pick"])).toBe(true);
    expect(matches("  PICK  wood", ["Wooden pick", "Planks"])).toBe(true);
    expect(matches("pick plank", ["Wooden pick", "Planks"])).toBe(true);
    expect(matches("pick stone", ["Wooden pick", "Planks"])).toBe(false);
  });
});
