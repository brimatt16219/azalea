import { balance, content, type RecipeDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, festivalDay, house, World } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import { Draft } from "./draft";
import { caravanMorning, rateIsland } from "./festivals";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD, goalOf } from "./villagers";

/**
 * Festivals, the island rating and the caravan (docs/25-milestone-v0.4-spec.md,
 * 5.4, 5.14, 6.12 and 6.14, D-140), acceptance 186 to 188 and 190. The test
 * house: inside x 7 to 10, y 1 to 3 on layer 9, under a roof.
 */

const Z = 9;
const { ticksPerHour, hoursPerDay, dayStartHour, daysPerSeason } = balance.time;
const DAY = hoursPerDay * ticksPerHour;
const SPROUT_DAY = festivalDay("festival.sprout_day");
const HARVEST_FAIR = festivalDay("festival.harvest_fair");
const DOCK = { x: 2, y: 6, z: Z } as const;

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

const villager = (x: number, y: number): Villager => ({
  arrivedOnDay: 1,
  home: { x, y, z: Z },
  pos: { x: x + 0.5, y: y + 0.5, h: 18 },
  goal: "home",
  facing: "down",
  path: null,
  asleep: false,
  ...VILLAGER_MOOD,
});

interface TownOptions {
  flags?: Record<string, true>;
  housed?: readonly string[];
  entities?: { def: string; at: readonly [number, number, number] }[];
  held?: (ItemStack | null)[];
}

function town(options: TownOptions = {}): World {
  const built = house();
  const world = World.of(
    [BIG_LAWN, ...built.boxes],
    [...built.entities, ...(options.entities ?? [])],
    {
      hour: 12,
    },
  );
  const villagers: Record<string, Villager> = {};
  (options.housed ?? ["villager.fern"]).forEach((id, i) => (villagers[id] = villager(7 + i, 1)));
  world.state = {
    ...world.state,
    blooms: 2,
    flags: options.flags ?? { "bloom.1": true, "bloom.2": true },
    villagers,
  };
  world.join("ada", 2.5, 2.5, options.held ?? []);
  return world;
}

/** Sets the clock one tick before an hour of a day, and lets that tick pass. */
function reach(world: World, day: number, hour: number): void {
  const tickOfDay = (hour - dayStartHour) * ticksPerHour - 1;
  world.state =
    tickOfDay < 0
      ? { ...world.state, clock: { day: day - 1, tickOfDay: DAY - 1 } }
      : { ...world.state, clock: { day, tickOfDay } };
  world.tick();
}

describe("Sprout Day and the seed hunt (acceptance 186)", () => {
  test("the festival is made at 6:00 on its day and villagers gather at the plaza", () => {
    const world = town();
    reach(world, SPROUT_DAY, 6);
    expect(world.state.clock.day).toBe(SPROUT_DAY);
    expect(world.state.festival).toMatchObject({ id: "festival.sprout_day", day: SPROUT_DAY });
    reach(world, SPROUT_DAY, 10);
    const fern = content.villagers.find((one) => one.id === "villager.fern");
    if (!fern) throw new Error("no fern");
    expect(goalOf(new Draft(world.state, world.ctx, world.state.tick), fern)).toBe("plaza");
    expect(world.state.festival?.joined).toEqual(["ada"]);
    expect(world.state.counters["festival:festival.sprout_day"]).toBe(1);
  });

  test("no festival before its petal opens", () => {
    const world = town({ flags: {} });
    reach(world, SPROUT_DAY, 6);
    expect(world.state.festival).toBeNull();
  });

  test("the hunt hides 30 pods on open ground, never inside a room, and the winner gets the prize", () => {
    const world = town();
    reach(world, SPROUT_DAY, 6);
    reach(world, SPROUT_DAY, 12);
    const pods = world.zone.drops.filter((drop) => drop.stack.item === "item.hunt_pod");
    expect(pods).toHaveLength(balance.festival.seedPods);
    for (const pod of pods) {
      // Never in the house (walls x 6 to 11, y 0 to 4) and always on the lawn's top.
      const inHouse = pod.x >= 6 && pod.x < 12 && pod.y >= 0 && pod.y < 5;
      expect(inHouse).toBe(false);
      expect(pod.h).toBe(18);
    }
    // Ada finds ten.
    const pels = world.player("ada").pels;
    for (const pod of pods.slice(0, 10)) {
      world.patch("ada", { body: { ...world.player("ada").body, x: pod.x, y: pod.y, h: pod.h } });
      world.tick(2);
    }
    expect(world.has("ada", "item.hunt_pod")).toBe(10);
    expect(world.state.festival?.hunt?.found["ada"]).toBe(10);
    expect(world.state.counters["seed_pods"]).toBe(10);

    const hunt = world.state.festival?.hunt;
    if (!hunt) throw new Error("no hunt");
    world.events = [];
    world.state = { ...world.state, tick: hunt.endsAtTick - 1 };
    world.tick();
    expect(world.state.festival?.hunt).toBeNull();
    expect(world.zone.drops.some((drop) => drop.stack.item === "item.hunt_pod")).toBe(false);
    const [result] = of(world, "festivalResult");
    expect(result?.places[0]).toEqual({ profileId: "ada", score: 10, prize: 0 });
    // Solo, the villager who hunts finds 20 percent of the pods.
    expect(result?.places[1]).toMatchObject({ villager: "villager.fern", score: 6, prize: -1 });
    expect(world.player("ada").pels).toBe(pels + 300);
    expect(world.has("ada", "item.festival_ribbon")).toBe(1);
    expect(world.has("ada", "item.garden_bench")).toBe(1);
    expect(world.state.counters["festival_won:festival.sprout_day"]).toBe(1);
  });

  test("at the end of its hours the festival closes with friendship for everyone who came", () => {
    const world = town();
    reach(world, SPROUT_DAY, 6);
    reach(world, SPROUT_DAY, 10);
    const before = world.player("ada").friendship["villager.fern"]?.points ?? 0;
    reach(world, SPROUT_DAY, 18);
    expect(world.state.festival).toBeNull();
    expect(world.player("ada").friendship["villager.fern"]?.points).toBe(
      before + balance.festival.friendship,
    );
  });
});

describe("the grange and the cook-off (acceptance 187)", () => {
  const BOX = { x: 2, y: 4, z: Z } as const;
  const first = content.cookRecipes[0];
  if (!first) throw new Error("no cook recipe");
  const dish = first;

  function fair(players = 1): World {
    const world = town({
      held: [
        { item: "item.display_box", count: 1 },
        { item: dish.dish, count: 1, inst: { dish: { stars: 3, heal: 20, buffs: [] } } },
      ],
      housed: ["villager.fern", "villager.mabel"],
    });
    for (let i = 1; i < players; i++) world.join(`friend${i}`, 3.5, 2.5);
    reach(world, HARVEST_FAIR, 6);
    expect(world.state.festival?.id).toBe("festival.harvest_fair");
    expect(world.act("ada", { type: "place", slot: 0, ...BOX })).toBeUndefined();
    const home = world.state.zones["home"];
    const box = world.entity(BOX.x, BOX.y, BOX.z);
    if (!home || !box) throw new Error("no box");
    expect(box.state.owner).toBe("ada");
    const slots: (ItemStack | null)[] = Array(balance.festival.displaySlots).fill(null);
    slots[0] = { item: "item.turnip", count: 1, inst: { stars: 3 } };
    slots[1] = { item: "item.turnip", count: 1, inst: { stars: 1 } };
    slots[2] = { item: "item.cobblestone", count: 4 };
    const tileEntities = new Map(home.tileEntities);
    tileEntities.set(`${BOX.x},${BOX.y},${BOX.z}`, {
      ...box,
      state: { ...box.state, container: { slots } },
    });
    world.state = {
      ...world.state,
      counters: { ...world.state.counters, [`cooked:${dish.dish}`]: 1 },
      zones: { ...world.state.zones, home: { ...home, tileEntities } },
    };
    return world;
  }

  test("the grange judges by quality, variety and kinds", () => {
    const world = fair();
    world.events = [];
    reach(world, HARVEST_FAIR, 16);
    const [result] = of(world, "festivalResult");
    const { grange } = balance.festival;
    // The turnip at its best (3 stars) and the cobblestone, one kind (a crop).
    const score = grange.perItem * (1 + 3) + grange.perItem * 1 + grange.perKind * 1;
    expect(result?.places.find((one) => one.profileId === "ada")?.score).toBe(score);
    // Mabel judges, so Fern shows the first rival box.
    expect(result?.places.find((one) => one.villager)).toEqual({
      villager: "villager.fern",
      score: grange.rivals[0],
      prize: -1,
    });
  });

  test("the cook-off judges the best dish in the bag by stars, ingredients and known recipes, and keeps it", () => {
    const world = fair();
    world.events = [];
    reach(world, HARVEST_FAIR, 18);
    const results = of(world, "festivalResult");
    const cookoff = results.find((one) => one.game === 1);
    const rules = balance.festival.cookoff;
    const score = rules.perStar * 3 + rules.perIngredient * dish.needs.length + rules.perKnown * 1;
    expect(cookoff?.places.find((one) => one.profileId === "ada")?.score).toBe(score);
    expect(world.has("ada", dish.dish)).toBe(1);
  });

  test("the villagers' scores scale with players online", () => {
    const world = fair(3);
    world.events = [];
    reach(world, HARVEST_FAIR, 16);
    const [result] = of(world, "festivalResult");
    const mul = 1 + balance.festival.rivalPerPlayer * 2;
    expect(result?.places.find((one) => one.villager)?.score).toBe(
      Math.round((balance.festival.grange.rivals[0] ?? 0) * mul),
    );
  });
});

describe("a festival slept through (acceptance 188)", () => {
  test("a festival day passed in a night skip or left behind is missed with nothing lost", () => {
    const world = town({ held: [{ item: "item.turnip", count: 3 }] });
    reach(world, SPROUT_DAY, 6);
    const before = world.player("ada");
    // From 8:00, the hours of the festival pass at once.
    world.state = { ...world.state, clock: { day: SPROUT_DAY, tickOfDay: 2 * ticksPerHour } };
    world.catchUp(13 * ticksPerHour, { calendar: true });
    expect(world.zone.drops.some((drop) => drop.stack.item === "item.hunt_pod")).toBe(false);
    reach(world, SPROUT_DAY, 22);
    expect(world.state.festival).toBeNull();
    expect(of(world, "festivalResult")).toHaveLength(0);
    expect(world.player("ada").pels).toBe(before.pels);
    expect(world.has("ada", "item.turnip")).toBe(3);
    // The next morning has no festival left over.
    reach(world, SPROUT_DAY + 1, 6);
    expect(world.state.festival).toBeNull();
  });
});

describe("the island rating (acceptance 190)", () => {
  test("each part is 0 to 1 and the stars are the weighted sum in half stars, worked out at 6:00", () => {
    const world = town({ housed: ["villager.fern", "villager.pip"] });
    reach(world, 3, 6);
    const rating = world.state.rating;
    const { parts } = rating;
    const cap = balance.villagers.cap[2] ?? 1;
    expect(parts.villagers).toBeCloseTo(2 / cap);
    expect(parts.happiness).toBeGreaterThan(0);
    expect(parts.tidiness).toBe(1);
    expect(parts.projects).toBe(0);
    for (const value of Object.values(parts)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    const weights = balance.rating.parts;
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    const sum = (Object.keys(weights) as (keyof typeof weights)[]).reduce(
      (acc, part) => acc + weights[part] * parts[part],
      0,
    );
    expect(rating.stars).toBe(Math.floor((sum / total) * balance.rating.stars * 2 + 1e-9) / 2);
    expect(of(world, "rating").length).toBeGreaterThan(0);
  });

  test("loose drops make the island less tidy", () => {
    const world = town();
    const drops = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      stack: { item: "item.cobblestone", count: 1 },
      x: 0.5 + i,
      y: 10.5,
      h: 18,
      despawnAtTick: 1e9,
    }));
    const home = world.state.zones["home"];
    if (!home) throw new Error("no home");
    world.state = { ...world.state, zones: { ...world.state.zones, home: { ...home, drops } } };
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(rateIsland(draft).parts.tidiness).toBeCloseTo(1 - 10 / balance.rating.tidyFull);
  });
});

describe("the sky caravan (5.4)", () => {
  function docked(day: number): World {
    const world = town({
      entities: [{ def: "te.caravan_dock", at: [DOCK.x, DOCK.y, DOCK.z] }],
      held: [],
    });
    world.patch("ada", { pels: 1000 });
    reach(world, day, 6);
    return world;
  }

  test("it docks on its days with its stock from the rating's tier, and trades at its dock in its hours", () => {
    const world = docked(3);
    const visit = world.state.caravan;
    expect(visit?.trades).toHaveLength(balance.caravan.stock);
    const stock = (content.recipes as readonly RecipeDef[]).filter(
      (one) => one.station === "station.caravan",
    );
    for (const id of visit?.trades ?? []) {
      const recipe = stock.find((one) => one.id === id);
      // A new island has no stars, so only the trades with no tier come, and Home Skies' own (D-190).
      expect([undefined, { region: "region.home_skies" }]).toContainEqual(recipe?.requires);
    }
    const trade = visit?.trades[0];
    if (!trade) throw new Error("no trade");
    expect(world.act("ada", { type: "craft", recipeId: trade, count: 1, station: DOCK })).toBe(
      "locked",
    );
    reach(world, 3, 9);
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 5.5 } });
    const pels = world.player("ada").pels;
    expect(
      world.act("ada", { type: "craft", recipeId: trade, count: 1, station: DOCK }),
    ).toBeUndefined();
    expect(world.player("ada").pels).toBeLessThan(pels);
    expect(world.act("ada", { type: "craft", recipeId: trade, count: 1, station: DOCK })).toBe(
      "sold_out",
    );
  });

  test("no caravan on other days, or with no dock", () => {
    expect(docked(4).state.caravan).toBeNull();
    const world = town();
    reach(world, 3, 6);
    expect(world.state.caravan).toBeNull();
  });

  test("a higher rating opens the higher tiers", () => {
    const world = docked(3);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    draft.rating = { ...draft.rating, stars: 5 };
    const seen = new Set<string>();
    for (let day = 1; day <= 40; day++) {
      draft.clock = { day: 3 + day * daysPerSeason, tickOfDay: 0 };
      caravanMorning(draft);
      for (const id of draft.caravan?.trades ?? []) seen.add(id);
    }
    expect(seen.has("recipe.trade.caravan.satchel_fine")).toBe(true);
  });
});
