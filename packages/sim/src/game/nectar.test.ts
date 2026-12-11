import { balance, content, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs, stacks, type WorldOptions } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type TileEntity } from "../world/tileEntities";
import { objectivesHold } from "./almanac";
import { Draft } from "./draft";
import type { GameContent } from "./lookups";
import { nectarHeld } from "./nectar";

/**
 * v0.7 stage B, Florabinding (docs/28-milestone-v0.7-spec.md, 5.3, 6.2,
 * D-234, D-249): acceptance 304, 305, 309 and 314. Pieces stand on a strip of
 * grass at layer 9.
 */

const Z = 9;
const SEC = 20;
const HOUR = balance.time.ticksPerHour;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [24, 4, 8] };
const NECTAR = "network.nectar";

const lotus = defs.tileEntityDef("te.watering_lotus");
if (!lotus) throw new Error("no lotus");

/** A thirsty flower: a Watering Lotus that asks 80 Nectar a second. */
const THIRSTY: TileEntityDef = {
  ...lotus,
  id: "te.t_thirsty",
  components: [
    ...lotus.components.filter((one) => one.kind !== "networkNode"),
    { kind: "networkNode", network: NECTAR, role: "consumer", rate: 80 },
  ],
};

const TEST_CONTENT: GameContent = { ...content, tileEntities: [...content.tileEntities, THIRSTY] };

function grid(pieces: [string, number, number][], options: WorldOptions = {}, boxes: Box[] = []) {
  const known = pieces.filter(([def]) => defs.tileEntityDef(def));
  const world = World.of(
    [STRIP, ...boxes],
    known.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content: TEST_CONTENT, ...options },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  for (const [id, x, y] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((one) => one.id === id);
    if (!def) throw new Error(`no ${id}`);
    tileEntities.set(`${x},${y},${Z}`, createTileEntity(def, x, y, Z));
  }
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  refresh(world);
  return world;
}

const refresh = (world: World) => world.step({ type: "refresh" });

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

const gives = (world: World, x: number, y: number) =>
  world.entity(x, y, Z)?.state.nectar?.gives ?? 0;
const share = (world: World, x: number, y: number) => world.entity(x, y, Z)?.state.nectar?.share;

/** What the network of a piece holds now. */
function held(world: World, x: number, y: number): number {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no home");
  return nectarHeld(draft, zone, { x, y, z: Z });
}

describe("generating flowers (test 304)", () => {
  test("a Dayblossom gives 2 a second by day, and nothing by night or in rain", () => {
    const day = grid([["te.dayblossom", 2, 2]]);
    expect(gives(day, 2, 2)).toBe(2);
    day.tick(SEC * 10);
    expect(held(day, 2, 2)).toBeCloseTo(20, 0);

    const night = grid([["te.dayblossom", 2, 2]], { hour: 21 });
    expect(gives(night, 2, 2)).toBe(0);
    const rain = grid([["te.dayblossom", 2, 2]], { weather: "weather.rain" });
    expect(gives(rain, 2, 2)).toBe(0);
    // The Nightshade Lily is the other half of the day.
    const lily = grid([["te.nightshade_lily", 2, 2]], { hour: 21 });
    expect(gives(lily, 2, 2)).toBe(2);
  });

  test("a filling store keeps the tick its fill was read at, for the client to count on from (row 4)", () => {
    const world = grid([["te.dayblossom", 2, 2]]);
    const store = world.entity(2, 2, Z)?.state.store;
    expect(store?.rate).toBe(2);
    expect(store?.at).toBe(world.state.tick);
    const at = store?.at ?? 0;
    world.tick(SEC * 10);
    // Read on: what the client counts from the tick and the rate is what the network holds.
    const seen = world.entity(2, 2, Z)?.state.store;
    const counted =
      (seen?.stored ?? 0) + ((seen?.rate ?? 0) * (world.state.tick - (seen?.at ?? at))) / SEC;
    expect(counted).toBeCloseTo(held(world, 2, 2), 5);
  });

  test("a Dayblossom stops at 19:00, holding what it made", () => {
    const world = grid([["te.dayblossom", 2, 2]], { hour: 18.5 });
    world.tick(HOUR);
    expect(gives(world, 2, 2)).toBe(0);
    const kept = held(world, 2, 2);
    // Half an hour of 2 a second, then nothing.
    expect(kept).toBeCloseTo(((HOUR / 2) * 2) / SEC, 0);
    world.tick(SEC * 30);
    expect(held(world, 2, 2)).toBeCloseTo(kept, 5);
  });

  test("four Dayblossoms within 2 tiles give 2 a second together; spaced out, 8", () => {
    const crowded = grid([
      ["te.dayblossom", 2, 2],
      ["te.dayblossom", 3, 2],
      ["te.dayblossom", 2, 3],
      ["te.dayblossom", 3, 3],
    ]);
    const total = [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ].reduce((sum, [x, y]) => sum + gives(crowded, x as number, y as number), 0);
    expect(total).toBeCloseTo(2, 5);
    const spaced = grid([
      ["te.dayblossom", 0, 2],
      ["te.dayblossom", 3, 2],
      ["te.dayblossom", 6, 2],
      ["te.dayblossom", 9, 2],
    ]);
    expect([0, 3, 6, 9].reduce((sum, x) => sum + gives(spaced, x, 2), 0)).toBe(8);
  });

  test("an Emberpetal burns a fuel only while Nectar is wanted, a Sweet Tooth eats a dish", () => {
    const ember = grid([["te.emberpetal", 2, 2]]);
    setState(ember, 2, 2, { container: { slots: [{ item: "item.charcoal", count: 2 }] } });
    refresh(ember);
    expect(gives(ember, 2, 2)).toBe(balance.nectar.rate.emberpetal);
    expect(ember.entity(2, 2, Z)?.state.container?.slots[0]?.count).toBe(1);

    const dish = {
      item: "item.turnip_soup",
      count: 2,
      inst: { dish: { stars: 2 as const, heal: 20, buffs: [] } },
    };
    const sweet = grid([["te.sweet_tooth", 2, 2]]);
    setState(sweet, 2, 2, { container: { slots: [dish] } });
    refresh(sweet);
    const per = balance.nectar.sweetToothPerStar;
    expect(gives(sweet, 2, 2)).toBeCloseTo((per * 2) / balance.nectar.sweetToothSec, 5);
    sweet.tick(SEC * balance.nectar.sweetToothSec + 1);
    // The second of the same dish is among its last ten: a fifth.
    expect(gives(sweet, 2, 2)).toBeCloseTo(
      (per * 2 * balance.nectar.sweetToothRepeat) / balance.nectar.sweetToothSec,
      5,
    );
    expect(sweet.entity(2, 2, Z)?.state.eaten).toEqual(["item.turnip_soup", "item.turnip_soup"]);
  });

  test("a Thunderbell gives its lump at each game hour of rain", () => {
    const world = grid(
      [
        ["te.thunderbell", 2, 2],
        ["te.stone_pool", 3, 2],
      ],
      { weather: "weather.rain", hour: 12.9 },
    );
    expect(held(world, 3, 2)).toBe(0);
    world.tick(HOUR * 0.2);
    expect(held(world, 3, 2)).toBeCloseTo(balance.nectar.thunderbell, 5);
  });
});

describe("spreaders (test 305)", () => {
  const wand = stacks("item.tending_wand");

  test("a spreader binds within its span with a clear line, and carries a flower's Nectar to a pool", () => {
    const world = grid([
      ["te.dayblossom", 1, 2],
      ["te.copper_spreader", 2, 2],
      ["te.stone_pool", 12, 2],
    ]);
    world.join("a", 2.5, 3.5, wand);
    expect(
      world.act("a", { type: "bind", from: { x: 2, y: 2, z: Z }, to: { x: 12, y: 2, z: Z } }),
    ).toBeUndefined();
    expect(world.entity(2, 2, Z)?.state.bound).toEqual({ x: 12, y: 2, z: Z });
    expect(world.state.counters["nectar_bound:te.stone_pool"]).toBe(1);
    world.tick(SEC * 10);
    // The pool and the flower's own store fill together, by size.
    expect(held(world, 12, 2)).toBeCloseTo(20, 0);
    const pool = world.entity(12, 2, Z)?.state.store;
    expect(pool?.rate).toBeCloseTo((2 * 10_000) / 11_000, 5);
    // Binding it again to the same pool frees it.
    world.act("a", { type: "bind", from: { x: 2, y: 2, z: Z }, to: { x: 12, y: 2, z: Z } });
    expect(world.entity(2, 2, Z)?.state.bound).toBeUndefined();
  });

  test("past its span, or through a block, it is refused", () => {
    const world = grid(
      [
        ["te.copper_spreader", 2, 2],
        ["te.stone_pool", 15, 2],
        ["te.stone_pool", 2, 0],
        ["te.stone_pool", 6, 2],
      ],
      {},
      [{ block: "block.cobblestone", from: [4, 2, Z], to: [4, 2, Z] }],
    );
    world.join("a", 2.5, 3.5, wand);
    const bind = (x: number, y: number) =>
      world.act("a", { type: "bind", from: { x: 2, y: 2, z: Z }, to: { x, y, z: Z } });
    expect(bind(15, 2)).toBe("too_far");
    expect(bind(6, 2)).toBe("no_line");
    expect(bind(2, 0)).toBeUndefined();
    world.patch("a", { inventory: world.player("a").inventory.map(() => null) });
    expect(bind(2, 0)).toBe("missing");
  });

  test("its cap limits the share of the network it is in", () => {
    const world = grid([
      ["te.stone_pool", 0, 2],
      ["te.t_thirsty", 2, 2],
      ["te.copper_spreader", 10, 2],
    ]);
    setState(world, 0, 2, { store: { stored: 10_000, rate: 0 } });
    refresh(world);
    // No spreader in the network yet: the pool feeds the flower beside it in full.
    expect(share(world, 2, 2)).toBe(1);
    world.join("a", 10.5, 3.5, wand);
    world.act("a", { type: "bind", from: { x: 10, y: 2, z: Z }, to: { x: 0, y: 2, z: Z } });
    expect(share(world, 2, 2)).toBeCloseTo(balance.nectar.spreader.copper.rate / 80, 5);
    expect(world.entity(0, 2, Z)?.state.store?.rate).toBeCloseTo(-40, 5);
  });
});

describe("pools and the Purifying Daisy (test 309)", () => {
  test("a pool turns an iron ingot into bloomsteel for 3,000, and refuses when it holds too little", () => {
    const world = grid([["te.stone_pool", 2, 2]]);
    setState(world, 2, 2, { store: { stored: 5_000, rate: 0 } });
    refresh(world);
    world.join("a", 2.5, 3.5, stacks("item.iron_ingot", 2));
    const craft = () =>
      world.act("a", {
        type: "craft",
        recipeId: "recipe.pool_bloomsteel",
        count: 1,
        station: { x: 2, y: 2, z: Z },
      });
    expect(craft()).toBeUndefined();
    world.tick(SEC * 2);
    expect(world.has("a", "item.bloomsteel_ingot")).toBe(1);
    expect(held(world, 2, 2)).toBeCloseTo(2_000, 5);
    expect(craft()).toBe("no_nectar");
    expect(world.has("a", "item.iron_ingot")).toBe(1);
  });

  test("the Purifying Daisy turns a block beside it every 30 s, never one under a player", () => {
    const world = grid([["te.purifying_daisy", 5, 2]], {}, [
      { block: "block.heartwood_log", from: [5, 1, Z], to: [5, 1, Z] },
      { block: "block.cobblestone", from: [6, 2, Z], to: [6, 2, Z] },
    ]);
    // Someone stands on the log, north of it: the cobblestone east goes first.
    world.join("a", 5.5, 1.5, [], 2 * (Z + 1));
    world.tick(SEC * balance.nectar.purifySec + 1);
    expect(world.block(5, 1, Z)).toBe("block.heartwood_log");
    expect(world.block(6, 2, Z)).toBe("block.livingstone");
    world.step({ type: "leave", profileId: "a" });
    world.tick(SEC * balance.nectar.purifySec);
    expect(world.block(5, 1, Z)).toBe("block.livingwood");
    expect(world.state.counters["purified"]).toBe(2);
  });
});

describe("Juniper (test 314)", () => {
  test("arrives once a magic flower has made Nectar", () => {
    const juniper = defs.villager("villager.juniper");
    if (!juniper) throw new Error("no Juniper");
    const world = grid([["te.dayblossom", 2, 2]], { hour: 21 });
    const holds = () =>
      objectivesHold(new Draft(world.state, world.ctx, world.state.tick), juniper.arrival);
    world.tick(HOUR);
    expect(holds()).toBe(false);
    const day = grid([["te.dayblossom", 2, 2]], { hour: 12.5 });
    day.tick(HOUR);
    expect(day.state.counters["nectar_made"]).toBeGreaterThan(0);
    expect(objectivesHold(new Draft(day.state, day.ctx, day.state.tick), juniper.arrival)).toBe(
      true,
    );
  });
});
