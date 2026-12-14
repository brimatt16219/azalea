import { heartcraftItems, heartcraftRecipes } from "./defs/heartcraft";
import { charmItems, charmRecipes } from "./defs/charms";
import { riteItems, riteRecipes } from "./defs/rites";
import { stargazingItems, stargazingRecipes } from "./defs/stargazing";
import { starwatchItems, starwatchRecipes } from "./defs/starwatch";
import { artisanItems, artisanRecipes } from "./defs/artisan";
import { decorItems, decorRecipes } from "./defs/decor";
import { beeItems, beeRecipes } from "./defs/bees";
import { geneticsItems, geneticsSpecies } from "./defs/genetics";
import { resourceItems } from "./defs/resourceCrops";
import { describe, expect, test } from "vitest";
import { torqueItems } from "./defs/torque";
import { sparkItems } from "./defs/spark";
import { sparkMachineItems } from "./defs/sparkMachines";
import { sailingItems } from "./defs/sailing";
import { skyItems } from "./defs/sky";
import { bigWorksItems } from "./defs/bigWorks";
import { roostItems, roostRecipes } from "./defs/galeRoost";
import { silentItems } from "./defs/silentFoundry";
import { reachItems } from "./defs/wisteriaReach";
import { arkItems } from "./defs/overgrownArk";
import { aspectryItems } from "./defs/aspectry";
import { florabindingItems, WILDFLOWER_NAMES } from "./defs/florabinding";
import { worksItems } from "./defs/works";
import { balance } from "./balance";
import { defineItem, defineQuest, defineSkill } from "./define";
import { combatItems } from "./defs/combat";
import { meadowItems } from "./defs/meadowShelf";
import { mosswoodItems } from "./defs/mosswood";
import { festivalItems } from "./defs/festivals";
import { craftsItems } from "./defs/crafts";
import { FIELD_CROPS, fieldsItems } from "./defs/fields";
import { forgeItems } from "./defs/forge";
import { foundryItems } from "./defs/foundry";
import { homeItems } from "./defs/home";
import { ranchItems } from "./defs/ranch";
import { kitchenItems } from "./defs/kitchen";
import { townItems } from "./defs/town";
import { checkReachability } from "./reachability";
import {
  blocks,
  content,
  fluids,
  items,
  plotFeatures,
  podOutcomes,
  quests as allQuests,
  recipes,
  skills,
  species,
  tileEntities,
} from "./registry";
import {
  blockSprites,
  edgeSprites,
  ObjectiveSchema,
  QuestDefSchema,
  type BlockDef,
  type ItemDef,
  type PlotFeatureDef,
  type PodOutcomeDef,
  type QuestDef,
  type RecipeDef,
  type TileEntityDef,
} from "./schema";
import { validFixture } from "./testing/fixtures";
import { validateContent, type RawContent } from "./validate";

/** The Sprout tab, the Almanac of v0.2. Later tabs have their own tests. */
const quests = allQuests.filter((quest) => quest.tab === "sprout");
/** Items of v0.3 stage A, which wait for the first Blooming. */
const AFTER_BLOOM_ITEMS: ReadonlySet<string> = new Set(
  [
    ...forgeItems,
    ...foundryItems,
    // A sprinkler is made of metal.
    ...fieldsItems.filter((item) => item.tags.includes("sprinkler")),
    // Cooking waits for the Blooming, and the pot, skillet and oven for a fire.
    ...kitchenItems,
    // Crafts and storage are made at the workbench after it (some from metal).
    ...craftsItems,
    // Weapons are made at the Tool Bench or sold by villagers who arrive with it.
    ...combatItems,
    // Torque waits for the second Blooming (v0.5).
    ...torqueItems,
    ...worksItems,
    // Spark waits for the third (v0.6).
    ...sparkItems,
    ...sparkMachineItems,
    ...bigWorksItems,
    // So does Florabinding (v0.7, D-248).
    ...florabindingItems,
    // And Aspectry (v0.7, 5.6).
    ...aspectryItems,
    ...skyItems,
    // Sailing waits for the second Blooming too (v0.5, 5.11).
    ...sailingItems,
    // The Hollow Burrow docks after the capstone's last quest before the Blooming.
    ...meadowItems,
    // The Rootcellar docks late in Hearth, and its rare satchel comes with it.
    ...mosswoodItems,
    ...festivalItems,
    // House kits are sold by Linden, who arrives during Hearth.
    ...(townItems as readonly ItemDef[]).filter((item) => item.use?.kind === "kit"),
    // Furniture and dyes are made after the Blooming, some from metal.
    ...homeItems,
    { id: "item.satchel_rare" },
    // The ranch comes with the second Blooming.
    ...ranchItems,
    // The Gale Roost docks after a voyage to every region (v0.5, 20b).
    ...roostItems,
    // The Silent Foundry is charted once Volt arrives, with Spark (v0.6, D-224).
    ...silentItems,
    // Wisteria Reach opens with Quill, after the third Blooming (v0.7, D-233).
    ...reachItems,
    // The Overgrown Ark opens with Sorrel, after the third Blooming (v0.8, D-312).
    ...arkItems,
    ...[
      "lamp_pear",
      "lamp_pear_seeds",
      "cog_bean",
      "cog_bean_seeds",
      "soldering_lily",
      "soldering_lily_seeds",
      "ink_berry",
      "ink_berry_seeds",
      "prism_pea",
      "prism_pea_seeds",
      "moonbell",
      "moonbell_seeds",
      "shadowcap",
      "shadowcap_seeds",
      "arcanum",
      "arcanum_seeds",
      ...["sky_rice", "tea_leaf", "cocoa", "vanilla", "olive"].flatMap((one) => [
        one,
        `${one}_seeds`,
      ]),
    ].map((name) => ({ id: `item.${name}` })),
  ].map((item) => item.id),
);

const issuesOf = (raw: RawContent) =>
  validateContent(raw).issues.map((issue) => `${issue.code} ${issue.path}`);

/** A quest for the test fixture. Its strings are added by `withQuests`. */
function quest(key: string, over: Partial<QuestDef> = {}): QuestDef {
  return defineQuest({
    id: `quest.test.${key}`,
    tab: "test",
    chapter: "one",
    name: "test.quest.name",
    text: "test.quest.text",
    needs: [],
    objectives: [{ have: { item: "item.test_pebble" }, count: 1 }],
    rewards: {},
    icon: "item.test_pebble",
    ...over,
  });
}

function withQuests(list: QuestDef[], extra: Partial<RawContent> = {}): RawContent {
  const set = validFixture();
  return {
    ...set,
    ...extra,
    quests: list,
    strings: {
      ...set.strings,
      "test.quest.name": "A test quest",
      "test.quest.text": "Do the test thing.",
      "almanac.tab.test": "Test",
      "almanac.chapter.test.one": "One",
    },
  };
}

describe("v0.2 stage A content (docs/23-milestone-v0.2-spec.md, section 5)", () => {
  test("has the four skills (and Cooking and Fishing from v0.3, Combat from v0.4) and the Roots chapter", () => {
    expect(skills.map((s) => s.id)).toEqual([
      "skill.farming",
      "skill.foraging",
      "skill.mining",
      "skill.smithing",
      "skill.cooking",
      "skill.fishing",
      "skill.combat",
      // v0.5 (6.10).
      "skill.engineering",
      "skill.exploration",
      "skill.husbandry",
      "skill.friendship",
      // v0.7 (call 23).
      "skill.arcana",
    ]);
    expect(quests.filter((q) => q.chapter === "roots")).toHaveLength(10);
  });

  test("the Almanac has no loop and every quest can be completed (acceptance test 45)", () => {
    expect(validateContent(content).issues).toEqual([]);
    expect(checkReachability(content).unreachableQuests).toEqual([]);
  });

  test("exactly one quest opens the tab, and every other one leads back to it", () => {
    const roots = quests.filter((q) => q.needs.length === 0);
    expect(roots.map((q) => q.id)).toEqual(["quest.sprout.first_leaves"]);
  });

  test("Roots only looks at the world as it stands, so a v0.1 island keeps its progress", () => {
    const sticky = quests
      .filter((q) => q.chapter === "roots")
      .flatMap((q) => q.objectives)
      .filter((o) => "atLeast" in o && "count" in o);
    // The first harvest is the one thing an old island has to do again.
    expect(sticky).toEqual([{ count: "harvested:species.turnip", atLeast: 1 }]);
  });

  test("v0.1 actions give XP in the skills the spec names", () => {
    const all: readonly BlockDef[] = blocks;
    const xpOf = (id: string) => all.find((b) => b.id === id)?.xp;
    expect(xpOf("block.heartwood_log")).toEqual({ skill: "skill.foraging", amount: 6 });
    expect(xpOf("block.heartwood_leaves")).toEqual({ skill: "skill.foraging", amount: 1 });
    expect(species.find((s) => s.id === "species.turnip")?.xp).toEqual({
      skill: "skill.farming",
      amount: 6,
    });
    const made: readonly RecipeDef[] = recipes;
    const smithing = made.filter((r) => r.xp?.skill === "skill.smithing").map((r) => r.id);
    expect(smithing.slice(0, 4)).toEqual([
      "recipe.wood_axe",
      "recipe.wood_shovel",
      "recipe.wood_hoe",
      "recipe.wood_bucket",
    ]);
    for (const id of smithing) expect(made.find((r) => r.id === id)?.outputs).toHaveLength(1);
  });

  test("a common satchel gives one pick, and everything in it exists", () => {
    const satchel: ItemDef | undefined = items.find((i) => i.id === "item.satchel_common");
    expect(satchel?.use).toMatchObject({ kind: "open", picks: 1 });
    expect(satchel?.maxStack).toBe(99);
  });

  test("the level curve starts at 60 XP and the cap is 50", () => {
    const { xpBase, xpPower, cap, perkEvery } = balance.skills;
    const toNext = (level: number) => Math.round(xpBase * level ** xpPower);
    expect([1, 2, 3, 10].map(toNext)).toEqual([60, 195, 388, 3007]);
    expect(cap).toBe(50);
    expect(perkEvery).toBe(5);
  });
});

describe("validateContent, quests and skills", () => {
  test("accepts quests that follow one another", () => {
    const raw = withQuests([quest("a"), quest("b", { needs: ["quest.test.a"] })]);
    expect(issuesOf(raw)).toEqual([]);
    expect(validateContent(raw).counts).toMatchObject({ quests: 2, skills: 0 });
  });

  test("reports a quest that needs one that does not exist", () => {
    expect(issuesOf(withQuests([quest("a", { needs: ["quest.test.gone"] })]))).toContain(
      "dangling_ref quests[quest.test.a].needs[0]",
    );
  });

  test("reports a loop in what quests need", () => {
    const raw = withQuests([
      quest("a", { needs: ["quest.test.b"] }),
      quest("b", { needs: ["quest.test.a"] }),
    ]);
    expect(validateContent(raw).issues.map((i) => i.code)).toContain("cycle");
  });

  test("a tab laid out by hand needs a spot for every quest, one quest a spot (D-307)", () => {
    const hand = withQuests([
      quest("a", { pos: { x: 0, y: 0 } }),
      quest("b", { needs: ["quest.test.a"], pos: { x: 1, y: 0 } }),
    ]);
    expect(issuesOf(hand)).toEqual([]);
    expect(
      issuesOf(
        withQuests([quest("a", { pos: { x: 0, y: 0 } }), quest("b", { needs: ["quest.test.a"] })]),
      ),
    ).toContain("schema quests[quest.test.b].pos");
    expect(
      issuesOf(
        withQuests([
          quest("a", { pos: { x: 0, y: 0 } }),
          quest("b", { needs: ["quest.test.a"], pos: { x: 0, y: 0 } }),
        ]),
      ),
    ).toContain("schema quests[quest.test.b].pos");
  });

  test("reports objectives, rewards and guides that point at nothing", () => {
    const raw = withQuests([
      quest("a", {
        objectives: [
          { have: { item: "item.gone" }, count: 1 },
          {
            any: [
              { standing: "te.gone", atLeast: 1 },
              { standing: "no_such_tag", atLeast: 1 },
            ],
          },
          { count: "crafted:item.gone", atLeast: 1 },
        ],
        rewards: { items: [{ item: "item.gone", count: 1 }] },
        guide: ["recipe.gone"],
      }),
    ]);
    expect(issuesOf(raw)).toEqual(
      expect.arrayContaining([
        "dangling_ref quests[quest.test.a].objectives[0].have",
        "dangling_ref quests[quest.test.a].objectives[1].any[0].standing",
        "dangling_ref quests[quest.test.a].objectives[1].any[1].standing",
        "dangling_ref quests[quest.test.a].objectives[2].count",
        "dangling_ref quests[quest.test.a].rewards.items[0].item",
        "dangling_ref quests[quest.test.a].guide[0]",
      ]),
    );
  });

  test("reports a missing tab or chapter name", () => {
    const raw = withQuests([quest("a", { chapter: "two" })]);
    expect(issuesOf(raw)).toEqual(["missing_string quests[quest.test.a].chapter"]);
  });

  test("a quest that asks for something only a later quest gives can never be done", () => {
    const set = validFixture();
    const prize = defineItem({
      id: "item.test_prize",
      name: "test.pebble.name",
      description: "test.pebble.desc",
      maxStack: 99,
      sprite: "item.test_prize",
      tags: [],
    });
    const wantsPrize = { have: { item: "item.test_prize" }, count: 1 };
    const givesPrize = { items: [{ item: "item.test_prize", count: 1 }] };
    // In order: the first gives the prize, the second asks for it.
    const good = withQuests(
      [
        quest("a", { rewards: givesPrize }),
        quest("b", { needs: ["quest.test.a"], objectives: [wantsPrize] }),
      ],
      { items: [...set.items, prize] },
    );
    expect(issuesOf(good)).toEqual([]);
    // Out of order: the first asks for what only the second gives.
    const bad = withQuests(
      [
        quest("a", { objectives: [wantsPrize] }),
        quest("b", { needs: ["quest.test.a"], rewards: givesPrize }),
      ],
      { items: [...set.items, prize] },
    );
    expect(issuesOf(bad)).toEqual([
      "unreachable items[item.test_prize]",
      "unreachable quests[quest.test.a]",
      "unreachable quests[quest.test.b]",
    ]);
  });

  test("what a satchel can hold counts as reachable once the satchel is", () => {
    const set = validFixture();
    const charm = set.items.find((i) => i.id === "item.test_charm");
    const satchel = defineItem({
      id: "item.test_satchel",
      name: "test.pebble.name",
      description: "test.pebble.desc",
      maxStack: 99,
      sprite: "item.test_satchel",
      tags: [],
      use: {
        kind: "open",
        picks: 1,
        table: { entries: [{ item: "item.test_charm", min: 1, max: 1, weight: 1 }] },
      },
    });
    const raw = withQuests(
      [quest("a", { rewards: { items: [{ item: "item.test_satchel", count: 1 }] } })],
      // No bench and no charm recipe: the satchel is the only way to a charm.
      {
        items: [set.items[0], ...(charm ? [charm] : []), satchel],
        recipes: [],
        tileEntities: [],
      },
    );
    expect(issuesOf(raw)).toEqual([]);
  });

  test("reports XP in a skill that does not exist, and a skill with no name", () => {
    const set = validFixture();
    const raw: RawContent = {
      ...set,
      blocks: [{ ...set.blocks[0], xp: { skill: "skill.gone", amount: 1 } }],
      skills: [
        defineSkill({
          id: "skill.test",
          name: "test.skill.name",
          description: "test.pebble.desc",
          icon: "ui.skill.test",
          passive: { stat: "moveSpeed", perLevel: 0.01 },
        }),
      ],
    };
    expect(issuesOf(raw)).toEqual([
      "dangling_ref blocks[block.test_soil].xp.skill",
      "missing_string skills[skill.test].name",
    ]);
  });

  test("objective shapes: a counter needs a known kind, and `any` needs a choice", () => {
    expect(
      ObjectiveSchema.safeParse({ count: "harvested:species.turnip", atLeast: 1 }).success,
    ).toBe(true);
    expect(ObjectiveSchema.safeParse({ count: "slept", atLeast: 1 }).success).toBe(true);
    expect(ObjectiveSchema.safeParse({ count: "baked:item.turnip", atLeast: 1 }).success).toBe(
      false,
    );
    expect(ObjectiveSchema.safeParse({ any: [{ tiles: 10 }] }).success).toBe(false);
    expect(QuestDefSchema.safeParse({ ...quest("a"), objectives: [] }).success).toBe(false);
  });
});

describe("v0.2 stage B content, the stone chain (5.1 to 5.6, 5.9)", () => {
  const allBlocks: readonly BlockDef[] = blocks;
  const allItems: readonly ItemDef[] = items;
  const allRecipes: readonly RecipeDef[] = recipes;
  const block = (id: string) => allBlocks.find((b) => b.id === id);
  const item = (id: string) => allItems.find((i) => i.id === id);

  test("a hammer takes cobblestone to gravel, gravel to sand and sand to dust", () => {
    const chain = ["cobblestone", "gravel", "sand", "dust"];
    chain.slice(0, 3).forEach((name, index) => {
      expect(block(`block.${name}`)?.dropsWith?.hammer?.rolls).toEqual([
        { item: `item.${chain[index + 1]}`, min: 1, max: 1, chance: 1 },
      ]);
      // Any other tool gives the block back.
      expect(block(`block.${name}`)?.drops.rolls[0]?.item).toBe(`item.${name}`);
    });
    expect(block("block.dust")?.dropsWith).toBeUndefined();
    // A better tool is faster, never required (5.1).
    for (const name of chain) expect(block(`block.${name}`)?.minTier).toBe(0);
  });

  test("stone tools have a stone head on a wood handle and binding (D-076)", () => {
    const kinds = ["axe", "pickaxe", "shovel", "hoe", "hammer"];
    for (const kind of kinds) {
      expect(item(`item.stone_${kind}`)?.tool).toEqual({
        kind,
        parts: { head: "material.stone", handle: "material.wood", binding: "material.wood" },
      });
    }
    expect(item("item.wood_pickaxe")?.tool?.parts.head).toBe("material.wood");
    const cost = (id: string) => allRecipes.find((r) => r.id === id)?.inputs[0]?.count;
    expect(kinds.map((kind) => cost(`recipe.stone_${kind}`))).toEqual([3, 3, 1, 2, 2]);
  });

  test("every sievable block has a table for each mesh, and the mesh is never used up", () => {
    const sieving = allRecipes.filter((r) => r.station === "station.sieve");
    // Four blocks, and a table for each of the five meshes (copper since v0.3, skysilver and iron since v0.5).
    expect(sieving).toHaveLength(20);
    for (const recipe of sieving) {
      expect(recipe.outputs).toEqual([]);
      expect(recipe.timeSec).toBe(balance.sieve.workSec);
      expect(recipe.xp).toEqual({ skill: "skill.foraging", amount: 2 });
      const [what, mesh] = recipe.inputs;
      expect(what?.consumed).toBeUndefined();
      expect(mesh?.consumed).toBe(false);
      expect(
        item("item" in (mesh?.ref ?? {}) ? (mesh?.ref as { item: string }).item : "")?.tags,
      ).toContain("mesh");
    }
    // Dirt through a string mesh is 3 pebbles on average: 4 dirt make 3 cobblestone (5.12).
    const dirt = sieving.find((r) => r.id === "recipe.sieve_dirt_string");
    expect(dirt?.loot?.rolls[0]).toEqual({ item: "item.pebble", min: 2, max: 4, chance: 1 });
  });

  test("the Stone chapter follows Roots, and its Land Seed can be held from the day it is earned", () => {
    const stone = quests.filter((q) => q.chapter === "stone");
    expect(stone.map((q) => q.id.slice("quest.sprout.".length))).toEqual([
      "sieve",
      "pebbles",
      "cobblestone",
      "hammer",
      "smaller",
      "stone_age",
      "finer_mesh",
    ]);
    expect(stone[0]?.needs).toEqual(["quest.sprout.first_dirt"]);
    expect(stone.find((q) => q.id === "quest.sprout.stone_age")?.rewards.items).toEqual([
      { item: "item.land_seed", count: 1 },
    ]);
    expect(checkReachability(content)).toEqual({
      unreachableItems: [],
      unreachableRecipes: [],
      unreachableCookRecipes: [],
      unreachableQuests: [],
      unreachableProjects: [],
    });
  });
});

describe("validateContent, loot recipes and tool drops", () => {
  test("a recipe must give something, and its loot must exist", () => {
    const set = validFixture();
    const [bench, charm] = set.recipes;
    const empty = { ...charm, outputs: [] };
    expect(issuesOf({ ...set, recipes: [bench, empty] })).toContain(
      "schema recipes[recipe.test_charm]",
    );
    const ghost = {
      ...empty,
      loot: { rolls: [{ item: "item.test_ghost", min: 1, max: 1, chance: 0.5 }] },
    };
    expect(issuesOf({ ...set, recipes: [bench, ghost] })).toEqual([
      "dangling_ref recipes[recipe.test_charm].loot.rolls[0].item",
    ]);
  });

  test("a drop for a kind of tool needs such a tool to exist", () => {
    const set = validFixture();
    const drops = { rolls: [{ item: "item.test_pebble", min: 1, max: 1, chance: 1 }] };
    const raw = { ...set, blocks: [{ ...set.blocks[0], dropsWith: { hammer: drops } }] };
    expect(issuesOf(raw)).toEqual(["dangling_ref blocks[block.test_soil].dropsWith.hammer"]);
  });
});

describe("v0.2 stage B content, water and fire (5.1 to 5.5, 5.9)", () => {
  const allItems: readonly ItemDef[] = items;
  const allRecipes: readonly RecipeDef[] = recipes;
  const allEntities: readonly TileEntityDef[] = tileEntities;
  const item = (id: string) => allItems.find((i) => i.id === id);
  const recipe = (id: string) => allRecipes.find((r) => r.id === id);
  const parts = (id: string) => allEntities.find((te) => te.id === id)?.components ?? [];
  const reach = (over: Partial<Parameters<typeof checkReachability>[0]>) =>
    checkReachability({ ...content, ...over });

  test("there are two fluids, and they are measured in charges of a bucket", () => {
    // The molten metals of v0.3 are the Foundry's, and brine is the chemical bath's (v0.6).
    const plain = fluids.filter((fluid) => !("molten" in fluid));
    // Sap is Heartcraft's (v0.9, 5.2).
    expect(plain.map((fluid) => fluid.id)).toEqual([
      "fluid.water",
      "fluid.magma",
      "fluid.brine",
      "fluid.sap",
      // Liquid starlight is a lightwell's (v0.9, 5.3).
      "fluid.liquid_starlight",
    ]);
    expect(balance.fluids.bucketMb).toBe(4 * balance.fluids.chargeMb);
    expect(recipe("recipe.clay")?.fluidIn).toEqual({ fluid: "fluid.water", mb: 250 });
    expect(recipe("recipe.magma")?.fluidOut).toEqual({ fluid: "fluid.magma", mb: 250 });
  });

  test("the machines have the parts the spec gives them", () => {
    expect(parts("te.rain_barrel")).toEqual([
      {
        kind: "tank",
        capacityMb: 4000,
        accepts: ["fluid.water"],
        rain: { fluid: "fluid.water", mbPerMin: 1000 },
      },
      { kind: "processor", station: "station.barrel", auto: { inSlots: 1, outSlots: 1 } },
      { kind: "helperSlot", accepts: ["item.dew_bug"] },
    ]);
    expect(parts("te.kiln")).toContainEqual({
      kind: "processor",
      station: "station.kiln",
      auto: { inSlots: 2, outSlots: 1 },
    });
    expect(parts("te.kiln")).toContainEqual({
      kind: "light",
      value: 2,
      color: "warm",
      when: "working",
    });
    expect(parts("te.crucible")).toContainEqual({
      kind: "processor",
      station: "station.crucible",
      auto: { inSlots: 1, outSlots: 0 },
      needsHeat: 1,
    });
    expect(parts("te.crucible")).toContainEqual({
      kind: "tank",
      capacityMb: 1000,
      accepts: ["fluid.magma"],
    });
    expect(parts("te.campfire")).toContainEqual({ kind: "heat", value: 1 });
    // Three cobblestone a minute, into one slot.
    expect(parts("te.stone_spring")).toEqual([
      expect.objectContaining({ kind: "generator", everySec: 20 }),
      { kind: "container", slots: 1, filter: ["stone"] },
    ]);
  });

  test("lights: campfire 4, torch 3, lantern 5, and 2 for a torch in the hand", () => {
    const radius = (id: string) =>
      parts(id).flatMap((part) => (part.kind === "light" ? [part.value] : []));
    expect(radius("te.campfire")).toEqual([4]);
    expect(radius("te.torch")).toEqual([3]);
    expect(radius("te.lantern")).toEqual([5]);
    expect(item("item.torch")?.light).toEqual({ value: 2, color: "warm" });
  });

  test("the kiln bakes five things, each with one piece of fuel", () => {
    // The kiln's v0.3 work (foundry bricks, casts) waits for the first Blooming.
    const baked = allRecipes.filter((r) => r.station === "station.kiln" && !r.requires);
    expect(baked.map((r) => r.outputs[0]?.item)).toEqual([
      "item.brick",
      "item.glass",
      "item.charcoal",
      "item.clay_bucket",
      "item.crucible",
    ]);
    for (const r of baked) {
      expect(r.inputs[1]).toEqual({ ref: { tag: "fuel" }, count: 1 });
      expect(r.timeSec).toBe(12);
      expect(r.xp).toEqual({ skill: "skill.smithing", amount: 3 });
    }
    // The biome islands' woods and ember coal (v0.5) burn too, but come from islands.
    const islandWoods = [
      "item.capwood",
      "item.palmwood",
      "item.old_oak",
      "item.frost_pine",
      "item.ashwood",
      "item.ember_coal",
      "item.oil_shale",
      // The ember charm's mote comes from a charm (v0.9, 5.2).
      "item.ember_mote",
    ];
    const fuel = allItems.filter((i) => i.tags.includes("fuel") && !islandWoods.includes(i.id));
    expect(fuel.map((i) => i.id)).toEqual([
      "item.heartwood_log",
      "item.heartwood_planks",
      "item.twig",
      "item.charcoal",
    ]);
  });

  test("a wooden bucket holds water, a clay one holds magma too", () => {
    // Both carry sap too (v0.9, D-350).
    expect(item("item.wood_bucket")?.fills).toEqual({
      "fluid.water": "item.wood_bucket_water",
      "fluid.sap": "item.wood_bucket_sap",
    });
    expect(item("item.clay_bucket")?.fills).toMatchObject({
      "fluid.water": "item.clay_bucket_water",
      "fluid.magma": "item.clay_bucket_magma",
    });
    for (const id of ["item.wood_bucket_water", "item.clay_bucket_water"]) {
      expect(item(id)?.holds).toBe("fluid.water");
      expect(item(id)?.tags).toContain("bucket_water");
      // Both still water the garden.
      expect(item(id)?.use).toEqual({ kind: "water" });
    }
    expect(item("item.clay_bucket_magma")).toMatchObject({
      holds: "fluid.magma",
      use: { kind: "pour" },
      charges: { max: 4, emptyItem: "item.clay_bucket" },
    });
  });

  test("the stone spring gives both buckets back", () => {
    expect(recipe("recipe.stone_spring")?.inputs).toEqual([
      { ref: { item: "item.clay_bucket_magma" }, count: 1, emptied: true },
      { ref: { tag: "bucket_water" }, count: 1, emptied: true },
      { ref: { item: "item.cobblestone" }, count: 4 },
    ]);
  });

  test("the Water and fire chapter follows the spec", () => {
    const all: readonly QuestDef[] = quests;
    const water = all.filter((q) => q.chapter === "water");
    const short = (id: string) => id.replace("quest.sprout.", "");
    expect(water.map((q) => [short(q.id), q.needs.map(short)])).toEqual([
      ["rain_barrel", ["chest"]],
      ["mud_pies", ["smaller", "rain_barrel"]],
      ["kiln", ["mud_pies"]],
      ["bricks", ["kiln"]],
      ["crucible", ["kiln"]],
      ["magma", ["crucible"]],
      ["stone_spring", ["magma"]],
      ["lantern", ["kiln"]],
    ]);
    const reward = (key: string) => all.find((q) => short(q.id) === key)?.rewards.items;
    expect(reward("bricks")).toEqual([{ item: "item.land_seed", count: 1 }]);
    expect(reward("stone_spring")).toEqual([{ item: "item.satchel_fine", count: 1 }]);
  });

  test("magma needs a fire, and only a clay bucket can carry it", () => {
    const signalItems = new Set(
      (content.items as readonly { id: string; tags: readonly string[] }[])
        // Signal pieces and rails (v0.6, 5.5 and 5.7) come after the Foundry.
        .filter((one) => one.tags.includes("signal") || one.tags.includes("rails"))
        .map((one) => one.id),
    );
    const crossedItems = new Set(
      geneticsSpecies.flatMap((one) => one.harvest.rolls.map((roll) => roll.item)),
    );
    const v08Items = new Set(
      [
        ...geneticsItems,
        ...resourceItems,
        ...beeItems,
        ...beeRecipes,
        ...artisanItems,
        ...artisanRecipes,
        ...decorItems,
        ...decorRecipes,
        // Heartcraft waits for the third Blooming (v0.9, 5.2).
        ...heartcraftItems,
        ...heartcraftRecipes,
        ...charmItems,
        ...charmRecipes,
        ...riteItems,
        ...riteRecipes,
        // So does Stargazing (v0.9, 5.3).
        ...stargazingItems,
        ...stargazingRecipes,
        // And Starwatch, which Astra opens after the third Blooming (5.8).
        ...starwatchItems,
        ...starwatchRecipes,
      ].map((one) => one.id),
    );
    const noFire = reach({ recipes: allRecipes.filter((r) => r.id !== "recipe.campfire") });
    // The trades wait for the first Blooming, whose capstone asks for a stone spring.
    // Everything of the Forge and the Foundry waits for the Blooming, so it is out of reach too.
    // The Eddy's shrine trades wait for a Keeper of Gale.
    const later = (id: string) => {
      const r = allRecipes.find((x) => x.id === id);
      return (
        r?.requires !== undefined ||
        r?.station === "station.eddy_shrine" ||
        id === "item.eddy_token" ||
        // The skysilver mesh needs Frost Spire's ore (D-188).
        id.endsWith("_skysilver") ||
        // So does the iron mesh, from iron nuggets (D-194).
        id.endsWith("_iron") ||
        id === "item.iron_mesh" ||
        // Thaumium is an iron ingot infused after the Foundry (v0.7, D-261).
        id.startsWith("item.thaumium_") ||
        // Starmetal is iron ore under a beam, after the Foundry (v0.9, D-356).
        id.startsWith("item.starmetal_") ||
        id === "recipe.starmetal_ingot" ||
        // The linking wand is bound in copper (v0.9, D-356).
        id === "item.linking_wand" ||
        // Astra's keepsake waits for a constellation traced through glass (D-357).
        id === "item.tender_star_map" ||
        // A cauldron brews over a fire (v0.7, 5.4).
        r?.station === "station.cauldron" ||
        // A Font's crafts above its first tier need its rings, after the third Blooming (v0.9, 5.2).
        r?.station === "station.font" ||
        // And its press and pieces are made of iron, after the Foundry.
        // Armor is made after the third Blooming (v0.7, D-259), and gems
        // come from the iron and skysilver meshes (D-260).
        ["armor", "gem", "brew", "essence", "magic", "reagent"].some(
          (tag) => content.items.find((one) => one.id === id)?.tags.includes(tag) === true,
        ) ||
        // The tank and the pump are made of steel, which needs a fire (v0.6, 5.4).
        id === "item.fluid_tank" ||
        id === "item.pump" ||
        id === "item.deployer" ||
        id === "item.harvester_arm" ||
        id === "item.mech_crafter" ||
        // The radiant satchel is the first Canopy bud's (v0.7, D-270).
        id === "item.satchel_radiant" ||
        // Signal pieces are made of iron and spark dust, after the Foundry (v0.6, 5.5).
        signalItems.has(id) ||
        // Crossed crops and flowers are bred on crop sticks after the first bud (v0.8, 5.1).
        crossedItems.has(id) ||
        // Everything of v0.8's genetics and resource crops waits for the first bud (5.1, 5.2).
        v08Items.has(id) ||
        // The calling tools come from the stones the third Blooming stands (v0.7, 5.1).
        content.items.find((one) => one.id === id)?.tags.includes("calling_tool") === true ||
        AFTER_BLOOM_ITEMS.has(id) ||
        roostRecipes.some((one) => one.id === id) ||
        // Arkwood comes from the Overgrown Ark (v0.8, 5.15).
        id === "recipe.arkwood_planks" ||
        // Spellweaving waits for the third Blooming's Scribe's Table (v0.9, 5.4).
        /glyph_|focus_|spellbook_|spell_parchment|spell_turret|scribes_table|tender_grimoire|golem_/.test(
          id,
        )
      );
    };
    const notTrades = noFire.unreachableRecipes.filter(
      (id) => !id.startsWith("recipe.trade.") && !later(id),
    );
    expect(notTrades).toEqual(["recipe.magma", "recipe.stone_spring"]);
    expect(noFire.unreachableItems.filter((id) => !later(id))).toEqual([
      "item.clay_bucket_magma",
      "item.campfire",
      "item.stone_spring",
    ]);
    // The Hearth tab opens with the Blooming, so it is out of reach too.
    const sproutQuests = noFire.unreachableQuests.filter((id) => id.startsWith("quest.sprout."));
    expect(sproutQuests).toEqual([
      "quest.sprout.crucible",
      "quest.sprout.magma",
      "quest.sprout.stone_spring",
      "quest.sprout.island_drifts",
      "quest.sprout.into_the_burrow",
      "quest.sprout.seed_sling",
      "quest.sprout.great_puffbun",
      "quest.sprout.ready_to_bloom",
      "quest.sprout.first_petal",
      "quest.sprout.home_for_a_friend",
      "quest.sprout.full_house",
    ]);

    const noClayBucket = reach({
      recipes: allRecipes.filter((r) => r.id !== "recipe.clay_bucket"),
      quests: [],
    });
    expect(noClayBucket.unreachableItems).toContain("item.clay_bucket_magma");
    expect(noClayBucket.unreachableItems).not.toContain("item.wood_bucket_water");
  });

  test("clay needs water in a tank: rain, or a bucket poured in", () => {
    const dry = (list: readonly TileEntityDef[]) =>
      list.map((te) => ({
        ...te,
        components: te.components.map((part) =>
          part.kind === "tank"
            ? { kind: part.kind, capacityMb: part.capacityMb, accepts: part.accepts }
            : part,
        ),
      }));
    // No rain: a bucket filled from the sky still carries water to the barrel.
    expect(reach({ tileEntities: dry(allEntities) }).unreachableRecipes).toEqual([]);
    // No rain and nothing that holds water: the barrel stays dry.
    const noBuckets = reach({
      tileEntities: dry(allEntities),
      items: allItems.map((i) => {
        if (i.holds !== "fluid.water") return i;
        const { holds, ...rest } = i;
        void holds;
        return rest;
      }),
    });
    expect(noBuckets.unreachableRecipes).toContain("recipe.clay");
  });
});

describe("validateContent, machines and fluids", () => {
  const sap = { id: "fluid.test_sap", name: "test.soil.name", sprite: "ui.test_sap" };
  const drops = { rolls: [{ item: "item.test_pebble", min: 1, max: 1, chance: 1 }] };
  /** The fixture with its bench changed: other parts added, or its processor changed. */
  function withBench(
    extra: unknown[],
    processor: Record<string, unknown> = {},
    over: Partial<RawContent> = {},
  ): RawContent {
    const set = validFixture();
    const bench = set.tileEntities[0];
    if (!bench) throw new Error("the fixture has no bench");
    const components = [{ ...bench.components[0], ...processor }, ...extra];
    return { ...set, fluids: [sap], tileEntities: [{ ...bench, components }], ...over };
  }
  const tank = (rain = true) => ({
    kind: "tank",
    capacityMb: 1000,
    accepts: [sap.id],
    ...(rain ? { rain: { fluid: sap.id, mbPerMin: 10 } } : {}),
  });
  const charmWith = (over: Record<string, unknown>) => {
    const [bench, charm] = validFixture().recipes;
    return [bench, { ...charm, ...over }];
  };

  test("a generator needs a container to fill", () => {
    const generator = { kind: "generator", loot: drops, everySec: 5 };
    expect(issuesOf(withBench([generator]))).toEqual([
      "schema tileEntities[te.test_bench].components[1]",
    ]);
    expect(issuesOf(withBench([generator, { kind: "container", slots: 1 }]))).toEqual([]);
  });

  test("a recipe's fluid must exist and fit a tank of its station", () => {
    const wet = { recipes: charmWith({ fluidIn: { fluid: sap.id, mb: 100 } }) };
    expect(issuesOf(withBench([], {}, wet))).toEqual(["schema recipes[recipe.test_charm].fluidIn"]);
    expect(issuesOf(withBench([tank()], {}, wet))).toEqual([]);
    const ghost = { recipes: charmWith({ fluidIn: { fluid: "fluid.test_ghost", mb: 100 } }) };
    expect(issuesOf(withBench([tank()], {}, ghost))).toEqual([
      "dangling_ref recipes[recipe.test_charm].fluidIn.fluid",
    ]);
    const flood = { recipes: charmWith({ fluidOut: { fluid: sap.id, mb: 5000 } }) };
    expect(issuesOf(withBench([tank()], {}, flood))).toEqual([
      "schema recipes[recipe.test_charm].fluidOut",
    ]);
  });

  test("a fluid nothing ever makes leaves its recipes out of reach", () => {
    const wet = { recipes: charmWith({ fluidIn: { fluid: sap.id, mb: 100 } }) };
    expect(issuesOf(withBench([tank(false)], {}, wet))).toEqual([
      "unreachable items[item.test_charm]",
      "unreachable recipes[recipe.test_charm]",
    ]);
  });

  test("a recipe may give only a fluid", () => {
    const melt = { recipes: charmWith({ outputs: [], fluidOut: { fluid: sap.id, mb: 100 } }) };
    // The charm itself is then made by nothing.
    expect(issuesOf(withBench([tank(false)], {}, melt))).toEqual([
      "unreachable items[item.test_charm]",
    ]);
  });

  test("a machine's recipes must fit its slots", () => {
    expect(issuesOf(withBench([], { auto: { inSlots: 1, outSlots: 0 } }))).toEqual([
      "schema recipes[recipe.test_charm].station",
    ]);
    expect(issuesOf(withBench([], { auto: { inSlots: 1, outSlots: 1 } }))).toEqual([]);
  });

  test("a machine that needs heat needs something warm to exist", () => {
    expect(issuesOf(withBench([], { needsHeat: 1 }))).toEqual([
      "schema tileEntities[te.test_bench].components[0].needsHeat",
    ]);
    expect(issuesOf(withBench([{ kind: "heat", value: 1 }], { needsHeat: 1 }))).toEqual([]);
  });

  test("a tank only takes rain it accepts", () => {
    const wrong = { ...tank(), rain: { fluid: "fluid.test_other", mbPerMin: 10 } };
    expect(issuesOf(withBench([wrong]))).toEqual([
      "schema tileEntities[te.test_bench].components[1].rain.fluid",
    ]);
  });

  test("an item that holds a fluid needs charges, and one that pours must hold something", () => {
    const set = validFixture();
    const [pebble, ...rest] = set.items;
    expect(
      issuesOf({ ...set, fluids: [sap], items: [{ ...pebble, holds: sap.id }, ...rest] }),
    ).toEqual(["schema items[item.test_pebble].holds"]);
    expect(issuesOf({ ...set, items: [{ ...pebble, use: { kind: "pour" } }, ...rest] })).toEqual([
      "schema items[item.test_pebble].use",
    ]);
  });

  test("a recipe that takes any item of a kind needs words for that kind", () => {
    const set = validFixture();
    const { "ui.tag.stone.small": gone, ...strings } = set.strings;
    void gone;
    expect(issuesOf({ ...set, strings })).toEqual([
      "missing_string recipes[recipe.test_charm].inputs[0].ref.tag",
    ]);
  });
});

describe("v0.2 stage B content, shapes (5.1, 5.2, 5.5)", () => {
  const allBlocks: readonly BlockDef[] = blocks;
  const allRecipes: readonly RecipeDef[] = recipes;
  const block = (id: string) => {
    const found = allBlocks.find((b) => b.id === id);
    if (!found) throw new Error(`no block ${id}`);
    return found;
  };
  const gives = (id: string) => allRecipes.find((r) => r.id === id)?.outputs[0];

  test("slabs and stairs are solid and stood on, a ladder is air, a fence is a wall", () => {
    for (const id of ["block.cobble_slab", "block.brick_slab"]) {
      expect(block(id)).toMatchObject({ shape: "slab", solid: true, walkableTop: true });
    }
    for (const id of ["block.plank_stairs", "block.cobble_stairs"]) {
      expect(block(id)).toMatchObject({ shape: "stairs", rotates: true, walkableTop: true });
    }
    expect(block("block.ladder")).toMatchObject({ shape: "ladder", rotates: true, solid: false });
    expect(block("block.plank_fence")).toMatchObject({
      shape: "fence",
      solid: true,
      walkableTop: false,
    });
    expect(block("block.water")).toMatchObject({
      shape: "liquid",
      unbreakable: true,
      tags: ["water"],
    });
    // A better tool is faster, never required (5.1). Ore of v0.5 is the exception (D-162).
    for (const def of allBlocks) {
      if (!def.tags.includes("ore")) expect(def.minTier).toBe(0);
    }
  });

  test("each shape is drawn with the sprites its kind needs", () => {
    expect(blockSprites(block("block.cobble_slab"))).toEqual([
      "block.cobblestone.top",
      "block.cobble_slab.front",
    ]);
    // Stairs are drawn with the top and front of their material, as a low tread and a high back (issue #244).
    expect(blockSprites(block("block.plank_stairs"))).toEqual([
      "block.heartwood_planks.top",
      "block.heartwood_planks.front",
    ]);
    expect(blockSprites(block("block.ladder"))).toEqual([
      "shape.ladder.n",
      "shape.ladder.e",
      "shape.ladder.s",
      "shape.ladder.w",
    ]);
    expect(blockSprites(block("block.plank_fence"))).toEqual([
      "shape.plank_fence.post",
      "shape.plank_fence.arm.n",
      "shape.plank_fence.arm.e",
      "shape.plank_fence.arm.s",
      "shape.plank_fence.arm.w",
    ]);
    expect(blockSprites(block("block.grass"))).toEqual([
      "block.grass.top",
      "block.grass.top.2",
      "block.grass.top.3",
      "block.grass.front",
    ]);
    // Its edge set is made by art:build from those faces (D-068).
    expect(edgeSprites(block("block.grass"))).toEqual({
      top: "block.grass.edge.top",
      front: "block.grass.edge.front",
    });
    expect(edgeSprites(block("block.water"))).toEqual({ top: "block.water.edge.top", front: null });
    expect(edgeSprites(block("block.heartwood_leaves"))).toEqual({
      top: "block.heartwood_leaves.edge.top",
      front: "block.heartwood_leaves.edge.front",
    });
    // A face that is a look of another block's has that look's edge set (D-138).
    expect(edgeSprites(block("block.cellar_wall"))).toEqual({
      top: "block.root_wall.edge.top@cellar",
      front: "block.root_wall.edge.front@cellar",
    });
  });

  test("the workbench cuts 6 slabs, 4 stairs, 3 ladders, 3 fences and a door", () => {
    expect(gives("recipe.cobble_slab")).toEqual({ item: "item.cobble_slab", count: 6 });
    expect(gives("recipe.brick_slab")).toEqual({ item: "item.brick_slab", count: 6 });
    expect(gives("recipe.plank_stairs")).toEqual({ item: "item.plank_stairs", count: 4 });
    expect(gives("recipe.cobble_stairs")).toEqual({ item: "item.cobble_stairs", count: 4 });
    expect(gives("recipe.ladder")).toEqual({ item: "item.ladder", count: 3 });
    expect(gives("recipe.plank_fence")).toEqual({ item: "item.plank_fence", count: 3 });
    expect(gives("recipe.door")).toEqual({ item: "item.door", count: 1 });
  });

  test("quest 28 opens Days: four stairs of either kind and a door", () => {
    const all: readonly QuestDef[] = quests;
    const quest = all.find((q) => q.id === "quest.sprout.up_and_over");
    expect(quest).toMatchObject({
      chapter: "days",
      needs: ["quest.sprout.wood_axe"],
      rewards: { items: [{ item: "item.heartwood_planks", count: 8 }] },
    });
    expect(quest?.objectives).toEqual([
      {
        any: [
          { count: "crafted:item.plank_stairs", atLeast: 4 },
          { count: "crafted:item.cobble_stairs", atLeast: 4 },
        ],
      },
      { count: "crafted:item.door", atLeast: 1 },
    ]);
  });
});

describe("validateContent, shapes", () => {
  const soil = () => {
    const found = validFixture().blocks[0];
    if (!found) throw new Error("the fixture has no block");
    return found;
  };
  const missing = (block: unknown, sprites: string[]) =>
    validateContent(
      { ...validFixture(), blocks: [block] },
      {
        spriteIds: new Set([
          ...sprites,
          "item.test_pebble",
          "item.test_bench",
          "item.test_charm",
          "te.test_bench.idle",
        ]),
      },
    ).issues.map((issue) => `${issue.code} ${issue.message}`);

  test("a block that rotates needs a front for each facing", () => {
    const turning = { ...soil(), rotates: true };
    expect(missing(turning, ["block.test_soil.top", "block.test_soil.front"])).toEqual(
      ["n", "e", "s", "w"].map(
        (facing) => `missing_sprite sprite "block.test_soil.front.${facing}" does not exist`,
      ),
    );
    const one = { ...turning, faces: { front: "block.test_soil.front" } };
    expect(issuesOf({ ...validFixture(), blocks: [one] })).toEqual([
      "schema blocks[block.test_soil].faces.front",
    ]);
  });

  test("a fence needs a post and four arms, and nothing stands on it", () => {
    const fence = { ...soil(), shape: "fence", walkableTop: false };
    expect(missing(fence, [])).toHaveLength(5);
    expect(issuesOf({ ...validFixture(), blocks: [{ ...soil(), shape: "fence" }] })).toEqual([
      "schema blocks[block.test_soil].walkableTop",
    ]);
  });
});

describe("stage D content, the garden (docs/23-milestone-v0.2-spec.md, 5.3 to 5.9)", () => {
  const FLOWERS = ["daisy", "clover", "bluebell", "poppy", "marigold", "buttercup"];
  // The islands' crops and flowers come with v0.5 (D-191) and have tests of their own.
  const kinds: readonly { id: string; kind: string }[] = species.filter(
    (one) => !("region" in one),
  );

  test("four more crops and six flowers grow", () => {
    // Crossed and resource crops come with v0.8 (5.1, 5.2).
    const v08 = (id: string) =>
      id.startsWith("species.res_") || geneticsSpecies.some((one) => one.id === id);
    const crops = kinds.filter((s) => s.kind === "crop" && !v08(s.id)).map((s) => s.id);
    // Seven more arrive with the Fields of v0.3.
    expect(crops).toEqual(
      ["turnip", "carrot", "potato", "bean", "flax", ...FIELD_CROPS].map(
        (name) => `species.${name}`,
      ),
    );
    // The four wildflowers of v0.7 come last (D-248).
    expect(kinds.filter((s) => s.kind === "flower" && !v08(s.id)).map((s) => s.id)).toEqual(
      [...FLOWERS, ...WILDFLOWER_NAMES].map((name) => `species.${name}`),
    );
  });

  test("every seed is planted, and a potato is its own seed", () => {
    const all: readonly ItemDef[] = items;
    const placed = (id: string) => all.find((item) => item.id === id)?.places;
    expect(placed("item.potato")).toBe("te.crop_potato");
    expect(placed("item.carrot_seeds")).toBe("te.crop_carrot");
    for (const name of FLOWERS) expect(placed(`item.${name}_seeds`)).toBe(`te.flower_${name}`);
  });

  test("a flower stands on grass or soil, has a bloom look, and gives its seeds back when broken", () => {
    const all: readonly TileEntityDef[] = tileEntities;
    for (const name of FLOWERS) {
      const flower = all.find((te) => te.id === `te.flower_${name}`);
      expect(flower?.placeOn).toEqual(["grass", "soil"]);
      expect(flower?.looks?.["bloom"]).toBe(`crop.${name}.bloom`);
      expect(flower?.breakable?.drops.rolls[0]?.item).toBe(`item.${name}_seeds`);
      expect(flower?.tags).toContain("decor");
    }
  });

  test("a flower without a bloom look is refused", () => {
    const raw = validFixture();
    const flower = {
      id: "species.test_flower",
      kind: "flower",
      type: "solar",
      rarity: "common",
      growSec: 10,
      harvest: { rolls: [] },
    };
    const te = {
      ...raw.tileEntities[0],
      id: "te.test_flower",
      components: [{ kind: "growable", species: "species.test_flower" }],
    };
    expect(
      issuesOf({
        ...raw,
        species: [flower],
        tileEntities: [...raw.tileEntities, te],
      }),
    ).toContain("schema tileEntities[te.test_flower].looks.bloom");
  });

  test("everything grown feeds the compost barrel: seeds 1, what grew 2", () => {
    const all: readonly TileEntityDef[] = tileEntities;
    const barrel = all
      .find((te) => te.id === "te.compost_barrel")
      ?.components.find((c) => c.kind === "accumulator");
    const values: Record<string, number> = barrel?.kind === "accumulator" ? barrel.values : {};
    const garden: readonly ItemDef[] = items;
    for (const item of garden.filter((i) => i.tags.includes("seed") || i.tags.includes("flower"))) {
      expect(values[item.id], item.id).toBe(item.tags.includes("seed") ? 1 : 2);
    }
    expect(values["item.potato"]).toBe(2);
  });

  test("bone meal has its use, and the Garden quests ask for different kinds", () => {
    const all: readonly ItemDef[] = items;
    expect(all.find((item) => item.id === "item.bone_meal")?.use).toEqual({ kind: "fertilize" });
    const book: readonly QuestDef[] = quests;
    const garden = book.filter((quest) => quest.chapter === "garden");
    expect(garden.map((quest) => quest.objectives)).toEqual([
      [{ distinct: "harvested", atLeast: 3 }],
      [{ distinct: "harvested", atLeast: 6 }],
    ]);
    expect(garden[0]?.needs).toEqual(["quest.sprout.first_harvest"]);
  });

  test("the whole garden is reachable from the starter island", () => {
    expect(checkReachability(content).unreachableItems).toEqual([]);
  });
});

describe("stage D content, the orchard and the sky (docs/23-milestone-v0.2-spec.md, 5.1 to 5.9)", () => {
  const TREES = [
    ["claybark", "item.clay", "water"],
    ["flintthorn", "item.flint", "stone"],
    ["sandwillow", "item.sand", "sand"],
  ] as const;
  const allBlocks: readonly BlockDef[] = blocks;
  const allItems: readonly ItemDef[] = items;
  const allEntities: readonly TileEntityDef[] = tileEntities;
  const block = (id: string) => allBlocks.find((b) => b.id === id);
  const partsOf = (id: string) => allEntities.find((te) => te.id === id)?.components ?? [];

  test("resource leaves stay without a trunk, ripen, and are picked for their material", () => {
    for (const [tree, material] of TREES) {
      const plain = block(`block.${tree}_leaves`);
      const ripe = block(`block.${tree}_leaves_ripe`);
      expect(plain?.tags).not.toContain("leaves");
      expect(plain?.becomes?.ripe).toEqual({ block: ripe?.id, minSec: 240, maxSec: 360 });
      expect(ripe?.harvest?.becomes).toBe(plain?.id);
      expect(ripe?.harvest?.loot.rolls[0]?.item).toBe(material);
      expect(ripe?.harvest?.xp).toEqual({ skill: "skill.foraging", amount: 3 });
      for (const leaves of [plain, ripe]) {
        expect(leaves?.hardness).toBe(0.3);
        expect(leaves?.drops.rolls[1]).toEqual({
          item: `item.sapling_${tree}`,
          min: 1,
          max: 1,
          chance: 0.1,
          pity: 8,
        });
      }
    }
    expect(block("block.flintthorn_leaves_ripe")?.harvest?.loot.rolls[0]).toMatchObject({
      min: 1,
      max: 1,
    });
    expect(block("block.claybark_leaves_ripe")?.harvest?.loot.rolls[0]).toMatchObject({
      min: 1,
      max: 2,
    });
  });

  test("a resource tree is a Heartwood trunk under its own leaves, and likes one thing close by", () => {
    for (const [tree, , near] of TREES) {
      const grown = species.find((s) => s.id === `species.${tree}`);
      expect(grown).toMatchObject({
        kind: "tree",
        growSec: 600,
        tags: ["resource_tree"],
        likes: { near, within: 3, factor: 1.5 },
      });
      const cells = content.structures.find((s) => s.id === `structure.${tree}_tree`)?.cells ?? [];
      expect(cells.filter((c) => c.block === "block.heartwood_log")).toHaveLength(3);
      expect(cells.filter((c) => c.block === `block.${tree}_leaves`)).toHaveLength(13);
      expect(allEntities.find((te) => te.id === `te.sapling_${tree}`)?.placeOn).toEqual([
        "soil",
        "sand",
      ]);
    }
    // A rain barrel counts as water for a claybark tree.
    expect(allEntities.find((te) => te.id === "te.rain_barrel")?.tags).toContain("water");
  });

  test("grafting joins a sapling with four of a material", () => {
    const all: readonly RecipeDef[] = recipes;
    for (const [tree, material] of TREES) {
      expect(all.find((r) => r.id === `recipe.graft_${tree}`)).toMatchObject({
        station: "station.grafting",
        inputs: [
          { ref: { item: "item.sapling" }, count: 1 },
          { ref: { item: material }, count: 4 },
        ],
        outputs: [{ item: `item.sapling_${tree}`, count: 1 }],
        timeSec: 5,
        xp: { skill: "skill.foraging", amount: 10 },
      });
    }
    expect(partsOf("te.grafting_bench")).toEqual([
      { kind: "processor", station: "station.grafting" },
    ]);
  });

  test("a net picks from the drift table, wants an open side, and likes wind and the current", () => {
    for (const [id, everySec, slots] of [
      ["te.twine_net", 90, 6],
      ["te.silk_net", 60, 9],
    ] as const) {
      const net = allEntities.find((te) => te.id === id);
      expect(net?.needsOpenSide).toBe(true);
      const generator = net?.components.find((c) => c.kind === "generator");
      if (generator?.kind !== "generator") throw new Error("no generator");
      expect(generator.everySec).toBe(everySec);
      expect(generator.loot).toBeUndefined();
      expect(generator.xp).toEqual({ skill: "skill.foraging", amount: 1 });
      expect(generator.boosts).toEqual([
        { weather: "weather.windy", factor: balance.drift.windyFactor },
        { facingCurrent: true, factor: balance.drift.facingFactor },
      ]);
      const weights = Object.fromEntries(
        (generator.table?.entries ?? []).map((entry) => [entry.item, entry.weight]),
      );
      expect(weights).toMatchObject({
        "item.twig": 30,
        "item.fiber": 20,
        "item.leaves": 15,
        "item.pebble": 10,
        "item.sapling": 4,
        "item.rope": 3,
        "item.bean_seeds": 3,
        "item.bluebell_seeds": 2,
        "item.mystery_pod": 1,
      });
      expect(Object.values(weights).reduce((sum, weight) => sum + weight, 0)).toBe(100);
      expect(net?.components).toContainEqual({ kind: "container", slots });
    }
    expect(balance.drift).toEqual({ windyFactor: 1.5, facingFactor: 1.5 });
  });

  test("the three tiny helpers: a moth that is fed, a worm and a dew bug that move in", () => {
    const moth = allEntities.find((te) => te.id === "te.silk_moth");
    expect(moth?.placeOn).toEqual(["leaves"]);
    expect(moth?.tags).toContain("helper");
    expect(moth?.looks?.["napping"]).toBe("te.silk_moth.napping");
    expect(moth?.components).toEqual([
      {
        kind: "generator",
        loot: { rolls: [{ item: "item.silk", min: 1, max: 1, chance: 1 }] },
        everySec: 300,
      },
      { kind: "container", slots: 1 },
      { kind: "upkeep", food: "plant", secPerItem: 1200, maxSec: 3600 },
    ]);
    const helper = (id: string) => allItems.find((item) => item.id === id)?.helper;
    expect(helper("item.compost_worm")).toEqual({ speed: 2 });
    expect(helper("item.dew_bug")).toEqual({ fillMb: 1000, at: "morning" });
    expect(partsOf("te.compost_barrel")).toContainEqual({
      kind: "helperSlot",
      accepts: ["item.compost_worm"],
    });
    expect(partsOf("te.rain_barrel")).toContainEqual({
      kind: "helperSlot",
      accepts: ["item.dew_bug"],
    });
    expect(balance.helpers.cap).toEqual([4, 8, 12, 16, 20]);
  });

  test("helpers and cocoons are found where the spec says", () => {
    const all: readonly RecipeDef[] = recipes;
    const chance = (recipe: string, item: string) =>
      all.find((r) => r.id === recipe)?.loot?.rolls.find((roll) => roll.item === item)?.chance;
    expect(chance("recipe.sieve_dirt_string", "item.compost_worm")).toBe(0.03);
    expect(chance("recipe.sieve_dirt_flint", "item.compost_worm")).toBe(0.03);
    expect(chance("recipe.sieve_sand_string", "item.dew_bug")).toBe(0.03);
    expect(chance("recipe.sieve_sand_flint", "item.dew_bug")).toBe(0.06);
    expect(block("block.heartwood_leaves")?.drops.rolls).toContainEqual({
      item: "item.silk_moth_cocoon",
      min: 1,
      max: 1,
      chance: 0.02,
      pity: 60,
    });
    const grass = allEntities.find((te) => te.id === "te.tall_grass");
    expect(grass?.breakable?.drops.rolls).toContainEqual({
      item: "item.dew_bug",
      min: 1,
      max: 1,
      chance: 0.02,
      requires: { weather: "weather.rain" },
    });
  });

  test("a bonsai pot grows by itself: half the harvest in one and a half times the time", () => {
    expect(partsOf("te.bonsai_pot")).toEqual([
      { kind: "planter", timeFactor: 1.5, yieldFactor: 0.5 },
    ]);
    const pot = allEntities.find((te) => te.id === "te.bonsai_pot");
    expect(Object.keys(pot?.looks ?? {})).toEqual(["growing", "ready"]);
  });

  test("the Orchard and sky chapter has its ten quests", () => {
    const book: readonly QuestDef[] = quests;
    const orchard = book.filter((quest) => quest.chapter === "orchard");
    expect(
      orchard.map((quest) => [
        quest.id.slice("quest.sprout.".length),
        quest.needs[0],
        quest.objectives[0],
      ]),
    ).toEqual([
      ["grafting_bench", "quest.sprout.finer_mesh", { standing: "te.grafting_bench", atLeast: 1 }],
      [
        "resource_tree",
        "quest.sprout.grafting_bench",
        { count: "grown:resource_tree", atLeast: 1 },
      ],
      ["picking_season", "quest.sprout.resource_tree", { count: "picked", atLeast: 6 }],
      ["tiny_tree", "quest.sprout.resource_tree", { count: "potted", atLeast: 1 }],
      ["cast_a_net", "quest.sprout.chest", { standing: "te.twine_net", atLeast: 1 }],
      ["wind_brings", "quest.sprout.cast_a_net", { count: "caught", atLeast: 10 }],
      ["leaf_guest", "quest.sprout.next_tree", { standing: "te.silk_moth", atLeast: 1 }],
      ["silk", "quest.sprout.leaf_guest", { standing: "te.silk_net", atLeast: 1 }],
      ["little_helpers", "quest.sprout.compost", { helpers: 2 }],
      [
        "pack_it_tight",
        "quest.sprout.cobblestone",
        { count: "crafted:item.cobblestone_x1", atLeast: 1 },
      ],
    ]);
  });

  test("the validator knows the new parts", () => {
    const raw = validFixture();
    const [bench] = raw.tileEntities;
    const [soil] = raw.blocks;
    if (!bench || !soil) throw new Error("the fixture has a bench and a soil block");
    const withParts = (components: unknown[]): RawContent => ({
      ...raw,
      tileEntities: [{ ...bench, components: [...bench.components, ...components] }],
    });
    // A slot only takes a helper, a generator has loot or a table and never both.
    expect(
      issuesOf(withParts([{ kind: "helperSlot", accepts: ["item.test_pebble"] }])),
    ).toContainEqual(expect.stringContaining("schema tileEntities[te.test_bench].components[1]"));
    const table = { entries: [{ item: "item.test_pebble", min: 1, max: 1, weight: 1 }] };
    const loot = { rolls: [{ item: "item.test_pebble", min: 1, max: 1, chance: 1 }] };
    expect(
      issuesOf(withParts([{ kind: "generator", everySec: 5, loot, table }])).some((issue) =>
        issue.startsWith("schema"),
      ),
    ).toBe(true);
    expect(
      issuesOf(
        withParts([
          { kind: "generator", everySec: 5, table },
          { kind: "container", slots: 1 },
        ]),
      ),
    ).toEqual([]);
    // What leaves ripen into must be something that can be picked.
    expect(
      issuesOf({
        ...raw,
        blocks: [
          { ...soil, becomes: { ripe: { block: "block.test_soil", minSec: 1, maxSec: 2 } } },
        ],
      }),
    ).toEqual(["schema blocks[block.test_soil].becomes.ripe.block"]);
  });

  test("the orchard is reachable, and only through the grafting bench", () => {
    expect(checkReachability(content).unreachableItems).toEqual([]);
    expect(checkReachability(content).unreachableQuests).toEqual([]);
    const all: readonly RecipeDef[] = recipes;
    const noBench = checkReachability({
      ...content,
      recipes: all.filter((r) => r.id !== "recipe.grafting_bench"),
    });
    expect(noBench.unreachableItems).toEqual(
      expect.arrayContaining(["item.sapling_claybark", "item.sapling_sandwillow"]),
    );
    expect(noBench.unreachableQuests).toContain("quest.sprout.resource_tree");
  });
});

describe("stage D content, land and surprises (docs/23-milestone-v0.2-spec.md, 5.1 to 5.9)", () => {
  const allBlocks: readonly BlockDef[] = blocks;
  const allItems: readonly ItemDef[] = items;
  const allRecipes: readonly RecipeDef[] = recipes;
  const features: readonly PlotFeatureDef[] = plotFeatures;
  const outcomes: readonly PodOutcomeDef[] = podOutcomes;
  const book: readonly QuestDef[] = quests;
  const MATERIALS = ["cobblestone", "dirt", "gravel", "sand", "dust"];

  test("a packed block is twice as hard as its material, a dense one four times", () => {
    for (const material of MATERIALS) {
      const loose = allBlocks.find((b) => b.id === `block.${material}`);
      const [packed, dense] = [1, 2].map((tier) =>
        allBlocks.find((b) => b.id === `block.${material}_x${tier}`),
      );
      expect(packed?.hardness).toBe((loose?.hardness ?? 0) * 2);
      expect(dense?.hardness).toBe((loose?.hardness ?? 0) * 4);
      for (const [tier, block] of [packed, dense].entries()) {
        expect(block?.tool).toBe(loose?.tool);
        expect(block?.tags).toContain("compressed");
        // It drops itself, never the nine it was made from.
        expect(block?.drops.rolls).toEqual([
          { item: `item.${material}_x${tier + 1}`, min: 1, max: 1, chance: 1 },
        ]);
        expect(allItems.find((i) => i.id === `item.${material}_x${tier + 1}`)?.places).toBe(
          block?.id,
        );
      }
    }
    expect(allBlocks.filter((b) => b.tags.includes("compressed"))).toHaveLength(10);
  });

  test("nine pack into one and one unpacks into nine, with nothing gained or lost", () => {
    for (const material of MATERIALS) {
      for (const tier of [1, 2]) {
        const loose = tier === 1 ? `item.${material}` : `item.${material}_x1`;
        const packed = `item.${material}_x${tier}`;
        const pack = allRecipes.find((r) => r.id === `recipe.compress_${material}_x${tier}`);
        const unpack = allRecipes.find((r) => r.id === `recipe.uncompress_${material}_x${tier}`);
        expect(pack).toMatchObject({
          station: "station.workbench",
          inputs: [{ ref: { item: loose }, count: 9 }],
          outputs: [{ item: packed, count: 1 }],
        });
        expect(unpack).toMatchObject({
          station: "station.workbench",
          inputs: [{ ref: { item: packed }, count: 1 }],
          outputs: [{ item: loose, count: 9 }],
        });
      }
    }
  });

  test("a mystery pod is found in sieved dirt, in a net and in a fine satchel", () => {
    expect(allItems.find((i) => i.id === "item.mystery_pod")?.use).toEqual({ kind: "pod" });
    const dirt = allRecipes.find(
      (r) =>
        r.station === "station.sieve" && r.loot?.rolls.some((x) => x.item === "item.mystery_pod"),
    );
    expect(dirt?.inputs[0]?.ref).toEqual({ item: "item.dirt" });
    expect(dirt?.loot?.rolls.find((x) => x.item === "item.mystery_pod")?.chance).toBe(0.01);
    const fine = allItems.find((i) => i.id === "item.satchel_fine");
    const entries = fine?.use?.kind === "open" ? fine.use.table.entries : [];
    expect(entries.find((entry) => entry.item === "item.mystery_pod")).toEqual({
      item: "item.mystery_pod",
      min: 1,
      max: 1,
      weight: 1,
    });
    const reward = book.find((q) => q.id === "quest.sprout.wind_brings")?.rewards.items;
    expect(reward).toEqual([{ item: "item.mystery_pod", count: 1 }]);
  });

  test("a pod has four outcomes, and none of them changes a block", () => {
    // v0.3 adds fruit saplings after the first Blooming.
    const sprout = outcomes.filter((o) => o.minBloom === 0);
    expect(sprout.map((o) => [o.id, o.weight, o.effect.kind])).toEqual([
      ["pod.seed_shower", 4, "items"],
      ["pod.rainbow", 2, "show"],
      ["pod.butterflies", 3, "grow"],
      ["pod.gust", 1, "gust"],
    ]);
    const shower = outcomes.find((o) => o.id === "pod.seed_shower")?.effect;
    const rolls = shower?.kind === "items" ? shower.loot.rolls : [];
    // 6 to 10 mixed seeds.
    expect(rolls.reduce((sum, roll) => sum + roll.min, 0)).toBe(6);
    expect(rolls.reduce((sum, roll) => sum + roll.max, 0)).toBe(10);
    expect(rolls.every((roll) => roll.item.endsWith("_seeds") && roll.chance === 1)).toBe(true);
    expect(outcomes.find((o) => o.id === "pod.rainbow")?.effect).toMatchObject({ sec: 60 });
    expect(outcomes.find((o) => o.id === "pod.butterflies")?.effect).toMatchObject({ radius: 4 });
    expect(outcomes.find((o) => o.id === "pod.gust")?.effect).toEqual({
      kind: "gust",
      radius: 6,
      slide: 2,
    });
    expect(outcomes.filter((o) => o.minBloom > 0).every((o) => o.effect.kind === "items")).toBe(
      true,
    );
  });

  test("the Land Seed raises a plot, and seven features can come with one", () => {
    expect(allItems.find((i) => i.id === "item.land_seed")?.use).toEqual({ kind: "plot" });
    expect(balance.plots).toEqual({
      size: 12,
      margin: 6,
      ground: { layer: 8, top: "block.grass", under: "block.dirt" },
      cap: [6, 9, 14, 24, 36, 999],
      offers: 3,
      startTiles: 36,
    });
    expect(features.map((f) => f.id)).toEqual([
      "plot.pond",
      "plot.grove",
      "plot.clay_bank",
      "plot.flower_meadow",
      "plot.hilltop",
      "plot.cove",
      "plot.stone_arch",
    ]);
    const cells = (id: string, block: string) =>
      (features.find((f) => f.id === id)?.fills ?? [])
        .filter((fill) => fill.block === block)
        .reduce(
          (sum, { from, to }) =>
            sum + (to[0] - from[0] + 1) * (to[1] - from[1] + 1) * (to[2] - from[2] + 1),
          0,
        );
    expect(cells("plot.pond", "block.water")).toBe(9);
    expect(cells("plot.clay_bank", "block.clay")).toBe(8);
    expect(cells("plot.stone_arch", "block.cobblestone")).toBe(9);
    expect(features.find((f) => f.id === "plot.grove")?.structures).toHaveLength(3);
    const meadow = features.find((f) => f.id === "plot.flower_meadow")?.tileEntities ?? [];
    expect(meadow).toHaveLength(6);
    expect(new Set(meadow.map((placed) => placed.def)).size).toBe(3);
    expect(features.find((f) => f.id === "plot.cove")?.open).toHaveLength(1);
    // Every feature keeps to the middle of the plot, which the grass patch always covers.
    for (const feature of features) {
      const points = [
        ...feature.fills.flatMap((fill) => [fill.from, fill.to]),
        ...feature.tileEntities.map((placed) => placed.at),
        ...feature.structures.map((placed) => placed.at),
      ];
      for (const [x, y] of points) {
        expect(x >= 3 && x <= 8 && y >= 3 && y <= 8, `${feature.id} at ${x},${y}`).toBe(true);
      }
    }
  });

  test("the Growing chapter has its three quests", () => {
    const growing = book.filter((quest) => quest.chapter === "growing");
    expect(
      growing.map((quest) => [
        quest.id.slice("quest.sprout.".length),
        quest.needs[0],
        quest.objectives[0],
        quest.rewards.items,
      ]),
    ).toEqual([
      [
        "new_land",
        "quest.sprout.stone_age",
        { plots: 1 },
        [{ item: "item.marigold_seeds", count: 3 }],
      ],
      [
        "wide_open",
        "quest.sprout.room_to_breathe",
        { tiles: 100 },
        [{ item: "item.land_seed", count: 1 }],
      ],
      [
        "three_corners",
        "quest.sprout.new_land",
        { plots: 3 },
        [
          { item: "item.satchel_fine", count: 1 },
          { item: "item.land_seed", count: 1 },
        ],
      ],
    ]);
  });

  test("the validator knows plots and pods", () => {
    expect(validateContent(content).counts).toMatchObject({ plotFeatures: 7, podOutcomes: 7 });
    const [pond] = features;
    const [shower] = outcomes;
    if (!pond || !shower) throw new Error("no features");
    const raw = validFixture();
    const withFeature = (feature: PlotFeatureDef) => issuesOf({ ...raw, plotFeatures: [feature] });
    const bare = { ...pond, name: "test.soil.name", text: "test.soil.name", fills: [] };
    expect(withFeature(bare)).toEqual([]);
    expect(
      withFeature({
        ...bare,
        fills: [{ block: "block.nope", from: [4, 4, 8], to: [3, 4, 8] }],
        structures: [{ structure: "structure.nope", at: [4, 4, 9] }],
        tileEntities: [{ def: "te.nope", at: [4, 4, 9] }],
      }),
    ).toEqual([
      "dangling_ref plotFeatures[plot.pond].fills[0].block",
      "schema plotFeatures[plot.pond].fills[0]",
      "dangling_ref plotFeatures[plot.pond].structures[0].structure",
      "dangling_ref plotFeatures[plot.pond].tileEntities[0].def",
    ]);
    // A column outside the plot is not a plot feature.
    expect(withFeature({ ...bare, tileEntities: [{ def: "te.nope", at: [12, 0, 9] }] })).toEqual([
      "schema plotFeatures[plot.pond].tileEntities.0.at.0",
    ]);
    expect(
      issuesOf({
        ...raw,
        podOutcomes: [
          {
            ...shower,
            name: "test.missing",
            effect: {
              kind: "items",
              loot: { rolls: [{ item: "item.nope", min: 1, max: 1, chance: 1 }] },
            },
          },
          {
            ...shower,
            id: "pod.buff",
            name: "test.soil.name",
            effect: { kind: "buff", modifier: "modifier.nope", sec: 5 },
          },
        ],
      }),
    ).toEqual([
      "missing_string podOutcomes[pod.seed_shower].name",
      "dangling_ref podOutcomes[pod.seed_shower].effect.loot.rolls[0].item",
      "dangling_ref podOutcomes[pod.buff].effect.modifier",
    ]);
    // A Land Seed with too few features to offer, and a pod with nothing in it.
    const [soilItem] = raw.items;
    if (!soilItem) throw new Error("no item");
    expect(
      issuesOf({
        ...raw,
        items: [...raw.items, { ...soilItem, id: "item.test_seed", use: { kind: "plot" } }],
        plotFeatures: [bare],
      }).filter((issue) => issue.includes("test_seed")),
    ).toEqual(["dangling_ref items[item.test_seed].use"]);
    expect(
      issuesOf({
        ...raw,
        items: [...raw.items, { ...soilItem, id: "item.test_pod", use: { kind: "pod" } }],
      }).filter((issue) => issue.includes("test_pod")),
    ).toEqual(["dangling_ref items[item.test_pod].use"]);
  });

  test("what a plot rises with and what a pod showers can be reached", () => {
    expect(checkReachability(content).unreachableItems).toEqual([]);
    expect(checkReachability(content).unreachableRecipes).toEqual([]);
    expect(checkReachability(content).unreachableQuests).toEqual([]);
    const raw = validFixture();
    const [soilItem] = raw.items;
    const [shower] = outcomes;
    if (!soilItem || !shower) throw new Error("no item");
    const pod = { ...soilItem, id: "item.test_pod", use: { kind: "pod" as const } };
    const gift = { ...soilItem, id: "item.test_gift" };
    const set = {
      ...raw,
      items: [...raw.items, pod, gift],
      starter: { ...raw.starter, items: [...raw.starter.items, "item.test_pod"] },
    };
    expect(checkReachability(set).unreachableItems).toContain("item.test_gift");
    const rolls = [{ item: "item.test_gift", min: 1, max: 1, chance: 1 }];
    expect(
      checkReachability({
        ...set,
        podOutcomes: [{ ...shower, effect: { kind: "items", loot: { rolls } } }],
      }).unreachableItems,
    ).not.toContain("item.test_gift");
  });
});
