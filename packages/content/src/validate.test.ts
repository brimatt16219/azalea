import { describe, expect, test } from "vitest";
import { content, content as shipped } from "./registry";
import { fixtureSpriteIds, validFixture } from "./testing/fixtures";
import { validateContent } from "./validate";

const codes = (result: ReturnType<typeof validateContent>) => result.issues.map((i) => i.code);

describe("validateContent", () => {
  test("accepts a valid content set", () => {
    const result = validateContent(validFixture(), { spriteIds: fixtureSpriteIds });
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.counts).toMatchObject({ blocks: 1, items: 3, recipes: 2, tileEntities: 1 });
  });

  test("the shipped content set is valid", () => {
    expect(validateContent(content).issues).toEqual([]);
  });

  test("reports a definition with the wrong shape, with a path to the field", () => {
    const set = validFixture();
    const result = validateContent({
      ...set,
      blocks: [{ ...set.blocks[0], hardness: "soft" }],
    });
    expect(result.ok).toBe(false);
    expect(result.issues[0]).toMatchObject({
      code: "schema",
      path: "blocks[block.test_soil].hardness",
    });
  });

  test("rejects unknown fields so typos do not pass silently", () => {
    const set = validFixture();
    const result = validateContent({ ...set, items: [{ ...set.items[0], maxStak: 5 }] });
    expect(codes(result)).toContain("schema");
  });

  test("rejects ids that do not follow the id convention", () => {
    const set = validFixture();
    const result = validateContent({ ...set, items: [{ ...set.items[0], id: "Item.Pebble" }] });
    expect(result.issues[0]).toMatchObject({ code: "schema" });
  });

  test("reports duplicate ids", () => {
    const set = validFixture();
    const result = validateContent({ ...set, items: [...set.items, set.items[0]] });
    expect(result.issues).toEqual([
      expect.objectContaining({ code: "duplicate_id", path: "items[item.test_pebble]" }),
    ]);
  });

  test("reports a block drop that points at a missing item", () => {
    const set = validFixture();
    const block = {
      ...set.blocks[0],
      drops: { rolls: [{ item: "item.nope", min: 1, max: 1, chance: 1 }] },
    };
    const result = validateContent({ ...set, blocks: [block] });
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "dangling_ref",
        path: "blocks[block.test_soil].drops.rolls[0].item",
      }),
    );
  });

  test("reports a recipe whose station no tile entity provides", () => {
    const set = validFixture();
    const result = validateContent({ ...set, tileEntities: [] });
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "dangling_ref",
        path: "recipes[recipe.test_charm].station",
      }),
    );
    // The bench item also places a tile entity that no longer exists.
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: "dangling_ref", path: "items[item.test_bench].places" }),
    );
  });

  test("reports a tag input that no item carries", () => {
    const set = validFixture();
    const recipe = { ...set.recipes[1], inputs: [{ ref: { tag: "gem" }, count: 1 }] };
    const result = validateContent({ ...set, recipes: [set.recipes[0], recipe] });
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "dangling_ref",
        path: "recipes[recipe.test_charm].inputs[0]",
      }),
    );
  });

  test("reports dangling ids inside nested conditions", () => {
    const set = validFixture();
    const recipe = {
      ...set.recipes[1],
      requires: { all: [{ not: { placed: "te.missing", count: 1 } }] },
    };
    const result = validateContent({ ...set, recipes: [set.recipes[0], recipe] });
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: "dangling_ref",
        path: "recipes[recipe.test_charm].requires.all[0].not.placed",
      }),
    );
  });

  test("reports a missing string", () => {
    const set = validFixture();
    const strings = { ...set.strings };
    delete strings["test.pebble.desc"];
    const result = validateContent({ ...set, strings });
    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "missing_string",
        path: "items[item.test_pebble].description",
      }),
    ]);
  });

  test("reports a missing sprite when sprite ids are known", () => {
    const sprites = new Set(fixtureSpriteIds);
    sprites.delete("item.test_charm");
    const result = validateContent(validFixture(), { spriteIds: sprites });
    expect(result.issues).toEqual([
      expect.objectContaining({ code: "missing_sprite", path: "items[item.test_charm].sprite" }),
    ]);
  });

  test("every extra look of a block's top face needs its own sprite", () => {
    const set = validFixture();
    const blocks = set.blocks.map((block) => ({ ...block, topVariants: 3 }));
    const sprites = new Set([...fixtureSpriteIds, "block.test_soil.top.2"]);
    const result = validateContent({ ...set, blocks }, { spriteIds: sprites });
    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "missing_sprite",
        path: "blocks[block.test_soil].topVariants",
      }),
    ]);
    sprites.add("block.test_soil.top.3");
    expect(validateContent({ ...set, blocks }, { spriteIds: sprites }).issues).toEqual([]);
  });

  test("every look of a tile entity needs its sprite, and a crop needs a look per stage", () => {
    const set = validFixture();
    const sprout = {
      id: "te.test_sprout",
      name: "test.bench.name",
      footprint: [1, 1],
      blocksMovement: false,
      components: [{ kind: "growable", species: "species.test_sprout" }],
      sprite: "te.test_bench.idle",
      looks: { stage2: "crop.test_sprout.stage2", thirsty: "te.test_thirsty" },
      tags: [],
    };
    const content = {
      ...set,
      tileEntities: [...set.tileEntities, sprout],
      seasons: shipped.seasons,
      species: [
        {
          id: "species.test_sprout",
          kind: "crop",
          seasons: ["season.spring"],
          stages: 3,
          stageSec: 10,
          needsWater: false,
          harvest: { rolls: [] },
          unripeDrops: { rolls: [] },
        },
      ],
    };
    const sprites = new Set([...fixtureSpriteIds, "crop.test_sprout.stage2"]);
    // The shipped seasons bring their own references, which this fixture lacks.
    const ours = (raw: typeof content) =>
      validateContent(raw, { spriteIds: sprites }).issues.filter((issue) =>
        issue.path.includes("test_sprout"),
      );
    expect(ours(content)).toEqual([
      expect.objectContaining({
        code: "missing_sprite",
        path: "tileEntities[te.test_sprout].looks.thirsty",
      }),
      expect.objectContaining({
        code: "schema",
        path: "tileEntities[te.test_sprout].looks.stage3",
      }),
    ]);
    sprites.add("te.test_thirsty").add("crop.test_sprout.stage3");
    const fixed = {
      ...content,
      tileEntities: [
        ...set.tileEntities,
        { ...sprout, looks: { ...sprout.looks, stage3: "crop.test_sprout.stage3" } },
      ],
    };
    expect(ours(fixed)).toEqual([]);
  });

  test("reports items and recipes that cannot be reached from the starter island", () => {
    const set = validFixture();
    const result = validateContent({
      ...set,
      starter: { blocks: [], tileEntities: [], items: [] },
    });
    expect(result.issues.every((i) => i.code === "unreachable")).toBe(true);
    expect(result.issues.map((i) => i.path)).toEqual([
      "items[item.test_pebble]",
      "items[item.test_bench]",
      "items[item.test_charm]",
      "recipes[recipe.test_bench]",
      "recipes[recipe.test_charm]",
    ]);
  });

  test("reports a season that brings a weather or a modifier that does not exist", () => {
    const set = validFixture();
    const strings = { ...set.strings, "weather.test.name": "Test sky", "season.test.name": "Test" };
    const weather = {
      id: "weather.test",
      name: "weather.test.name",
      icon: "ui.weather.clear",
      modifiers: [],
    };
    const season = {
      id: "season.test",
      name: "season.test.name",
      icon: "ui.season.spring",
      weather: [{ id: "weather.test", weight: 1 }],
      modifiers: [],
    };
    const good = validateContent({ ...set, strings, weathers: [weather], seasons: [season] });
    expect(good.issues).toEqual([]);
    expect(good.counts).toMatchObject({ weathers: 1, seasons: 1 });

    const lost = { ...season, weather: [{ id: "weather.nope", weight: 1 }] };
    const heavy = { ...weather, modifiers: ["modifier.nope"] };
    const bad = validateContent({ ...set, strings, weathers: [heavy], seasons: [lost] });
    expect(bad.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(["weathers[weather.test].modifiers", "seasons[season.test].weather"]),
    );
    // A season with no weather to bring is refused by its shape.
    const empty = validateContent({
      ...set,
      strings,
      weathers: [weather],
      seasons: [{ ...season, weather: [] }],
    });
    expect(empty.ok).toBe(false);
  });
});
