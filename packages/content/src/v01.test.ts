import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { checkReachability } from "./reachability";
import {
  blocks,
  content,
  items,
  recipes,
  species,
  starter,
  structures,
  tileEntities,
  zoneTemplates,
} from "./registry";
import type { ItemDef } from "./schema";
import { validFixture } from "./testing/fixtures";
import { validateContent, type RawContent } from "./validate";

const issuesOf = (raw: RawContent) =>
  validateContent(raw).issues.map((issue) => `${issue.code} ${issue.path}`);

describe("v0.1 content (docs/20-milestone-v0.1-spec.md, section 5)", () => {
  test("has everything the spec lists", () => {
    // Everything v0.1 shipped is still here: later milestones only add.
    expect(blocks.length).toBeGreaterThanOrEqual(9);
    expect(tileEntities.length).toBeGreaterThanOrEqual(7);
    expect(items.length).toBeGreaterThanOrEqual(19);
    expect(recipes.length).toBeGreaterThanOrEqual(11);
  });

  test("every item can be reached from the starter island (acceptance test 38)", () => {
    expect(checkReachability(content)).toEqual({
      unreachableItems: [],
      unreachableRecipes: [],
      unreachableCookRecipes: [],
      unreachableQuests: [],
      unreachableProjects: [],
    });
  });

  test("the starter island is read from the home template", () => {
    expect([...starter.blocks].sort()).toEqual([
      "block.bedrock_root",
      "block.dirt",
      "block.grass",
      "block.heartwood_leaves",
      "block.heartwood_log",
    ]);
    expect(starter.tileEntities).toEqual(["te.azalea"]);
    expect(starter.items).toEqual([]);
  });

  test("the starter island is 25 grass tiles with the tree and the bud on it", () => {
    const home = zoneTemplates[0];
    const grass = home.fills.find((fill) => fill.block === "block.grass");
    expect(grass).toMatchObject({ from: [0, 0, 8], to: [4, 4, 8] });
    expect(home.structures).toEqual([{ structure: "structure.heartwood_tree", at: [2, 1, 9] }]);
    expect(home.tileEntities).toEqual([{ def: "te.azalea", at: [2, 3, 9] }]);
    expect(home.bounds.maxX - home.bounds.minX + 1).toBe(48);
    expect(home.bounds.maxY - home.bounds.minY + 1).toBe(48);
  });

  test("a heartwood tree is 3 logs and 13 leaves", () => {
    const cells = structures[0].cells;
    expect(cells.filter((c) => c.block === "block.heartwood_log")).toHaveLength(3);
    expect(cells.filter((c) => c.block === "block.heartwood_leaves")).toHaveLength(13);
    expect(new Set(cells.map((c) => `${c.dx},${c.dy},${c.dz}`)).size).toBe(cells.length);
  });

  test("every tree is sure to give a sapling: the pity count is below the leaf count", () => {
    const leaves = blocks.find((b) => b.id === "block.heartwood_leaves");
    const rolls: readonly { item: string; pity?: number }[] = leaves?.drops.rolls ?? [];
    const sapling = rolls.find((roll) => roll.item === "item.sapling");
    expect(sapling).toMatchObject({ chance: 0.12, pity: 10 });
    const leafCount = structures[0].cells.filter((c) => c.block === leaves?.id).length;
    expect(sapling?.pity).toBeLessThan(leafCount);
  });

  test("only the bedrock root, still water, the bud and a waystone cannot be broken", () => {
    // A dungeon's walls and pieces are never broken (D-095), and a project's piece
    // stands for good once it opens (5.6), and the Eddy's islet is its own place;
    // none is a home block of v0.1.
    const home = <T extends { tags: readonly string[] }>(defs: readonly T[]) =>
      defs.filter(
        (d) =>
          !d.tags.includes("dungeon") &&
          !d.tags.includes("project") &&
          !d.tags.includes("eddy") &&
          // Hollow Eve's maze chest stands only while the maze does (v0.9, 5.10).
          !d.tags.includes("maze_chest"),
      );
    expect(
      home(blocks)
        .filter((b) => "unbreakable" in b)
        .map((b) => b.id),
    ).toEqual(["block.water", "block.bedrock_root"]);
    expect(
      home(tileEntities)
        .filter((te) => !("breakable" in te))
        .map((te) => te.id),
    ).toEqual(["te.azalea", "te.waystone", "te.calling_stone"]);
  });

  test("8 compost units make 1 dirt, and every accepted item fits", () => {
    const barrel = tileEntities.find((te) => te.id === "te.compost_barrel");
    const compost = barrel?.components[0];
    expect(compost).toMatchObject({
      kind: "accumulator",
      threshold: 8,
      timeSec: 10,
      output: { item: "item.dirt", count: 1 },
      values: { "item.leaves": 1, "item.sapling": 2, "item.turnip": 2 },
    });
  });

  test("wood tools: tier 1, power 2, 120 uses, mended with 1 planks", () => {
    const all: readonly ItemDef[] = items;
    const tools = all.filter((item) => item.tool && item.id.startsWith("item.wood_"));
    // The hammer, sickle and rod of wood came with the Tool Bench in v0.3.
    expect(tools.map((item) => item.id)).toEqual([
      "item.wood_axe",
      "item.wood_shovel",
      "item.wood_hoe",
      "item.wood_pickaxe",
      "item.wood_hammer",
      "item.wood_sickle",
      "item.wood_rod",
    ]);
    for (const item of tools) {
      expect(item.maxStack).toBe(1);
      // Modular since v0.3 (D-076): a wood head, handle and binding.
      expect(item.tool?.parts).toEqual({
        head: "material.wood",
        handle: "material.wood",
        binding: "material.wood",
      });
    }
  });

  test("a turnip takes 4 stages of 2 minutes and wants water", () => {
    expect(species.find((s) => s.id === "species.turnip")).toMatchObject({
      stages: 4,
      stageSec: 120,
      needsWater: true,
    });
    expect(species.find((s) => s.id === "species.heartwood")).toMatchObject({ growSec: 240 });
  });

  test("the bag is 9 hotbar slots and 27 more", () => {
    expect(balance.inventory.hotbarSlots + balance.inventory.bagSlots).toBe(36);
  });
});

describe("reachability sources added for v0.1", () => {
  const base = () => ({ ...content, starter });

  test("with no tree on the island, saplings and everything after them are out of reach", () => {
    const result = checkReachability({
      ...base(),
      starter: { blocks: ["block.grass", "block.dirt"], tileEntities: [], items: [] },
    });
    expect(result.unreachableItems).toContain("item.heartwood_log");
    expect(result.unreachableItems).toContain("item.wood_axe");
    // Tall grass still sprouts on grass, so its drops are fine.
    expect(result.unreachableItems).not.toContain("item.fiber");
    expect(result.unreachableItems).not.toContain("item.turnip_seeds");
  });

  test("a sapling alone is enough to get the whole tree", () => {
    const result = checkReachability({
      ...base(),
      starter: { blocks: ["block.grass"], tileEntities: [], items: ["item.sapling"] },
    });
    expect(result.unreachableItems).toEqual([]);
  });

  test("without a way to water, the turnip itself cannot be grown", () => {
    const result = checkReachability({
      ...base(),
      // No bucket of either kind, no watering can, and no quest that hands one out.
      recipes: recipes.filter(
        (recipe) =>
          recipe.id !== "recipe.wood_bucket" &&
          recipe.id !== "recipe.clay_bucket" &&
          recipe.id !== "recipe.forge_copper_can_body",
      ),
      quests: [],
      // Ember Crag's vent rooms hand out a full bucket (D-193).
      dungeons: content.dungeons.filter((one) => one.id !== "dungeon.cinder_deep"),
    });
    for (const id of ["item.turnip", "item.wood_bucket", "item.wood_bucket_water"]) {
      expect(result.unreachableItems).toContain(id);
    }
  });

  test("a tile entity that needs a kind of ground cannot be placed without it", () => {
    const result = checkReachability({
      ...base(),
      blocks: blocks.map((block) =>
        // Rich soil tills too (v0.8, 5.6).
        ["block.grass", "block.dirt", "block.rich_soil"].includes(block.id)
          ? { ...block, becomes: {} }
          : block,
      ),
    });
    // No hoe target means no farmland, so seeds can never be planted.
    expect(result.unreachableItems).toContain("item.turnip");
  });
});

describe("validateContent, new checks", () => {
  const withExtras = (extra: Partial<RawContent>): RawContent => ({ ...validFixture(), ...extra });

  test("a growable must name a species that exists", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      tileEntities: [
        {
          ...set.tileEntities[0],
          components: [{ kind: "growable", species: "species.test_missing" }],
        },
      ],
    };
    expect(issuesOf(raw)).toContain(
      "dangling_ref tileEntities[te.test_bench].components[0].species",
    );
  });

  test("a tree species must name a structure that exists", () => {
    const raw = withExtras({
      species: [
        {
          id: "species.test_tree",
          kind: "tree",
          growSec: 10,
          retrySec: 5,
          structure: "structure.test_missing",
        },
      ],
    });
    expect(issuesOf(raw)).toEqual(["dangling_ref species[species.test_tree].structure"]);
  });

  test("a structure cannot use a missing block or put two blocks in one cell", () => {
    const raw = withExtras({
      structures: [
        {
          id: "structure.test_pile",
          cells: [
            { dx: 0, dy: 0, dz: 0, block: "block.test_soil" },
            { dx: 0, dy: 0, dz: 0, block: "block.test_missing" },
          ],
        },
      ],
    });
    expect(issuesOf(raw)).toEqual([
      "dangling_ref structures[structure.test_pile].cells[1].block",
      "schema structures[structure.test_pile].cells[1]",
    ]);
  });

  test("a zone template must keep everything inside its bounds", () => {
    const raw = withExtras({
      zoneTemplates: [
        {
          id: "zone.test_tiny",
          bounds: { minX: 0, minY: 0, maxX: 3, maxY: 3 },
          spawn: { x: 9, y: 1, h: 2 },
          fills: [{ block: "block.test_soil", from: [0, 0, 0], to: [4, 3, 0] }],
          structures: [],
          tileEntities: [{ def: "te.test_bench", at: [1, 7, 1] }],
          gifts: [],
        },
      ],
    });
    expect(issuesOf(raw)).toEqual([
      "schema zoneTemplates[zone.test_tiny].fills[0].to",
      "schema zoneTemplates[zone.test_tiny].tileEntities[0].at",
      "schema zoneTemplates[zone.test_tiny].spawn",
    ]);
  });

  test("gifts need real items and a tile entity the zone actually places", () => {
    const raw = withExtras({
      zoneTemplates: [
        {
          id: "zone.test_gifts",
          bounds: { minX: 0, minY: 0, maxX: 3, maxY: 3 },
          spawn: { x: 1, y: 1, h: 2 },
          fills: [],
          structures: [],
          tileEntities: [],
          giftsBeside: "te.test_bench",
          gifts: [{ item: "item.test_missing", whenNone: { items: ["item.test_pebble"] } }],
        },
      ],
    });
    expect(issuesOf(raw)).toEqual([
      "dangling_ref zoneTemplates[zone.test_gifts].giftsBeside",
      "dangling_ref zoneTemplates[zone.test_gifts].gifts[0].item",
    ]);
  });

  test("what a block becomes, and what sprouts on it, must exist", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      blocks: [
        { ...set.blocks[0], becomes: { hoe: "block.test_missing" }, sprouts: "te.test_missing" },
      ],
    };
    expect(issuesOf(raw)).toEqual([
      "dangling_ref blocks[block.test_soil].becomes.hoe",
      "dangling_ref blocks[block.test_soil].sprouts",
    ]);
  });

  test("an accumulator can only take and give items that exist", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      tileEntities: [
        {
          ...set.tileEntities[0],
          components: [
            { kind: "processor", station: "station.test_bench" },
            {
              kind: "accumulator",
              values: { "item.test_missing": 1 },
              threshold: 4,
              timeSec: 1,
              output: { item: "item.test_pebble", count: 1 },
            },
          ],
        },
      ],
    };
    expect(issuesOf(raw)).toEqual([
      "dangling_ref tileEntities[te.test_bench].components[1].values[item.test_missing]",
    ]);
  });

  test("where a tile entity may stand must be a tag some block has", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      tileEntities: [{ ...set.tileEntities[0], placeOn: ["cloud"] }],
    };
    expect(issuesOf(raw)).toEqual(["dangling_ref tileEntities[te.test_bench].placeOn[0]"]);
  });

  test("a tool cannot stack", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      items: [
        ...set.items,
        {
          ...set.items[0],
          id: "item.test_pick",
          tool: {
            kind: "pickaxe",
            parts: { head: "material.wood", handle: "material.wood", binding: "material.wood" },
          },
        },
      ],
    };
    expect(issuesOf(raw)).toContain("schema items[item.test_pick].maxStack");
  });

  test("a block needs both of its faces drawn, unless it borrows one", () => {
    const set = validFixture();
    const sprites = new Set(["item.test_pebble", "item.test_bench", "item.test_charm"]);
    sprites.add("te.test_bench.idle").add("block.test_soil.top").add("block.other.front");
    const missing = validateContent(set, { spriteIds: sprites });
    expect(missing.issues.map((i) => i.message)).toEqual([
      'sprite "block.test_soil.front" does not exist',
    ]);
    const borrowed = validateContent(
      { ...set, blocks: [{ ...set.blocks[0], faces: { front: "block.other.front" } }] },
      { spriteIds: sprites },
    );
    expect(borrowed.issues).toEqual([]);
  });

  test("missing art does not hide a reachability problem", () => {
    const set = validFixture();
    const result = validateContent(
      { ...set, starter: { blocks: [], tileEntities: [], items: [] } },
      { spriteIds: new Set() },
    );
    expect(result.issues.some((i) => i.code === "missing_sprite")).toBe(true);
    expect(result.issues.some((i) => i.code === "unreachable")).toBe(true);
  });
});
