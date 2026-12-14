import { geneticsSpecies } from "./defs/genetics";
import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { NAMED_DISHES } from "./defs/kitchen";
import { checkReachability } from "./reachability";
import {
  content,
  cookRecipes,
  items,
  materials,
  mutations,
  quests,
  recipes,
  species,
  tileEntities,
} from "./registry";
import {
  SpriteRefSchema,
  mutationLook,
  type BlockDef,
  type CookRecipeDef,
  type FishDef,
  type ItemDef,
  type QuestDef,
  type RecipeDef,
  type SpeciesDef,
  type TileEntityDef,
} from "./schema";
import { validFixture } from "./testing/fixtures";
import { fishHours, validateContent, type RawContent } from "./validate";

const allItems: readonly ItemDef[] = items;
const allRecipes: readonly RecipeDef[] = recipes;
const hearth: readonly QuestDef[] = quests.filter((quest) => quest.tab === "hearth");
const item = (id: string) => allItems.find((i) => i.id === id);
const recipe = (id: string) => allRecipes.find((r) => r.id === id);
const galeWeapon = (id: string) => item(id)?.tags.includes("gale_weapon") === true;
/** The Overgrown Ark's crops that regrow (v0.8, 5.15): all but sky rice. */
const ARK_REGROWS = ["species.tea_leaf", "species.cocoa", "species.vanilla", "species.olive"];

function codes(raw: RawContent): string[] {
  return validateContent(raw).issues.map((issue) => `${issue.code} ${issue.path}`);
}

/** The fixture with one material, its parts and whatever a test adds. */
function withMaterial(extra: Partial<RawContent> = {}): RawContent {
  const base = validFixture();
  return {
    ...base,
    materials: [
      {
        id: "material.test_stone",
        name: "test.stone.name",
        tier: 2,
        head: { speed: 3, durability: 200 },
        handle: { durabilityMul: 1 },
        binding: { durability: 20 },
        trait: {
          name: "test.trait.name",
          effects: [{ stat: "toolWear", op: "mul", value: 0.9 }],
        },
        repair: "item.test_pebble",
      },
    ],
    strings: { ...base.strings, "test.stone.name": "Stone", "test.trait.name": "Rugged" },
    ...extra,
  };
}

describe("v0.3 schemas (docs/24-milestone-v0.3-spec.md, section 4)", () => {
  test("a sprite can name a variant of another, and nothing more", () => {
    expect(SpriteRefSchema.safeParse("item.part.axe_head@copper").success).toBe(true);
    expect(SpriteRefSchema.safeParse("item.part.axe_head").success).toBe(true);
    expect(SpriteRefSchema.safeParse("item.part@a@b").success).toBe(false);
    expect(SpriteRefSchema.safeParse("item.part.axe_head@").success).toBe(false);
  });

  test("a material checks its strings and its repair item", () => {
    expect(codes(withMaterial())).toEqual([]);
    const broken = withMaterial();
    const [material] = broken.materials as [Record<string, unknown>];
    material["repair"] = "item.nothing";
    expect(codes(broken)).toEqual(["dangling_ref materials[material.test_stone].repair"]);
  });

  test("a part names a material that exists, and a head names its kind", () => {
    const part = (id: string, fields: Record<string, unknown>) => ({
      id,
      name: "test.pebble.name",
      description: "test.pebble.desc",
      maxStack: 16,
      sprite: "item.test_pebble",
      tags: ["part"],
      ...fields,
    });
    const base = validFixture();
    const raw = withMaterial({
      items: [
        ...base.items,
        part("item.test_head", {
          part: { slot: "head", kind: "axe", material: "material.test_stone" },
        }),
        part("item.test_handle", { part: { slot: "handle", material: "material.nope" } }),
        part("item.test_binding", {
          part: { slot: "binding", kind: "axe", material: "material.test_stone" },
        }),
      ],
    });
    expect(codes(raw)).toEqual([
      "schema items[item.test_binding].part",
      "dangling_ref items[item.test_handle].part.material",
      // No axe of that material exists for the head to build.
      "dangling_ref items[item.test_head].part",
    ]);
  });

  test("a multiblock's controller points back at it, and its cells ask for real things", () => {
    const base = validFixture();
    const [bench] = base.tileEntities;
    const controller = {
      ...bench,
      id: "te.test_controller",
      components: [{ kind: "multiblockController", pattern: "pattern.test" }],
    };
    const pattern = {
      id: "pattern.test",
      controller: "te.test_controller",
      rotates: true,
      cells: [
        { dx: 1, dy: 0, dz: 0, block: "block.test_soil" },
        { dx: -1, dy: 0, dz: 0, tileEntity: "te.test_bench" },
        { dx: 0, dy: 0, dz: 1, empty: true },
      ],
    };
    expect(codes({ ...base, tileEntities: [bench, controller], patterns: [pattern] })).toEqual([]);

    const wrong = {
      ...pattern,
      cells: [
        { dx: 0, dy: 0, dz: 0, block: "block.test_soil" },
        { dx: 1, dy: 0, dz: 0, block: "block.nothing" },
        { dx: 1, dy: 0, dz: 0, tag: "nothing.has.it" },
        { dx: 2, dy: 0, dz: 0, block: "block.test_soil", empty: true },
      ],
    };
    // A cell that asks for two things fails the shape, before anything else is looked at.
    expect(codes({ ...base, tileEntities: [bench, controller], patterns: [wrong] })).toEqual([
      "schema patterns[pattern.test].cells.3",
    ]);
    expect(codes({ ...base, tileEntities: [bench], patterns: [pattern] })).toEqual([
      "dangling_ref patterns[pattern.test].controller",
    ]);
    const noCell3 = { ...wrong, cells: wrong.cells.slice(0, 3) };
    expect(codes({ ...base, tileEntities: [bench, controller], patterns: [noCell3] })).toEqual([
      "schema patterns[pattern.test].cells[0]",
      "dangling_ref patterns[pattern.test].cells[1].block",
      "schema patterns[pattern.test].cells[2]",
      "dangling_ref patterns[pattern.test].cells[2].tag",
    ]);
  });

  test("a quest that opens with a flag needs something that sets it", () => {
    const base = validFixture();
    const quest = (fields: Record<string, unknown>) => ({
      id: "quest.test.a",
      tab: "test",
      chapter: "one",
      name: "test.pebble.name",
      text: "test.pebble.desc",
      needs: [],
      objectives: [{ have: { item: "item.test_pebble" }, count: 1 }],
      rewards: {},
      icon: "item.test_pebble",
      ...fields,
    });
    const strings = {
      ...base.strings,
      "almanac.tab.test": "Test",
      "almanac.chapter.test.one": "One",
    };
    expect(codes({ ...base, strings, quests: [quest({ opensWith: "nobody.sets.this" })] })).toEqual(
      ["dangling_ref quests[quest.test.a].opensWith"],
    );
    const setter = quest({
      id: "quest.test.b",
      rewards: { flags: ["test.open"] },
    });
    const raw = { ...base, strings, quests: [quest({ opensWith: "test.open" }), setter] };
    expect(codes(raw)).toEqual([]);
    // Until the flag is set, the quest cannot be reached.
    const reach = checkReachability({
      ...raw,
      quests: [quest({ opensWith: "test.open" })],
    } as never);
    expect(reach.unreachableQuests).toEqual(["quest.test.a"]);
  });
});

describe("v0.3 stage A content, the Forge (5.1 to 5.5, 5.9, 5.13)", () => {
  test("every v0.3 item is reachable and every string exists (acceptance test 143, stage A)", () => {
    expect(validateContent(content).issues).toEqual([]);
    const reach = checkReachability(content);
    expect(reach.unreachableItems).toEqual([]);
    expect(reach.unreachableRecipes).toEqual([]);
    expect(reach.unreachableQuests).toEqual([]);
  });

  test("ore comes from the sieve only after the first Blooming", () => {
    const sieving = allRecipes.filter((r) => r.station === "station.sieve");
    const ore = sieving.flatMap((r) =>
      (r.loot?.rolls ?? []).filter((roll) => roll.item.endsWith("_piece")),
    );
    expect(ore.length).toBeGreaterThan(0);
    // Skysilver in the Storm Belt's dust waits for sailing there, after the first Blooming (D-194).
    for (const roll of ore) {
      expect([{ flag: "bloom.1" }, { region: "region.storm_belt" }]).toContainEqual(roll.requires);
    }
    // Flint finds copper and tin. Copper finds iron too.
    const gravel = (mesh: string) =>
      recipe(`recipe.sieve_gravel_${mesh}`)?.loot?.rolls.filter((roll) =>
        roll.item.endsWith("_piece"),
      );
    expect(gravel("flint")?.map((r) => [r.item, r.chance])).toEqual([
      ["item.copper_piece", 0.12],
      ["item.tin_piece", 0.06],
    ]);
    expect(gravel("copper")?.map((r) => r.item)).toEqual([
      "item.copper_piece",
      "item.tin_piece",
      "item.iron_piece",
    ]);
  });

  test("four pieces make a chunk, and the furnace smelts copper and tin with fuel", () => {
    for (const ore of ["copper", "tin", "iron"]) {
      expect(recipe(`recipe.${ore}_chunk`)?.inputs).toEqual([
        { ref: { item: `item.${ore}_piece` }, count: 4 },
      ]);
    }
    for (const metal of ["copper", "tin"]) {
      const smelt = recipe(`recipe.smelt_${metal}`);
      expect(smelt?.station).toBe("station.furnace");
      expect(smelt?.timeSec).toBe(balance.furnace.smeltSec);
      expect(smelt?.inputs[1]).toEqual({ ref: { tag: "fuel" }, count: 1 });
      expect(smelt?.outputs).toEqual([{ item: `item.${metal}_ingot`, count: 1 }]);
    }
    // Iron is too stubborn for a furnace: it waits for the Foundry (or the crusher of v0.5,
    // and the Spark machines of v0.6).
    const LADDER = [
      "station.crusher",
      "station.pulverizer",
      "station.washer",
      "station.chemical_bath",
      "station.electric_furnace",
    ];
    expect(
      allRecipes.some(
        (r) =>
          !LADDER.includes(r.station) &&
          r.inputs.some((i) => "item" in i.ref && i.ref.item === "item.iron_chunk"),
      ),
    ).toBe(false);
    const furnace = tileEntities.find((te) => te.id === "te.furnace");
    expect(furnace?.components[0]).toMatchObject({
      kind: "processor",
      auto: { inSlots: 2, outSlots: 1 },
    });
  });

  test("every Forge recipe waits for the first Blooming", () => {
    const forge = allRecipes.filter((r) =>
      ["station.furnace", "station.tool_bench", "station.anvil"].includes(r.station),
    );
    expect(forge.length).toBeGreaterThan(20);
    // The Gale weapons of v0.5 (5.9) wait for the second.
    const gale = (r: (typeof forge)[number]) =>
      r.outputs.some(
        (out) =>
          out.item.startsWith("item.") &&
          (galeWeapon(out.item) || out.item === "item.skysilver_ring"),
      );
    // Steel and conductive alloy folded by hand wait for the third (v0.6, D-210).
    // So do the furnace's rungs of the ore ladder (v0.6, D-213).
    // Bloomsteel's parts too (v0.7, D-248).
    const spark = (r: (typeof forge)[number]) =>
      r.id.endsWith("_by_hand") ||
      /_(clean_grit|crystal)$/.test(r.id) ||
      r.id.startsWith("recipe.forge_bloomsteel_") ||
      // Sapsteel's parts too (v0.9, D-353).
      r.id.startsWith("recipe.forge_sapsteel_") ||
      // And starmetal's (D-356).
      r.id.startsWith("recipe.forge_starmetal_") ||
      // And the bloomsteel blade (D-261).
      r.id === "recipe.bloomsteel_blade";
    const armorItem = (id: string) =>
      content.items.find((one) => one.id === id)?.tags.includes("armor") === true;
    const starwatchWeapon = (id: string) =>
      content.items.find((one) => one.id === id)?.tags.includes("starwatch") === true;
    // The Spark weapons wait for a charger placed (D-227).
    for (const r of forge) {
      // Thaumium's parts wait for its tools' entry of the Field Journal (v0.7, D-261).
      if (r.id === "recipe.phial_belt") {
        expect(r.requires, r.id).toEqual({ research: "research.phial_belt" });
        continue;
      }
      if (r.id.startsWith("recipe.forge_thaumium_")) {
        expect(r.requires, r.id).toEqual({ research: "research.thaumium_tools" });
        continue;
      }
      // Starwatch's weapons wait for the third (v0.9, 5.9).
      if (r.outputs.some((out) => out.item.startsWith("item.") && starwatchWeapon(out.item))) {
        expect(r.requires, r.id).toEqual({ flag: "bloom.3" });
        continue;
      }
      // The calling weapons wait for a calling's rank, which needs the third (v0.7, D-245).
      if (r.requires && "calling" in r.requires) continue;
      if (r.requires && "all" in r.requires && r.requires.all.some((one) => "calling" in one)) {
        continue;
      }
      // Armor waits for the third (v0.7, D-259).
      if (r.outputs.some((out) => out.item.startsWith("item.") && armorItem(out.item))) {
        // Thaumium's waits for its entry of the Field Journal.
        if (!(r.requires && "research" in r.requires)) {
          expect(r.requires, r.id).toEqual({ flag: "bloom.3" });
        }
        continue;
      }
      if (r.id === "recipe.arc_caster" || r.id === "recipe.tesla_coil") {
        expect(r.requires, r.id).toEqual({ placed: "te.charger", count: 1 });
        continue;
      }
      if (spark(r)) {
        expect(r.requires, r.id).toEqual({ flag: "bloom.3" });
        continue;
      }
      expect(r.requires, r.id).toEqual({ flag: gale(r) ? "bloom.2" : "bloom.1" });
    }
  });

  test("parts: a head of each material for each kind, drawn as a variant of one sprite (D-076)", () => {
    const parts = allItems.filter((i) => i.part !== undefined);
    // Five heads, a sickle blade and a hook of each material, a can body, and two fittings of five.
    // Bloomsteel adds its seven and a binding, livingwood a handle (v0.7, D-248),
    // and thaumium and sapsteel their seven and a binding each (D-261, D-353).
    // Starmetal adds its seven and a binding (D-356).
    expect(parts).toHaveLength(7 * 7 + 1 + 5 * 2 + 7 + 2 + 8 + 8 + 8);
    for (const material of materials) {
      // Livingwood is a handle only.
      if (material.id === "material.livingwood") continue;
      for (const kind of ["axe", "pickaxe", "shovel", "hoe", "hammer"]) {
        const name = material.id.slice("material.".length);
        const head = item(`item.${name}_${kind}_head`);
        expect(head?.part).toEqual({ slot: "head", kind, material: material.id });
        const variant = "variant" in material ? `@${material.variant}` : "";
        expect(head?.sprite).toBe(`item.part.${kind}_head${variant}`);
      }
    }
    expect(recipe("recipe.forge_copper_pickaxe_head")?.inputs).toEqual([
      { ref: { item: "item.copper_ingot" }, count: balance.forge.headIngots },
    ]);
  });

  test("the Ore and Fire chapter opens with the first Blooming and ends with a copper head", () => {
    const oreAndFire = hearth.filter((q) => q.chapter === "ore_and_fire");
    expect(oreAndFire.map((q) => q.id.slice("quest.hearth.".length))).toEqual([
      "a_glint",
      "first_chunk",
      "furnace",
      "first_ingot",
      "copper_mesh",
      "tool_bench",
      "copper_head",
    ]);
    for (const quest of hearth) expect(quest.opensWith).toBe("bloom.1");
    // Without the Blooming, none of it can be reached.
    const noBloom = checkReachability({ ...content, blooms: [] });
    expect(noBloom.unreachableQuests.filter((id) => id.startsWith("quest.hearth."))).toEqual(
      hearth.map((q) => q.id),
    );
  });
});

describe("v0.3 stage A content, the Foundry (5.1 to 5.5, 6.2)", () => {
  test("the pattern is a 3x3 floor and a ring above it, open in the middle, with a drain", () => {
    const [pattern] = content.patterns;
    expect(pattern?.controller).toBe("te.foundry");
    expect(pattern?.rotates).toBe(true);
    const floor = pattern?.cells.filter((cell) => cell.dz === -1) ?? [];
    expect(floor).toHaveLength(9);
    for (const cell of floor) expect(cell.block).toBe("block.foundry_brick");
    const ring = pattern?.cells.filter((cell) => cell.dz === 0) ?? [];
    // Eight around the middle, one of them the controller at the origin.
    expect(ring.filter((cell) => cell.tag === "foundry_wall")).toHaveLength(7);
    expect(ring.filter((cell) => cell.empty)).toEqual([{ dx: 0, dy: -1, dz: 0, empty: true }]);
    expect(pattern?.atLeast).toEqual([{ tileEntity: "te.foundry_drain", count: 1 }]);
  });

  test("metal melts by what it is worth, and copper and tin make bronze 3 to 1", () => {
    const { foundry, casting } = balance;
    expect(item("item.iron_chunk")?.melts).toEqual({ fluid: "fluid.molten_iron", mb: 200 });
    expect(item("item.copper_ingot")?.melts).toEqual({ fluid: "fluid.molten_copper", mb: 100 });
    expect(item("item.tin_nugget")?.melts).toEqual({ fluid: "fluid.molten_tin", mb: 11 });
    expect(item("item.iron_pickaxe_head")?.melts?.mb).toBe(casting.headMb);
    expect(item("item.bronze_sickle_blade")?.melts?.mb).toBe(casting.bladeMb);
    expect(item("item.copper_binding")?.melts?.mb).toBe(casting.fittingMb);
    const bronze = content.fluids.find((fluid) => fluid.id === "fluid.molten_bronze");
    expect(bronze && "alloy" in bronze ? bronze.alloy : undefined).toEqual([
      { fluid: "fluid.molten_copper", parts: foundry.bronze.copper / 25 },
      { fluid: "fluid.molten_tin", parts: foundry.bronze.tin / 25 },
    ]);
  });

  test("a cast of each shape makes it from every metal that has one, and keeps the cast", () => {
    expect(recipe("recipe.cast_iron_pickaxe_head")).toMatchObject({
      station: "station.casting_table",
      inputs: [{ ref: { item: "item.cast_pickaxe_head" }, count: 1, consumed: false }],
      fluidIn: { fluid: "fluid.molten_iron", mb: 300 },
      outputs: [{ item: "item.iron_pickaxe_head", count: 1 }],
      timeSec: balance.casting.partSec,
    });
    expect(recipe("recipe.cast_tin_ingot")?.fluidIn).toEqual({
      fluid: "fluid.molten_tin",
      mb: 100,
    });
    // Tin makes no parts, and only copper makes a can body.
    expect(recipe("recipe.cast_tin_axe_head")).toBeUndefined();
    expect(recipe("recipe.cast_iron_can_body")).toBeUndefined();
    expect(recipe("recipe.cast_bronze_block")).toMatchObject({
      station: "station.casting_basin",
      inputs: [],
      fluidIn: { fluid: "fluid.molten_bronze", mb: 900 },
      timeSec: balance.casting.blockSec,
    });
    // A pattern stays when a cast is pressed from it.
    expect(recipe("recipe.cast_ingot_unfired")?.inputs[0]).toMatchObject({ consumed: false });
  });

  test("iron and bronze come only out of the Foundry", () => {
    // The cauldron's copper to iron waits for Canopy, long after a Foundry (v0.7, 5.4).
    const without = checkReachability({
      ...content,
      tileEntities: tileEntities.filter((te) => te.id !== "te.foundry"),
      recipes: content.recipes.filter((r) => r.id !== "recipe.brew_copper_to_iron"),
    });
    for (const id of ["item.iron_ingot", "item.bronze_ingot", "item.iron_pickaxe"]) {
      expect(without.unreachableItems).toContain(id);
    }
    expect(checkReachability(content).unreachableItems).toEqual([]);
  });

  test("the Foundry chapter follows the first ingot, from seared clay to an iron tool", () => {
    const chapter = hearth.filter((q) => q.chapter === "foundry");
    expect(chapter.map((q) => q.id.slice("quest.hearth.".length))).toEqual([
      "seared_clay",
      "foundry_bricks",
      "formed",
      "magma_in",
      "first_cast",
      "bronze",
      "iron_tool",
    ]);
    expect(chapter[0]?.needs).toEqual(["quest.hearth.first_ingot"]);
  });
});

describe("v0.3 stage B content, the Fields (5.1 to 5.5, 5.9, 5.13)", () => {
  const all: readonly { id: string; kind: string; seasons?: readonly string[] }[] = species;
  const crops = all.filter((one) => one.kind === "crop");

  test("every crop has a season, and every season has a crop to plant (acceptance test 115)", () => {
    for (const crop of crops) expect(crop.seasons?.length, crop.id).toBeGreaterThan(0);
    for (const season of content.seasons) {
      const planted = crops.filter((crop) => crop.seasons?.includes(season.id));
      expect(planted.length, season.id).toBeGreaterThan(0);
    }
    // Winter has the sugar beet, and anything in a greenhouse; Frost Spire's two come in v0.5 (D-191).
    // Resource crops grow in every season (v0.8, 5.2).
    const winter = crops.filter(
      (crop) => crop.seasons?.includes("season.winter") && !crop.id.startsWith("species.res_"),
    );
    expect(winter.map((crop) => crop.id)).toEqual([
      "species.sugar_beet",
      "species.snow_pea",
      "species.frost_berry",
    ]);
  });

  test("a crop grows for its table days, and three of them regrow", () => {
    const grown: readonly SpeciesDef[] = species;
    const crop = (name: string) => grown.find((one) => one.id === `species.${name}`);
    const day = balance.farming.growthDaySec;
    const pumpkin = crop("pumpkin");
    expect(pumpkin?.kind === "crop" && pumpkin.stages * pumpkin.stageSec).toBe(9 * day);
    // The crossed and resource crops of v0.8 (5.1, 5.2) are listed apart.
    const regrows = grown.flatMap((one) =>
      one.kind === "crop" &&
      one.regrowSec !== undefined &&
      !geneticsSpecies.some((bred) => bred.id === one.id) &&
      !one.id.startsWith("species.res_")
        ? [one.id]
        : [],
    );
    // And four of the islands' crops (v0.5, D-191, D-193).
    expect(regrows).toEqual([
      "species.tomato",
      "species.pepper",
      "species.strawberry",
      "species.cactus_pear",
      "species.snow_pea",
      "species.frost_berry",
      "species.fire_pepper",
      "species.lamp_pear",
      "species.cog_bean",
      "species.ink_berry",
      "species.prism_pea",
      // And the Overgrown Ark's (v0.8, 5.15).
      ...ARK_REGROWS,
    ]);
  });

  test("every new seed can be sieved, the sugar beet only through copper", () => {
    const sieved = (id: string) =>
      (recipes as readonly RecipeDef[])
        .filter((recipe) => recipe.id.startsWith("recipe.sieve_"))
        .filter((recipe) => recipe.loot?.rolls.some((roll) => roll.item === id))
        .map((recipe) => recipe.id);
    expect(sieved("item.strawberry_seeds")).toEqual([
      "recipe.sieve_dirt_flint",
      "recipe.sieve_dirt_copper",
      "recipe.sieve_dirt_iron",
      "recipe.sieve_dirt_skysilver",
    ]);
    expect(sieved("item.sugar_beet_seeds")).toEqual([
      "recipe.sieve_dirt_copper",
      "recipe.sieve_dirt_iron",
      "recipe.sieve_dirt_skysilver",
    ]);
    expect(sieved("item.tomato_seeds")).toEqual([
      "recipe.sieve_sand_copper",
      "recipe.sieve_sand_iron",
      "recipe.sieve_sand_skysilver",
    ]);
    expect(sieved("item.glowcap_spore")).toEqual([
      "recipe.sieve_dust_copper",
      "recipe.sieve_dust_iron",
      "recipe.sieve_dust_skysilver",
    ]);
  });

  test("fruit leaves ripen only in their season and give fruit back to the leaves", () => {
    const blocks: readonly BlockDef[] = content.blocks;
    const leaves = blocks.filter((block) => block.tags.includes("fruit_leaves"));
    const ripen = leaves.flatMap((block) =>
      block.becomes?.ripe ? [[block.id, block.becomes.ripe.seasons]] : [],
    );
    expect(ripen).toEqual([
      ["block.apple_leaves", ["season.autumn"]],
      ["block.pear_leaves", ["season.summer"]],
      ["block.cherry_leaves", ["season.spring"]],
    ]);
    const apple = leaves.find((block) => block.id === "block.apple_leaves_fruit");
    expect(apple?.harvest?.becomes).toBe("block.apple_leaves");
    expect(apple?.harvest?.loot.rolls[0]).toMatchObject({ item: "item.apple", min: 3, max: 3 });
  });

  test("a spore turns a heartwood log into a mushroom log that wants shade", () => {
    const spore = (items as readonly ItemDef[]).find((item) => item.id === "item.glowcap_spore");
    expect(spore?.use).toEqual({
      kind: "convert",
      block: "block.heartwood_log",
      into: "te.mushroom_log_glowcap",
    });
    const log = tileEntities.find((te) => te.id === "te.mushroom_log_glowcap");
    const generator = log?.components.find((c) => c.kind === "generator");
    expect(generator).toMatchObject({ max: 4, covered: 3 });
  });

  test("mutations: eight, rarer ones worth more, and each a look of its own", () => {
    expect(mutations.map((one) => one.id.replace("mutation.", ""))).toEqual([
      "wet",
      "windstruck",
      "moonlit",
      "frozen",
      "scorched",
      "giant",
      "golden",
      "rainbow",
    ]);
    for (let i = 1; i < mutations.length; i++) {
      const [before, now] = [mutations[i - 1], mutations[i]];
      if (!before || !now) continue;
      expect(now.chance).toBeLessThanOrEqual(before.chance);
      expect(now.priceMul).toBeGreaterThanOrEqual(before.priceMul);
    }
    expect(new Set(mutations.map((one) => one.variant)).size).toBe(mutations.length);
  });

  test("every grown or caught quality item must be drawn in every mutation's look", () => {
    expect(mutationLook("item.turnip", "wet")).toBe("item.turnip@wet");
    expect(mutationLook("item.button_cap@chanterelle", "wet")).toBe(
      "item.button_cap@chanterelle_wet",
    );
    const drawn = new Set(allItems.map((one) => one.sprite));
    const missing = validateContent(content as RawContent, { spriteIds: drawn }).issues.filter(
      (issue) => issue.path.endsWith(".variant"),
    );
    // What animals give carries stars but never mutates (v0.4, 5.9).
    const mutable = allItems.filter(
      (one) =>
        one.hasQuality &&
        one.food &&
        !one.tags.includes("ranch") &&
        // Nor do artisan goods (v0.8, 5.5).
        !one.tags.includes("artisan"),
    );
    expect(missing.length).toBe(mutations.length * mutable.length);
    expect(missing[0]?.code).toBe("missing_sprite");
  });

  test("the Fields chapter: three seasons, a greenhouse, a sprinkler, three stars, a fruit tree, a mutation", () => {
    const all: readonly QuestDef[] = quests;
    const chapter = all.filter((quest) => quest.chapter === "fields");
    expect(chapter).toHaveLength(8);
    expect(chapter.every((quest) => quest.opensWith === "bloom.1")).toBe(true);
    const rewards = chapter.flatMap((quest) =>
      (quest.rewards.items ?? []).map((item) => item.item),
    );
    expect(rewards).toContain("item.sapling_cherry");
    expect(rewards).toContain("item.rich_loam");
    const reach = validateContent(content);
    expect(reach.issues).toEqual([]);
  });
});

describe("v0.3 stage C content, the Kitchen (5.2, 5.3, 5.5, 5.6, 5.9)", () => {
  const allCook: readonly CookRecipeDef[] = cookRecipes;
  const stationOf = (id: string) =>
    tileEntities
      .flatMap((te) => te.components)
      .find((c) => c.kind === "cooking" && c.station === id);

  test("every named recipe can be cooked from ingredients reachable in v0.3 (acceptance test 123)", () => {
    expect(validateContent(content).issues).toEqual([]);
    const reach = checkReachability(content);
    expect(reach.unreachableCookRecipes).toEqual([]);
    expect(reach.unreachableItems).toEqual([]);
    expect(reach.unreachableQuests).toEqual([]);
    // The 26 of 5.6, the four fish dishes included since stage D, and the
    // eight of eggs and dairy from v0.4 stage D, and the thirty of v0.8 (5.6).
    // And the Overgrown Ark's five (v0.8, 5.15).
    expect(allCook).toHaveLength(69);
    expect(allCook.map((one) => one.dish)).toEqual(NAMED_DISHES.map((dish) => `item.${dish}`));
  });

  test("fifteen named dishes can be cooked before the Foundry (the done line, 5.12)", () => {
    const reach = checkReachability({
      ...content,
      recipes: allRecipes.filter((one) => one.id !== "recipe.foundry"),
    });
    expect(reach.unreachableItems).toContain("item.iron_ingot");
    const cooked = allCook.length - reach.unreachableCookRecipes.length;
    expect(cooked).toBeGreaterThanOrEqual(15);
  });

  test("each station has a plain dish, and the pot, skillet and oven need heat", () => {
    for (const [name, heat] of [
      ["pot", true],
      ["skillet", true],
      ["oven", true],
      ["mixing_bowl", false],
    ] as const) {
      const station = stationOf(`station.${name}`);
      expect(station?.kind === "cooking" && station.needsHeat === true, name).toBe(heat);
      expect(station?.kind === "cooking" && item(station.plain)?.dish, name).toBeTruthy();
    }
    // 34 named and 4 plain, then v0.8's 30 named and 5 plain (5.6).
    expect(allItems.filter((one) => one.dish)).toHaveLength(78);
  });

  test("every dish has a buff named after it, and the three drinks say so", () => {
    for (const one of allCook) {
      const dish = one.dish.replace("item.", "");
      expect(one.buffs.map((buff) => buff.modifier)).toEqual([`modifier.dish.${dish}`]);
      expect(one.buffs[0]?.sec).toBe(balance.cooking.buffSec);
    }
    const drinks = allItems.filter((one) => one.dish?.drink).map((one) => one.id);
    // The drink bar's six and its house tea joined in v0.8 (5.6).
    expect(drinks.slice(0, 3)).toEqual(["item.flower_tea", "item.berry_juice", "item.pear_cooler"]);
    expect(drinks).toHaveLength(11);
  });

  test("every ingredient is food, and the quern grinds flour and sugar", () => {
    for (const id of ["item.wheat", "item.apple", "item.chanterelle", "item.daisy", "item.flour"]) {
      expect(item(id)?.food, id).toBeDefined();
    }
    expect(item("item.water_cup")?.food).toEqual({ group: "water", flavors: {}, heal: 0 });
    expect(recipe("recipe.flour")?.station).toBe("station.quern");
    expect(recipe("recipe.sugar")?.inputs).toEqual([
      { ref: { item: "item.sugar_beet" }, count: 1 },
    ]);
    expect(recipe("recipe.water_cup")?.inputs).toEqual([]);
  });

  test("the validator checks a named recipe's station, needs, dish and buffs", () => {
    const bad = {
      id: "cook.bad",
      station: "station.workbench",
      needs: [{ item: "item.twig" }, { tag: "nothing_has_this" }],
      dish: "item.wheat",
      buffs: [{ modifier: "modifier.nope", sec: 10 }],
      healMul: 1,
    };
    const found = codes({ ...content, cookRecipes: [...content.cookRecipes, bad] } as RawContent);
    expect(found).toEqual(
      expect.arrayContaining([
        "dangling_ref cookRecipes[cook.bad].station",
        "schema cookRecipes[cook.bad].needs[0]",
        "dangling_ref cookRecipes[cook.bad].needs[1]",
        "schema cookRecipes[cook.bad].dish",
        "dangling_ref cookRecipes[cook.bad].buffs",
      ]),
    );
  });

  test("the Kitchen chapter: seven quests from a pot to fifteen dishes discovered", () => {
    const chapter = hearth.filter((quest) => quest.chapter === "kitchen");
    expect(chapter.map((quest) => quest.id.replace("quest.hearth.", ""))).toEqual([
      "pot",
      "quern",
      "first_dish",
      "five_dishes",
      "kitchen",
      "ten_eaten",
      "fifteen_dishes",
    ]);
    const last = chapter.at(-1);
    expect(last?.objectives).toEqual([{ count: "discovered", atLeast: 15 }]);
    const rewards = chapter.flatMap((quest) => (quest.rewards.items ?? []).map((one) => one.item));
    expect(rewards).toContain("item.pantry");
  });
});

describe("v0.3 stage D content, Waters and Pels (5.3, 5.7, 5.11, 6.9)", () => {
  const allFish: readonly FishDef[] = content.fish;
  const seasonsOf = content.seasons;

  test("every fish can be caught in some place, season and hour (acceptance test 131)", () => {
    // Fifteen of v0.3, three off Mushroom Hollow (v0.5, D-182), three of Dune Atoll (D-183), and three of Frost Spire (D-187),
    // one of each outer region (D-190), three of Ember Crag (D-193) and three of the Silent Foundry (v0.6, 5.8).
    // And three of Wisteria Reach (v0.7, 5.9), and eight of the void (v0.8, 5.12).
    // And the Overgrown Ark's two (v0.8, 5.15), and Starwatch's two (v0.9, 5.8).
    expect(allFish).toHaveLength(48);
    for (const one of allFish) {
      const fishItem = item(one.item);
      expect(fishItem?.food?.group, one.id).toBe("fish");
      // A season of its own in which its weather (if it has one) can come.
      const season = seasonsOf.find(
        (s) =>
          one.seasons.includes(s.id) &&
          (one.weather === undefined ||
            s.weather.some((w) => w.id === one.weather && w.weight > 0)),
      );
      expect(season, one.id).toBeDefined();
      // An hour a player is awake for: 6:00 to 2:00 (D-053).
      const hours = one.hours ? fishHours(one.hours) : [12];
      expect(
        hours.some((hour) => hour >= 6 || hour < 2),
        one.id,
      ).toBe(true);
      expect(one.where.length, one.id).toBeGreaterThan(0);
    }
    // Both places have fish of every rarity below legendary.
    for (const place of ["pond", "cloud"] as const) {
      const here = allFish.filter((one) => one.where.includes(place));
      for (const rarity of ["common", "uncommon", "rare"] as const) {
        expect(
          here.some((one) => one.rarity === rarity),
          `${place} ${rarity}`,
        ).toBe(true);
      }
    }
  });

  test("rods, hooks, bait, the crate and every fish dish are reachable", () => {
    const reach = checkReachability(content);
    expect(reach.unreachableItems).toEqual([]);
    expect(reach.unreachableCookRecipes).toEqual([]);
    for (const id of [
      "item.wood_rod",
      "item.stone_rod",
      "item.iron_rod",
      "item.wood_hook",
      "item.iron_hook",
      "item.bait",
      "item.shipping_crate",
      "item.fish_chowder",
      "item.baked_fish",
    ]) {
      expect(item(id), id).toBeDefined();
    }
    expect(item("item.stone_rod")?.tags).toContain("fishing_rod");
    expect(item("item.copper_hook")?.part).toEqual({
      slot: "head",
      kind: "rod",
      material: "material.copper",
    });
    expect(recipe("recipe.wood_hook")?.station).toBe("station.tool_bench");
  });

  test("prices come from rules: fish by rarity, crops by growth days, dishes by their needs", () => {
    const prices = balance.economy.prices;
    for (const one of allFish) {
      expect(item(one.item)?.sellPrice, one.id).toBe(prices.fish[one.rarity]);
    }
    const turnip = item("item.turnip")?.sellPrice ?? 0;
    const pumpkin = item("item.pumpkin")?.sellPrice ?? 0;
    expect(turnip).toBeGreaterThanOrEqual(prices.crop.min);
    expect(pumpkin).toBeGreaterThan(turnip);
    expect(pumpkin).toBeLessThanOrEqual(prices.crop.max);
    // Turnip soup is a turnip and a cup of water, times the dish multiplier.
    const water = item("item.water_cup")?.sellPrice ?? 0;
    expect(item("item.turnip_soup")?.sellPrice).toBe(Math.round((turnip + water) * prices.dishMul));
    expect(item("item.plain_soup")?.sellPrice).toBe(prices.plainDish);
    // A dish always sells for more than what went into it.
    for (const one of cookRecipes) {
      expect(item(one.dish)?.sellPrice, one.dish).toBeGreaterThan(0);
    }
    // Tools, blocks and stations do not sell.
    expect(item("item.stone_rod")?.sellPrice).toBeUndefined();
    expect(item("item.shipping_crate")?.sellPrice).toBeUndefined();
  });

  test("the shipping crate is a container that sells", () => {
    const all: readonly TileEntityDef[] = tileEntities;
    const crate = all.find((one) => one.id === "te.shipping_crate");
    expect(crate?.components).toEqual([
      { kind: "container", slots: balance.economy.shippingCrateSlots, sells: true },
    ]);
    expect(crate?.breakable?.requiresEmpty).toBe(true);
  });

  test("the Waters chapter: a rod, five kinds of fish, a cloud catch, a crate and 500 Pels", () => {
    const chapter = hearth.filter((quest) => quest.chapter === "waters");
    expect(chapter.map((quest) => quest.id.replace("quest.hearth.", ""))).toEqual([
      "rod",
      "five_fish",
      "cloud_catch",
      "crate",
      "five_hundred",
    ]);
    expect(chapter.find((q) => q.id === "quest.hearth.five_hundred")?.objectives).toEqual([
      { count: "earned", atLeast: 500 },
    ]);
    expect(checkReachability(content).unreachableQuests).toEqual([]);
  });

  test("the validator refuses a fish nobody can catch", () => {
    const base = content.fish[0];
    const fishCodes = (extra: Partial<FishDef>[], more: Partial<RawContent> = {}) =>
      codes({
        ...content,
        fish: [...content.fish, ...extra.map((one) => ({ ...base, ...one }))],
        ...more,
      } as RawContent).filter((code) => code.includes("fish"));
    // Its weather never comes in its season: here, a summer with no wind.
    const calm = seasonsOf.map((s) =>
      s.id === "season.summer"
        ? { ...s, weather: s.weather.filter((w) => w.id !== "weather.windy") }
        : s,
    );
    expect(
      fishCodes(
        [
          {
            id: "fish.never",
            item: "item.pond_minnow",
            seasons: ["season.summer"],
            weather: "weather.windy",
          },
        ],
        { seasons: calm },
      ),
    ).toContain("unreachable fish[fish.never].weather");
    // Only in the small hours, which pass in a blink.
    expect(
      fishCodes([{ id: "fish.night_owl", item: "item.pond_minnow", hours: [4, 6] }]),
    ).toContain("unreachable fish[fish.night_owl].hours");
    // An item that is not a fish.
    expect(fishCodes([{ id: "fish.twig", item: "item.twig" }])).toContain(
      "schema fish[fish.twig].item",
    );
    // A fish item with no fish to catch it.
    expect(codes({ ...content, fish: content.fish.slice(1) } as RawContent)).toContain(
      `unreachable items[${base?.item}]`,
    );
  });
});

describe("v0.3 stage E content, Crafts and storage (5.2, 5.3, 5.5, 5.9, 6.10, 6.11)", () => {
  const allTileEntities: readonly TileEntityDef[] = tileEntities;
  const te = (id: string) => allTileEntities.find((one) => one.id === id);
  const slotsOf = (id: string) =>
    te(id)?.components.find((component) => component.kind === "container")?.slots;

  test("the Hearth tab has no cycle, every quest is reachable, and none needs what comes after it (acceptance test 136)", () => {
    const issues = validateContent(content as RawContent).issues;
    expect(issues.filter((issue) => issue.code === "cycle")).toEqual([]);
    const reach = checkReachability(content);
    expect(reach.unreachableQuests).toEqual([]);
    expect(hearth.length).toBeGreaterThanOrEqual(34);
    // Every quest on the tab needs only quests on the tab.
    const onTab = new Set(hearth.map((quest) => quest.id));
    for (const quest of hearth) {
      for (const need of quest.needs)
        expect(onTab.has(need), `${quest.id} needs ${need}`).toBe(true);
    }
    // A quest that asks for something only a later quest gives is never done.
    const first = hearth[0];
    if (!first) throw new Error("the Hearth tab is empty");
    const early: QuestDef = {
      ...first,
      id: "quest.hearth.test_early",
      needs: [first.id],
      objectives: [{ have: { item: "item.test_prize" }, count: 1 }],
      rewards: {},
    };
    const late: QuestDef = {
      ...first,
      id: "quest.hearth.test_late",
      needs: [early.id],
      objectives: [],
      rewards: { items: [{ item: "item.test_prize", count: 1 }] },
    };
    const prize: ItemDef = { ...(item("item.twig") as ItemDef), id: "item.test_prize", tags: [] };
    const out = checkReachability({
      ...content,
      items: [...content.items, prize],
      quests: [...content.quests, early, late],
    });
    expect(out.unreachableQuests).toEqual(["quest.hearth.test_early", "quest.hearth.test_late"]);
  });

  test("the wheel, the loom, the kits, the drawer, the backpack and every craft are reachable", () => {
    expect(checkReachability(content).unreachableItems).toEqual([]);
    for (const id of [
      "item.pottery_wheel",
      "item.loom",
      "item.linen",
      "item.rug_poppy",
      "item.clay_pot",
      "item.plate",
      "item.bowl",
      "item.copper_chest_kit",
      "item.iron_chest_kit",
      "item.copper_chest",
      "item.iron_chest",
      "item.drawer",
      "item.backpack",
    ]) {
      expect(item(id), id).toBeDefined();
    }
  });

  test("the loom and the wheel make things with stars through their minigame", () => {
    for (const one of allRecipes.filter((r) => r.minigame !== undefined)) {
      expect(one.quality, one.id).toBe(true);
      for (const out of one.outputs) expect(item(out.item)?.hasQuality, one.id).toBe(true);
    }
    expect(recipe("recipe.linen")).toMatchObject({ station: "station.loom", minigame: "loom" });
    expect(recipe("recipe.linen")?.inputs).toEqual([{ ref: { item: "item.fiber" }, count: 4 }]);
    // One rug per flower, in its color.
    const rugs = allRecipes.filter((r) => r.id.startsWith("recipe.rug_"));
    expect(rugs).toHaveLength(6);
    for (const rug of rugs) {
      expect(rug.inputs[0]).toEqual({ ref: { item: "item.linen" }, count: 6 });
      const flower = rug.inputs[1]?.ref;
      expect(flower && "item" in flower && item(flower.item)?.tags).toContain("flower");
    }
    // Pottery is thrown on the wheel, then fired in the kiln with fuel.
    for (const piece of ["clay_pot", "plate", "bowl"]) {
      expect(recipe(`recipe.throw_${piece}`)).toMatchObject({
        station: "station.pottery_wheel",
        minigame: "wheel",
        outputs: [{ item: `item.unfired_${piece}`, count: 1 }],
      });
      expect(recipe(`recipe.throw_${piece}`)?.inputs).toEqual([
        { ref: { item: "item.clay" }, count: 2 },
      ]);
      expect(recipe(`recipe.fire_${piece}`)).toMatchObject({
        station: "station.kiln",
        outputs: [{ item: `item.${piece}`, count: 1 }],
      });
    }
    // A fired bowl also makes a mixing bowl (5.3).
    expect(recipe("recipe.mixing_bowl_from_bowl")?.outputs).toEqual([
      { item: "item.mixing_bowl", count: 1 },
    ]);
    // Crafts carry stars but never mutate, so they have no mutation looks.
    expect(item("item.linen")?.food).toBeUndefined();
  });

  test("chests grow by kit in place: 18, 27, 36, and a drawer holds 32 stacks", () => {
    const { storage } = balance;
    expect([
      slotsOf("te.wood_chest"),
      slotsOf("te.copper_chest"),
      slotsOf("te.iron_chest"),
    ]).toEqual([storage.chestWood, storage.chestCopper, storage.chestIron]);
    expect(item("item.copper_chest_kit")?.use).toEqual({
      kind: "upgrade",
      from: "te.wood_chest",
      into: "te.copper_chest",
    });
    expect(item("item.iron_chest_kit")?.use).toEqual({
      kind: "upgrade",
      from: "te.copper_chest",
      into: "te.iron_chest",
    });
    // Nothing inside is ever spilled: a full chest or drawer is not broken.
    for (const id of ["te.copper_chest", "te.iron_chest", "te.drawer"]) {
      expect(te(id)?.breakable?.requiresEmpty, id).toBe(true);
    }
    expect(te("te.drawer")?.components).toEqual([{ kind: "drawer", stacks: storage.drawerStacks }]);
    expect(item("item.backpack")?.use).toEqual({ kind: "backpack" });
    expect(recipe("recipe.backpack")?.inputs.map((input) => input.ref)).toContainEqual({
      item: "item.linen",
    });
    // The Waters chapter rewards a drawer now that drawers exist (5.9).
    const quest = hearth.find((q) => q.id === "quest.hearth.five_hundred");
    expect(quest?.rewards.items).toEqual([{ item: "item.drawer", count: 1 }]);
  });

  test("the validator refuses a kit onto something smaller and stars without a minigame", () => {
    const kit = item("item.iron_chest_kit");
    if (!kit) throw new Error("no iron kit");
    const backwards = {
      ...kit,
      use: { kind: "upgrade", from: "te.iron_chest", into: "te.wood_chest" },
    };
    expect(
      codes({
        ...content,
        items: content.items.map((one) => (one.id === kit.id ? backwards : one)),
      } as RawContent),
    ).toContain("schema items[item.iron_chest_kit].use");
    const linen = recipe("recipe.linen");
    if (!linen) throw new Error("no linen recipe");
    const plain = {
      ...linen,
      id: "recipe.plain_cloth",
      outputs: [{ item: "item.fiber", count: 1 }],
    };
    expect(codes({ ...content, recipes: [...content.recipes, plain] } as RawContent)).toContain(
      "schema recipes[recipe.plain_cloth].outputs[0]",
    );
    const noGame = { ...linen, id: "recipe.lucky_cloth", minigame: undefined };
    expect(
      codes({ ...content, recipes: [...content.recipes, noGame] } as RawContent).some((code) =>
        code.startsWith("schema recipes"),
      ),
    ).toBe(true);
  });
});
