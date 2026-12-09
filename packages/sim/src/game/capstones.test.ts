import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, stacks, World } from "../testing/game";
import { BIG_LAWN } from "../testing/house";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { callingsOf } from "./callings";
import type { Animal, CallingsState } from "./state";

/**
 * Capstones (docs/28-milestone-v0.7-spec.md, 6.1, D-244), acceptance 300:
 * the active calling's capstone works from rank 8, once a day while it is
 * active, and each one follows the rules its effect already has.
 */

const Z = 9;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const HOUR = balance.time.ticksPerHour;

function setRanks(
  world: World,
  who: string,
  ranks: CallingsState["ranks"],
  active: string | null,
): void {
  world.patch(who, { callings: { ...callingsOf(world.player(who)), active, ranks } });
}

/** One calling at a rank, active. */
const at = (world: World, calling: string, rank = 8, who = "ada") =>
  setRanks(world, who, { [calling]: { rank, xp: 0 } }, calling);

const capstone = (world: World, cell?: { x: number; y: number; z: number }, who = "ada") =>
  world.act(who, { type: "capstone", ...(cell ?? {}) });

function nextMorning(world: World): void {
  const day = world.state.clock.day;
  world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
  world.tick(1);
  expect(world.state.clock.day).toBe(day + 1);
}

function setState(world: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = world.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

describe("capstone limits (acceptance 300)", () => {
  test("300: refused below rank 8 and a second time in a day, ready again after 6:00", () => {
    const world = World.of([LAWN], [], { hour: 12 }).join("ada", 2.5, 2.5);
    expect(capstone(world)).toBe("locked");
    at(world, "calling.arcanist", 7);
    expect(capstone(world)).toBe("locked");
    at(world, "calling.arcanist", 8);
    expect(capstone(world)).toBeUndefined();
    expect(callingsOf(world.player("ada")).steady).toBe(true);
    expect(world.state.counters["capstones"]).toBe(1);
    expect(world.state.counters["capstones:calling.arcanist"]).toBe(1);
    expect(capstone(world)).toBe("capstone_used");
    nextMorning(world);
    // Still steady from yesterday: nothing to do, so it is not used up.
    expect(capstone(world)).toBe("same");
    const { active, ranks } = callingsOf(world.player("ada"));
    world.patch("ada", { callings: { active, ranks } });
    expect(capstone(world)).toBeUndefined();
  });

  test("300: switching does not reset another calling's use, and each calling has its own", () => {
    const world = World.of([LAWN], [], { hour: 12 }).join("ada", 2.5, 2.5);
    const day = world.state.clock.day;
    setRanks(
      world,
      "ada",
      {
        "calling.arcanist": { rank: 8, xp: 0, capstoneDay: day },
        "calling.heartwright": { rank: 9, xp: 0 },
      },
      "calling.heartwright",
    );
    expect(capstone(world)).toBeUndefined();
    setRanks(world, "ada", callingsOf(world.player("ada")).ranks, "calling.arcanist");
    expect(capstone(world)).toBe("capstone_used");
    setRanks(world, "ada", callingsOf(world.player("ada")).ranks, "calling.heartwright");
    expect(capstone(world)).toBe("capstone_used");
    expect(callingsOf(world.player("ada")).ranks["calling.arcanist"]?.capstoneDay).toBe(day);
  });
});

describe("the capstones (6.1)", () => {
  test("Overdrive: a network's machines run half again as fast for a while, then as before", () => {
    const world = World.of(
      [LAWN],
      [
        { def: "te.hand_crank", at: [1, 1, Z] },
        { def: "te.auto_sieve", at: [2, 1, Z] },
        { def: "te.hand_crank", at: [3, 1, Z] },
      ],
      { hour: 8 },
    ).join("ada", 2.5, 2.5);
    world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
    const proc = world.entity(2, 1, Z)?.state.processor;
    if (!proc) throw new Error("no sieve");
    setState(world, 2, 1, {
      processor: {
        ...proc,
        in: [
          { item: "item.dirt", count: 10 },
          { item: "item.string_mesh", count: 1 },
        ],
      },
    });
    world.step({ type: "refresh" });
    const work = (x: number) => world.act("ada", { type: "interact", verb: "work", x, y: 1, z: Z });
    work(1);
    work(3);
    const share = () => world.entity(2, 1, Z)?.state.torque?.share;
    expect(share()).toBe(1);
    at(world, "calling.engineer");
    // Bare lawn is no network: refused and not used up.
    expect(capstone(world, { x: 4, y: 3, z: Z })).toBe("wrong_target");
    expect(capstone(world, { x: 1, y: 1, z: Z })).toBeUndefined();
    expect(share()).toBe(balance.callings.capstone.overdriveMul);
    const until = world.entity(2, 1, Z)?.state.overdrive;
    expect(until).toBe(world.state.tick + balance.callings.capstone.overdriveHours * HOUR);
    // Its finish came sooner: a sieve job at 1.5 takes two thirds of its time.
    const done = world.entity(2, 1, Z)?.state.processor?.doneAtTick ?? 0;
    expect(done - world.state.tick).toBe(Math.ceil((balance.sieve.workSec * 20) / 1.5));
  });

  test("Bloom shower: every crop and flower at home grows a stage, a ripe one and a tree wait", () => {
    const world = World.of([
      { block: "block.farmland", from: [0, 0, 8], to: [6, 4, 8] },
      { block: "block.grass", from: [0, 5, 8], to: [6, 6, 8] },
    ]).join("ada", 0.5, 4.5, [
      ...stacks("item.turnip_seeds"),
      ...stacks("item.daisy_seeds"),
      ...stacks("item.sapling"),
    ]);
    world.act("ada", { type: "place", slot: 0, x: 2, y: 3, z: Z });
    world.act("ada", { type: "place", slot: 1, x: 2, y: 5, z: Z });
    world.act("ada", { type: "place", slot: 2, x: 4, y: 6, z: Z });
    const tree = () => world.zone.events.find((event) => event.key === "grow:4,6,9")?.atTick;
    const before = tree();
    at(world, "calling.florist");
    expect(capstone(world)).toBeUndefined();
    expect(world.entity(2, 3, Z)?.state.growable?.stage).toBe(2);
    expect(world.entity(2, 5, Z)?.state.growable?.stage).toBe(2);
    expect(tree()).toBe(before);
  });

  test("Bloom shower: with nothing that can grow it is refused and kept", () => {
    const world = World.of([LAWN]).join("ada", 2.5, 2.5);
    at(world, "calling.florist");
    expect(capstone(world)).toBe("wrong_target");
    expect(world.state.counters["capstones"]).toBeUndefined();
  });

  test("Shared heart: everyone up in the zone gets a heart and heals to full", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 }).join("ada", 2.5, 2.5).join("bo", 4.5, 4.5);
    world.patch("bo", { health: 10 });
    at(world, "calling.heartwright");
    expect(capstone(world)).toBeUndefined();
    const full = world.player("bo").maxHearts * balance.character.hpPerHeart;
    for (const who of ["ada", "bo"]) {
      const held = world.player(who).modifiers.find((one) => one.id === "modifier.shared_heart");
      expect(held?.untilTick).toBe(world.state.tick + balance.callings.capstone.heartHours * HOUR);
      expect(world.player(who).health).toBe(full + balance.callings.capstone.heartHealth);
    }
  });

  test("Golden morning: every animal at home makes a three star product at the next 6:00", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 }).join("ada", 2.5, 2.5);
    at(world, "calling.rancher");
    expect(capstone(world)).toBe("wrong_target");
    const egg: ItemStack = { item: "item.egg", count: 1, inst: { stars: 1 } };
    const base = {
      def: "animal.clucker",
      zoneId: HOME,
      barn: { x: 0, y: 0, z: Z },
      pos: { x: 1.5, y: 1.5, h: Z * 2 },
      affection: 0,
      fedDay: -5,
      pettedDay: -5,
      madeDay: world.state.clock.day,
      moveAt: 1e9,
      out: null,
    } satisfies Omit<Animal, "id" | "ready">;
    const animals: Record<string, Animal> = {
      a1: { ...base, id: "a1", ready: null },
      a2: { ...base, id: "a2", ready: egg },
    };
    world.state = { ...world.state, animals };
    expect(capstone(world)).toBeUndefined();
    expect(world.state.animals["a1"]?.golden).toBe(true);
    nextMorning(world);
    // Unfed, the first still makes its product, with three stars.
    expect(world.state.animals["a1"]?.ready).toEqual({
      item: "item.egg",
      count: 1,
      inst: { stars: 3 },
    });
    expect(world.state.animals["a2"]?.ready?.inst).toEqual({ stars: 3 });
    expect(world.state.animals["a1"]?.golden).toBeUndefined();
  });

  test("Island feast: everyone at home gets the feast and the best dish buff in the Chef's bag", () => {
    const soup: ItemStack = {
      item: "item.mushroom_soup",
      count: 1,
      inst: {
        dish: {
          stars: 1,
          heal: 20,
          buffs: [
            { modifier: "modifier.refreshed", sec: 300 },
            { modifier: "modifier.feast", sec: 10 },
          ],
        },
      },
    };
    const world = World.of([BIG_LAWN], [], { hour: 12 })
      .join("ada", 2.5, 2.5, [soup])
      .join("bo", 4.5, 4.5);
    at(world, "calling.chef");
    expect(capstone(world)).toBeUndefined();
    const until = world.state.tick + balance.callings.capstone.feastHours * HOUR;
    for (const who of ["ada", "bo"]) {
      const ids = world.player(who).modifiers.map((one) => [one.id, one.untilTick]);
      expect(ids).toContainEqual(["modifier.feast", until]);
      expect(ids).toContainEqual(["modifier.refreshed", until]);
    }
    // Nothing was eaten.
    expect(world.has("ada", "item.mushroom_soup")).toBe(1);
  });

  test("Homeward: you and every friend in your zone go to the Azalea", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 })
      .join("ada", 9.5, 9.5)
      .join("bo", 12.5, 4.5);
    at(world, "calling.wayfarer");
    expect(capstone(world)).toBeUndefined();
    const spawn = world.zone.spawn;
    for (const who of ["ada", "bo"]) {
      expect(world.player(who).body.x).toBeCloseTo(spawn.x);
      expect(world.player(who).body.y).toBeCloseTo(spawn.y);
    }
  });

  test("Raise: a ghost's missing blocks are filled from the bag and a chest near it, into empty cells only", () => {
    const world = World.of(
      [LAWN, { block: "block.dirt", from: [3, 2, Z] }],
      [{ def: "te.wood_chest", at: [0, 0, Z] }],
      { hour: 8 },
    ).join("ada", 2.5, 3.5, [{ item: "item.cobblestone", count: 1 }]);
    const chest = world.entity(0, 0, Z)?.state.container?.slots ?? [];
    setState(world, 0, 0, {
      container: {
        slots: chest.map((one, i) => (i === 0 ? { item: "item.cobblestone", count: 5 } : one)),
      },
    });
    const data = {
      size: [4, 1, 1] as [number, number, number],
      cells: [0, 1, 2, 3].map((dx) => ({ dx, dy: 0, dz: 0, block: "block.cobblestone" })),
    };
    // The box lies from 0, 2 to 3, 2: the middle of its bottom is 2, 2.
    world.step({
      type: "ghostPlace",
      profileId: "ada",
      code: "ABCDEFGH",
      name: "Wall",
      at: { x: 2, y: 2, z: Z },
      turn: 0,
      data,
    });
    at(world, "calling.mason");
    expect(capstone(world, { x: 0, y: 4, z: Z })).toBe("wrong_target");
    expect(capstone(world, { x: 2, y: 2, z: Z })).toBeUndefined();
    expect([0, 1, 2].map((x) => world.block(x, 2, Z))).toEqual([
      "block.cobblestone",
      "block.cobblestone",
      "block.cobblestone",
    ]);
    // The dirt is never replaced.
    expect(world.block(3, 2, Z)).toBe("block.dirt");
    expect(world.has("ada", "item.cobblestone")).toBe(0);
    const left = world.entity(0, 0, Z)?.state.container?.slots[0];
    expect(left).toEqual({ item: "item.cobblestone", count: 3 });
  });
});

describe("perks on the barn and the cafe (5.1)", () => {
  test("the Rancher's fine products: a product picked up now and then gains a star", () => {
    const pick = (seed: number, rank: number) => {
      const world = World.of([BIG_LAWN], [], { hour: 12, seed }).join("ada", 2.5, 2.5);
      setRanks(world, "ada", { "calling.rancher": { rank, xp: 0 } }, "calling.rancher");
      const animal: Animal = {
        id: "a1",
        def: "animal.clucker",
        zoneId: HOME,
        barn: { x: 0, y: 0, z: Z },
        pos: { x: 3.5, y: 2.5, h: Z * 2 },
        affection: 0,
        fedDay: -5,
        pettedDay: -5,
        madeDay: 0,
        moveAt: 1e9,
        out: null,
        ready: { item: "item.egg", count: 1, inst: { stars: 1 } },
      };
      world.state = { ...world.state, animals: { a1: animal } };
      expect(world.act("ada", { type: "interact", verb: "pet", x: 3, y: 2, z: Z })).toBeUndefined();
      const egg = world.player("ada").inventory.find((one) => one?.item === "item.egg");
      return egg?.inst && "stars" in egg.inst ? egg.inst.stars : undefined;
    };
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    // Below rank 4 every egg keeps its one star.
    expect(seeds.map((seed) => pick(seed, 3)).every((stars) => stars === 1)).toBe(true);
    const ranked = seeds.map((seed) => pick(seed, 4));
    expect(ranked).toContain(2);
    expect(ranked).toContain(1);
  });
});
