import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { defs, stacks, World } from "../testing/game";
import { BIG_LAWN } from "../testing/house";
import { callingsOf, perkEffects, xpToRank } from "./callings";
import type { CallingsState, GameEvent } from "./state";

/**
 * Callings (docs/28-milestone-v0.7-spec.md, 5.1 and 6.1, D-231),
 * acceptance 298, 299 and 301. The capstones (300) are in capstones.test.ts;
 * the Mason's trowel (302) comes with row 0c.
 */

const STONE = { def: "te.calling_stone", at: [2, 1, 9] as const };
const ENGINEER = "calling.engineer";
const MASON = "calling.mason";

function atStones(items = stacks("item.shaft", 20)): World {
  const world = World.of([BIG_LAWN], [STONE], { hour: 12 });
  world.join("ada", 2.5, 2.5, items);
  return world;
}

const choose = (world: World, calling: string, at: readonly number[] = STONE.at) =>
  world.act("ada", { type: "calling", calling, x: at[0] ?? 0, y: at[1] ?? 0, z: at[2] ?? 0 });

const callings = (world: World): CallingsState => callingsOf(world.player("ada"));

const counter = (world: World, key: string) => world.state.counters[key] ?? 0;

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Places a shaft (4 Engineering XP) on the lawn at a free cell. */
function placeShaft(world: World, x: number): ReturnType<World["act"]> {
  const slot = world.player("ada").inventory.findIndex((one) => one?.item === "item.shaft");
  return world.act("ada", { type: "place", slot, x, y: 4, z: 9 });
}

function setRanks(world: World, ranks: CallingsState["ranks"], active: string | null): void {
  world.patch("ada", { callings: { ...callings(world), active, ranks } });
}

describe("ranks", () => {
  test("rank r to r + 1 takes round(150 x r ^ 1.4)", () => {
    expect(xpToRank(1, balance.callings)).toBe(150);
    expect(xpToRank(2, balance.callings)).toBe(396);
    expect(xpToRank(9, balance.callings)).toBe(Math.round(150 * 9 ** 1.4));
  });
});

describe("choosing a calling (acceptance 298)", () => {
  test("298: a first calling gives its tool and sets it active", () => {
    const world = atStones();
    expect(choose(world, ENGINEER)).toBeUndefined();
    expect(callings(world).active).toBe(ENGINEER);
    expect(callings(world).ranks[ENGINEER]).toEqual({ rank: 1, xp: 0 });
    expect(world.has("ada", "item.wrench")).toBe(1);
    expect(world.entity(2, 1, 9)?.state.fixture?.look).toBe("awake");
    expect(counter(world, "stones_woken")).toBe(1);
    expect(counter(world, `callings_chosen:${ENGINEER}`)).toBe(1);
    expect(counter(world, "callings_tried:1")).toBe(1);
    expect(choose(world, ENGINEER)).toBe("same");
  });

  test("298: switching keeps each calling's rank, and a tool comes only the first time", () => {
    const world = atStones();
    choose(world, ENGINEER);
    setRanks(world, { [ENGINEER]: { rank: 4, xp: 30 } }, ENGINEER);
    expect(choose(world, MASON)).toBeUndefined();
    expect(world.has("ada", "item.trowel")).toBe(1);
    expect(callings(world).ranks[ENGINEER]).toEqual({ rank: 4, xp: 30 });
    expect(choose(world, ENGINEER)).toBeUndefined();
    expect(world.has("ada", "item.wrench")).toBe(1);
    expect(callings(world).ranks[MASON]).toEqual({ rank: 1, xp: 0 });
    expect(counter(world, "callings_tried:2")).toBe(1);
    // The stone woke once.
    expect(counter(world, "stones_woken")).toBe(1);
  });

  test("a calling is chosen only at a Calling Stone in reach", () => {
    const world = atStones();
    expect(choose(world, "calling.astronaut")).toBe("wrong_target");
    expect(choose(world, ENGINEER, [3, 1, 9])).toBe("wrong_target");
    world.patch("ada", { body: { ...world.player("ada").body, x: 14.5, y: 12.5 } });
    expect(choose(world, ENGINEER)).toBe("too_far");
  });

  test("a tool that does not fit goes to the lost and found", () => {
    const world = World.of([BIG_LAWN], [STONE, { def: "te.azalea", at: [6, 1, 9] }], {
      hour: 12,
    });
    world.join("ada", 2.5, 2.5, Array(36).fill({ item: "item.dirt", count: 99 }));
    choose(world, ENGINEER);
    expect(world.has("ada", "item.wrench")).toBe(0);
    const basket = world.entity(6, 1, 9)?.state.container?.slots ?? [];
    expect(basket.some((slot) => slot?.item === "item.wrench")).toBe(true);
  });
});

describe("calling XP (acceptance 299)", () => {
  test("299: skill XP while a calling is active adds as much calling XP", () => {
    const world = atStones();
    choose(world, ENGINEER);
    expect(placeShaft(world, 0)).toBeUndefined();
    expect(callings(world).ranks[ENGINEER]?.xp).toBe(balance.skillXp.placeTorque);
  });

  test("299: a calling below the highest rank earns twice", () => {
    const world = atStones();
    choose(world, ENGINEER);
    setRanks(world, { [ENGINEER]: { rank: 1, xp: 0 }, [MASON]: { rank: 3, xp: 0 } }, ENGINEER);
    placeShaft(world, 0);
    expect(callings(world).ranks[ENGINEER]?.xp).toBe(2 * balance.skillXp.placeTorque);
  });

  test("299: an inactive calling earns nothing", () => {
    const world = atStones();
    choose(world, ENGINEER);
    choose(world, MASON);
    placeShaft(world, 0);
    expect(callings(world).ranks[ENGINEER]?.xp).toBe(0);
    expect(callings(world).ranks[MASON]?.xp).toBe(0);
  });

  test("a rank up is announced and counted for the Almanac", () => {
    const world = atStones();
    choose(world, ENGINEER);
    setRanks(world, { [ENGINEER]: { rank: 1, xp: 148 } }, ENGINEER);
    world.events = [];
    placeShaft(world, 0);
    expect(callings(world).ranks[ENGINEER]).toEqual({ rank: 2, xp: 2 });
    expect(of(world, "callings").some((one) => one.rankUp?.rank === 2)).toBe(true);
    expect(counter(world, "calling_rank:2")).toBe(1);
  });

  test("ranks stop at 10", () => {
    const world = atStones();
    choose(world, ENGINEER);
    setRanks(world, { [ENGINEER]: { rank: 10, xp: 0 } }, ENGINEER);
    placeShaft(world, 0);
    expect(callings(world).ranks[ENGINEER]).toEqual({ rank: 10, xp: 0 });
  });

  test("the Mason earns 1 for each 4 blocks placed at home, up to 400 a day", () => {
    const world = atStones(stacks("item.dirt", 99));
    choose(world, MASON);
    const place = (x: number, y = 4) => world.act("ada", { type: "place", slot: 0, x, y, z: 9 });
    for (let x = 0; x < 4; x++) expect(place(x)).toBeUndefined();
    expect(callings(world).ranks[MASON]?.xp).toBe(1);
    // The 1,600th block of the day is the last that counts.
    const day = world.state.clock.day;
    world.patch("ada", { callings: { ...callings(world), placed: { day, blocks: 1599 } } });
    expect(place(4)).toBeUndefined();
    expect(callings(world).ranks[MASON]?.xp).toBe(2);
    for (let x = 0; x < 4; x++) expect(place(x, 5)).toBeUndefined();
    expect(callings(world).ranks[MASON]?.xp).toBe(2);
    // A new day starts the count again.
    world.patch("ada", {
      callings: { ...callings(world), placed: { day: day - 1, blocks: 1600 } },
    });
    for (let x = 0; x < 4; x++) expect(place(x, 6)).toBeUndefined();
    expect(callings(world).ranks[MASON]?.xp).toBe(3);
  });
});

describe("perks (acceptance 301)", () => {
  test("301: a perk counts from its rank, only while its calling is active", () => {
    const at = (active: string | null, rank: number): CallingsState => ({
      active,
      ranks: { [MASON]: { rank, xp: 0 }, [ENGINEER]: { rank: 9, xp: 0 } },
    });
    expect(perkEffects(defs, at(MASON, 1))).toEqual([]);
    expect(perkEffects(defs, at(MASON, 2))).toEqual([{ stat: "buildReach", op: "add", value: 2 }]);
    expect(perkEffects(defs, at(MASON, 6))).toHaveLength(3);
    expect(perkEffects(defs, at(ENGINEER, 2)).some((one) => one.stat === "buildReach")).toBe(false);
    expect(perkEffects(defs, at(null, 9))).toEqual([]);
  });

  test("301: the Mason's long arms place two tiles further, and only while active", () => {
    const world = atStones(stacks("item.dirt", 99));
    choose(world, MASON);
    setRanks(world, { [MASON]: { rank: 2, xp: 0 }, [ENGINEER]: { rank: 1, xp: 0 } }, MASON);
    // Five tiles off is past the plain reach of 4.
    const far = () => world.act("ada", { type: "place", slot: 0, x: 8, y: 2, z: 9 });
    expect(far()).toBeUndefined();
    setRanks(world, callings(world).ranks, ENGINEER);
    expect(world.act("ada", { type: "place", slot: 0, x: 8, y: 3, z: 9 })).toBe("too_far");
  });
});
