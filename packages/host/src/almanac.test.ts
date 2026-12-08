import { content } from "@azalea/content";
import { LAWN, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import type { WorldState, WorldStateV2 } from "./save";
import { Rig, WORLD, type Client } from "./testing/rig";

/**
 * The Almanac over real messages (docs/23-milestone-v0.2-spec.md, sections 7
 * and 8). The rules themselves are tested in packages/sim.
 */
const BENCH = { def: "te.workbench", at: [2, 1, 9] } as const;
const bench = { x: 2, y: 1, z: 9 };
const AXE = "quest.sprout.wood_axe";
const LEAVES = "quest.sprout.first_leaves";
const axeParts = [
  ...stacks("item.leaves", 4),
  ...stacks("item.heartwood_log"),
  ...stacks("item.heartwood_planks", 3),
  ...stacks("item.twig", 2),
];

const done = (client: Client) => client.got("questDelta").flatMap((delta) => delta.done);
const welcome = (client: Client) => {
  const message = client.got("welcome")[0];
  if (!message) throw new Error("no welcome");
  return message;
};

describe("quests are the world's, rewards are each member's", () => {
  test("one member crafts the item: the quest completes for all, each claims once, and one who joins later can claim too (acceptance test 42)", async () => {
    const rig = await Rig.of([LAWN], [BENCH], {
      a: { at: [1.5, 1.5], items: axeParts },
      b: { at: [3.5, 3.5] },
      c: { at: [5.5, 3.5] },
    });
    const a = await rig.join("a");
    // What a holds and what stands on the island was enough for three quests.
    expect(welcome(a).quests.done).toEqual([
      LEAVES,
      "quest.sprout.timber",
      "quest.sprout.workbench",
    ]);
    expect(Object.keys(welcome(a).quests.progress)).toContain(AXE);
    const b = await rig.join("b");
    expect(welcome(b).quests).toEqual({ ...welcome(a).quests });

    expect(a.send("craft", { recipeId: "recipe.wood_axe", count: 1, ...bench })).toBeUndefined();
    expect(done(b)).toEqual([]);
    rig.run(40);
    expect(a.has("item.wood_axe")).toBe(1);
    // Everyone hears of it, whoever made it.
    for (const client of [a, b]) {
      expect(done(client)).toEqual([AXE]);
      expect(client.events("questDone").map((event) => event.data)).toEqual([{ questId: AXE }]);
    }

    for (const client of [a, b]) {
      expect(client.send("claimQuest", { questId: AXE })).toBeUndefined();
      expect(client.has("item.satchel_common")).toBe(1);
      expect(client.got("questDelta").at(-1)).toEqual({
        done: [],
        progress: {},
        claimed: [AXE],
        pins: [],
      });
      expect(client.send("claimQuest", { questId: AXE })).toBe("already_claimed");
      expect(client.has("item.satchel_common")).toBe(1);
    }

    const c = await rig.join("c");
    expect(welcome(c).quests.done).toContain(AXE);
    expect(welcome(c).quests.claimed).toEqual([]);
    expect(c.send("claimQuest", { questId: AXE })).toBeUndefined();
    expect(c.has("item.satchel_common")).toBe(1);
    expect(c.seen.filter((stack) => stack?.item === "item.satchel_common")).toHaveLength(1);

    // What was claimed is the character's, and what was done is the world's: both are saved.
    await rig.restart();
    const again = await rig.join("b");
    expect(welcome(again).quests.done).toContain(AXE);
    expect(welcome(again).quests.claimed).toEqual([AXE]);
    expect(again.send("claimQuest", { questId: AXE })).toBe("already_claimed");
  });

  test("a claim with a full bag is refused and can be made again later (acceptance test 43)", async () => {
    const full = Array.from({ length: 36 }, (_, slot) =>
      slot < 4 ? { item: "item.leaves", count: 1 } : { item: "item.dirt", count: 99 },
    );
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5], items: full } });
    const a = await rig.join("a");
    expect(welcome(a).quests.done).toEqual([LEAVES]);

    expect(a.send("claimQuest", { questId: LEAVES })).toBe("inventory_full");
    expect(a.has("item.twig")).toBe(0);
    expect(rig.onGround("item.twig")).toBe(0);
    expect(a.player.claimed).toEqual([]);

    expect(a.send("dropItem", { slot: 0, count: 1 })).toBeUndefined();
    expect(a.send("claimQuest", { questId: LEAVES })).toBeUndefined();
    expect(a.has("item.twig")).toBe(2);
    expect(a.player.claimed).toEqual([LEAVES]);
  });

  test("a claim before the quest is done, or of something that is no quest, is refused", async () => {
    const rig = await Rig.of([LAWN], [], { a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    expect(a.send("claimQuest", { questId: LEAVES })).toBe("not_done");
    expect(a.send("claimQuest", { questId: "quest.sprout.nope" })).toBe("wrong_target");
    expect(a.send("claimQuest", { questId: "leaves" })).toBe("bad_message");
  });

  test("progress goes to everyone as it changes, pins only to their owner", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: stacks("item.leaves", 3) },
      b: { at: [5.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(welcome(b).quests.progress).toEqual({ [LEAVES]: [3] });

    expect(a.send("dropItem", { slot: 0, count: 2 })).toBeUndefined();
    expect(b.got("questDelta")).toEqual([{ done: [], progress: { [LEAVES]: [1] } }]);

    const before = b.got("questDelta").length;
    expect(a.send("pinQuest", { questId: "quest.sprout.timber", pinned: true })).toBeUndefined();
    expect(a.got("questDelta").at(-1)).toMatchObject({ pins: ["quest.sprout.timber"] });
    expect(b.got("questDelta")).toHaveLength(before);
    // Several at once fill the free pins in order (issue 175).
    const many = content.quests.map((quest) => quest.id).filter((id) => id !== LEAVES);
    expect(a.send("pinQuests", { questIds: many.slice(0, 20) })).toBeUndefined();
    const pins = a.got("questDelta").at(-1)?.pins ?? [];
    expect(pins).toHaveLength(10);
    expect(a.send("pinQuest", { questId: LEAVES, pinned: true })).toBe("not_allowed");

    await rig.restart();
    const again = await rig.join("a");
    expect(welcome(again).quests.pins).toEqual(pins);
  });

  test("claim all takes every reward that fits and tells only its owner (issue 174)", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: stacks("item.leaves", 4) },
      b: { at: [5.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(welcome(a).quests.done).toEqual([LEAVES]);
    expect(a.send("claimAll", {})).toBeUndefined();
    expect(a.has("item.twig")).toBe(2);
    expect(a.player.claimed).toEqual([LEAVES]);
    expect(a.got("event").filter((event) => event.kind === "claimed")).toEqual([
      { kind: "claimed", data: { quests: 1, waiting: 0 } },
    ]);
    expect(b.got("event").filter((event) => event.kind === "claimed")).toEqual([]);
    expect(a.send("claimAll", {})).toBe("not_done");
  });
});

describe("a world from v0.1 (acceptance test 46)", () => {
  test("a version 2 save loads as version 6, and what already stands completes its quests on the first check", async () => {
    const rig = await Rig.of(
      [LAWN],
      [BENCH, { def: "te.compost_barrel", at: [4, 1, 9] }, { def: "te.wood_chest", at: [5, 3, 9] }],
      { a: { at: [1.5, 1.5] } },
    );
    // Put the save back the way v0.1 wrote it: no Almanac in the world, none in the character.
    const stored = rig.storage.worlds.get(WORLD);
    if (!stored) throw new Error("no saved world");
    const { seed, rngState, time, zones, pity } = stored.state as WorldState;
    const old: WorldStateV2 = {
      saveVersion: 2,
      seed,
      rngState,
      time: { tick: time.tick },
      zones,
      pity,
    };
    stored.state = old;
    const character = stored.characters.get("a");
    if (!character) throw new Error("no saved character");
    const { profileId, name, appearance, zoneId, pos, inventory, selected, activity } = character;
    stored.characters.set("a", {
      profileId,
      name,
      appearance,
      zoneId,
      pos,
      inventory,
      selected,
      activity,
    });
    await rig.wake();

    // The member carries nothing at all, and still nothing has to be done again.
    const a = await rig.join("a");
    expect(welcome(a).quests.done).toEqual(
      expect.arrayContaining([
        LEAVES,
        "quest.sprout.timber",
        "quest.sprout.workbench",
        "quest.sprout.chest",
        "quest.sprout.compost",
      ]),
    );
    // The lawn is 35 tiles and nothing was ever harvested: those two wait, and so do the
    // sieve, the rain barrel and the stairs, which open behind quests that are already done.
    // The net, the silk moth and the helpers open the same way.
    expect(Object.keys(welcome(a).quests.progress).sort()).toEqual([
      "quest.sprout.cast_a_net",
      "quest.sprout.first_harvest",
      "quest.sprout.leaf_guest",
      "quest.sprout.little_helpers",
      "quest.sprout.rain_barrel",
      "quest.sprout.room_to_breathe",
      "quest.sprout.sieve",
      "quest.sprout.up_and_over",
    ]);
    expect(welcome(a).skills).toEqual({});
    expect(welcome(a).flags).toEqual([]);
    expect(a.send("claimQuest", { questId: "quest.sprout.chest" })).toBeUndefined();
    expect(a.has("item.rope")).toBe(2);

    a.leave();
    await rig.host.settled();
    const saved = rig.storage.worlds.get(WORLD);
    expect(saved?.state).toMatchObject({
      saveVersion: 6,
      // The calendar started on day 1 at 6:00 and has run since, under a clear sky.
      time: { tick: time.tick, day: 1, tickOfDay: rig.host.state.clock.tickOfDay },
      weather: { today: "weather.clear", current: 0 },
      blooms: 0,
      flags: {},
      lastActiveAt: rig.now,
    });
    expect(Object.keys((saved?.state as WorldState).quests)).toHaveLength(8);
    expect(saved?.characters.get("a")).toMatchObject({
      skills: {},
      bed: null,
      hasSlept: false,
      modifiers: [],
      claimed: ["quest.sprout.chest"],
      pins: [],
    });

    // The kindness is given once: after it, holding things is asked for as usual.
    await rig.restart();
    const again = await rig.join("a");
    expect(welcome(again).quests.done).toHaveLength(8);
    expect(welcome(again).quests.claimed).toEqual(["quest.sprout.chest"]);
  });
});

describe("skills, modifiers and satchels over messages", () => {
  test("XP is told to its owner only, with an event on a new level, and it is saved", async () => {
    const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
    const rig = await Rig.of([LAWN, LOG], [], {
      a: {
        at: [1.5, 1.5],
        items: stacks("item.wood_axe"),
        more: { skills: { "skill.foraging": { level: 1, xp: 58 } } },
      },
      b: { at: [5.5, 3.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(welcome(a).skills).toEqual({ "skill.foraging": { level: 1, xp: 58 } });

    expect(a.send("breakStart", { x: 2, y: 1, z: 9 })).toBeUndefined();
    rig.run(20);
    expect(a.got("skillDelta")).toEqual([{ skill: "skill.foraging", level: 2, xp: 4, gained: 6 }]);
    expect(a.events("levelUp").map((event) => event.data)).toEqual([
      { skill: "skill.foraging", level: 2 },
    ]);
    expect(b.got("skillDelta")).toEqual([]);
    expect(b.events("levelUp")).toEqual([]);

    await rig.restart();
    expect(welcome(await rig.join("a")).skills).toEqual({
      "skill.foraging": { level: 2, xp: 4 },
    });
  });

  test("a modifier comes with the welcome and its end is told", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], more: { modifiers: [{ id: "modifier.woozy", untilTick: 5 }] } },
    });
    const a = await rig.join("a");
    expect(welcome(a).modifiers).toEqual([{ id: "modifier.woozy", untilTick: 5 }]);
    rig.run(4);
    expect(a.got("modifierDelta")).toEqual([]);
    rig.run(1);
    expect(a.got("modifierDelta")).toEqual([{ added: [], removed: ["modifier.woozy"] }]);
  });

  test("a satchel is opened with the `use` verb, and only a satchel", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], items: [...stacks("item.satchel_common"), ...stacks("item.leaves")] },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "use", slot: 1 })).toBe("wrong_target");
    expect(a.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    expect(a.has("item.satchel_common")).toBe(0);
    // The player is told what came out through the usual inventory message.
    const got = a.seen.filter((stack) => stack && stack.item !== "item.leaves");
    expect(got).toHaveLength(1);
    expect(a.send("interact", { verb: "use", slot: 0 })).toBe(
      got[0]?.item === "item.satchel_common" ? undefined : "wrong_target",
    );
  });
});
