import { balance, content, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs, stacks, type WorldOptions } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type TileEntity } from "../world/tileEntities";
import { objectivesHold } from "./almanac";
import { Draft } from "./draft";
import type { GameContent } from "./lookups";

/**
 * v0.6 stage A, Spark (docs/27-milestone-v0.6-spec.md, 6.1 and 6.2):
 * acceptance 263 to 268. Pieces stand on a strip of grass at layer 9.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 4, 8] };
const SPARK = "network.spark";

const crusher = defs.tileEntityDef("te.crusher");
if (!crusher) throw new Error("no crusher");

/** A machine on Spark: the crusher's processor, drawing `rate` SP while it runs. */
function mill(id: string, rate: number): TileEntityDef {
  return {
    ...(crusher as TileEntityDef),
    id,
    components: [
      ...(crusher as TileEntityDef).components.filter((one) => one.kind !== "networkNode"),
      { kind: "networkNode", network: SPARK, role: "consumer", rate },
    ],
    tags: ["spark"],
  };
}

/** A source that always gives, of Torque or of Spark. */
function engine(id: string, network: string, rate: number): TileEntityDef {
  return {
    ...(crusher as TileEntityDef),
    id,
    components: [{ kind: "networkNode", network, role: "producer", rate }],
    tags: [],
  };
}

const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [
    ...content.tileEntities,
    mill("te.t_mill", 50),
    mill("te.t_hungry", 512),
    engine("te.t_engine16", "network.torque", 16),
    engine("te.t_engine8", "network.torque", 8),
    engine("te.t_spark100", SPARK, 100),
    engine("te.t_spark2000", SPARK, 2000),
  ],
};

/** The strip with some pieces, after the third Blooming. */
function grid(
  pieces: [string, number, number][],
  options: WorldOptions = {},
  boxes: Box[] = [],
): World {
  const known = pieces.filter(([def]) => defs.tileEntityDef(def));
  const world = World.of(
    [STRIP, ...boxes],
    known.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content: TEST_CONTENT, ...options },
  );
  // The test's own pieces, which the shipped content does not know.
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

/** Puts chunks in a machine and lets it start. */
function load(world: World, x: number, y: number, count = 10): void {
  const proc = world.entity(x, y, Z)?.state.processor;
  if (!proc) throw new Error("no machine");
  setState(world, x, y, {
    processor: { ...proc, in: [{ item: "item.copper_chunk", count }] },
  });
  refresh(world);
}

const spark = (world: World, x: number, y: number) => world.entity(x, y, Z)?.state.spark?.share;
const store = (world: World, x: number, y: number) => world.entity(x, y, Z)?.state.store;

describe("generators (tests 263, 267)", () => {
  test("a dynamo on 16 TU gives 32 SP; at a Torque share of 0.5 it gives 16", () => {
    const full = grid([
      ["te.t_engine16", 0, 2],
      ["te.dynamo", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    expect(full.entity(1, 2, Z)?.state.torque?.share).toBe(1);
    expect(store(full, 2, 2)?.rate).toBe(balance.spark.source.dynamo);
    const half = grid([
      ["te.t_engine8", 0, 2],
      ["te.dynamo", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    expect(half.entity(1, 2, Z)?.state.torque?.share).toBe(0.5);
    expect(store(half, 2, 2)?.rate).toBe(balance.spark.source.dynamo / 2);
  });

  test("a dynamo with no Torque gives nothing", () => {
    const world = grid([
      ["te.dynamo", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    expect(store(world, 2, 2)?.rate ?? 0).toBe(0);
    expect(spark(world, 1, 2)).toBe(0);
  });

  test("a solar panel follows the hour and the weather", () => {
    const solar = balance.spark.source.solar;
    const at = (hour: number, weather: string) => {
      const world = grid(
        [
          ["te.solar_panel", 1, 2],
          ["te.copper_capacitor", 2, 2],
        ],
        { hour, weather },
      );
      return store(world, 2, 2)?.rate ?? 0;
    };
    expect(at(12, "weather.clear")).toBe(solar);
    expect(at(12, "weather.windy")).toBe(solar / 2);
    expect(at(12, "weather.rain")).toBe(0);
    expect(at(22, "weather.clear")).toBe(0);
  });

  test("a solar panel stops as the evening comes, and gives more in the Trade Winds", () => {
    const world = grid(
      [
        ["te.solar_panel", 1, 2],
        ["te.copper_capacitor", 2, 2],
      ],
      { hour: 18.99 },
    );
    expect(store(world, 2, 2)?.rate).toBe(balance.spark.source.solar);
    world.tick(balance.time.ticksPerHour / 50);
    expect(store(world, 2, 2)?.rate ?? 0).toBe(0);
    const windy = grid([
      ["te.solar_panel", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    windy.state = { ...windy.state, sky: { ...windy.state.sky, region: "region.trade_winds" } };
    refresh(windy);
    expect(store(windy, 2, 2)?.rate).toBe(balance.spark.source.solar * 1.25);
  });

  test("a stirling burns its fuel by time, and only while something wants Spark", () => {
    const world = grid([["te.stirling", 1, 2]]);
    setState(world, 1, 2, { container: { slots: [{ item: "item.charcoal", count: 2 }] } });
    refresh(world);
    // Nothing on its network wants Spark: the charcoal waits.
    expect(world.entity(1, 2, Z)?.state.container?.slots[0]?.count).toBe(2);

    const used = grid([
      ["te.stirling", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    setState(used, 1, 2, { container: { slots: [{ item: "item.charcoal", count: 2 }] } });
    refresh(used);
    expect(used.entity(1, 2, Z)?.state.container?.slots[0]?.count).toBe(1);
    expect(store(used, 2, 2)?.rate).toBe(balance.spark.source.stirling);
    const burn = balance.spark.burn["item.charcoal"] ?? 0;
    used.tick(burn * 20);
    expect(used.entity(1, 2, Z)?.state.container?.slots[0] ?? null).toBeNull();
    expect(store(used, 2, 2)?.rate).toBe(balance.spark.source.stirling);
    used.tick(burn * 20);
    expect(store(used, 2, 2)?.rate ?? 0).toBe(0);
    expect(store(used, 2, 2)?.stored).toBeCloseTo(balance.spark.source.stirling * burn * 2, 0);
  });
});

describe("caps and transformers (test 264)", () => {
  test("a network's share is capped by its lowest-tier conduit", () => {
    const world = grid([
      ["te.t_spark2000", 0, 2],
      ["te.iron_cable", 1, 2],
      ["te.copper_cable", 2, 2],
      ["te.t_hungry", 3, 2],
    ]);
    load(world, 3, 2);
    expect(spark(world, 3, 2)).toBeCloseTo(balance.spark.tierCap[0] / 512, 6);
    // With iron alone the network carries all 512.
    const iron = grid([
      ["te.t_spark2000", 0, 2],
      ["te.iron_cable", 1, 2],
      ["te.iron_cable", 2, 2],
      ["te.t_hungry", 3, 2],
    ]);
    load(iron, 3, 2);
    expect(spark(iron, 3, 2)).toBe(1);
  });

  test("a transformer passes up to the lower cap between two networks", () => {
    const world = grid([
      ["te.t_spark2000", 0, 2],
      ["te.iron_cable", 1, 2],
      ["te.transformer_low", 2, 2],
      ["te.iron_cable", 3, 2],
      ["te.t_hungry", 4, 2],
    ]);
    load(world, 4, 2);
    expect(spark(world, 4, 2)).toBeCloseTo(balance.spark.tierCap[0] / 512, 6);
    const high = grid([
      ["te.t_spark2000", 0, 2],
      ["te.iron_cable", 1, 2],
      ["te.transformer_high", 2, 2],
      ["te.iron_cable", 3, 2],
      ["te.t_hungry", 4, 2],
    ]);
    load(high, 4, 2);
    expect(spark(high, 4, 2)).toBe(1);
  });
});

describe("wires (test 265)", () => {
  const spool = (tier: string) => stacks(`item.${tier}_spool`, 4);
  const wire = (world: World, from: number, to: number) =>
    world.act("a", {
      type: "wire",
      from: { x: from, y: 2, z: Z },
      to: { x: to, y: 2, z: Z },
    });

  test("a wire strings within its span with a clear line, and joins the two networks", () => {
    const span = balance.spark.span[0] ?? 12;
    const world = grid([
      ["te.t_spark100", 0, 2],
      ["te.copper_connector", 1, 2],
      ["te.copper_connector", 1 + span, 2],
      ["te.t_mill", 2 + span, 2],
    ]).join("a", span + 0.5, 1.5, spool("copper"));
    load(world, 2 + span, 2);
    expect(spark(world, 2 + span, 2)).toBe(0);
    expect(wire(world, 1, 1 + span)).toBeUndefined();
    expect(world.has("a", "item.copper_spool")).toBe(3);
    expect(world.entity(1, 2, Z)?.state.wires).toEqual([{ x: 1 + span, y: 2, z: Z }]);
    expect(world.state.counters["wires"]).toBe(1);
    expect(spark(world, 2 + span, 2)).toBe(1);
    // The spool's use again cuts it, and the spool comes back.
    expect(wire(world, 1, 1 + span)).toBeUndefined();
    expect(world.has("a", "item.copper_spool")).toBe(4);
    expect(spark(world, 2 + span, 2)).toBe(0);
  });

  test("refused at span plus one, through a block, and on another tier", () => {
    const span = balance.spark.span[0] ?? 12;
    const far = grid([
      ["te.copper_connector", 1, 2],
      ["te.copper_connector", 2 + span, 2],
    ]).join("a", span + 1.5, 1.5, spool("copper"));
    expect(wire(far, 1, 2 + span)).toBe("too_far");

    // A cobblestone on the line between the two tops.
    const walled = grid(
      [
        ["te.copper_connector", 1, 2],
        ["te.copper_connector", 6, 2],
      ],
      {},
      [{ block: "block.cobblestone", from: [3, 2, 9], to: [3, 2, 9] }],
    ).join("a", 5.5, 1.5, spool("copper"));
    expect(wire(walled, 1, 6)).toBe("no_line");

    const iron = grid([
      ["te.iron_connector", 1, 2],
      ["te.iron_connector", 6, 2],
    ]).join("a", 5.5, 1.5, spool("copper"));
    expect(wire(iron, 1, 6)).toBe("wrong_tier");
  });

  test("a connector stands on a pole, and carries the line down to what is beside the pole", () => {
    const world = grid([
      ["te.t_spark100", 0, 2],
      ["te.wood_pole", 1, 2],
      ["te.wood_pole", 6, 2],
      ["te.t_mill", 7, 2],
    ]).join("a", 5.5, 1.5, [...stacks("item.copper_connector", 2), ...spool("copper")]);
    expect(world.act("a", { type: "place", slot: 0, x: 1, y: 2, z: Z + 1 })).toBeUndefined();
    expect(world.act("a", { type: "place", slot: 0, x: 6, y: 2, z: Z + 1 })).toBeUndefined();
    load(world, 7, 2);
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(
      world.act("a", {
        type: "wire",
        from: { x: 1, y: 2, z: Z + 1 },
        to: { x: 6, y: 2, z: Z + 1 },
      }),
    ).toBeUndefined();
    expect(spark(world, 7, 2)).toBe(1);
  });

  test("breaking a connector cuts its wires and drops their spools", () => {
    const world = grid([
      ["te.copper_connector", 1, 2],
      ["te.copper_connector", 4, 2],
    ]).join("a", 3.5, 1.5, spool("copper"));
    expect(wire(world, 1, 4)).toBeUndefined();
    world.patch("a", { inventory: world.player("a").inventory.map(() => null) });
    world.act("a", { type: "breakStart", x: 4, y: 2, z: Z });
    world.ticksUntil(() => world.entity(4, 2, Z) === undefined, 2000);
    expect(world.entity(1, 2, Z)?.state.wires).toBeUndefined();
    world.tick(5);
    expect(world.onGround("item.copper_spool") + world.has("a", "item.copper_spool")).toBe(1);
  });
});

describe("capacitors (test 266)", () => {
  test("a capacitor fills from surplus", () => {
    const world = grid([
      ["te.t_spark100", 0, 2],
      ["te.copper_capacitor", 1, 2],
      ["te.t_mill", 2, 2],
    ]);
    load(world, 2, 2);
    expect(spark(world, 2, 2)).toBe(1);
    expect(store(world, 1, 2)?.rate).toBe(50);
  });

  test("keeps a machine at full share until it is empty, and a frozen gap counts nothing", () => {
    const world = grid([
      ["te.copper_capacitor", 1, 2],
      ["te.t_mill", 2, 2],
    ]);
    setState(world, 1, 2, { store: { stored: 1000, rate: 0 } });
    load(world, 2, 2);
    expect(spark(world, 2, 2)).toBe(1);
    expect(store(world, 1, 2)?.rate).toBe(-50);
    world.tick(100);
    // A gap the zone was frozen for: every timer waits it out (D-110).
    const gap = 1000;
    world.state = {
      ...world.state,
      tick: world.state.tick + gap,
      zones: {
        ...world.state.zones,
        [HOME]: {
          ...world.zone,
          events: world.zone.events.map((one) => ({ ...one, atTick: one.atTick + gap })),
        },
      },
    };
    refresh(world);
    expect(store(world, 1, 2)?.stored).toBeCloseTo(750, 0);
    expect(spark(world, 2, 2)).toBe(1);
    const left = world.ticksUntil(() => spark(world, 2, 2) === 0, 1000);
    expect(left).toBeGreaterThanOrEqual(299);
    expect(left).toBeLessThanOrEqual(301);
  });
});

describe("Volt (test 268)", () => {
  test("arrives once a Spark generator has run", () => {
    const volt = defs.villager("villager.volt");
    if (!volt) throw new Error("no Volt");
    const world = grid([
      ["te.stirling", 1, 2],
      ["te.copper_capacitor", 2, 2],
    ]);
    const holds = () =>
      objectivesHold(new Draft(world.state, world.ctx, world.state.tick), volt.arrival);
    expect(holds()).toBe(false);
    setState(world, 1, 2, { container: { slots: [{ item: "item.charcoal", count: 1 }] } });
    refresh(world);
    expect(world.state.counters["spark_runs"]).toBe(1);
    expect(holds()).toBe(true);
  });
});
