import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks, tickOfDayAt } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import type { GameEvent, InteractVerb, ScheduledEvent } from "./state";

/**
 * Stage C of v0.2 (docs/23-milestone-v0.2-spec.md, 3.2, 6.1, 6.3 and 6.10):
 * acceptance tests 56 to 58, and the rules behind 61 to 65.
 */

const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const HOUR = balance.time.ticksPerHour;
const WOOZY = balance.time.woozy;
/** Days in a season, and the first day of each season of the first year. */
const SEASON = balance.time.daysPerSeason;
const [SUMMER, AUTUMN, WINTER] = [1, 2, 3].map((n) => 1 + n * SEASON) as [number, number, number];
const one = (item: string, count = 1): ItemStack => ({ item, count });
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
const move = (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => ({
  type: "move" as const,
  input: { dx, dy, leap: false, dtMs: 50 },
});

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

function addEvent(world: World, event: ScheduledEvent): void {
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [HOME]: { ...world.zone, events: [...world.zone.events, event] },
    },
  };
}

const stage = (world: World, x: number, y: number) => world.entity(x, y, 9)?.state.growable;
const woozy = (world: World, id: string) =>
  world.player(id).modifiers.some((held) => held.id === WOOZY);

describe("the clock (3.2 and 6.1, acceptance test 56)", () => {
  test("24,000 ticks make a day, and the morning clears the daily counts", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5);
    world.state = { ...world.state, daily: { "trade.fern": 2 } };
    expect(world.state.clock).toEqual({ day: 1, tickOfDay: 0 });
    expect(world.state.weather.today).toBe("weather.clear");
    world.tick(DAY - 1);
    expect(world.state.clock).toEqual({ day: 1, tickOfDay: DAY - 1 });
    expect(of(world, "morning")).toEqual([]);
    world.tick(1);
    expect(world.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    expect(world.state.daily).toEqual({});
    expect(world.state.tick).toBe(DAY);
    expect(of(world, "morning")).toEqual([
      { type: "morning", day: 2, season: "season.spring", weather: world.state.weather.today },
    ]);
  });

  test("the season changes after daysPerSeason days, and comes round again after four", () => {
    const seasons: string[] = [];
    for (const day of [1, 2, 3, 4].map((n) => n * SEASON)) {
      const world = World.of([LAWN], [], { day, hour: 25.99 });
      world.tick(Math.max(1, DAY - world.state.clock.tickOfDay));
      expect(world.state.clock.day).toBe(day + 1);
      seasons.push(of(world, "morning")[0]?.season ?? "");
    }
    expect(seasons).toEqual(["season.summer", "season.autumn", "season.winter", "season.spring"]);
  });

  test("the weather roll repeats for one seed, and knows more than one sky", () => {
    const run = (seed: number) => {
      const world = World.of([LAWN], [], { seed });
      const days: string[] = [];
      for (let day = 0; day < 40; day++) {
        world.step({ type: "setClock", tickOfDay: DAY - 1 });
        world.tick();
        days.push(`${world.state.weather.today}/${world.state.weather.current}`);
      }
      return days;
    };
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
    const skies = new Set(run(5).map((day) => day.split("/")[0]));
    expect([...skies].sort()).toEqual(["weather.clear", "weather.rain", "weather.windy"]);
    for (const day of run(5)) expect(Number(day.split("/")[1])).toBeLessThanOrEqual(3);
  });

  test("conditions read the season, the weather and the hour", () => {
    // A recipe that needs a night in the rain can only be made in one.
    const recipe = {
      ...defs.recipe("recipe.rope"),
      id: "recipe.test.night",
      station: "hand",
      inputs: [],
      timeSec: 0,
      requires: {
        all: [{ time: "night" }, { weather: "weather.rain" }, { season: "season.spring" }],
      },
    };
    const content = { ...World.of([LAWN]).ctx.content, recipes: [recipe] } as never;
    const craft = { type: "craft" as const, recipeId: "recipe.test.night", count: 1 };
    const day = World.of([LAWN], [], { content, weather: "weather.rain" }).join("a", 1.5, 1.5);
    expect(day.act("a", craft)).toBe("locked");
    const dry = World.of([LAWN], [], { content, hour: 21 }).join("a", 1.5, 1.5);
    expect(dry.act("a", craft)).toBe("locked");
    const summer = World.of([LAWN], [], {
      content,
      hour: 21,
      weather: "weather.rain",
      day: SUMMER,
    });
    expect(summer.join("a", 1.5, 1.5).act("a", craft)).toBe("locked");
    const right = World.of([LAWN], [], { content, hour: 21, weather: "weather.rain" });
    expect(right.join("a", 1.5, 1.5).act("a", craft)).toBeUndefined();
  });

  test("trees grow a quarter faster in spring, crops a quarter slower in winter (5.8)", () => {
    const farm = [LAWN, { block: "block.farmland_wet", from: [2, 1, 8] }] as const;
    const growAt = (day: number, seeds = "item.turnip_seeds") => {
      const items = [...stacks("item.sapling"), ...stacks(seeds)];
      const world = World.of(farm, [], { day }).join("a", 1.5, 1.5, items);
      world.act("a", place(0, 4, 3));
      world.act("a", place(1, 2, 1));
      return world.zone.events.filter((event) => event.kind === "grow").map((e) => e.atTick);
    };
    expect(growAt(1)).toEqual([2400, 3840]);
    // A turnip rests in summer and winter (v0.3, 3.2): only the tree's timer runs.
    expect(growAt(SUMMER)).toEqual([4800]);
    // The sugar beet likes winter: a stage of 180 seconds takes a quarter longer.
    expect(growAt(AUTUMN, "item.sugar_beet_seeds")).toEqual([3600, 4800]);
    expect(growAt(WINTER, "item.sugar_beet_seeds")).toEqual([4800, 4800]);
  });
});

describe("rain (6.1, acceptance test 57)", () => {
  const farm = [
    LAWN,
    { block: "block.farmland", from: [2, 1, 8] },
    { block: "block.farmland", from: [4, 1, 8] },
    // A roof over the second plot.
    { block: "block.heartwood_planks", from: [4, 1, 11] },
  ] as const;

  test("rain wets open farmland at once, and a crop under it is never thirsty", () => {
    const world = World.of(farm).join("a", 3.5, 2.5, stacks("item.turnip_seeds", 2));
    world.act("a", place(0, 2, 1));
    world.act("a", place(0, 4, 1));
    world.step({ type: "setWeather", weather: "weather.rain" });
    expect(world.block(2, 1, 8)).toBe("block.farmland_wet");
    expect(world.block(4, 1, 8)).toBe("block.farmland");

    world.tick(3 * 120 * 20);
    // Three stages with nobody watering, and the ground is still wet.
    expect(stage(world, 2, 1)).toEqual({ stage: 4, thirsty: false });
    expect(world.block(2, 1, 8)).toBe("block.farmland_wet");
    // Under the roof it waits for water like on any dry day.
    expect(stage(world, 4, 1)).toMatchObject({ stage: 1, thirsty: true });
  });

  test("a crop that was waiting drinks when the rain starts, and farmland tilled in the rain gets wet", () => {
    const world = World.of([...farm, { block: "block.dirt", from: [3, 3, 8] }]);
    world.join("a", 3.5, 2.5, [...stacks("item.turnip_seeds"), ...stacks("item.wood_hoe")]);
    world.act("a", place(0, 2, 1));
    world.tick(120 * 20);
    expect(stage(world, 2, 1)).toMatchObject({ stage: 1, thirsty: true });
    world.step({ type: "setWeather", weather: "weather.rain" });
    expect(stage(world, 2, 1)).toMatchObject({ stage: 2, thirsty: false });

    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("till", 3, 3, 8))).toBeUndefined();
    world.tick(balance.machines.rainEverySec * 20);
    expect(world.block(3, 3, 8)).toBe("block.farmland_wet");

    // When the sky clears the ground dries with the next growth, as always.
    world.step({ type: "setWeather", weather: "weather.clear" });
    world.tick(120 * 20);
    expect(stage(world, 2, 1)?.stage).toBe(3);
    expect(world.block(2, 1, 8)).toBe("block.farmland");
  });
});

describe("catch-up (6.3, acceptance test 58)", () => {
  const HALF_HOUR = 30 * 60 * 20;
  const twig: ItemStack = { item: "item.twig", count: 1 };

  function island(weather?: string) {
    const world = World.of(
      [
        LAWN,
        { block: "block.farmland_wet", from: [2, 1, 8] },
        { block: "block.farmland", from: [0, 3, 8] },
        { block: "block.heartwood_leaves", from: [6, 4, 9] },
      ],
      [
        { def: "te.kiln", at: [4, 1, 9] },
        { def: "te.stone_spring", at: [4, 3, 9] },
        { def: "te.rain_barrel", at: [6, 0, 9] },
      ],
      {
        ...(weather ? { weather } : {}),
        drops: [{ id: 1, stack: twig, x: 0.5, y: 0.5, h: 18, despawnAtTick: 900 }],
      },
    );
    world.join("a", 3.5, 2.5, [
      ...stacks("item.turnip_seeds"),
      one("item.clay", 3),
      one("item.twig", 2),
    ]);
    world.act("a", place(0, 2, 1));
    world.act("a", { type: "selectSlot", slot: 1 });
    world.act("a", interact("deposit", 4, 1));
    world.act("a", { type: "selectSlot", slot: 2 });
    world.act("a", interact("deposit", 4, 1));
    // The spring already holds most of a stack, so half an hour fills it.
    const spring = world.entity(4, 3, 9);
    if (!spring) throw new Error("no spring");
    setEntity(world, {
      ...spring,
      state: { ...spring.state, container: { slots: [one("item.cobblestone", 90)] } },
    });
    world.step({ type: "refresh" });
    addEvent(world, { atTick: 700, key: "leaf:6,4,9", kind: "leafDecay", x: 6, y: 4, z: 9 });
    addEvent(world, { atTick: 800, key: "idle:0,3,8", kind: "idle", x: 0, y: 3, z: 8 });
    return world;
  }

  test("30 minutes: growth and machines run, every other timer waits", () => {
    const world = island();
    world.step({ type: "leave", profileId: "a" });
    const clock = world.state.clock;
    world.events = [];

    const summary = world.catchUp(HALF_HOUR);
    expect(world.state.tick).toBe(HALF_HOUR);
    // The calendar is the same: banked time never moves it.
    expect(world.state.clock).toEqual(clock);
    expect(of(world, "morning")).toEqual([]);

    // The crop grew on its wet ground, dried it, and has waited thirsty since.
    expect(stage(world, 2, 1)).toMatchObject({ stage: 2, thirsty: true });
    expect(world.block(2, 1, 8)).toBe("block.farmland");
    // The kiln baked until its fuel was gone: two twigs, two bricks, one clay left.
    const kiln = world.entity(4, 1, 9)?.state.processor;
    expect(kiln?.out).toEqual([one("item.brick", 2)]);
    expect(kiln?.in.filter(Boolean)).toEqual([one("item.clay", 1)]);
    expect(kiln?.recipe).toBeNull();
    // The spring filled its one slot and rests.
    expect(world.entity(4, 3, 9)?.state.container?.slots).toEqual([one("item.cobblestone", 99)]);
    expect(world.entity(4, 3, 9)?.state.generator).toEqual({ nextAtTick: null });
    expect(summary).toEqual({
      grown: { "species.turnip": 1 },
      trees: 0,
      made: { "item.brick": 2 },
      caught: { "item.cobblestone": 9 },
      rainMb: 0,
    });

    // Leaf decay, drying farmland and the drop start again where they were.
    expect(world.block(6, 4, 9)).toBe("block.heartwood_leaves");
    const at = (key: string) => world.zone.events.find((event) => event.key === key)?.atTick;
    expect(at("leaf:6,4,9")).toBe(700 + HALF_HOUR);
    expect(at("idle:0,3,8")).toBe(800 + HALF_HOUR);
    expect(world.block(0, 3, 8)).toBe("block.farmland");
    expect(world.zone.drops).toEqual([
      { id: 1, stack: twig, x: 0.5, y: 0.5, h: 18, despawnAtTick: 900 + HALF_HOUR },
    ]);
    expect(world.zone.events.every((event) => event.atTick > HALF_HOUR)).toBe(true);
  });

  test("the same half hour ticked one by one ends in the same crop, kiln and spring", () => {
    const slow = island();
    slow.tick(HALF_HOUR);
    const fast = island();
    fast.catchUp(HALF_HOUR);
    for (const [x, y] of [
      [2, 1],
      [4, 1],
      [4, 3],
    ] as const) {
      expect(fast.entity(x, y, 9)?.state).toEqual(slow.entity(x, y, 9)?.state);
    }
  });

  test("when it rains through a catch-up the crop is never thirsty and the barrel fills", () => {
    const world = island("weather.rain");
    const summary = world.catchUp(HALF_HOUR);
    expect(stage(world, 2, 1)).toEqual({ stage: 4, thirsty: false });
    expect(world.block(2, 1, 8)).toBe("block.farmland_wet");
    expect(world.block(0, 3, 8)).toBe("block.farmland_wet");
    const barrel = world.entity(6, 0, 9)?.state.tank;
    expect(barrel?.fluid).toBe("fluid.water");
    expect(summary.grown).toEqual({ "species.turnip": 3 });
    expect(summary.rainMb).toBe(barrel?.mb);
    expect(summary.rainMb).toBeGreaterThan(0);
  });

  test("with the calendar it moves the clock, and what a character holds waits too", () => {
    const world = World.of([LAWN], [], { hour: 21 }).join("a", 1.5, 1.5);
    world.patch("a", { modifiers: [{ id: WOOZY, untilTick: 50 }] });
    world.catchUp(HOUR, { calendar: true });
    expect(world.state.clock).toEqual({ day: 1, tickOfDay: tickOfDayAt(22) });
    expect(world.player("a").modifiers).toEqual([{ id: WOOZY, untilTick: 50 + HOUR }]);
    expect(world.catchUp(0)).toEqual({ grown: {}, trees: 0, made: {}, caught: {}, rainMb: 0 });
  });
});

describe("beds and sleeping (6.10)", () => {
  const BEDS = [
    { def: "te.bed", at: [2, 1, 9] },
    { def: "te.bed", at: [4, 1, 9] },
  ] as const;
  const night = (hour = 21) => World.of([LAWN], BEDS, { hour });

  test("lying down makes the bed yours, moving gets up, and nobody shares a bed", () => {
    const world = night(12).join("a", 1.5, 1.5).join("b", 2.5, 2.5);
    expect(world.act("a", interact("sleep", 3, 3))).toBe("wrong_target");
    expect(world.act("a", interact("sleep", 2, 1))).toBeUndefined();
    expect(world.player("a").lying).toMatchObject({ x: 2, y: 1, z: 9 });
    expect(world.player("a").bed).toEqual({ x: 2, y: 1, z: 9 });
    expect(world.act("b", interact("sleep", 2, 1))).toBe("bed_taken");
    expect(world.player("b").bed).toBeNull();

    // Standing still keeps lying, a step gets up, and the bed is still theirs.
    world.act("a", move(0, 0));
    expect(world.player("a").lying).not.toBeNull();
    world.act("a", move(-1, 0));
    expect(world.player("a").lying).toBeNull();
    expect(world.player("a").bed).toEqual({ x: 2, y: 1, z: 9 });
    expect(world.act("b", interact("sleep", 2, 1))).toBeUndefined();
    expect(world.act("b", interact("wake", 2, 1))).toBeUndefined();
    expect(world.player("b").lying).toBeNull();
    // Noon: lying down changed no clock.
    world.tick(200);
    expect(world.state.clock).toEqual({ day: 1, tickOfDay: tickOfDayAt(12) + 200 });
    expect(of(world, "sleepVote")).toEqual([]);
  });

  test("three seconds in a bed at any hour is a rest: woozy goes, and the bed counts as slept in", () => {
    const world = night(12).join("a", 1.5, 1.5);
    world.patch("a", { modifiers: [{ id: WOOZY, untilTick: 99_999 }] });
    world.act("a", interact("sleep", 2, 1));
    world.tick(balance.sleep.restSec * 20 - 1);
    expect(woozy(world, "a")).toBe(true);
    expect(world.player("a").hasSlept).toBe(false);
    world.tick(1);
    expect(woozy(world, "a")).toBe(false);
    expect(world.player("a").hasSlept).toBe(true);
    expect(of(world, "modifiers")).toEqual([
      { type: "modifiers", profileId: "a", added: [], removed: [WOOZY] },
    ]);
  });

  test("alone at 21:00: three seconds in bed and it is 6:00 the next day", () => {
    const world = night().join("a", 1.5, 1.5);
    world.act("a", interact("sleep", 2, 1));
    world.tick(balance.sleep.settleSec * 20 - 1);
    expect(world.state.clock.day).toBe(1);
    world.tick(1);
    expect(world.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    // The night passed for the event queue as well: 5 game hours less the three seconds.
    expect(world.state.tick).toBe(5 * HOUR);
    expect(world.player("a")).toMatchObject({ lying: null, hasSlept: true });
    expect(woozy(world, "a")).toBe(false);
    expect(world.state.counters["slept"]).toBe(1);
    expect(of(world, "nightSkipped")).toHaveLength(1);
    expect(of(world, "morning")).toHaveLength(1);
    expect(of(world, "sleepVote")).toEqual([]);
  });

  test("a vote: one in bed asks the rest, Stay up ends it, and lying down again asks again", () => {
    const world = night().join("a", 1.5, 1.5).join("b", 3.5, 2.5).join("c", 5.5, 2.5);
    world.act("a", interact("sleep", 2, 1));
    world.tick();
    expect(of(world, "sleepVote")).toEqual([
      { type: "sleepVote", secondsLeft: balance.sleep.voteSec, sleepers: ["a"] },
    ]);
    // Someone in bed cannot object, someone awake can.
    expect(world.act("a", { type: "sleepVote" })).toBe("not_allowed");
    expect(world.act("b", { type: "sleepVote" })).toBeUndefined();
    expect(of(world, "sleepVote").at(-1)).toEqual({
      type: "sleepVote",
      secondsLeft: 0,
      sleepers: [],
    });
    world.tick(balance.sleep.voteSec * 20 + 5);
    expect(world.state.clock.day).toBe(1);
    expect(of(world, "sleepVote")).toHaveLength(2);
    expect(world.act("b", { type: "sleepVote" })).toBe("not_allowed");

    // A second sleeper asks again, and a third player lying down settles it.
    world.act("b", interact("sleep", 4, 1));
    world.tick();
    expect(of(world, "sleepVote").at(-1)).toMatchObject({ secondsLeft: 60, sleepers: ["a", "b"] });
    world.step({ type: "leave", profileId: "c" });
    world.tick(balance.sleep.settleSec * 20);
    expect(world.state.clock.day).toBe(2);
  });

  test("with no answer in 60 s the night is skipped, and nobody is woozy", () => {
    const world = night().join("a", 1.5, 1.5).join("b", 3.5, 2.5);
    world.patch("b", { hasSlept: true });
    world.act("a", interact("sleep", 2, 1));
    world.tick(balance.sleep.voteSec * 20);
    expect(world.state.clock.day).toBe(1);
    world.tick(1);
    expect(world.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    expect(woozy(world, "a")).toBe(false);
    expect(woozy(world, "b")).toBe(false);
    expect(world.player("b").lying).toBeNull();
    expect(world.state.sleep).toEqual({ vote: null, stayUp: false });
  });

  test("the vote ends when the sleeper gets up, and there is none before 20:00", () => {
    const world = night(19.9).join("a", 1.5, 1.5).join("b", 3.5, 2.5);
    world.act("a", interact("sleep", 2, 1));
    world.tick(100);
    expect(of(world, "sleepVote")).toEqual([]);
    world.tick(40);
    expect(of(world, "sleepVote")).toHaveLength(1);
    world.act("a", move(-1, 0));
    world.tick();
    expect(of(world, "sleepVote").at(-1)).toMatchObject({ secondsLeft: 0 });
    expect(world.state.sleep.vote).toBeNull();
  });

  test("a bed that is broken wakes whoever lay in it", () => {
    const world = night(12).join("a", 1.5, 1.5);
    world.act("a", interact("sleep", 2, 1));
    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.delete("2,1,9");
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    };
    world.tick();
    expect(world.player("a").lying).toBeNull();
  });
});

describe("woozy (D-053, the rule behind acceptance test 63)", () => {
  test("awake at 2:00: woozy until 8:00 for whoever has slept in a bed before, and slower", () => {
    const world = World.of([LAWN], [{ def: "te.bed", at: [2, 1, 9] }], { hour: 25.99 });
    world.join("old", 1.5, 3.5).join("new", 3.5, 3.5).join("abed", 1.5, 1.5);
    world.patch("old", { hasSlept: true });
    world.patch("abed", { hasSlept: true });
    world.act("abed", interact("sleep", 2, 1));
    world.tick(DAY - world.state.clock.tickOfDay);
    expect(world.state.clock).toEqual({ day: 2, tickOfDay: 0 });
    expect(woozy(world, "old")).toBe(true);
    expect(woozy(world, "new")).toBe(false);
    expect(woozy(world, "abed")).toBe(false);

    // A fifth slower on its feet.
    const before = { old: world.player("old").body.x, fresh: world.player("new").body.x };
    world.walk("old", 1, 0, 5).walk("new", 1, 0, 5);
    const walked = {
      old: world.player("old").body.x - before.old,
      fresh: world.player("new").body.x - before.fresh,
    };
    expect(walked.old / walked.fresh).toBeCloseTo(0.8, 5);

    world.tick(balance.time.woozyHours * HOUR - 1);
    expect(woozy(world, "old")).toBe(true);
    world.tick(1);
    expect(woozy(world, "old")).toBe(false);
    expect(world.state.clock.tickOfDay).toBe(tickOfDayAt(8));
  });
});

describe("falling (6.10, the rule behind acceptance test 64)", () => {
  const fall = (world: World) => {
    world.act("a", { type: "move", input: { dx: -1, dy: 0, leap: true, dtMs: 100 } });
    for (let i = 0; i < 40 && world.player("a").body.fallMs === 0; i++) {
      world.act("a", { type: "move", input: { dx: -1, dy: 0, leap: true, dtMs: 100 } });
    }
    expect(world.player("a").body.fallMs).toBeGreaterThan(0);
    for (let i = 0; i < 100 && world.player("a").body.fallMs > 0; i++) world.act("a", move(0, 0));
    return world.player("a").body;
  };

  test("a fall ends beside the bed, or at the zone's spawn when the bed is gone", () => {
    const world = World.of([LAWN], [{ def: "te.bed", at: [5, 3, 9] }]).join("a", 4.5, 3.5);
    world.act("a", interact("sleep", 5, 3));
    world.walk("a", -1, 0, 30);
    expect(fall(world)).toMatchObject({ x: 5.5, y: 4.5, h: 18 });

    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.delete("5,3,9");
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    };
    world.walk("a", -1, 0, 60);
    expect(fall(world)).toMatchObject({ x: 0.5, y: 0.5, h: 18 });
  });
});

describe("the lost and found (D-058, the rule behind acceptance test 65)", () => {
  const drop = (id: number, stack: ItemStack, despawnAtTick: number) => ({
    id,
    stack,
    x: 5.5,
    y: 3.5,
    h: 18,
    despawnAtTick,
  });
  const BUD = [{ def: "te.azalea", at: [2, 1, 9] }] as const;

  test("a drop nobody took goes into the basket, and the basket only gives", () => {
    const world = World.of([LAWN], BUD, { drops: [drop(1, one("item.twig", 3), 40)] });
    world.join("a", 1.5, 1.5, [one("item.pebble")]);
    world.tick(39);
    expect(world.onGround("item.twig")).toBe(3);
    world.tick(1);
    expect(world.zone.drops).toEqual([]);
    expect(world.entity(2, 1, 9)?.state.container?.slots[0]).toEqual(one("item.twig", 3));
    expect(of(world, "lostAndFound")).toEqual([
      { type: "lostAndFound", zoneId: HOME, item: "item.twig", count: 3 },
    ]);

    expect(world.act("a", interact("open", 2, 1))).toBeUndefined();
    const into = { c: "container", slot: -1 } as const;
    const out = { c: "container", slot: 0 } as const;
    expect(
      world.act("a", { type: "moveItem", from: { c: "inv", slot: 0 }, to: into, count: 1 }),
    ).toBe("not_allowed");
    expect(
      world.act("a", { type: "moveItem", from: out, to: { c: "inv", slot: -1 }, count: 3 }),
    ).toBeUndefined();
    expect(world.has("a", "item.twig")).toBe(3);
  });

  test("with the basket full the drop fades", () => {
    const world = World.of([LAWN], BUD, {
      drops: [drop(1, one("item.twig", 3), 40), drop(2, one("item.pebble", 99), 40)],
    });
    const bud = world.entity(2, 1, 9);
    if (!bud) throw new Error("no bud");
    // 26 full stacks of other things, and one slot with room for two more twigs.
    const slots = [one("item.twig", 97), ...Array.from({ length: 26 }, () => one("item.dirt", 99))];
    setEntity(world, { ...bud, state: { container: { slots } } });
    world.tick(40);
    expect(world.zone.drops).toEqual([]);
    expect(world.entity(2, 1, 9)?.state.container?.slots[0]).toEqual(one("item.twig", 99));
    expect(of(world, "lostAndFound")).toEqual([
      { type: "lostAndFound", zoneId: HOME, item: "item.twig", count: 2 },
    ]);
  });

  test("an island with no basket lets it fade, as before", () => {
    const world = World.of([LAWN], [], { drops: [drop(1, one("item.twig"), 10)] });
    world.tick(10);
    expect(world.zone.drops).toEqual([]);
    expect(of(world, "lostAndFound")).toEqual([]);
  });
});
