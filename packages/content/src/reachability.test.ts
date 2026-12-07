import { expect, test } from "vitest";
import { checkReachability } from "./reachability";
import type { BlockDef, ItemDef, RecipeDef } from "./schema";
import { validFixture } from "./testing/fixtures";

test("an empty content set has nothing unreachable", () => {
  const empty = { blocks: [], tileEntities: [], items: [] };
  expect(
    checkReachability({ blocks: [], items: [], recipes: [], tileEntities: [], starter: empty }),
  ).toEqual({
    unreachableItems: [],
    unreachableRecipes: [],
    unreachableCookRecipes: [],
    unreachableQuests: [],
    unreachableProjects: [],
  });
});

test("follows drops, placing and stations through a multi-step chain", () => {
  expect(checkReachability(validFixture())).toEqual({
    unreachableItems: [],
    unreachableRecipes: [],
    unreachableCookRecipes: [],
    unreachableQuests: [],
    unreachableProjects: [],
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

test("a recipe's loot counts, and a block's other drops only with a tool of that kind", () => {
  const set = validFixture();
  const item = (id: string): ItemDef => ({
    id,
    name: "test.pebble.name",
    description: "test.pebble.desc",
    maxStack: 99,
    sprite: id,
    tags: [],
  });
  const loot = (id: string) => ({ rolls: [{ item: id, min: 1, max: 1, chance: 0.1 }] });
  const grit = item("item.test_grit");
  const shard = item("item.test_shard");
  const hammer = {
    ...item("item.test_hammer"),
    maxStack: 1,
    tool: {
      kind: "hammer" as const,
      parts: { head: "material.wood", handle: "material.wood", binding: "material.wood" },
    },
  };
  const [soil] = set.blocks;
  const [bench] = set.recipes;
  if (!soil || !bench) throw new Error("the fixture lost its soil or its bench");
  const blocks: BlockDef[] = [{ ...soil, dropsWith: { hammer: loot("item.test_shard") } }];
  // The charm recipe now rolls for grit as well.
  const recipes: RecipeDef[] = set.recipes.map((recipe) =>
    recipe.id === "recipe.test_charm" ? { ...recipe, loot: loot("item.test_grit") } : recipe,
  );

  const without = checkReachability({
    ...set,
    blocks,
    recipes,
    items: [...set.items, grit, shard],
  });
  expect(without.unreachableItems).toEqual(["item.test_shard"]);

  const makesHammer: RecipeDef = {
    ...bench,
    id: "recipe.test_hammer",
    outputs: [{ item: "item.test_hammer", count: 1 }],
  };
  const withHammer = checkReachability({
    ...set,
    blocks,
    recipes: [...recipes, makesHammer],
    items: [...set.items, grit, shard, hammer],
  });
  expect(withHammer.unreachableItems).toEqual([]);
});
