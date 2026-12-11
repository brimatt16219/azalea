import { content } from "@azalea/content";
import { codeOf, PLAYER_ACTIONS } from "@azalea/protocol";
import { VILLAGER_MOOD, type GameState, type ItemStack, type Villager } from "@azalea/sim";
import { BIG_LAWN, house, stacks, World, type House, type WorldOptions } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Client, type Start } from "./testing/rig";

/**
 * Villagers and the Blooming over real messages (docs/23-milestone-v0.2-spec.md,
 * 6.11, 6.12 and acceptance tests 76 to 82). The rules are tested in packages/sim.
 */
const CAPSTONE = "quest.sprout.ready_to_bloom";
const PETAL = "quest.sprout.first_petal";
const FERN = "villager.fern";
const BRAM = "villager.bram";
const AZALEA = { def: "te.azalea", at: [2, -3, 9] } as const;
const azalea = { x: 2, y: -3, z: 9 };

interface Town {
  homes?: House[];
  entities?: { def: string; at: readonly [number, number, number] }[];
  options?: WorldOptions;
  /** Changes to the game before it is saved. */
  game?: Partial<GameState>;
  players?: Record<string, Start>;
}

function town({ homes = [], entities = [], options = {}, game = {}, players = {} }: Town) {
  const world = World.of(
    [BIG_LAWN, ...homes.flatMap((home) => home.boxes)],
    [AZALEA, ...homes.flatMap((home) => home.entities), ...entities],
    options,
  );
  return Rig.ofGame({ ...world.state, ...game }, players);
}

/** Every quest done but the two of the first Blooming, and the second Blooming's capstone. */
const questsBeforeTheBloom = Object.fromEntries(
  content.quests
    .filter(
      (quest) =>
        quest.id !== CAPSTONE &&
        quest.id !== PETAL &&
        quest.id !== "quest.hearth.ready_to_bloom" &&
        quest.id !== "quest.hearth.second_petal",
    )
    .map((quest) => [quest.id, { doneOnDay: 1 }]),
);

const afterTheBloom: Partial<GameState> = {
  blooms: 1,
  flags: { "bloom.1": true },
  quests: { ...questsBeforeTheBloom, [CAPSTONE]: { doneOnDay: 1 }, [PETAL]: { doneOnDay: 1 } },
};

/** A villager already living by a house's bed, standing beside it. */
function living(home: House | null, at = { x: 0.5, y: 0.5, h: 18 }): Villager {
  return {
    arrivedOnDay: 1,
    home: home ? { x: home.bed[0], y: home.bed[1], z: home.bed[2] } : null,
    pos: at,
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
}

const done = (client: Client) => client.got("questDelta").flatMap((delta) => delta.done);
const raised = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${i},9`, { raised: true }]));

describe("the capstone and the Blooming (6.12)", () => {
  /** Everything the capstone asks for but the beds. */
  const ready = (): Town => ({
    entities: [
      { def: "te.stone_spring", at: [-4, -4, 9] },
      { def: "te.kiln", at: [-2, -4, 9] },
    ],
    options: { hour: 9 },
    game: {
      quests: questsBeforeTheBloom,
      plots: raised(3),
      counters: { "grown:resource_tree": 3 },
      seen: { harvested: Array.from({ length: 10 }, (_, i) => `species.${i}`) },
    },
    players: {
      a: { at: [3.5, -2.5], items: stacks("item.bed", 2) },
      b: { at: [1.5, -2.5] },
    },
  });

  test("the capstone completes only with all seven parts, one bed for each online player (acceptance 76)", async () => {
    const rig = await town(ready());
    const a = await rig.join("a");
    const b = await rig.join("b");
    rig.run(200);
    // No bed: six parts of seven.
    expect(done(a)).not.toContain(CAPSTONE);
    expect(a.send("place", { slot: 0, x: 4, y: -1, z: 9 })).toBeUndefined();
    // One bed for two players online is still not enough.
    rig.run(200);
    expect(done(a)).not.toContain(CAPSTONE);
    expect(a.send("place", { slot: 0, x: 5, y: -1, z: 9 })).toBeUndefined();
    rig.runUntil(() => done(a).includes(CAPSTONE), 400);
    expect(done(b)).toContain(CAPSTONE);
  });

  test("a prepared island: the dev hook finishes the capstone and the quests before it", async () => {
    const rig = await town(ready());
    const a = await rig.join("a");
    rig.host.finishQuests([CAPSTONE]);
    rig.run(2);
    expect(done(a)).toContain(CAPSTONE);
    expect(a.send("interact", { verb: "bloom", ...azalea })).toBeUndefined();
  });

  test("bloom is refused before the capstone. After it a petal opens for everyone, and the save holds it (acceptance 77)", async () => {
    const rig = await town(ready());
    const a = await rig.join("a");
    const b = await rig.join("b");
    rig.run(200);
    expect(a.send("interact", { verb: "bloom", ...azalea })).toBe("not_ready");
    // Not on the Azalea: the wrong target.
    expect(a.send("interact", { verb: "bloom", x: 3, y: -1, z: 8 })).toBe("wrong_target");

    expect(a.send("place", { slot: 0, x: 4, y: -1, z: 9 })).toBeUndefined();
    expect(a.send("place", { slot: 0, x: 5, y: -1, z: 9 })).toBeUndefined();
    rig.runUntil(() => done(a).includes(CAPSTONE), 400);
    expect(b.send("interact", { verb: "bloom", ...azalea })).toBeUndefined();
    expect(a.send("interact", { verb: "bloom", ...azalea })).toBe("busy");
    expect(rig.host.state.blooms).toBe(0);

    // Both see the ritual begin at the Azalea.
    for (const client of [a, b]) {
      expect(client.events("ritual").map((event) => event.data)).toEqual([
        { ...azalea, seconds: 10 },
      ]);
    }

    rig.runUntil(() => rig.host.state.blooms === 1, 400);
    for (const client of [a, b]) {
      expect(client.events("bloom").map((event) => event.data)).toEqual([{ index: 1 }]);
      expect(client.got("flagDelta").flatMap((delta) => delta.set)).toContain("bloom.1");
    }
    rig.run(4);
    expect(rig.transport.view.blooms).toBe(1);
    rig.runUntil(() => done(a).includes(PETAL), 400);
    // The next petal waits for the Hearth capstone.
    expect(a.send("interact", { verb: "bloom", ...azalea })).toBe("not_ready");

    await rig.restart();
    expect(rig.host.state.blooms).toBe(1);
    expect(rig.host.state.flags["bloom.1"]).toBe(true);
  });
});

describe("arrivals (6.11)", () => {
  test("the next morning each villager with a free home moves in, in bed order. With two homes, two move in and two wait (acceptance 78)", async () => {
    const rig = await town({
      homes: [house({ at: [6, 6] }), house({ at: [6, 0] })],
      options: { hour: 27.9 },
      game: afterTheBloom,
      players: { a: { at: [0.5, 3.5] } },
    });
    const a = await rig.join("a");
    rig.runUntil(() => a.events("arrived").length > 0, 400);
    expect(a.events("arrived").map((event) => event.data)).toEqual([
      { villager: FERN },
      { villager: BRAM },
    ]);
    expect(rig.host.state.villagers[FERN]?.home).toEqual({ x: 7, y: 1, z: 9 });
    expect(rig.host.state.villagers[BRAM]?.home).toEqual({ x: 7, y: 7, z: 9 });
    expect(Object.keys(rig.host.state.villagers).sort()).toEqual([BRAM, FERN]);

    // The client sees them walk, and the save keeps them.
    rig.run(4);
    expect([...rig.transport.view.villagers.keys()].sort()).toEqual([BRAM, FERN]);
    expect(rig.transport.view.villagers.get(FERN)).toMatchObject({
      action: codeOf(PLAYER_ACTIONS, "walk"),
    });
    await rig.restart();
    expect(rig.host.state.villagers[FERN]).toMatchObject({
      arrivedOnDay: 2,
      home: { x: 7, y: 1, z: 9 },
    });
  });
});

describe("trades (6.11)", () => {
  const fernsHouse = house({ at: [6, 0] });
  const bramsHouse = house({ at: [6, 6] });
  /** Late at night, with Fern in bed and Bram at home: nobody walks off. */
  const traders = (game: Partial<GameState>, items: readonly ItemStack[], pels = 0): Town => ({
    homes: [fernsHouse, bramsHouse],
    options: { hour: 27.5 },
    game: {
      ...afterTheBloom,
      villagers: {
        [FERN]: living(fernsHouse, { x: 7.5, y: 2.5, h: 18 }),
        [BRAM]: living(bramsHouse, { x: 7.5, y: 8.5, h: 18 }),
      },
      ...game,
    },
    players: {
      a: { at: [8.5, 2.5], items, more: { pels } },
      b: { at: [8.5, 8.5], items, more: { pels } },
    },
  });

  test("a trade takes and gives the right things, stops at its daily limit and is back the next morning (acceptance 80)", async () => {
    // Carrot seeds: 24 Pels each, 12 a day, in spring (v0.3, 6.9).
    const rig = await town(traders({}, [], 24 * 14));
    const a = await rig.join("a");
    const trade = { recipeId: "recipe.trade.fern.carrot_seeds", villager: FERN };
    expect(a.send("craft", { ...trade, count: 2 })).toBeUndefined();
    expect(a.has("item.carrot_seeds")).toBe(2);
    expect(a.got("walletDelta").at(-1)).toEqual({
      pels: 24 * 12,
      gained: -48,
      reason: "trade",
    });
    expect(a.send("craft", { ...trade, count: 10 })).toBeUndefined();
    expect(a.send("craft", { ...trade, count: 1 })).toBe("sold_out");
    expect(a.has("item.carrot_seeds")).toBe(12);
    expect(rig.host.state.players.get("a")?.pels).toBe(48);
    // Not Fern's trade, and nobody can trade with someone across the island.
    expect(a.send("craft", { ...trade, villager: BRAM, count: 1 })).toBe("wrong_target");

    rig.runUntil(() => rig.host.state.clock.day === 2, 1000);
    rig.run(8);
    expect(a.send("craft", { ...trade, count: 1 })).toBeUndefined();
    expect(a.has("item.carrot_seeds")).toBe(13);
    // Too few Pels: nothing changes hands.
    expect(a.send("craft", { ...trade, count: 2 })).toBe("no_pels");
    expect(a.has("item.carrot_seeds")).toBe(13);
  });

  test("Bram's Land Seed sells once a day while a plot can rise, and never past the plot cap", async () => {
    const open = await town(traders({ plots: raised(3) }, [], 3000));
    const b = await open.join("b");
    const seed = { recipeId: "recipe.trade.bram.land_seed", villager: BRAM, count: 1 };
    expect(b.send("craft", seed)).toBeUndefined();
    expect(b.has("item.land_seed")).toBe(1);
    expect(open.host.state.players.get("b")?.pels).toBe(1500);
    expect(b.send("craft", seed)).toBe("sold_out");

    const full = await town(traders({ plots: raised(14) }, [], 3000));
    const b2 = await full.join("b");
    expect(b2.send("craft", seed)).toBe("plot_cap");
    expect(full.host.state.players.get("b")?.pels).toBe(3000);
    expect(b2.has("item.land_seed")).toBe(0);
  });

  test("a trade from out of reach changes nothing", async () => {
    const rig = await town(traders({}, stacks("item.turnip", 8)));
    const b = await rig.join("b");
    const trade = { recipeId: "recipe.trade.fern.carrot_seeds", villager: FERN, count: 1 };
    expect(b.send("craft", trade)).toBe("too_far");
    expect(b.has("item.turnip")).toBe(8);
    expect(b.has("item.carrot_seeds")).toBe(0);
  });
});

describe("a broken home (6.11)", () => {
  test("removing a villager's wall keeps them, and talking lists what is missing (acceptance 81)", async () => {
    const home = house({ at: [6, 0] });
    const rig = await town({
      homes: [home],
      options: { hour: 7 },
      game: { ...afterTheBloom, villagers: { [FERN]: living(home, { x: 7.5, y: 2.5, h: 18 }) } },
      players: { a: { at: [5.5, 2.5], items: stacks("item.wood_axe") } },
    });
    const a = await rig.join("a");
    // The bottom block of the left wall: the gap lets the room out.
    expect(a.send("breakStart", { x: 6, y: 2, z: 9 })).toBeUndefined();
    rig.runUntil(() => rig.block(6, 2, 9) === undefined, 400);
    rig.run(8);
    expect(rig.host.state.villagers[FERN]?.home).toEqual({ x: 7, y: 1, z: 9 });

    const at = rig.host.state.villagers[FERN]?.pos ?? { x: 0, y: 0, h: 0 };
    const cell = { x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.h / 2) };
    expect(a.send("interact", { verb: "talk", ...cell })).toBeUndefined();
    const [said] = a.got("talk");
    expect(said?.villager).toBe(FERN);
    expect(said?.line).toMatch(/^villager\.fern\.home_broken\.\d$/);
    expect(said?.missing).toEqual(["open"]);
  });
});

describe("bad messages (acceptance 82)", () => {
  test("a bad shape, a trade with a cell, an unknown villager or one out of reach is refused and changes nothing", async () => {
    const home = house({ at: [6, 0] });
    const rig = await town({
      homes: [home],
      options: { hour: 27.5 },
      game: { ...afterTheBloom, villagers: { [FERN]: living(home, { x: 7.5, y: 2.5, h: 18 }) } },
      players: { a: { at: [8.5, 2.5], items: stacks("item.turnip", 8) }, b: { at: [0.5, 8.5] } },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    const trade = { recipeId: "recipe.trade.fern.carrot_seeds", count: 1 };
    const before = rig.host.state;
    expect(a.send("craft", { ...trade, villager: "Villager!" })).toBe("bad_message");
    expect(a.send("craft", { ...trade, villager: FERN, x: 7, y: 2, z: 9 })).toBe("bad_message");
    expect(a.send("craft", { ...trade, villager: "villager.nobody" })).toBe("wrong_target");
    expect(a.send("interact", { verb: "talk", x: 7, y: 2 })).toBe("bad_message");
    expect(a.send("interact", { verb: "chat", x: 7, y: 2, z: 9 })).toBe("bad_message");
    expect(b.send("interact", { verb: "talk", x: 7, y: 2, z: 9 })).toBe("too_far");
    expect(b.got("talk")).toEqual([]);
    expect(rig.host.state.daily).toEqual(before.daily);
    expect(a.has("item.turnip")).toBe(8);
  });
});
