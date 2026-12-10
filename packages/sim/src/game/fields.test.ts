import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import type { Rng } from "../rng";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import type { Box } from "../testing/zones";
import { Draft } from "./draft";
import { UNTENDED, mutationChance, starOdds } from "./fields";
import type { GameEvent, InteractVerb } from "./state";

/**
 * Stage B of v0.3, Fields (docs/24-milestone-v0.3-spec.md, 3.2, 6.4 to 6.6):
 * acceptance tests 106 to 114.
 */

const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const SEASON = balance.time.daysPerSeason;
/** A turnip stage: 120 seconds. */
const TURNIP_STAGE = 120 * 20;
/** Winter slows crops by a quarter (5.8). */
const WINTER_STAGE = TURNIP_STAGE / 0.75;

const interact = (verb: InteractVerb, x: number, y: number, z = 9) => ({
  type: "interact" as const,
  verb,
  x,
  y,
  z,
});
const place = (slot: number, x: number, y: number, z = 9) => ({
  type: "place" as const,
  slot,
  x,
  y,
  z,
});
const select = (slot: number) => ({ type: "selectSlot" as const, slot });

const growable = (world: World, x: number, y: number, z = 9) =>
  world.entity(x, y, z)?.state.growable;
const growEvent = (world: World, x: number, y: number, z = 9) =>
  world.zone.events.find((event) => event.key === `grow:${x},${y},${z}`);

/** Runs the clock to the first morning of a day (the morning pass runs). */
function morningOf(world: World, day: number): void {
  world.step({ type: "setClock", day: day - 1, tickOfDay: DAY - 1 });
  world.tick(1);
  expect(world.state.clock.day).toBe(day);
}

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

const WET: Box = { block: "block.farmland_wet", from: [2, 1, 8] };
const SPRING = 1;
const SUMMER = 1 + SEASON;
const AUTUMN = 1 + 2 * SEASON;
const WINTER = 1 + 3 * SEASON;

describe("seasons (3.2, acceptance tests 106 and 107)", () => {
  test("106: an out of season crop rests, never dies, and goes on from the same stage", () => {
    const world = World.of([LAWN, WET], [], { day: SPRING });
    world.join("a", 1.5, 1.5, [...stacks("item.turnip_seeds"), ...stacks("item.sprinkler_copper")]);
    // A sprinkler beside it, so thirst plays no part.
    expect(world.act("a", place(1, 3, 1))).toBeUndefined();
    expect(world.act("a", place(0, 2, 1))).toBeUndefined();
    world.tick(TURNIP_STAGE);
    expect(growable(world, 2, 1)?.stage).toBe(2);

    // Half way through the next stage, summer begins: the timer stops and the rest is kept.
    world.tick(TURNIP_STAGE / 2 - 1);
    morningOf(world, SUMMER);
    expect(growEvent(world, 2, 1)).toBeUndefined();
    expect(growable(world, 2, 1)).toMatchObject({ stage: 2 });
    const left = growable(world, 2, 1)?.rest ?? 0;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(TURNIP_STAGE / 2);

    // A whole summer passes: no growth, and it is still there.
    world.tick(10 * TURNIP_STAGE);
    expect(growable(world, 2, 1)).toMatchObject({ stage: 2 });

    // Autumn: it goes on from where it stopped.
    morningOf(world, AUTUMN);
    expect(growable(world, 2, 1)?.rest).toBeUndefined();
    expect(growEvent(world, 2, 1)?.atTick).toBe(world.state.tick + left);
    world.tick(left);
    expect(growable(world, 2, 1)?.stage).toBe(3);
  });

  test("106: a seed planted out of season is planted, and rests from the start", () => {
    const world = World.of([LAWN, WET], [], { day: SUMMER });
    world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
    expect(world.act("a", place(0, 2, 1))).toBeUndefined();
    expect(growable(world, 2, 1)).toMatchObject({ stage: 1, rest: TURNIP_STAGE });
    expect(growEvent(world, 2, 1)).toBeUndefined();
  });

  test("107: catch-up gives no growth for resting days", () => {
    const world = World.of([LAWN, WET], [], { day: SUMMER });
    world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
    world.act("a", place(0, 2, 1));
    const summary = world.catchUp(5 * DAY);
    expect(growable(world, 2, 1)).toMatchObject({ stage: 1, rest: TURNIP_STAGE });
    expect(summary.grown).toEqual({});
  });
});

/** A 1-tile room on farmland: plank walls 2 high around (2, 2), and a ceiling 2 layers up. */
function shed(ceiling: string, farmland = "block.farmland_wet"): Box[] {
  return [
    LAWN,
    { block: farmland, from: [2, 2, 8] },
    { block: "block.heartwood_planks", from: [1, 1, 9], to: [3, 1, 10] },
    { block: "block.heartwood_planks", from: [1, 3, 9], to: [3, 3, 10] },
    { block: "block.heartwood_planks", from: [1, 2, 9], to: [1, 2, 10] },
    { block: "block.heartwood_planks", from: [3, 2, 9], to: [3, 2, 10] },
    { block: ceiling, from: [1, 1, 11], to: [3, 3, 11] },
  ];
}

describe("greenhouses (6.4, acceptance test 108)", () => {
  test("a room roofed with glass grows its crops in every season", () => {
    const world = World.of(shed("block.glass"), [], { day: WINTER });
    world.join("a", 5.5, 2.5, stacks("item.turnip_seeds"));
    expect(world.act("a", place(0, 2, 2))).toBeUndefined();
    expect(growable(world, 2, 2)?.rest).toBeUndefined();
    world.tick(WINTER_STAGE);
    expect(growable(world, 2, 2)?.stage).toBe(2);
    expect(world.state.counters["greenhouse:species.turnip"]).toBe(1);
  });

  test("a roof of planks is no greenhouse, and neither is a glass roof over a room with a gap", () => {
    const planks = World.of(shed("block.heartwood_planks"), [], { day: WINTER });
    planks.join("a", 5.5, 2.5, stacks("item.turnip_seeds"));
    planks.act("a", place(0, 2, 2));
    expect(growable(planks, 2, 2)?.rest).toBe(WINTER_STAGE);

    const boxes = shed("block.glass").filter((box) => !(box.from[0] === 3 && box.from[1] === 2));
    const open = World.of(boxes, [], { day: WINTER });
    open.join("a", 5.5, 2.5, stacks("item.turnip_seeds"));
    open.act("a", place(0, 2, 2));
    expect(growable(open, 2, 2)?.rest).toBe(WINTER_STAGE);
  });

  test("rain does not water a greenhouse", () => {
    const world = World.of(shed("block.glass", "block.farmland"), [], { day: SPRING });
    world.join("a", 5.5, 2.5, stacks("item.turnip_seeds"));
    world.act("a", place(0, 2, 2));
    world.step({ type: "setWeather", weather: "weather.rain" });
    expect(world.block(2, 2, 8)).toBe("block.farmland");
    world.tick(TURNIP_STAGE);
    expect(growable(world, 2, 2)).toMatchObject({ stage: 1, thirsty: true });
  });
});

describe("sprinklers (6.4, acceptance test 109)", () => {
  const FIELD: Box = { block: "block.farmland", from: [1, 0, 8], to: [5, 2, 8] };
  /** A roof high over the field, so a rainy morning does not water it instead. */
  const ROOF: Box = { block: "block.heartwood_planks", from: [0, 0, 13], to: [6, 4, 13] };

  test("a copper sprinkler waters its 4 sides at 6:00, an iron one the 8 around it", () => {
    const world = World.of(
      [LAWN, FIELD, ROOF],
      [
        { def: "te.sprinkler_copper", at: [2, 1, 9] },
        { def: "te.sprinkler_iron", at: [5, 1, 9] },
      ],
    );
    morningOf(world, 2);
    expect(world.block(1, 1, 8)).toBe("block.farmland_wet");
    expect(world.block(2, 0, 8)).toBe("block.farmland_wet");
    expect(world.block(3, 1, 8)).toBe("block.farmland_wet");
    // Copper misses the corners. Iron reaches them.
    expect(world.block(1, 0, 8)).toBe("block.farmland");
    expect(world.block(4, 0, 8)).toBe("block.farmland_wet");
    expect(world.block(4, 2, 8)).toBe("block.farmland_wet");
  });

  test("a crop beside a sprinkler is never thirsty, through a long catch-up too", () => {
    const world = World.of([LAWN, FIELD], [{ def: "te.sprinkler_copper", at: [3, 1, 9] }]);
    world.join("a", 1.5, 3.5, stacks("item.turnip_seeds"));
    world.act("a", place(0, 2, 1));
    world.catchUp(4 * TURNIP_STAGE);
    expect(growable(world, 2, 1)).toMatchObject({ stage: 4, thirsty: false });
    expect(growable(world, 2, 1)?.parched).toBeUndefined();
  });

  test("sleeping through the night is one morning: the farmland is watered once", () => {
    const world = World.of([LAWN, FIELD, ROOF], [{ def: "te.sprinkler_copper", at: [2, 1, 9] }]);
    world.step({ type: "setClock", tickOfDay: DAY - 10 });
    world.catchUp(10, { calendar: true });
    expect(world.block(1, 1, 8)).toBe("block.farmland");
    world.tick(1);
    expect(of(world, "morning")).toHaveLength(1);
    expect(world.block(1, 1, 8)).toBe("block.farmland_wet");
  });
});

describe("speed feed and rich loam (6.4, acceptance test 110)", () => {
  const TOMATO_STAGE = (6 * 120 * 20) / 4;

  test("speed feed shortens growth, the stage under way too, and is used up at harvest", () => {
    const world = World.of(
      [LAWN, { block: "block.farmland_wet", from: [2, 1, 8], to: [3, 1, 8] }],
      [{ def: "te.sprinkler_iron", at: [2, 2, 9] }],
      { day: SUMMER },
    );
    world.join("a", 1.5, 1.5, [...stacks("item.tomato_seeds", 2), ...stacks("item.speed_feed")]);
    world.act("a", place(0, 2, 1));
    world.act("a", place(0, 3, 1));
    world.act("a", select(1));
    expect(world.act("a", interact("enrich", 2, 1))).toBeUndefined();
    expect(world.has("a", "item.speed_feed")).toBe(0);
    expect(growable(world, 2, 1)?.fed).toBe(true);
    const start = world.state.tick;
    expect(growEvent(world, 2, 1)?.atTick).toBe(start + Math.ceil(TOMATO_STAGE / 1.25));
    expect(growEvent(world, 3, 1)?.atTick).toBe(start + TOMATO_STAGE);
    // A second feed on the same tile is refused.
    world.join("b", 1.5, 2.5, stacks("item.speed_feed"));
    expect(world.act("b", interact("enrich", 2, 1))).toBe("not_empty");

    world.catchUp(Math.ceil((3 * TOMATO_STAGE) / 1.25) + 5);
    expect(growable(world, 2, 1)?.stage).toBe(4);
    expect(growable(world, 3, 1)?.stage).toBe(3);

    // A tomato regrows: it stays a stage short of ripe, and the feed is gone.
    expect(world.act("a", interact("harvest", 2, 1))).toBeUndefined();
    expect(world.has("a", "item.tomato")).toBeGreaterThanOrEqual(2);
    expect(growable(world, 2, 1)).toMatchObject({ stage: 3, thirsty: false });
    expect(growable(world, 2, 1)?.fed).toBeUndefined();
    expect(growEvent(world, 2, 1)?.atTick).toBe(world.state.tick + 3 * 120 * 20);
  });

  test("rich loam swaps in its odds until the season changes", () => {
    const world = World.of([LAWN, WET], [], { day: SPRING });
    world.join("a", 1.5, 1.5, [...stacks("item.turnip_seeds"), ...stacks("item.rich_loam", 2)]);
    world.act("a", place(0, 2, 1));
    world.act("a", select(1));
    // Aimed at the farmland under the crop, it lands on the crop's tile.
    expect(world.act("a", interact("enrich", 2, 1, 8))).toBeUndefined();
    expect(growable(world, 2, 1)?.loam).toBe("season.spring");
    expect(world.act("a", interact("enrich", 2, 1))).toBe("not_empty");
    morningOf(world, SUMMER);
    expect(growable(world, 2, 1)?.loam).toBeUndefined();

    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const { quality } = balance.farming;
    expect(starOdds(draft, undefined, 0, UNTENDED)).toEqual(quality.base);
    expect(starOdds(draft, undefined, 0, { ...UNTENDED, loam: true })).toEqual(quality.loam);
  });

  test("nothing to enrich, or the wrong thing in hand, is refused", () => {
    const world = World.of([LAWN, WET]);
    world.join("a", 1.5, 1.5, [...stacks("item.speed_feed"), ...stacks("item.dirt")]);
    expect(world.act("a", interact("enrich", 2, 1))).toBe("wrong_target");
    world.act("a", select(1));
    expect(world.act("a", interact("enrich", 2, 1))).toBe("wrong_target");
  });
});

/** An RNG that always draws the same: 0.995 is the top of every table. */
const high: Rng = {
  next: () => 0.995,
  int: (_min, max) => max,
  chance: (p) => 0.995 < p,
  pick: (items) => items[0] as never,
  state: 0,
};

describe("stars and mutations (6.5, acceptance tests 111 and 112)", () => {
  function ripeTurnip(world: World): void {
    world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
    world.act("a", place(0, 2, 1));
    world.catchUp(3 * TURNIP_STAGE);
  }

  test("111: a whole harvest shares its stars, seeds have none, and a replay gives the same", () => {
    const world = World.of([LAWN, WET], [{ def: "te.sprinkler_copper", at: [3, 1, 9] }], {
      rng: high,
    });
    ripeTurnip(world);
    expect(world.act("a", interact("harvest", 2, 1))).toBeUndefined();
    const inventory = world.player("a").inventory.filter((stack) => stack !== null);
    const produce = inventory.filter((stack) => stack.item === "item.turnip");
    expect(produce.length).toBeGreaterThan(0);
    for (const stack of produce) expect(stack.inst).toEqual({ stars: 3 });
    for (const stack of inventory.filter((s) => s.item === "item.turnip_seeds")) {
      expect(stack.inst).toBeUndefined();
    }
    expect(world.state.counters["stars:3"]).toBe(1);

    const replay = (seed: number) => {
      const again = World.of([LAWN, WET], [{ def: "te.sprinkler_copper", at: [3, 1, 9] }], {
        seed,
      });
      ripeTurnip(again);
      again.act("a", interact("harvest", 2, 1));
      return again.player("a").inventory;
    };
    for (const seed of [3, 11, 42]) expect(replay(seed)).toEqual(replay(seed));
  });

  test("111: stars come out near the odds of 5.11 over many harvests", () => {
    const counts = [0, 0, 0, 0];
    const world = World.of([LAWN], [], { seed: 5 });
    const draft = new Draft(world.state, world.ctx, 0);
    const odds = starOdds(draft, undefined, 0, UNTENDED);
    for (let i = 0; i < 4000; i++) {
      const roll = draft.rng.next() * 100;
      let left = roll;
      let stars = 0;
      while (stars < 3 && left >= (odds[stars] ?? 0)) left -= odds[stars++] ?? 0;
      counts[stars] = (counts[stars] ?? 0) + 1;
    }
    expect(counts[0] ?? 0).toBeGreaterThan(2600);
    expect(counts[3] ?? 0).toBeLessThan(120);
  });

  test("5.11: Farming levels, a pumpkin's bonus and daily water move points out of 0 stars, 2 : 1 : 0.5", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    world.patch("a", { skills: { "skill.farming": { level: 11, xp: 0 } } });
    const draft = new Draft(world.state, world.ctx, 0);
    const [none, one, two, three] = starOdds(draft, world.player("a"), 10, {
      ...UNTENDED,
      everyDay: true,
    });
    // 10 levels of 0.5, 10 for the pumpkin and 5 for daily water: 20 points move.
    expect(none).toBeCloseTo(50);
    expect(one).toBeCloseTo(22 + 20 * (2 / 3.5));
    expect(two).toBeCloseTo(7 + 20 * (1 / 3.5));
    expect(three).toBeCloseTo(1 + 20 * (0.5 / 3.5));
  });

  test("112: each mutation's chance follows 5.4, with luck added", () => {
    const at = (world: World, extra: Partial<Parameters<typeof mutationChance>[2]> = {}) => {
      const draft = new Draft(world.state, world.ctx, world.state.tick);
      const zone = draft.zone(HOME);
      if (!zone) throw new Error("no zone");
      return (id: string) => {
        const def = defs.mutation(id);
        if (!def) throw new Error(id);
        return mutationChance(draft, def, {
          zone,
          cell: { x: 2, y: 1, z: 9 },
          stars: 0,
          fed: false,
          luck: 0,
          ...extra,
        });
      };
    };
    const clear = at(World.of([LAWN], [], { weather: "weather.clear", hour: 12 }));
    expect(clear("mutation.wet")).toBe(0);
    expect(clear("mutation.windstruck")).toBe(0);
    expect(clear("mutation.moonlit")).toBe(0);
    expect(clear("mutation.frozen")).toBe(0);
    expect(clear("mutation.scorched")).toBe(0);
    expect(clear("mutation.giant")).toBeCloseTo(0.02);
    expect(clear("mutation.golden")).toBeCloseTo(0.005);
    expect(clear("mutation.rainbow")).toBeCloseTo(0.001);

    expect(at(World.of([LAWN], [], { weather: "weather.rain" }))("mutation.wet")).toBeCloseTo(0.08);
    expect(
      at(World.of([LAWN], [], { weather: "weather.windy" }))("mutation.windstruck"),
    ).toBeCloseTo(0.08);
    expect(at(World.of([LAWN], [], { hour: 21 }))("mutation.moonlit")).toBeCloseTo(0.06);
    expect(at(World.of([LAWN], [], { hour: 25.5 }))("mutation.moonlit")).toBeCloseTo(0.06);
    expect(at(World.of([LAWN], [], { hour: 26 }))("mutation.moonlit")).toBe(0);
    expect(at(World.of([LAWN], [], { day: WINTER }))("mutation.frozen")).toBeCloseTo(0.06);
    const fire = World.of([LAWN], [{ def: "te.campfire", at: [4, 1, 9] }]);
    expect(at(fire)("mutation.scorched")).toBeCloseTo(0.06);
    expect(at(World.of([LAWN], [{ def: "te.campfire", at: [5, 1, 9] }]))("mutation.scorched")).toBe(
      0,
    );

    // Boosts: speed feed doubles Giant, a 3-star harvest doubles Golden.
    const plain = World.of([LAWN], [], { weather: "weather.clear" });
    expect(at(plain, { fed: true })("mutation.giant")).toBeCloseTo(0.04);
    expect(at(plain, { stars: 3 })("mutation.golden")).toBeCloseTo(0.01);
    // Luck adds its points to every chance above 0, and to nothing else.
    expect(at(plain, { luck: 5 })("mutation.rainbow")).toBeCloseTo(0.051);
    expect(at(plain, { luck: 5 })("mutation.wet")).toBe(0);
  });

  test("a mutation is told to its picker, counted, and multiplies a Giant harvest", () => {
    // Draw 0 for the mutation roll: the first mutation whose chance is above 0 wins.
    let calls = 0;
    const low: Rng = {
      next: () => (calls++ === 0 ? 0.995 : 0),
      int: (_min, max) => max,
      chance: () => false,
      pick: (items) => items[0] as never,
      state: 0,
    };
    const world = World.of([LAWN, WET], [{ def: "te.sprinkler_copper", at: [3, 1, 9] }], {
      rng: low,
      weather: "weather.clear",
      hour: 12,
    });
    world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
    world.act("a", place(0, 2, 1));
    world.catchUp(3 * TURNIP_STAGE);
    calls = 0;
    world.events = [];
    world.act("a", interact("harvest", 2, 1));
    expect(of(world, "mutation")).toEqual([
      { type: "mutation", profileId: "a", item: "item.turnip", mutation: "mutation.giant" },
    ]);
    expect(world.state.counters["mutation:mutation.giant"]).toBe(1);
    const turnips = world.player("a").inventory.filter((stack) => stack?.item === "item.turnip");
    // A turnip gives one: Giant doubles it.
    expect(turnips).toEqual([
      { item: "item.turnip", count: 2, inst: { stars: 3, mutation: "mutation.giant" } },
    ]);
  });
});

/** An apple leaf on a fruitwood trunk, open to the air. */
const ORCHARD: Box[] = [
  LAWN,
  { block: "block.fruitwood_log", from: [3, 1, 9], to: [3, 1, 10] },
  { block: "block.apple_leaves", from: [2, 1, 10] },
];

describe("fruit trees (6.6, acceptance test 113)", () => {
  test("a fruit tree fruits in its season every 2 to 4 days, 3 fruit a pick, with no tool", () => {
    const world = World.of(ORCHARD, [], { day: SPRING });
    world.step({ type: "refresh" });
    const ripeKey = "ripe:2,1,10";
    expect(world.zone.events.some((event) => event.key === ripeKey)).toBe(false);

    morningOf(world, AUTUMN);
    const timer = world.zone.events.find((event) => event.key === ripeKey);
    expect(timer?.atTick).toBeGreaterThanOrEqual(world.state.tick + 2 * DAY);
    expect(timer?.atTick).toBeLessThanOrEqual(world.state.tick + 4 * DAY);
    world.catchUp(4 * DAY);
    expect(world.block(2, 1, 10)).toBe("block.apple_leaves_fruit");

    world.join("a", 1.5, 2.5);
    expect(world.act("a", interact("harvest", 2, 1, 10))).toBeUndefined();
    expect(world.has("a", "item.apple")).toBe(balance.farming.fruitPerPick);
    expect(world.block(2, 1, 10)).toBe("block.apple_leaves");
    expect(world.zone.events.some((event) => event.key === ripeKey)).toBe(true);

    // Winter comes before it fruits again: the tree rests.
    morningOf(world, WINTER);
    expect(world.zone.events.some((event) => event.key === ripeKey)).toBe(false);
    world.catchUp(8 * DAY);
    expect(world.block(2, 1, 10)).toBe("block.apple_leaves");
  });

  test("a leaf shut in on every side never fruits", () => {
    const shut: Box[] = [
      ...ORCHARD,
      { block: "block.dirt", from: [1, 1, 10] },
      { block: "block.dirt", from: [2, 0, 10] },
      { block: "block.dirt", from: [2, 2, 10] },
      { block: "block.dirt", from: [2, 1, 11] },
    ];
    const world = World.of(shut, [], { day: AUTUMN });
    world.step({ type: "refresh" });
    world.catchUp(12 * DAY);
    expect(world.block(2, 1, 10)).toBe("block.apple_leaves");
  });

  test("a fruit sapling grows into a fruit tree, counted as one", () => {
    const world = World.of([LAWN], [], { day: SPRING });
    world.join("a", 0.5, 0.5, stacks("item.sapling_apple"));
    expect(world.act("a", place(0, 3, 2))).toBeUndefined();
    world.catchUp(balance.farming.fruitTreeDays * balance.farming.growthDaySec * 20 * 2);
    expect(world.block(3, 2, 9)).toBe("block.fruitwood_log");
    expect(world.state.counters["grown:fruit_tree"]).toBe(1);
  });
});

describe("mushroom logs (6.6, acceptance test 114)", () => {
  const EVERY = balance.farming.mushroomEveryDays * DAY;

  test("114: a spore makes a log a mushroom log, which grows only when covered, up to 4", () => {
    const world = World.of([
      LAWN,
      { block: "block.heartwood_log", from: [2, 1, 9] },
      { block: "block.heartwood_log", from: [4, 1, 9] },
      // A plank shelf two layers above the second log.
      { block: "block.heartwood_planks", from: [4, 1, 11] },
    ]);
    world.join("a", 3.5, 2.5, [...stacks("item.button_cap_spore", 2), ...stacks("item.dirt")]);
    expect(world.act("a", interact("convert", 2, 1))).toBeUndefined();
    expect(world.act("a", interact("convert", 4, 1))).toBeUndefined();
    expect(world.entity(2, 1, 9)?.def).toBe("te.mushroom_log_button_cap");
    expect(world.block(4, 1, 9)).toBeUndefined();
    expect(world.has("a", "item.button_cap_spore")).toBe(0);

    world.catchUp(EVERY * 10);
    const held = (x: number) =>
      world.entity(x, 1, 9)?.state.container?.slots.reduce((n, s) => n + (s?.count ?? 0), 0);
    expect(held(2)).toBe(0);
    expect(held(4)).toBe(balance.farming.mushroomMax);
  });

  test("a spore on anything but a heartwood log is refused", () => {
    const world = World.of([LAWN, { block: "block.dirt", from: [2, 1, 9] }]);
    world.join("a", 1.5, 1.5, stacks("item.button_cap_spore"));
    expect(world.act("a", interact("convert", 2, 1))).toBe("wrong_target");
    expect(world.act("a", interact("convert", 3, 1))).toBe("wrong_target");
  });
});

describe("rich farmland (v0.8, 5.6, call 34, acceptance 351)", () => {
  const RICH_WET: Box = { block: "block.rich_farmland_wet", from: [2, 1, 8] };
  const RICH_DRY: Box = { block: "block.rich_farmland", from: [2, 1, 8] };
  const DRY: Box = { block: "block.farmland", from: [2, 1, 8] };

  test("351: a crop on rich farmland grows its stages 15 percent faster", () => {
    const world = World.of([LAWN, RICH_WET], [], { day: SPRING });
    world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
    expect(world.act("a", place(0, 2, 1))).toBeUndefined();
    const at = growEvent(world, 2, 1)?.atTick ?? 0;
    expect(at - world.state.tick).toBe(Math.ceil(TURNIP_STAGE / balance.richSoil.growth));
  });

  test("351: rich farmland forgives one missed watering a day, plain farmland none", () => {
    const run = (ground: Box) => {
      const world = World.of([LAWN, ground], [], { day: SPRING, weather: "weather.clear" });
      world.join("a", 1.5, 1.5, stacks("item.turnip_seeds"));
      world.act("a", place(0, 2, 1));
      world.tick(TURNIP_STAGE * 3);
      return growable(world, 2, 1);
    };
    // Dry plain farmland: thirsty at the first step.
    expect(run(DRY)).toMatchObject({ stage: 1, thirsty: true });
    // Dry rich farmland: one stage grown that day, then thirsty.
    const rich = run(RICH_DRY);
    expect(rich).toMatchObject({ stage: 2, thirsty: true });
    expect(rich?.forgave).toBe(SPRING);
  });

  test("tilled rich soil is rich farmland, and it never settles back to dirt", () => {
    const tilled = defs.blockDef("block.rich_soil")?.becomes?.hoe;
    expect(tilled).toBe("block.rich_farmland");
    expect(defs.blockDef("block.rich_farmland")?.becomes?.idle).toBeUndefined();
  });
});
