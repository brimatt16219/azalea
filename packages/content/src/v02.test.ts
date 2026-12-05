import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { defineItem, defineQuest, defineSkill } from "./define";
import { checkReachability } from "./reachability";
import {
  blocks,
  content,
  fluids,
  items,
  quests,
  recipes,
  skills,
  species,
  tileEntities,
} from "./registry";
import {
  blockSprites,
  ObjectiveSchema,
  QuestDefSchema,
  type BlockDef,
  type ItemDef,
  type QuestDef,
  type RecipeDef,
  type TileEntityDef,
} from "./schema";
import { validFixture } from "./testing/fixtures";
import { validateContent, type RawContent } from "./validate";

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
    pos: { x: over.pos?.x ?? 0, y: over.pos?.y ?? 0 },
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
  test("has the four skills and the Roots chapter", () => {
    expect(skills.map((s) => s.id)).toEqual([
      "skill.farming",
      "skill.foraging",
      "skill.mining",
      "skill.smithing",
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
    const satchel = items.find((i) => i.id === "item.satchel_common");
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
    const raw = withQuests([
      quest("a"),
      quest("b", { needs: ["quest.test.a"], pos: { x: 1, y: 0 } }),
    ]);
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
      quest("b", { needs: ["quest.test.a"], pos: { x: 1, y: 0 } }),
    ]);
    expect(validateContent(raw).issues.map((i) => i.code)).toContain("cycle");
  });

  test("reports two quests on one spot of the graph", () => {
    expect(issuesOf(withQuests([quest("a"), quest("b")]))).toContain(
      "schema quests[quest.test.b].pos",
    );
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
        quest("b", { needs: ["quest.test.a"], objectives: [wantsPrize], pos: { x: 1, y: 0 } }),
      ],
      { items: [...set.items, prize] },
    );
    expect(issuesOf(good)).toEqual([]);
    // Out of order: the first asks for what only the second gives.
    const bad = withQuests(
      [
        quest("a", { objectives: [wantsPrize] }),
        quest("b", { needs: ["quest.test.a"], rewards: givesPrize, pos: { x: 1, y: 0 } }),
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
    expect(ObjectiveSchema.safeParse({ count: "eaten:item.turnip", atLeast: 1 }).success).toBe(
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

  test("stone tools are tier 2, power 3, 250 uses, and mended with a cobblestone", () => {
    const kinds = ["axe", "pickaxe", "shovel", "hoe", "hammer"];
    for (const kind of kinds) {
      expect(item(`item.stone_${kind}`)?.tool).toEqual({
        kind,
        tier: 2,
        power: 3,
        durability: 250,
        repair: { item: "item.cobblestone", count: 1 },
      });
    }
    expect(item("item.wood_pickaxe")?.tool).toMatchObject({ kind: "pickaxe", tier: 1 });
    const cost = (id: string) => allRecipes.find((r) => r.id === id)?.inputs[0]?.count;
    expect(kinds.map((kind) => cost(`recipe.stone_${kind}`))).toEqual([3, 3, 1, 2, 2]);
  });

  test("every sievable block has a table for each mesh, and the mesh is never used up", () => {
    const sieving = allRecipes.filter((r) => r.station === "station.sieve");
    expect(sieving).toHaveLength(8);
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
      unreachableQuests: [],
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
    expect(fluids.map((fluid) => fluid.id)).toEqual(["fluid.water", "fluid.magma"]);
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
    const baked = allRecipes.filter((r) => r.station === "station.kiln");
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
    expect(allItems.filter((i) => i.tags.includes("fuel")).map((i) => i.id)).toEqual([
      "item.heartwood_log",
      "item.heartwood_planks",
      "item.twig",
      "item.charcoal",
    ]);
  });

  test("a wooden bucket holds water, a clay one holds magma too", () => {
    expect(item("item.wood_bucket")?.fills).toEqual({ "fluid.water": "item.wood_bucket_water" });
    expect(item("item.clay_bucket")?.fills).toEqual({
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
    const noFire = reach({ recipes: allRecipes.filter((r) => r.id !== "recipe.campfire") });
    expect(noFire.unreachableRecipes).toEqual(["recipe.magma", "recipe.stone_spring"]);
    expect(noFire.unreachableItems).toEqual([
      "item.clay_bucket_magma",
      "item.campfire",
      "item.stone_spring",
      "item.satchel_fine",
    ]);
    expect(noFire.unreachableQuests).toEqual([
      "quest.sprout.crucible",
      "quest.sprout.magma",
      "quest.sprout.stone_spring",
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
    // A better tool is faster, never required (5.1).
    for (const def of allBlocks) expect(def.minTier).toBe(0);
  });

  test("each shape is drawn with the sprites its kind needs", () => {
    expect(blockSprites(block("block.cobble_slab"))).toEqual([
      "block.cobblestone.top",
      "block.cobble_slab.front",
    ]);
    expect(blockSprites(block("block.plank_stairs"))).toEqual([
      "block.heartwood_planks.top",
      "block.plank_stairs.front.n",
      "block.plank_stairs.front.e",
      "block.plank_stairs.front.s",
      "block.plank_stairs.front.w",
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
  const kinds: readonly { id: string; kind: string }[] = species;

  test("four more crops and six flowers grow", () => {
    const crops = kinds.filter((s) => s.kind === "crop").map((s) => s.id);
    expect(crops).toEqual(
      ["turnip", "carrot", "potato", "bean", "flax"].map((name) => `species.${name}`),
    );
    expect(kinds.filter((s) => s.kind === "flower").map((s) => s.id)).toEqual(
      FLOWERS.map((name) => `species.${name}`),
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
