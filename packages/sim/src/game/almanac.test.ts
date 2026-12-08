import { balance, content, type QuestDef, type RecipeDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { LAWN, World, stacks } from "../testing/game";
import { durabilityOf } from "./inventory";
import type { GameContent } from "./lookups";
import { skillOf, xpToNext } from "./skills";
import type { GameEvent } from "./state";

const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
const WET = { block: "block.farmland_wet", from: [2, 1, 8] } as const;
const ROOT = "quest.sprout.first_leaves";

/** A generator that never leaves anything to luck: every chance hits, every range gives its least. */
const lucky: Rng = {
  next: () => 0,
  int: (min) => min,
  chance: () => true,
  pick: <T>(items: readonly T[]) => items[0] as T,
  state: 0,
};

function quest(id: string, objectives: QuestDef["objectives"], more: Partial<QuestDef> = {}) {
  return {
    id,
    tab: "sprout",
    chapter: "roots",
    name: "quest.sprout.first_leaves.name",
    text: "quest.sprout.first_leaves.text",
    needs: [],
    objectives,
    rewards: {},
    pos: { x: 0, y: 0 },
    icon: "item.leaves",
    ...more,
  } satisfies QuestDef;
}

const withQuests = (quests: QuestDef[], recipes: readonly RecipeDef[] = content.recipes) =>
  ({ ...content, quests, recipes }) satisfies GameContent;

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

/** A world with one ripe turnip at 2,1,9. */
function ripeTurnip(options: ConstructorParameters<typeof World>[1] = {}): World {
  const world = World.of([LAWN, WET], [{ def: "te.crop_turnip", at: [2, 1, 9] }], options);
  const crop = world.entity(2, 1, 9);
  if (!crop) throw new Error("no crop");
  const ripe = { ...crop, state: { growable: { stage: 4, thirsty: false } } };
  world.state = {
    ...world.state,
    zones: { home: { ...world.zone, tileEntities: new Map([["2,1,9", ripe]]) } },
  };
  return world;
}

const harvest = { type: "interact", verb: "harvest", x: 2, y: 1, z: 9 } as const;

describe("quests (6.7)", () => {
  test("a quest opens when its needs are done, completes when its objectives hold, and stays complete (acceptance test 41)", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    // Only the quest with no needs is open, and it shows how far along it is.
    // The Hearth tab waits for the first Blooming.
    expect(world.state.quests).toEqual({});
    expect(world.state.progress).toEqual({ [ROOT]: [0] });

    world.step({ type: "tick" });
    expect(of(world, "quests")).toHaveLength(1);

    // Three leaves are not four.
    world.patch("a", { inventory: [...stacks("item.leaves", 3)] });
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.state.quests[ROOT]).toBeUndefined();

    const more = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.leaves", 4));
    expect(more.state.quests[ROOT]).toEqual({ doneOnDay: 1 });
    // The two quests that needed it are open now, and nothing else is.
    expect(Object.keys(more.state.progress).sort()).toEqual([
      "quest.sprout.next_tree",
      "quest.sprout.timber",
    ]);
    expect(of(more, "quests")[0]?.done).toEqual([ROOT]);

    // The leaves go, the quest stays.
    expect(more.act("a", { type: "dropItem", slot: 0, count: 4 })).toBeUndefined();
    more.tick(200);
    expect(more.state.quests[ROOT]).toEqual({ doneOnDay: 1 });
    expect(of(more, "quests").flatMap((event) => event.done)).toEqual([ROOT]);
  });

  test("something held counts when any one member who is here holds it", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.leaves", 2));
    world.join("b", 3.5, 1.5, stacks("item.leaves", 3));
    expect(world.state.progress[ROOT]).toEqual([3]);
    world.join("c", 5.5, 1.5, stacks("item.leaves", 4));
    expect(world.state.quests[ROOT]).toBeDefined();
  });

  test("a weapon or an accessory worn counts as held", () => {
    const id = "quest.test.a_blade";
    const open = "test.open";
    const world = World.of([LAWN], [], {
      content: withQuests([
        quest(id, [{ have: { item: "item.twig_blade" }, count: 1 }], { opensWith: open }),
      ]),
    });
    world.join("a", 1.5, 1.5, stacks("item.twig_blade", 1));
    world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 0 } });
    expect(world.player("a").inventory[0]).toBeNull();
    // The quest opens with the blade already worn, and someone joining checks it.
    world.state = { ...world.state, flags: { ...world.state.flags, [open]: true } };
    world.join("b", 3.5, 1.5);
    expect(world.state.quests[id]).toBeDefined();
  });

  test("completing a quest sets its flags, which can open a recipe and complete the next quest in the same step", () => {
    const locked = content.recipes.map((recipe) =>
      recipe.id === "recipe.twigs" ? { ...recipe, requires: { flag: "test.sawn" } } : recipe,
    );
    const quests = [
      quest("quest.sprout.first_leaves", [{ count: "crafted:item.heartwood_planks", atLeast: 4 }], {
        rewards: { flags: ["test.sawn"] },
      }),
      quest("quest.sprout.next_tree", [{ flag: "test.sawn" }], {
        needs: ["quest.sprout.first_leaves"],
      }),
    ];
    const world = World.of([LAWN], [], { content: withQuests(quests, locked) });
    world.join("a", 1.5, 1.5, stacks("item.heartwood_log", 2));

    expect(world.act("a", { type: "craft", recipeId: "recipe.twigs", count: 1 })).toBe("locked");
    expect(world.act("a", { type: "craft", recipeId: "recipe.planks", count: 1 })).toBeUndefined();
    expect(world.state.counters).toEqual({ crafted: 4, "crafted:item.heartwood_planks": 4 });
    expect(world.state.flags).toEqual({ "test.sawn": true });
    expect(Object.keys(world.state.quests)).toEqual([
      "quest.sprout.first_leaves",
      "quest.sprout.next_tree",
    ]);
    expect(of(world, "flags")).toEqual([{ type: "flags", set: ["test.sawn"] }]);
    expect(world.act("a", { type: "craft", recipeId: "recipe.twigs", count: 1 })).toBeUndefined();
  });

  test("a harvest is counted, remembered and gives Farming XP", () => {
    const world = ripeTurnip().join("a", 1.5, 1.5);
    expect(world.act("a", harvest)).toBeUndefined();
    expect(world.state.counters).toMatchObject({
      harvested: 1,
      "harvested:species.turnip": 1,
      "harvested_in:season.spring": 1,
    });
    expect(world.state.seen).toEqual({ harvested: ["species.turnip"] });
    expect(skillOf(world.player("a"), "skill.farming")).toEqual({ level: 1, xp: 6 });
  });

  test("standing things are counted as they are placed, island tiles on the slow count", () => {
    const quests = [
      quest("quest.sprout.chest", [{ standing: "te.wood_chest", atLeast: 2 }]),
      quest("quest.sprout.room_to_breathe", [{ tiles: 36 }]),
    ];
    const world = World.of([LAWN], [{ def: "te.wood_chest", at: [5, 3, 9] }], {
      content: withQuests(quests),
    });
    world.join("a", 1.5, 1.5, [...stacks("item.wood_chest"), ...stacks("item.dirt")]);
    // The 7x5 lawn is 35 tiles.
    expect(world.state.progress).toEqual({
      "quest.sprout.chest": [1],
      "quest.sprout.room_to_breathe": [35],
    });

    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 1, z: 9 })).toBeUndefined();
    expect(world.state.quests["quest.sprout.chest"]).toBeDefined();

    // A block beside the lawn is a new tile, found within 5 seconds.
    expect(world.act("a", { type: "place", slot: 1, x: 1, y: -1, z: 8 })).toBeUndefined();
    expect(world.state.quests["quest.sprout.room_to_breathe"]).toBeUndefined();
    world.tick(100);
    expect(world.state.quests["quest.sprout.room_to_breathe"]).toBeDefined();
  });

  test("a world from before the Almanac is not asked to hold things again, once", () => {
    const world = World.of([LAWN], [{ def: "te.workbench", at: [5, 3, 9] }]);
    world.state = { ...world.state, flags: { "almanac.catch_up": true } };
    world.join("a", 1.5, 1.5);
    expect(Object.keys(world.state.quests)).toEqual(
      expect.arrayContaining([
        "quest.sprout.first_leaves",
        "quest.sprout.timber",
        "quest.sprout.workbench",
        "quest.sprout.wood_axe",
      ]),
    );
    // Nothing stands for these, so they wait.
    expect(world.state.quests["quest.sprout.chest"]).toBeUndefined();
    expect(world.state.quests["quest.sprout.first_dirt"]).toBeUndefined();
    expect(world.state.flags).toEqual({});
  });
});

describe("claiming and pinning (6.7)", () => {
  test("a reward is given once to each member, and only when all of it fits", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    const claim = { type: "claimQuest", questId: ROOT } as const;
    expect(world.act("a", claim)).toBe("not_done");
    expect(world.act("a", { type: "claimQuest", questId: "quest.nope" })).toBe("wrong_target");

    world.join("b", 3.5, 1.5, stacks("item.leaves", 4));
    expect(world.act("a", claim)).toBeUndefined();
    expect(world.has("a", "item.twig")).toBe(2);
    expect(world.player("a").claimed).toEqual([ROOT]);
    expect(world.act("a", claim)).toBe("already_claimed");
    expect(world.has("a", "item.twig")).toBe(2);

    // A full bag: nothing is given and nothing is marked, so it can be asked again.
    const full = Array.from({ length: 36 }, () => ({ item: "item.dirt", count: 99 }));
    world.patch("b", { inventory: full });
    expect(world.act("b", claim)).toBe("inventory_full");
    expect(world.player("b").claimed).toEqual([]);
    expect(world.onGround("item.twig")).toBe(0);
    world.patch("b", { inventory: full.map((stack, slot) => (slot === 0 ? null : stack)) });
    expect(world.act("b", claim)).toBeUndefined();
    expect(world.has("b", "item.twig")).toBe(2);
  });

  test("ten quests can be pinned, and claiming takes the pin off", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, stacks("item.leaves", 4));
    const pin = (questId: string, pinned = true) =>
      world.act("a", { type: "pinQuest", questId, pinned });
    expect(pin("quest.nope")).toBe("wrong_target");
    expect(pin(ROOT)).toBeUndefined();
    expect(pin(ROOT)).toBeUndefined();
    expect(balance.almanac.pins).toBe(10);
    const others = content.quests.map((one) => one.id).filter((id) => id !== ROOT);
    for (const id of others.slice(0, 9)) expect(pin(id)).toBeUndefined();
    expect(pin(others[9] ?? "")).toBe("not_allowed");
    expect(pin(others[0] ?? "", false)).toBeUndefined();
    expect(pin(others[9] ?? "")).toBeUndefined();

    world.act("a", { type: "claimQuest", questId: ROOT });
    expect(world.player("a").pins).not.toContain(ROOT);
    expect(world.player("a").pins).toHaveLength(9);
  });

  test("pinning several at once fills the free pins in order and leaves the rest (issue 175)", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    const ids = content.quests.map((one) => one.id).slice(0, 14);
    expect(world.act("a", { type: "pinQuest", questId: ids[2] ?? "", pinned: true })).toBe(
      undefined,
    );
    expect(world.act("a", { type: "pinQuests", questIds: ids })).toBeUndefined();
    // The one already pinned keeps its place, and the first nine others fill the rest.
    expect(world.player("a").pins).toEqual([ids[2], ...ids.filter((_, i) => i !== 2).slice(0, 9)]);
    expect(world.act("a", { type: "pinQuests", questIds: ids })).toBe("not_allowed");
    expect(world.act("a", { type: "pinQuests", questIds: ["quest.nope"] })).toBe("not_allowed");
  });

  test("claim all takes every reward that fits and leaves the rest waiting (issue 174)", () => {
    const small = (id: string) =>
      quest(id, [], { rewards: { items: [{ item: "item.twig", count: 2 }] } });
    const quests = [
      small("quest.sprout.first_leaves"),
      quest("quest.sprout.big", [], {
        rewards: { items: [{ item: "item.dirt", count: 99 * 40 }] },
      }),
      small("quest.sprout.third"),
    ];
    // With nothing done there is nothing to claim.
    expect(World.of([LAWN]).join("a", 1.5, 1.5).act("a", { type: "claimAll" })).toBe("not_done");
    const world = World.of([LAWN], [], { content: withQuests(quests) }).join("a", 1.5, 1.5);
    const done = { doneOnDay: 1 };
    world.state = {
      ...world.state,
      quests: {
        "quest.sprout.first_leaves": done,
        "quest.sprout.big": done,
        "quest.sprout.third": done,
      },
    };
    expect(world.act("a", { type: "claimAll" })).toBeUndefined();
    // The two small ones are claimed, the big one waits: nothing fell on the ground.
    expect(world.player("a").claimed).toEqual(["quest.sprout.first_leaves", "quest.sprout.third"]);
    expect(world.has("a", "item.twig")).toBe(4);
    expect(world.onGround("item.dirt")).toBe(0);
    expect(of(world, "claimed")).toEqual([
      { type: "claimed", profileId: "a", quests: 2, waiting: 1 },
    ]);
    // Asked again with only the big one left, it says the bag is full.
    expect(world.act("a", { type: "claimAll" })).toBe("inventory_full");
  });
});

describe("satchels (6.8)", () => {
  test("opening one uses it up and gives one thing from its table", () => {
    const world = World.of([LAWN], [], { seed: 5 });
    world.join("a", 1.5, 1.5, [...stacks("item.satchel_common", 2), ...stacks("item.leaves")]);
    expect(world.act("a", { type: "useItem", slot: 1 })).toBe("wrong_target");
    expect(world.act("a", { type: "useItem", slot: 40 })).toBe("not_allowed");

    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.has("a", "item.satchel_common")).toBe(1);
    const table = ["twig", "fiber", "turnip_seeds", "rope", "dirt", "sapling"];
    const got = table.filter((item) => world.has("a", `item.${item}`) > 0);
    expect(got).toHaveLength(1);
  });

  test("the same seed gives the same thing, and what does not fit falls at the feet", () => {
    const open = (seed: number) => {
      const world = World.of([LAWN], [], { seed });
      world.join("a", 1.5, 1.5, stacks("item.satchel_common"));
      world.act("a", { type: "useItem", slot: 0 });
      return world.player("a").inventory;
    };
    expect(open(9)).toEqual(open(9));

    const full = Array.from({ length: 36 }, (_, slot) =>
      slot === 0 ? { item: "item.satchel_common", count: 2 } : { item: "item.leaves", count: 99 },
    );
    const world = World.of([LAWN], [], { rng: lucky }).join("a", 1.5, 1.5, full);
    world.act("a", { type: "useItem", slot: 0 });
    // The lucky generator always takes the first entry at its least: six twigs.
    expect(world.onGround("item.twig")).toBe(6);
  });
});

describe("skills (5.8, acceptance test 44)", () => {
  test("XP to the next level follows round(60 * level ^ 1.7)", () => {
    const rules = balance.skills;
    expect([1, 2, 3, 10, 49].map((level) => xpToNext(level, rules))).toEqual([
      60, 195, 388, 3007, 44821,
    ]);
    for (const level of [1, 7, 23]) {
      expect(xpToNext(level, rules)).toBe(Math.round(60 * level ** 1.7));
    }
  });

  test("breaking a log gives Foraging XP, a level comes at 60, and what is over carries on", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    world.patch("a", { skills: { "skill.foraging": { level: 1, xp: 50 } } });
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(19);
    expect(of(world, "skill")).toEqual([]);
    world.tick(1);
    expect(skillOf(world.player("a"), "skill.foraging")).toEqual({ level: 1, xp: 56 });
    expect(of(world, "skill")).toEqual([
      {
        type: "skill",
        profileId: "a",
        skill: "skill.foraging",
        level: 1,
        xp: 56,
        gained: 6,
        leveled: false,
      },
    ]);

    const next = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    next.patch("a", { skills: { "skill.foraging": { level: 1, xp: 58 } } });
    next.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    next.tick(20);
    expect(skillOf(next.player("a"), "skill.foraging")).toEqual({ level: 2, xp: 4 });
    expect(of(next, "skill")[0]?.leveled).toBe(true);
  });

  test("a level stops at 50 and gathers nothing more", () => {
    const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    world.patch("a", { skills: { "skill.foraging": { level: 49, xp: 44818 } } });
    world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    world.tick(20);
    expect(world.block(2, 1, 9)).toBeUndefined();
    expect(skillOf(world.player("a"), "skill.foraging")).toEqual({ level: 50, xp: 0 });

    const capped = World.of([LAWN, LOG]).join("a", 1.5, 1.5, stacks("item.wood_axe"));
    capped.patch("a", { skills: { "skill.foraging": { level: 50, xp: 0 } } });
    capped.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
    capped.tick(20);
    expect(capped.block(2, 1, 9)).toBeUndefined();
    expect(skillOf(capped.player("a"), "skill.foraging")).toEqual({ level: 50, xp: 0 });
    expect(of(capped, "skill")).toEqual([]);
  });

  test("Foraging makes an axe faster, and only an axe", () => {
    const breakLog = (level: number, items = stacks("item.wood_axe")) => {
      const world = World.of([LAWN, LOG]).join("a", 1.5, 1.5, items);
      world.patch("a", { skills: { "skill.foraging": { level, xp: 0 } } });
      world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
      return world.ticksUntil(() => !world.block(2, 1, 9), 500);
    };
    expect(breakLog(1)).toBe(20);
    // 10 percent faster at level 11, 49 percent at the cap.
    expect(breakLog(11)).toBe(19);
    expect(breakLog(50)).toBe(14);
    expect(breakLog(50, [])).toBe(120);
  });

  test("Farming gives a chance of one more of the main harvest", () => {
    // No mutations, so the luckiest roll is not a Giant (v0.3, 6.5).
    const plain = { ...content, mutations: [] };
    const turnips = (level: number) => {
      const world = ripeTurnip({ rng: lucky, content: plain }).join("a", 1.5, 1.5);
      world.patch("a", { skills: { "skill.farming": { level, xp: 0 } } });
      world.act("a", harvest);
      return world.has("a", "item.turnip");
    };
    // At level 1 there is no second roll at all, even for the luckiest.
    expect(turnips(1)).toBe(1);
    expect(turnips(2)).toBe(2);
  });

  test("Smithing gives a chance that a use costs no durability, and repairing a tool gives Smithing XP", () => {
    const wearAfterLog = (level: number) => {
      const world = World.of([LAWN, LOG], [], { rng: lucky });
      world.join("a", 1.5, 1.5, stacks("item.wood_axe"));
      world.patch("a", { skills: { "skill.smithing": { level, xp: 0 } } });
      world.act("a", { type: "breakStart", x: 2, y: 1, z: 9 });
      world.tick(20);
      return durabilityOf(world.player("a").inventory[0]);
    };
    expect(wearAfterLog(1)).toBe(119);
    expect(wearAfterLog(2)).toBe(120);

    const world = World.of([LAWN], [{ def: "te.workbench", at: [2, 1, 9] }]);
    const worn = { item: "item.wood_axe", count: 1, inst: { durability: 3 } };
    world.join("a", 1.5, 1.5, [worn, ...stacks("item.heartwood_planks", 4)]);
    expect(world.act("a", { type: "repair", slot: 0, x: 2, y: 1, z: 9 })).toBeUndefined();
    expect(skillOf(world.player("a"), "skill.smithing")).toEqual({ level: 1, xp: 2 });
  });

  test("a modifier falls away when its time is up", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    world.patch("a", { modifiers: [{ id: "modifier.test", untilTick: 3 }] });
    world.tick(2);
    expect(world.player("a").modifiers).toHaveLength(1);
    world.tick(1);
    expect(world.player("a").modifiers).toEqual([]);
    expect(of(world, "modifiers")).toEqual([
      { type: "modifiers", profileId: "a", added: [], removed: ["modifier.test"] },
    ]);
  });
});
