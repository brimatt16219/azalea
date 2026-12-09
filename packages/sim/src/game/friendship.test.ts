import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import {
  BIG_LAWN,
  calendarDay,
  defs,
  HOME,
  house,
  stacks,
  World,
  type House,
  type WorldOptions,
} from "../testing/game";
import { Draft } from "./draft";
import { priceMul, tradePrice, weekOf } from "./friendship";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD, goalOf, happinessOf, workRate } from "./villagers";

/** Neighbors (docs/25-milestone-v0.4-spec.md, 5.2 to 5.4, 6.1 to 6.4a; acceptance 144 to 151 and 199). */

const FERN = "villager.fern";
const WREN = "villager.wren";
const rules = balance.villagers;
const HEART = rules.pointsPerHeart;
/** Corners of six houses that fit on the big lawn. */
const SPOTS = [
  [6, 0],
  [13, 0],
  [6, 6],
  [13, 6],
  [6, 11],
  [13, 11],
] as const;
/** Fern stands at (2, 0), and players join beside her. */
const TALK = { type: "interact", verb: "talk", x: 2, y: 0, z: 9 } as const;
const GIFT = { ...TALK, verb: "gift" } as const;

function townOf(homes: House[], options: WorldOptions = {}): World {
  const world = World.of(
    [BIG_LAWN, ...homes.flatMap((home) => home.boxes)],
    homes.flatMap((home) => home.entities),
    options,
  );
  world.state = { ...world.state, blooms: 1, flags: { ...world.state.flags, "bloom.1": true } };
  return world;
}

function settle(world: World, id: string, home: House | null, at = { x: 2.5, y: 0.5, h: 18 }) {
  const villager: Villager = {
    arrivedOnDay: 1,
    home: home ? { x: home.bed[0], y: home.bed[1], z: home.bed[2] } : null,
    pos: at,
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { ...world.state.villagers, [id]: villager } };
}

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

const points = (world: World, who = "ada", villager = FERN) =>
  world.player(who).friendship[villager]?.points ?? 0;

/** Fern by her home at 9:00, and Ada beside her holding something. */
function withFern(held: string | null = null, count = 1, options: WorldOptions = {}): World {
  const home = house();
  const world = townOf([home], { hour: 9, ...options });
  settle(world, FERN, home);
  world.join("ada", 1.5, 0.5, held ? stacks(held, count) : []);
  return world;
}

describe("talk, gifts and hearts (6.1, acceptance 144 and 145)", () => {
  test("144: the first talk of a day gives friendship once", () => {
    const world = withFern();
    expect(world.act("ada", TALK)).toBeUndefined();
    expect(points(world)).toBe(rules.talk);
    world.act("ada", TALK);
    expect(points(world)).toBe(rules.talk);
    // Someone else's first talk is their own.
    world.join("bob", 2.5, 1.5);
    world.act("bob", TALK);
    expect(points(world, "bob")).toBe(rules.talk);
    // A new day, a new first talk.
    world.state = { ...world.state, clock: { ...world.state.clock, day: 2 } };
    world.act("ada", TALK);
    expect(points(world)).toBe(2 * rules.talk);
    // Meeting her is counted once for the world.
    expect(world.state.counters["met"]).toBe(1);
  });

  test("144: a loved gift gives 80, three times that on her birthday, and is taken from the hand", () => {
    const world = withFern("item.strawberry", 3);
    world.act("ada", GIFT);
    expect(points(world)).toBe(rules.talk + rules.gift.loved);
    expect(world.has("ada", "item.strawberry")).toBe(2);
    const [said] = of(world, "talk");
    expect(said?.gave).toBe("loved");
    expect(said?.line).toMatch(/^villager\.fern\.gift_loved\./);
    expect(world.state.counters["loved_gift"]).toBe(1);

    // Fern's birthday, from her definition.
    const fern = defs.villager(FERN);
    if (!fern) throw new Error("no Fern");
    const birthday = withFern("item.strawberry", 1, {
      day: calendarDay(fern.birthday.season, fern.birthday.day),
    });
    birthday.act("ada", GIFT);
    expect(points(birthday)).toBe(rules.talk + rules.gift.loved * rules.birthdayMul);
    expect(points(birthday)).toBe(260);
  });

  test("144: a third gift in a week is refused with gift_week, and a new week takes gifts again", () => {
    const world = withFern("item.turnip", 5);
    expect(world.act("ada", GIFT)).toBeUndefined();
    expect(world.act("ada", GIFT)).toBeUndefined();
    const before = points(world);
    expect(world.act("ada", GIFT)).toBe("gift_week");
    expect(points(world)).toBe(before);
    expect(world.has("ada", "item.turnip")).toBe(3);
    // Day 8 starts the second week of the season.
    world.state = { ...world.state, clock: { ...world.state.clock, day: 8 } };
    expect(weekOf(8)).toBe(1);
    expect(world.act("ada", GIFT)).toBeUndefined();
    expect(world.has("ada", "item.turnip")).toBe(2);
  });

  test("a tool in hand is never given away, and a plain talk gives nothing (D-104)", () => {
    const world = withFern("item.wood_pickaxe");
    expect(world.act("ada", GIFT)).toBe("not_allowed");
    world.act("ada", TALK);
    expect(world.has("ada", "item.wood_pickaxe")).toBe(1);
    expect(of(world, "talk")[0]?.gave).toBeNull();

    const berries = withFern("item.strawberry", 3);
    berries.act("ada", TALK);
    expect(berries.has("ada", "item.strawberry")).toBe(3);
    expect(of(berries, "talk")[0]?.gave).toBeNull();
    // With the week's gifts given, talking still works.
    berries.act("ada", GIFT);
    berries.act("ada", GIFT);
    expect(berries.act("ada", GIFT)).toBe("gift_week");
    expect(berries.act("ada", TALK)).toBeUndefined();
    // An empty hand has nothing to give.
    const empty = withFern();
    expect(empty.act("ada", GIFT)).toBe("missing_items");
  });

  test("145: friendship never goes down, whatever is given", () => {
    const world = withFern("item.copper_piece", 1);
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: 300 } } });
    const seen: number[] = [points(world)];
    world.act("ada", GIFT);
    expect(of(world, "talk")[0]?.gave).toBe("disliked");
    seen.push(points(world));
    for (const item of ["item.turnip", "item.dirt", "item.strawberry"]) {
      world.patch("ada", {
        inventory: [...stacks(item), ...world.player("ada").inventory.slice(1)],
      });
      world.state = {
        ...world.state,
        clock: { ...world.state.clock, day: world.state.clock.day + 7 },
      };
      world.act("ada", GIFT);
      seen.push(points(world));
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1] ?? 0);
  });

  test("a heart reached is news", () => {
    const world = withFern("item.strawberry");
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: HEART - 50 } } });
    world.act("ada", GIFT);
    const [news] = of(world, "friendship");
    expect(news).toMatchObject({ villager: FERN, hearts: 1, heartUp: true });
  });
});

function noFriend() {
  return { points: 0, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] as string[] };
}

describe("schedules (6.2, acceptance 146)", () => {
  const fern = () => {
    const def = World.of([BIG_LAWN]).ctx.content.villagers?.find((one) => one.id === FERN);
    if (!def) throw new Error("no Fern");
    return def;
  };
  const goalAt = (hour: number, weather?: string) => {
    const world = townOf([house()], { hour, ...(weather ? { weather } : {}) });
    return goalOf(new Draft(world.state, world.ctx, 0), fern());
  };

  test("146: each block of the day sends her to its spot, and rain to its rain spot", () => {
    expect(goalAt(7)).toBe("home");
    expect(goalAt(9)).toBe("work");
    expect(goalAt(14)).toBe("plaza");
    expect(goalAt(19)).toBe("home");
    expect(goalAt(22)).toBe("bed");
    expect(goalAt(25.5)).toBe("bed");
    expect(goalAt(9, "weather.rain")).toBe("home");
    expect(goalAt(14, "weather.rain")).toBe("friend");
  });

  test("146: a spot that does not exist yet falls back to the plaza, and a friend's to the plaza when they have no home", () => {
    const home = house();
    const world = townOf([home], { hour: 9 });
    settle(world, FERN, home, { x: 8.5, y: 2.5, h: 18 });
    // Work is not built yet: she walks to the plaza, by the Azalea.
    world.tick(40 * 20);
    const at = world.state.villagers[FERN];
    expect(at?.goal).toBe("work");
    expect(Math.hypot((at?.pos.x ?? 99) - 0.5, (at?.pos.y ?? 99) - 0.5)).toBeLessThanOrEqual(
      balance.villagers.plazaRadius + 1,
    );

    // Rain in the afternoon sends her to Wren's, but Wren has no home here.
    const wet = townOf([home], { hour: 14, weather: "weather.rain" });
    settle(wet, FERN, home, { x: 8.5, y: 2.5, h: 18 });
    wet.tick(40 * 20);
    const there = wet.state.villagers[FERN];
    expect(there?.goal).toBe("friend");
    expect(Math.hypot((there?.pos.x ?? 99) - 0.5, (there?.pos.y ?? 99) - 0.5)).toBeLessThanOrEqual(
      balance.villagers.plazaRadius + 1,
    );
  });
});

describe("happiness (6.2, acceptance 147)", () => {
  test("147: at 6:00 it follows its formula: comfort, a friend near, a meal and a gift", () => {
    const home = house();
    const friends = house({ at: [6, 6] });
    const world = townOf([home, friends], { hour: 25.99 });
    settle(world, FERN, home);
    settle(world, WREN, friends);
    const fern = world.state.villagers[FERN];
    if (!fern) throw new Error("no Fern");
    world.state = {
      ...world.state,
      villagers: { ...world.state.villagers, [FERN]: { ...fern, fedDay: 1, giftedWeek: 0 } },
    };
    world.ticksUntil(() => of(world, "morning").length > 0);
    const h = balance.happiness;
    // The test house has a bed (2) and a stool (1), two distinct pieces: comfort 5 (5.10).
    const comfort = 5;
    expect(world.state.villagers[FERN]?.happiness).toBe(
      h.base + h.comfort * comfort + h.friendNear + h.fed + h.giftThisWeek,
    );
    // Wren's friends list is Fern's: she lives near too, with no meal or gift.
    expect(world.state.villagers[WREN]?.happiness).toBe(
      h.base + h.comfort * comfort + h.friendNear,
    );
  });

  test("147: a meal lifts it for three days, and it stays between 0 and 100", () => {
    const home = house();
    const world = townOf([home], { hour: 9, day: 5 });
    settle(world, FERN, home);
    const draft = (fedDay: number) => {
      const fern = world.state.villagers[FERN];
      if (!fern) throw new Error("no Fern");
      const state = {
        ...world.state,
        villagers: { ...world.state.villagers, [FERN]: { ...fern, fedDay } },
      };
      const d = new Draft(state, world.ctx, 0);
      const zone = d.zone(HOME);
      const def = d.lookups.villager(FERN);
      if (!zone || !def) throw new Error("no zone");
      return happinessOf(d, zone, def);
    };
    expect(draft(2) - draft(0)).toBe(balance.happiness.fed);
    expect(draft(1) - draft(0)).toBe(0);
    const big = { ...balance, happiness: { ...balance.happiness, base: 500 } };
    const d = new Draft(world.state, { ...world.ctx, balance: big }, 0);
    const zone = d.zone(HOME);
    const def = d.lookups.villager(FERN);
    if (!zone || !def) throw new Error("no zone");
    expect(happinessOf(d, zone, def)).toBe(100);
  });

  test("147: prices and work rate move with it", () => {
    const world = withFern();
    const set = (happiness: number) => {
      const fern = world.state.villagers[FERN];
      if (!fern) throw new Error("no Fern");
      return new Draft(
        { ...world.state, villagers: { ...world.state.villagers, [FERN]: { ...fern, happiness } } },
        world.ctx,
        0,
      );
    };
    const ada = world.player("ada");
    const range = balance.happiness.priceRange;
    expect(priceMul(set(50), ada, FERN)).toBe(1);
    expect(priceMul(set(100), ada, FERN)).toBeCloseTo(1 - range);
    expect(priceMul(set(0), ada, FERN)).toBeCloseTo(1 + range);
    const [low, high] = balance.happiness.workRate;
    expect(workRate(set(0), 0)).toBe(low);
    expect(workRate(set(0), 100)).toBe(high);
    expect(workRate(set(0), 50)).toBeCloseTo((low + high) / 2);
  });
});

describe("heart scenes (6.3, acceptance 148)", () => {
  const SCENE = "scene.fern.4";

  test("148: offered at 4 hearts, played for one player, the villager still while she speaks", () => {
    const world = withFern();
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: 3 * HEART } } });
    world.act("ada", TALK);
    expect(of(world, "scene")).toEqual([]);

    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: 4 * HEART } } });
    world.join("bob", 2.5, 1.5);
    world.events = [];
    world.act("ada", TALK);
    expect(of(world, "talk")[0]?.scene).toBe(SCENE);
    expect(of(world, "scene")).toEqual([
      { type: "scene", profileId: "ada", villager: FERN, scene: SCENE, state: "play" },
    ]);
    // Only Ada's: Bob talking does not start it again, and the scene goes on.
    world.act("bob", TALK);
    expect(of(world, "talk")[1]?.scene).toBeNull();

    const pos = world.state.villagers[FERN]?.pos;
    world.tick(balance.scenes.saySec * 20 - 4);
    expect(world.state.villagers[FERN]?.pos).toEqual(pos);

    world.ticksUntil(() => of(world, "scene").length > 1, 4000);
    expect(of(world, "scene").at(-1)?.state).toBe("done");
    expect(world.player("ada").friendship[FERN]?.scenes).toEqual([SCENE]);
    expect(world.state.counters["scenes"]).toBe(1);
    expect(world.state.villagers[FERN]?.scene).toBeNull();
  });

  test("148: walking away ends it unseen, and it can be played again from the start", () => {
    const world = withFern();
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: 4 * HEART } } });
    world.act("ada", TALK);
    world.patch("ada", { body: { ...world.player("ada").body, x: 30.5, y: 30.5 } });
    world.tick(8);
    expect(of(world, "scene").at(-1)?.state).toBe("left");
    expect(world.player("ada").friendship[FERN]?.scenes).toEqual([]);
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 0.5 } });
    expect(world.act("ada", { type: "playScene", villager: FERN, scene: SCENE })).toBeUndefined();
    expect(of(world, "scene").at(-1)?.state).toBe("play");
    // Below its hearts, nobody can play it.
    world.join("bob", 2.5, 1.5);
    expect(world.act("bob", { type: "playScene", villager: FERN, scene: SCENE })).toBe(
      "few_hearts",
    );
  });
});

describe("a villager's story (6.4, acceptance 149 and 199)", () => {
  /** Fern's first step asks for three kinds of crop harvested. */
  function harvested(world: World) {
    world.state = {
      ...world.state,
      seen: {
        ...world.state.seen,
        harvested: ["species.turnip", "species.carrot", "species.potato"],
      },
    };
  }

  test("149: steps are per character: one player's step does not open another's", () => {
    const world = withFern();
    world.join("bob", 2.5, 1.5);
    expect(world.act("ada", { type: "claimChain", villager: FERN })).toBe("not_done");
    harvested(world);
    expect(world.act("ada", { type: "claimChain", villager: FERN })).toBeUndefined();
    expect(world.player("ada").chains[FERN]).toBe(1);
    expect(world.player("bob").chains[FERN]).toBeUndefined();
    // Ada's next step needs 2 hearts with Fern. Bob's open step is still the first.
    expect(world.act("ada", { type: "claimChain", villager: FERN })).toBe("few_hearts");
    world.act("bob", TALK);
    expect(of(world, "talk").at(-1)?.chain).toEqual({
      step: "chain.fern.1",
      progress: [3],
      ready: true,
    });
    expect(world.state.counters["chain_steps"]).toBe(1);
  });

  test("199: a story step done gives 250 points, a full heart, and its items", () => {
    const world = withFern();
    harvested(world);
    world.act("ada", { type: "claimChain", villager: FERN });
    expect(points(world)).toBe(rules.chainStep);
    expect(rules.chainStep).toBe(250);
    const step = world.ctx.content.chainSteps?.find((one) => one.id === "chain.fern.1");
    for (const reward of step?.rewards.items ?? []) {
      expect(world.has("ada", reward.item)).toBe(reward.count);
    }
  });

  test("199: a trade with hearts is refused below them and offered at them, per character", () => {
    const world = withFern();
    world.join("bob", 2.5, 1.5);
    const recipe = world.ctx.content.recipes.find(
      (one) => one.id === "recipe.trade.fern.speed_feed",
    );
    if (!recipe) throw new Error("no trade");
    expect(recipe.hearts).toBe(1);
    world.patch("ada", { pels: 1000 });
    world.patch("bob", { pels: 1000 });
    const buy = { type: "craft", recipeId: recipe.id, count: 1, villager: FERN } as const;
    expect(world.act("ada", buy)).toBe("few_hearts");
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: HEART } } });
    expect(world.act("ada", buy)).toBeUndefined();
    expect(world.has("ada", "item.speed_feed")).toBe(1);
    expect(world.act("bob", buy)).toBe("few_hearts");
    // The talk shows each trade with the hearts it needs and this character's price.
    world.act("ada", TALK);
    expect(
      of(world, "talk")[0]?.trades.find((trade) => trade.recipeId === recipe.id),
    ).toMatchObject({ hearts: 1, pels: recipe.pels });
  });

  test("from 2 hearts the shop is 5 percent cheaper", () => {
    const world = withFern();
    const recipe = world.ctx.content.recipes.find(
      (one) => one.id === "recipe.trade.fern.bone_meal",
    );
    if (!recipe?.pels) throw new Error("no trade");
    world.patch("ada", { friendship: { [FERN]: { ...noFriend(), points: 2 * HEART } } });
    const draft = new Draft(world.state, world.ctx, 0);
    expect(tradePrice(draft, world.player("ada"), recipe)).toBe(
      Math.max(1, Math.round(recipe.pels * (1 - rules.discount))),
    );
  });
});

describe("daily requests (5.4, acceptance 150)", () => {
  const VILLAGERS = [
    "villager.fern",
    "villager.bram",
    "villager.pip",
    "villager.wren",
    "villager.odette",
  ];

  function village(count: number): World {
    const homes = SPOTS.slice(0, count).map((at) => house({ at }));
    const world = townOf(homes, { hour: 25.99 });
    VILLAGERS.slice(0, count).forEach((id, at) => settle(world, id, homes[at] ?? null));
    return world;
  }

  test("150: drawn at 6:00, one for every four villagers rounded up, each from a different one", () => {
    for (const [count, wanted] of [
      [1, 1],
      [4, 1],
      [5, 2],
    ] as const) {
      const world = village(count);
      world.ticksUntil(() => of(world, "morning").length > 0);
      const { list, day } = world.state.requests;
      expect(day).toBe(2);
      expect(list.length).toBe(wanted);
      expect(new Set(list.map((one) => one.villager)).size).toBe(wanted);
      for (const one of list) {
        expect(one.doneBy).toBeNull();
        const def = world.ctx.content.villagers?.find((v) => v.id === one.villager);
        const kind = def?.requests.find((r) => r.kind === one.kind && r.refs.includes(one.ref));
        expect(kind).toBeDefined();
        expect(one.count).toBeGreaterThanOrEqual(kind?.count[0] ?? 0);
        expect(one.count).toBeLessThanOrEqual(kind?.count[1] ?? 0);
      }
    }
  });

  test("150: one is done by handing it over in a talk, and the next morning they go with no penalty", () => {
    const home = house();
    const world = townOf([home], { hour: 9 });
    settle(world, FERN, home);
    world.state = {
      ...world.state,
      requests: {
        day: 1,
        list: [{ villager: FERN, kind: "bring", ref: { tag: "crop" }, count: 3, doneBy: null }],
      },
    };
    world.join("ada", 1.5, 0.5, stacks("item.turnip", 5));
    world.act("ada", GIFT);
    const [said] = of(world, "talk");
    expect(said?.gave).toBe("request");
    const unit = world.ctx.content.items.find((item) => item.id === "item.turnip")?.sellPrice ?? 0;
    expect(said?.paid).toBe(Math.round(unit * 3 * balance.requests.priceMul));
    expect(world.player("ada").pels).toBe(said?.paid);
    expect(world.has("ada", "item.turnip")).toBe(2);
    expect(points(world)).toBe(rules.talk + rules.request);
    expect(world.state.requests.list[0]?.doneBy).toBe("ada");
    expect(world.state.counters["requests"]).toBe(1);

    // Undone or done, the morning replaces them, and nobody loses anything.
    const before = { pels: world.player("ada").pels, points: points(world) };
    world.state = { ...world.state, clock: { ...world.state.clock, tickOfDay: 20 * 72_000 - 2 } };
    world.ticksUntil(() => of(world, "morning").length > 0);
    expect(world.state.requests.day).toBe(world.state.clock.day);
    expect({ pels: world.player("ada").pels, points: points(world) }).toEqual(before);
  });
});

describe("arrivals (acceptance 151)", () => {
  test("151: a Hearth villager arrives the morning after their condition holds and a free home exists, up to the cap", () => {
    const homes = SPOTS.map((at) => house({ at }));
    const world = townOf(homes, { hour: 25.99 });
    // Odette needs a Foundry formed, Hazel five dishes discovered, Coral three fish.
    world.state = {
      ...world.state,
      counters: { "formed:pattern.foundry": 1, discovered: 5, fish_found: 3 },
    };
    world.ticksUntil(() => of(world, "morning").length > 0);
    // One petal open: during Hearth there is room for 12 (D-094), so everyone who can come,
    // does, one to a free home. Wren waits for a resource tree.
    const arrived = Object.keys(world.state.villagers);
    expect(arrived).toEqual(
      expect.arrayContaining(["villager.odette", "villager.hazel", "villager.coral"]),
    );
    expect(arrived).not.toContain("villager.wren");
    // Six homes, six neighbors: Linden, who comes once six live here, waits for a free home.
    expect(arrived).toHaveLength(SPOTS.length);
    expect(arrived).not.toContain("villager.linden");
  });
});
