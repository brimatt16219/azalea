import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, calendarDay, defs, stacks, type WorldOptions } from "../testing/game";
import { Draft } from "./draft";
import { fishHere, markerAt, maxSlackTicks, reelPattern } from "./fishing";
import type { FishPlace, GameEvent } from "./state";

/** Fishing (docs/24-milestone-v0.3-spec.md, 6.8, tests 124 to 127). */

const ROD = "item.wood_rod";
const POND = { x: 4, y: 2, z: 8 };
const SKY = { x: 7, y: 2, z: 8 };
const WATER = { block: "block.water", from: [4, 2, 8] as const };

function pond(options: WorldOptions = {}, items = stacks(ROD)): World {
  return World.of([LAWN, WATER], [], { hour: 10, ...options }).join("ada", 1.5, 2.5, items);
}

function of<T extends GameEvent["type"]>(world: World, type: T) {
  return world.events.filter((event): event is Extract<GameEvent, { type: T }> => {
    return event.type === type;
  });
}

const line = (world: World) => world.player("ada").fishing;
const cast = (world: World, at = POND) => world.act("ada", { type: "cast", ...at });
const input = (world: World, kind: "hook" | "tap", slackTicks = 0) =>
  world.act("ada", { type: "fishInput", kind, slackTicks });

/** Waits for the bite and hooks it. */
function hook(world: World): void {
  world.ticksUntil(() => line(world)?.state === "bite");
  expect(input(world, "hook")).toBeUndefined();
}

function markerInZone(world: World, tick: number): boolean {
  const fishing = line(world);
  if (!fishing) throw new Error("no line");
  const draft = new Draft(world.state, world.ctx, 0);
  const pattern = reelPattern(draft, fishing);
  const at = markerAt(pattern, tick - fishing.reelStartTick);
  return at >= pattern.zoneFrom && at <= pattern.zoneTo;
}

const WINDOW = Math.round((balance.minigame.windowMs / 1000) * 20);

/** Taps while the marker is in the zone. */
function hit(world: World): void {
  while (!markerInZone(world, world.state.tick)) world.tick();
  expect(input(world, "tap")).toBeUndefined();
}

/** Taps when the marker has been out of the zone for the whole window. */
function miss(world: World): void {
  const clear = () => {
    for (let t = world.state.tick - WINDOW - 1; t <= world.state.tick; t++) {
      if (markerInZone(world, t)) return false;
    }
    return true;
  };
  while (!clear()) world.tick();
  expect(input(world, "tap")).toBeUndefined();
}

describe("casting (test 124)", () => {
  test("water fishes the pond, the void the clouds, and anything else is refused", () => {
    const world = pond();
    expect(cast(world)).toBeUndefined();
    expect(line(world)).toMatchObject({ state: "waiting", place: "pond", at: POND });
    expect(of(world, "fishing").at(-1)?.news).toEqual({ state: "waiting", at: POND });
    const pondFish = defs.fish.filter((f) => f.where.includes("pond")).map((f) => f.item);
    expect(pondFish).toContain(defs.fish.find((f) => f.id === line(world)?.fish)?.item);

    expect(cast(world, SKY)).toBeUndefined();
    expect(line(world)?.place).toBe("cloud");
    const cloudFish = defs.fish.find((f) => f.id === line(world)?.fish);
    expect(cloudFish?.where).toContain("cloud");

    expect(cast(world, { x: 1, y: 1, z: 8 })).toBe("no_water");
    expect(cast(world, { x: 9, y: 2, z: 8 })).toBe("too_far");
  });

  test("no rod in hand, no cast", () => {
    const world = pond({}, [...stacks("item.turnip"), ...stacks(ROD)]);
    expect(cast(world)).toBe("no_rod");
    expect(line(world)).toBeNull();
  });
});

describe("what bites (test 125)", () => {
  const here = (place: FishPlace, options: WorldOptions) => {
    const world = World.of([LAWN], [], options);
    return fishHere(new Draft(world.state, world.ctx, 0), place).map((f) => f.id);
  };

  test("the fish fits the place, the season, the weather and the hour", () => {
    const day = here("pond", { hour: 12, weather: "weather.clear" });
    expect(day).toContain("fish.pond_minnow");
    expect(day).not.toContain(expect.stringMatching(/cloud/));
    for (const id of day) {
      const fish = defs.fish.find((f) => f.id === id);
      expect(fish?.where).toContain("pond");
      expect(fish?.seasons).toContain("season.spring");
      expect(fish?.weather ?? "weather.clear").toBe("weather.clear");
    }
    const night = here("pond", { hour: 23, weather: "weather.clear" });
    const nightOnly = defs.fish.find(
      (f) => f.where.includes("pond") && f.hours && f.hours[0] >= 18,
    );
    if (nightOnly) {
      expect(night).toContain(nightOnly.id);
      expect(day).not.toContain(nightOnly.id);
    }
    const rainy = defs.fish.find((f) => f.where.includes("pond") && f.weather === "weather.rain");
    if (rainy) {
      expect(here("pond", { hour: 12, weather: "weather.rain" })).toContain(rainy.id);
      expect(day).not.toContain(rainy.id);
    }
    const winter = defs.fish.find(
      (f) => f.where.includes("pond") && f.seasons.length === 1 && f.seasons[0] === "season.winter",
    );
    if (winter) {
      expect(day).not.toContain(winter.id);
      expect(
        here("pond", { hour: 12, weather: "weather.clear", day: calendarDay("season.winter", 1) }),
      ).toContain(winter.id);
    }
  });

  test("bait halves the wait", () => {
    const wait = (bait: boolean) => {
      const world = pond({ seed: 7 }, [...stacks(ROD), ...(bait ? stacks("item.bait", 2) : [])]);
      cast(world);
      const fishing = line(world);
      expect(fishing?.bait).toBe(bait);
      return (fishing?.biteAtTick ?? 0) - world.state.tick;
    };
    const plain = wait(false);
    expect(Math.abs(wait(true) - plain / 2)).toBeLessThanOrEqual(1);
  });

  test("bait is used only on a catch", () => {
    const world = pond({ seed: 3 }, [...stacks(ROD), ...stacks("item.bait", 2)]);
    cast(world);
    expect(world.act("ada", { type: "reelCancel" })).toBeUndefined();
    expect(of(world, "fishing").at(-1)?.news).toEqual({ state: "lost" });
    expect(world.has("ada", "item.bait")).toBe(2);

    cast(world);
    hook(world);
    for (let i = 0; i < balance.fishing.reelHits; i++) hit(world);
    expect(line(world)).toBeNull();
    expect(world.has("ada", "item.bait")).toBe(1);
  });
});

describe("the reel (test 127)", () => {
  test("three hits land the fish, with its size, stars and Fishing XP", () => {
    const world = pond({ seed: 5 });
    cast(world);
    const fish = defs.fish.find((f) => f.id === line(world)?.fish);
    if (!fish) throw new Error("no fish on the line");
    hook(world);
    expect(line(world)?.state).toBe("reeling");
    expect(of(world, "fishing").at(-1)?.news).toMatchObject({ state: "reeling" });
    for (let i = 0; i < balance.fishing.reelHits; i++) hit(world);
    expect(line(world)).toBeNull();
    expect(world.has("ada", fish.item)).toBe(1);
    const caught = of(world, "fishing").at(-1)?.news;
    expect(caught).toMatchObject({ state: "caught", item: fish.item, fish: fish.id });
    const size = caught && "size" in caught ? (caught.size ?? 0) : 0;
    expect(world.player("ada").catches[fish.id]).toBe(size);
    expect(size).toBeGreaterThan(0);
    expect(world.state.counters[`fished:${fish.id}`]).toBe(1);
    expect(world.state.counters["fished_at:pond"]).toBe(1);
    expect(world.state.counters[`fish_found:${fish.id}`]).toBe(1);
    expect(world.player("ada").skills["skill.fishing"]?.xp).toBeGreaterThan(0);
  });

  test("three misses let it go, and nothing is lost", () => {
    const world = pond({ seed: 5 }, [...stacks(ROD), ...stacks("item.bait", 3)]);
    cast(world);
    const before = world.player("ada").inventory;
    hook(world);
    for (let i = 0; i < balance.fishing.reelMisses; i++) miss(world);
    expect(line(world)).toBeNull();
    expect(of(world, "fishing").at(-1)?.news).toEqual({ state: "lost" });
    expect(world.player("ada").inventory).toEqual(before);
  });

  test("a hook before the bite or after its window lets the fish go", () => {
    const early = pond({ seed: 2 });
    cast(early);
    expect(input(early, "hook")).toBeUndefined();
    expect(line(early)).toBeNull();

    const late = pond({ seed: 2 });
    cast(late);
    late.ticksUntil(() => line(late)?.state === "bite");
    late.ticksUntil(() => line(late) === null);
    expect(of(late, "fishing").at(-1)?.news).toEqual({ state: "lost" });
  });

  test("junk comes straight up on the hook", () => {
    const rules = { ...balance.fishing, junkChance: 1, junkFreeCasts: 0 };
    const world = pond({ balance: { ...balance, fishing: rules } });
    cast(world);
    const junk = line(world)?.junk;
    expect(line(world)?.fish).toBeNull();
    expect(balance.fishing.junk).toContain(junk);
    hook(world);
    expect(line(world)).toBeNull();
    expect(world.has("ada", junk ?? "")).toBeGreaterThan(0);
  });

  test("putting the rod away ends the line", () => {
    const world = pond({}, [...stacks(ROD), ...stacks("item.turnip")]);
    cast(world);
    world.act("ada", { type: "selectSlot", slot: 1 });
    world.tick();
    expect(line(world)).toBeNull();
  });
});

describe("judged on arrival (test 126, sim side)", () => {
  test("slack is never more than half the allowance", () => {
    const world = pond();
    const draft = new Draft(world.state, world.ctx, 0);
    expect(maxSlackTicks(draft)).toBe(Math.round((balance.minigame.rttAllowanceMs / 2000) * 20));
    // A late hook with a huge claimed slack still misses once past the capped window.
    cast(world);
    world.ticksUntil(() => line(world)?.state === "bite");
    const until = line(world)?.hookUntilTick ?? 0;
    world.tick(until - world.state.tick + maxSlackTicks(draft) + 1);
    if (line(world)) input(world, "hook", 10_000);
    expect(line(world)).toBeNull();
    expect(world.state.zones[HOME]).toBeDefined();
  });
});

describe("easy minigames (D-079)", () => {
  test("double the hook window and the zone, for a line cast with them on", () => {
    const run = (easy: boolean) => {
      const world = pond({ seed: 5 });
      world.act("ada", { type: "setEasy", easy });
      cast(world);
      world.ticksUntil(() => line(world)?.state === "bite");
      const hookWindow = (line(world)?.hookUntilTick ?? 0) - world.state.tick;
      expect(input(world, "hook")).toBeUndefined();
      const fishing = line(world);
      if (!fishing) throw new Error("no line");
      const pattern = reelPattern(new Draft(world.state, world.ctx, 0), fishing);
      return { hookWindow, zone: pattern.zoneTo - pattern.zoneFrom };
    };
    const plain = run(false);
    const easy = run(true);
    expect(easy.hookWindow).toBe(plain.hookWindow * balance.minigame.easyMul);
    expect(easy.zone).toBeCloseTo(Math.min(0.9, plain.zone * balance.minigame.easyMul), 5);
  });
});

describe("void fishing (v0.8, 5.12, acceptance 360)", () => {
  const LURE = "item.void_lure";

  test("360: off the edge at night with a lure fishes the void, and nowhere else", () => {
    const voidFish = defs.fish.filter((f) => (f.where as readonly string[]).includes("void"));
    expect(voidFish).toHaveLength(8);
    for (let seed = 1; seed <= 20; seed++) {
      const night = pond({ hour: 22, seed }, [...stacks(ROD), ...stacks(LURE)]);
      expect(cast(night, SKY)).toBeUndefined();
      expect(line(night)?.place).toBe("void");
      const fish = line(night)?.fish;
      const junk = line(night)?.junk;
      if (fish) expect(voidFish.map((f) => f.id)).toContain(fish);
      else expect(balance.fishing.voidFinds.map((one) => one.item)).toContain(junk);
    }
    // By day, without a lure, or into a pond, the void stays shut.
    const day = pond({ hour: 12 }, [...stacks(ROD), ...stacks(LURE)]);
    cast(day, SKY);
    expect(line(day)?.place).toBe("cloud");
    const bare = pond({ hour: 22 });
    cast(bare, SKY);
    expect(line(bare)?.place).toBe("cloud");
    const water = pond({ hour: 22 }, [...stacks(ROD), ...stacks(LURE)]);
    cast(water, POND);
    expect(line(water)?.place).toBe("pond");
  });
});
