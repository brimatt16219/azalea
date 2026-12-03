import { expect, test } from "vitest";
import { checkReachability } from "./reachability";
import { validFixture } from "./testing/fixtures";

test("an empty content set has nothing unreachable", () => {
  const empty = { blocks: [], tileEntities: [], items: [] };
  expect(
    checkReachability({ blocks: [], items: [], recipes: [], tileEntities: [], starter: empty }),
  ).toEqual({ unreachableItems: [], unreachableRecipes: [], unreachableQuests: [] });
});

test("follows drops, placing and stations through a multi-step chain", () => {
  expect(checkReachability(validFixture())).toEqual({
    unreachableItems: [],
    unreachableRecipes: [],
    unreachableQuests: [],
  });
});

test("a station recipe is unreachable when the item that places the station is", () => {
  const set = validFixture();
  const result = checkReachability({
    ...set,
    recipes: set.recipes.filter((r) => r.id !== "recipe.test_bench"),
  });
  expect(result.unreachableItems).toEqual(["item.test_bench", "item.test_charm"]);
  expect(result.unreachableRecipes).toEqual(["recipe.test_charm"]);
});
