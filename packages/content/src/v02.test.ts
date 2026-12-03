import { describe, expect, test } from "vitest";
import { balance } from "./balance";
import { defineItem, defineQuest, defineSkill } from "./define";
import { checkReachability } from "./reachability";
import { blocks, content, items, quests, recipes, skills, species } from "./registry";
import { ObjectiveSchema, QuestDefSchema, type BlockDef, type QuestDef } from "./schema";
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
    expect(quests).toHaveLength(10);
    expect(new Set(quests.map((q) => q.chapter))).toEqual(new Set(["roots"]));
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
    const smithing = recipes.filter((r) => "xp" in r).map((r) => r.id);
    expect(smithing).toEqual([
      "recipe.wood_axe",
      "recipe.wood_shovel",
      "recipe.wood_hoe",
      "recipe.wood_bucket",
    ]);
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
