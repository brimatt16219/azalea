import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { createRng } from "../rng";
import { BIG_LAWN, HOME, World } from "../testing/game";
import { Draft } from "./draft";
import { fishHere } from "./fishing";
import { sailArea, voyageDays } from "./sailing";
import { conditionHolds } from "./skills";
import type { GameEvent, Wind } from "./state";

/**
 * Sailing the home island (docs/26-milestone-v0.5-spec.md, 5.11 and 6.6,
 * D-190): acceptance 245 and 246.
 */

const Z = 9;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const TRADE = "region.trade_winds";
const SHALLOWS = "region.shallows";
const STORMS = "region.storm_belt";
const HELM = { x: 6, y: 2, z: Z };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Home with a mast bearing, `sails` sails in a wall east of it, and the Helm. */
function island(sails: number, wind: Wind = "breeze"): World {
  const pieces = [
    { def: "te.mast_bearing", at: [1, 1, Z] as const },
    ...Array.from({ length: sails }, (_, i) => ({
      def: "te.sail",
      // A wall of sails 8 wide, joined to the mast and to each other.
      at: [2 + (i % 8), 1, Z + Math.floor(i / 8)] as const,
    })),
    { def: "te.helm", at: [HELM.x, HELM.y, HELM.z] as const },
  ];
  const world = World.of([BIG_LAWN], pieces, { hour: 8 });
  world.state = {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    weather: { ...world.state.weather, wind },
  };
  return world.join("a", 6.5, 3.5);
}

const heading = (world: World, region: string) =>
  world.act("a", { type: "heading", ...HELM, region });

/** Runs the clock to 6:00 of the given day, by ticks of play. */
function playTo(world: World, day: number): void {
  world.state = { ...world.state, clock: { day: day - 1, tickOfDay: DAY - 1 } };
  world.tick(1);
}

describe("245: a heading starts a voyage of home that arrives at 6:00", () => {
  test("its time follows the sails and the wind", () => {
    const days = (sails: number, wind: Wind) => {
      const world = island(sails, wind);
      return voyageDays(new Draft(world.state, world.ctx, 0), TRADE);
    };
    expect(sailArea(new Draft(island(8).state, island(8).ctx, 0))).toBe(8);
    // 0.35 across the chart at 0.6 x (8 / 32) ^ 0.5 = 0.3 a day on a breeze.
    expect(days(8, "breeze")).toBeCloseTo(Math.hypot(0.32, 0.14) / 0.3);
    expect(days(8, "calm")).toBeGreaterThan(days(8, "breeze"));
    expect(days(32, "breeze")).toBeLessThan(days(8, "breeze"));
    // Held to 1 to 3 game days.
    expect(days(32, "gale")).toBe(1);
    expect(days(1, "calm")).toBe(3);
  });

  test("it arrives at the first 6:00 after its time, and banked time does not move it", () => {
    const world = island(8);
    const day = world.state.clock.day;
    expect(heading(world, TRADE)).toBeUndefined();
    // 1.16 days from 8:00 on day d is past 6:00 on d + 1, so it arrives on d + 2.
    expect(world.state.sky.voyage).toEqual({ to: TRADE, arriveDay: day + 2 });
    expect(of(world, "heading")).toEqual([{ type: "heading", region: TRADE, arriveDay: day + 2 }]);
    // A whole day of banked time while the world is empty: home stays where it was.
    world.catchUp(DAY * 2);
    expect(world.state.clock.day).toBe(day);
    expect(world.state.sky.region).toBe("region.home_skies");
    playTo(world, day + 1);
    expect(world.state.sky.region).toBe("region.home_skies");
    playTo(world, day + 2);
    expect(world.state.sky.region).toBe(TRADE);
    expect(world.state.sky.voyage).toBeUndefined();
    expect(world.state.counters[`sailed:${TRADE}`]).toBe(1);
    expect(of(world, "sailed")).toEqual([{ type: "sailed", region: TRADE }]);
  });

  test("the Helm refuses a heading it cannot sail", () => {
    const bare = island(0);
    expect(heading(bare, TRADE)).toBe("no_sails");
    const world = island(8);
    expect(heading(world, "region.home_skies")).toBe("not_allowed");
    expect(world.act("a", { type: "heading", x: 1, y: 1, z: Z, region: TRADE })).toBe(
      "wrong_target",
    );
    // From the Trade Winds the Shallows are next door; the Storm Belt is too, for an island.
    world.state = { ...world.state, sky: { ...world.state.sky, region: TRADE } };
    expect(heading(world, SHALLOWS)).toBeUndefined();
    expect(heading(world, STORMS)).toBeUndefined();
    expect(world.state.sky.voyage?.to).toBe(STORMS);
  });

  test("Marlow's song makes one voyage quicker", () => {
    const world = island(8);
    const plain = voyageDays(new Draft(world.state, world.ctx, 0), TRADE);
    world.state = { ...world.state, sky: { ...world.state.sky, song: true } };
    const sung = voyageDays(new Draft(world.state, world.ctx, 0), TRADE);
    expect(sung).toBeCloseTo(plain / balance.sky.songMul);
    expect(heading(world, TRADE)).toBeUndefined();
    expect(world.state.sky.song).toBeUndefined();
  });
});

describe("246: a new region brings its weather, drift, fish and caravan", () => {
  test("drifting islands of the old region go, and the region's tables apply", () => {
    const world = island(8);
    const day = world.state.clock.day;
    world.state = {
      ...world.state,
      drifting: [
        { id: "d1", kind: "drift.grove", seed: 1, region: "region.home_skies", leavesDay: day + 9 },
        { id: "d2", kind: "drift.grove", seed: 2, region: SHALLOWS, leavesDay: day + 9 },
      ],
    };
    const draft = () => new Draft(world.state, world.ctx, 0);
    const fish = () => fishHere(draft(), "cloud").map((one) => one.id);
    expect(fish()).not.toContain("fish.breezefin");
    expect(conditionHolds(draft(), { region: TRADE })).toBe(false);
    heading(world, TRADE);
    playTo(world, day + 2);
    expect(world.state.drifting.map((drift) => drift.id)).toEqual(["d2"]);
    expect(of(world, "driftLeft").map((event) => event.id)).toContain("d1");
    expect(fish()).toContain("fish.breezefin");
    expect(fish()).not.toContain("fish.thunder_eel");
    expect(conditionHolds(draft(), { region: TRADE })).toBe(true);
  });

  test("the weather is rolled from the season's table leaned by the region", () => {
    // Over many mornings, the Storm Belt is windy far more often than Home Skies.
    const windy = (region: string) => {
      const world = island(8);
      world.state = { ...world.state, sky: { ...world.state.sky, region } };
      let count = 0;
      for (let i = 0; i < 120; i++) {
        playTo(world, world.state.clock.day + 1);
        if (world.state.weather.today === "weather.windy") count += 1;
      }
      return count;
    };
    expect(windy(STORMS)).toBeGreaterThan(windy("region.home_skies"));
  });
});

describe("247: an island's crops and flowers grow a quarter faster in their own region", () => {
  /** Ticks until the first growth step of what was planted from `seeds` at home in `region`. */
  const firstStep = (seeds: string, region: string, ground = "block.farmland_wet") => {
    const world = World.of([BIG_LAWN, { block: ground, from: [2, 1, 8] }], [], {
      day: 1 + balance.time.daysPerSeason,
      hour: 8,
    });
    world.state = { ...world.state, sky: { ...world.state.sky, region } };
    world.join("a", 2.5, 2.5, [{ item: seeds, count: 1 }]);
    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 1, z: 9 })).toBeUndefined();
    const event = world.zone.events.find((one) => one.key === "grow:2,1,9");
    if (!event) throw new Error("no growth");
    return event.atTick - world.state.tick;
  };

  test("a crop and a flower in their region, and not elsewhere", () => {
    const home = firstStep("item.cactus_pear_seeds", "region.home_skies");
    const own = firstStep("item.cactus_pear_seeds", TRADE);
    expect(home / own).toBeCloseTo(1 + balance.sky.regionGrowth, 2);
    // Another island's crop, and a crop of no island, grow at the plain pace there.
    expect(firstStep("item.cactus_pear_seeds", SHALLOWS)).toBe(home);
    expect(firstStep("item.wheat_seeds", TRADE)).toBe(
      firstStep("item.wheat_seeds", "region.home_skies"),
    );
    const flower = (region: string) => firstStep("item.sun_daisy_seeds", region, "block.grass");
    expect(flower("region.home_skies") / flower(TRADE)).toBeCloseTo(1.25, 2);
  });
});

describe("the Storm Belt's dust (5.11, D-194)", () => {
  test("dust through an iron mesh gives skysilver only while home lies in the Storm Belt", () => {
    const recipe = content.recipes.find((one) => one.id === "recipe.sieve_dust_iron");
    if (!recipe?.loot) throw new Error("no iron mesh dust");
    const world = World.of([BIG_LAWN]);
    const always = { content, balance, rng: { ...createRng(1), chance: () => true } };
    const sieved = () => {
      const zone = new Draft(world.state, always, 0).zone(HOME);
      return (zone?.roll(recipe.loot ?? { rolls: [] }, recipe.id) ?? []).map((one) => one.item);
    };
    expect(sieved()).not.toContain("item.skysilver_piece");
    world.state = { ...world.state, sky: { ...world.state.sky, region: "region.storm_belt" } };
    expect(sieved()).toContain("item.skysilver_piece");
  });
});
