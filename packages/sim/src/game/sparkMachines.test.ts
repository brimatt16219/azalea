import { balance, content, type Facing, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import type { GameContent } from "./lookups";

/**
 * v0.6 stage B, Ore and cards (docs/27-milestone-v0.6-spec.md, 5.3 and 6.3):
 * acceptance 269 to 272. Pieces stand on a strip of grass at layer 9.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 4, 8] };
const SPARK = "network.spark";
const one = (item: string, count = 1): ItemStack => ({ item, count });
const crusher = defs.tileEntityDef("te.crusher") as TileEntityDef;

/** A source that always gives, of Torque or of Spark. */
const engine = (id: string, network: string, rate: number): TileEntityDef => ({
  ...crusher,
  id,
  components: [{ kind: "networkNode", network, role: "producer", rate }],
  tags: [],
});

const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [
    ...content.tileEntities,
    engine("te.t_spark2000", SPARK, 2000),
    engine("te.t_spark20", SPARK, 20),
    engine("te.t_engine16", "network.torque", 16),
  ],
};

/** The strip with some pieces, after the third Blooming. */
function grid(pieces: [string, number, number][]): World {
  const world = World.of(
    [STRIP],
    pieces
      .filter(([def]) => defs.tileEntityDef(def))
      .map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content: TEST_CONTENT },
  );
  const tileEntities = new Map(world.zone.tileEntities);
  for (const [id, x, y] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((d) => d.id === id);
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

const proc = (world: World, x: number, y: number) => {
  const state = world.entity(x, y, Z)?.state.processor;
  if (!state) throw new Error("no machine");
  return state;
};

/** Puts things in a machine's input (and its tank) and lets it start. */
function load(
  world: World,
  x: number,
  y: number,
  input: (ItemStack | null)[],
  tank?: { fluid: string; mb: number },
): void {
  setState(world, x, y, {
    processor: { ...proc(world, x, y), in: input },
    ...(tank ? { tank } : {}),
  });
  refresh(world);
}

const made = (world: World, x: number, y: number) =>
  proc(world, x, y).out.reduce<Record<string, number>>((all, stack) => {
    if (stack) all[stack.item] = (all[stack.item] ?? 0) + stack.count;
    return all;
  }, {});

const seconds = (sec: number) => Math.ceil(sec * 20) + 2;
const s = balance.spark;

describe("the ore ladder (test 269)", () => {
  test("a chunk gives 2 grit, 3 clean grit with water and 4 crystals with brine", () => {
    const world = grid([
      ["te.t_spark2000", 0, 1],
      ["te.pulverizer", 1, 1],
      ["te.washer", 2, 1],
      ["te.chemical_bath", 3, 1],
      ["te.electric_furnace", 4, 1],
    ]);
    load(world, 1, 1, [one("item.copper_chunk")]);
    load(world, 2, 1, [one("item.copper_chunk")], { fluid: "fluid.water", mb: 1000 });
    load(world, 3, 1, [one("item.copper_chunk")], { fluid: "fluid.brine", mb: 1000 });
    expect(world.entity(1, 1, Z)?.state.spark?.share).toBe(1);
    world.tick(seconds(s.sec.bath));
    expect(made(world, 1, 1)).toEqual({ "item.copper_grit": balance.ladder.pulverizer });
    expect(made(world, 2, 1)).toEqual({ "item.copper_clean_grit": balance.ladder.washer });
    expect(made(world, 3, 1)).toEqual({ "item.copper_crystal": balance.ladder.chemicalBath });
    expect(world.entity(2, 1, Z)?.state.tank?.mb).toBe(1000 - s.washMb);
    expect(world.entity(3, 1, Z)?.state.tank?.mb).toBe(1000 - s.bathMb);

    // Each rung smelts to an ingot, iron too, with no fuel.
    for (const item of ["item.copper_crystal", "item.copper_clean_grit", "item.iron_chunk"]) {
      setState(world, 4, 1, { processor: { ...proc(world, 4, 1), out: [null] } });
      load(world, 4, 1, [one(item)]);
      world.tick(seconds(balance.furnace.smeltSec / s.furnaceSpeed));
      const ingot = item.includes("iron") ? "item.iron_ingot" : "item.copper_ingot";
      expect(made(world, 4, 1)).toEqual({ [ingot]: 1 });
    }
  });

  test("a machine at rest on a network with nothing to give shows no Spark", () => {
    const alone = grid([["te.pulverizer", 1, 1]]);
    expect(alone.entity(1, 1, Z)?.state.spark?.share).toBe(0);
    const fed = grid([
      ["te.t_spark20", 0, 1],
      ["te.pulverizer", 1, 1],
    ]);
    expect(fed.entity(1, 1, Z)?.state.spark?.share).toBe(1);
  });

  test("a washer with no water waits", () => {
    const world = grid([
      ["te.t_spark2000", 0, 1],
      ["te.washer", 1, 1],
    ]);
    load(world, 1, 1, [one("item.tin_chunk")]);
    expect(proc(world, 1, 1).recipe).toBeNull();
  });
});

describe("cards (test 270)", () => {
  function carded(cards: (ItemStack | null)[]): World {
    const world = grid([
      ["te.t_spark20", 0, 1],
      ["te.pulverizer", 1, 1],
    ]).join(
      "a",
      1.5,
      2.5,
      cards.filter((c): c is ItemStack => c !== null),
    );
    return world;
  }
  const put = (world: World, slot: number, count = 1) =>
    world.act("a", {
      type: "machineMove",
      x: 1,
      y: 1,
      z: Z,
      from: { c: "inv", slot },
      to: { c: "cards", slot: -1 },
      count,
    });

  test("a speed card works faster and asks twice the Spark; efficiency asks less", () => {
    const plain = carded([]);
    load(plain, 1, 1, [one("item.cobblestone", 9)]);
    // The pulverizer draws its 20 SP from a source of 20: a full share.
    expect(plain.entity(1, 1, Z)?.state.spark?.share).toBe(1);

    const fast = carded([one("item.speed_card")]);
    expect(put(fast, 0)).toBeUndefined();
    load(fast, 1, 1, [one("item.cobblestone", 9)]);
    expect(fast.entity(1, 1, Z)?.state.spark?.share).toBe(0.5);
    const left = (world: World) => proc(world, 1, 1).left ?? 0;
    expect(left(fast)).toBe(Math.round(((s.sec.pulverize / 2) * 20) / balance.cards.speed));
    expect(left(plain)).toBe(Math.round((s.sec.pulverize / 2) * 20));

    const lean = grid([
      ["te.t_spark20", 0, 1],
      ["te.pulverizer", 1, 1],
      ["te.pulverizer", 2, 1],
    ]).join("a", 1.5, 2.5, [one("item.efficiency_card", 2)]);
    expect(put(lean, 0, 2)).toBeUndefined();
    load(lean, 1, 1, [one("item.cobblestone", 9)]);
    load(lean, 2, 1, [one("item.cobblestone", 9)]);
    // 20 x 0.49 + 20 asked of 20.
    expect(lean.entity(2, 1, Z)?.state.spark?.share).toBeCloseTo(20 / (20 + 20 * 0.7 * 0.7), 5);
  });

  test("a capacity card doubles the slots, and cards stop at 3 in all", () => {
    const world = carded([one("item.capacity_card"), one("item.speed_card", 3)]);
    expect(put(world, 0)).toBeUndefined();
    expect(proc(world, 1, 1).in).toHaveLength(2);
    expect(proc(world, 1, 1).out).toHaveLength(4);
    expect(put(world, 1, 2)).toBeUndefined();
    expect(put(world, 1, 1)).toBe("card_full");
    // Not a card, or nothing that fits: refused.
    const wrong = carded([one("item.dirt")]);
    expect(put(wrong, 0)).toBe("wrong_card");

    // Taken out, the slots shrink back and what was in the extra slots comes to the bag.
    setState(world, 1, 1, {
      processor: { ...proc(world, 1, 1), out: [null, null, null, one("item.gravel", 4)] },
    });
    const card =
      world.entity(1, 1, Z)?.state.cards?.findIndex((c) => c?.item === "item.capacity_card") ?? -1;
    expect(
      world.act("a", {
        type: "machineMove",
        x: 1,
        y: 1,
        z: Z,
        from: { c: "cards", slot: card },
        to: { c: "inv", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
    expect(proc(world, 1, 1).out).toHaveLength(2);
    const gravel = proc(world, 1, 1).out.find((one) => one?.item === "item.gravel");
    expect(gravel?.count).toBe(4);
  });
});

describe("sides (test 271)", () => {
  /** A crank, a belt east and a funnel east into a machine; a funnel out of its far side onto a belt. */
  function line(): World {
    const world = grid([
      ["te.t_engine16", 1, 1],
      ["te.belt", 1, 2],
      ["te.funnel", 2, 2],
      ["te.pulverizer", 3, 2],
    ]);
    for (const x of [1, 2]) setState(world, x, 2, { facing: "e" as Facing });
    setState(world, 3, 2, { facing: "e" as Facing });
    refresh(world);
    return world;
  }

  test("a side set to off takes nothing; by default the back takes in and the front gives out", () => {
    const open = line();
    setState(open, 1, 2, { belt: { items: [one("item.cobblestone", 3)] } });
    refresh(open);
    open.tick(80);
    // Its west side (the back, from facing east) takes from the funnel.
    expect(open.entity(1, 2, Z)?.state.belt?.items).toEqual([]);

    const shut = line().join("a", 3.5, 3.5);
    expect(
      shut.act("a", { type: "sides", x: 3, y: 2, z: Z, sides: ["in", "out", "in", "off"] }),
    ).toBeUndefined();
    setState(shut, 1, 2, { belt: { items: [one("item.cobblestone", 3)] } });
    refresh(shut);
    shut.tick(80);
    expect(shut.entity(1, 2, Z)?.state.belt?.items).toEqual([one("item.cobblestone", 3)]);
    expect(proc(shut, 3, 2).in.every((stack) => stack === null)).toBe(true);
  });

  test("output leaves only by an out or both side", () => {
    const world = grid([
      ["te.t_engine16", 4, 1],
      ["te.pulverizer", 1, 2],
      ["te.funnel", 2, 2],
      ["te.belt", 3, 2],
      ["te.belt", 4, 2],
    ]).join("a", 1.5, 3.5);
    for (const x of [2, 3, 4]) setState(world, x, 2, { facing: "e" as Facing });
    // The machine faces north: its east side takes in, so its output stays.
    setState(world, 1, 2, {
      facing: "n" as Facing,
      processor: { ...proc(world, 1, 2), out: [one("item.gravel", 2), null] },
    });
    refresh(world);
    world.tick(80);
    expect(proc(world, 1, 2).out[0]).toEqual(one("item.gravel", 2));
    // Set to give on the east, it goes out onto the belt.
    world.act("a", { type: "sides", x: 1, y: 2, z: Z, sides: ["in", "out", "in", "in"] });
    refresh(world);
    world.tick(80);
    expect(proc(world, 1, 2).out.every((stack) => stack === null)).toBe(true);
  });
});

describe("materials (test 272)", () => {
  test("the alloy smelter makes steel and conductive alloy; the mixer makes brine; the centrifuge spark dust", () => {
    const world = grid([
      ["te.t_spark2000", 0, 1],
      ["te.alloy_smelter", 1, 1],
      ["te.centrifuge", 0, 2],
      ["te.t_engine16", 4, 1],
      ["te.mixer", 5, 1],
    ]);
    load(world, 1, 1, [one("item.iron_ingot"), one("item.charcoal", 2)]);
    load(world, 0, 2, [one("item.dust", 30)]);
    load(world, 5, 1, [one("item.salt")], { fluid: "fluid.water", mb: 1000 });
    world.tick(seconds(s.sec.alloy));
    expect(made(world, 1, 1)).toEqual({ "item.steel_ingot": 1 });
    expect(world.entity(5, 1, Z)?.state.tank).toEqual({
      fluid: "fluid.brine",
      mb: balance.mixer.brineMb,
    });
    setState(world, 1, 1, { processor: { ...proc(world, 1, 1), out: [null] } });
    load(world, 1, 1, [one("item.copper_ingot"), one("item.spark_dust", 2)]);
    world.tick(seconds(s.sec.alloy));
    expect(made(world, 1, 1)["item.conductive_alloy"]).toBe(1);
    world.tick(seconds(s.sec.spin * 30));
    expect(made(world, 0, 2)["item.sand"]).toBe(30);
    expect(made(world, 0, 2)["item.spark_dust"] ?? 0).toBeGreaterThan(0);
  });
});

describe("the Logistics capstone (test 296)", () => {
  // A washer run by a machine switch at (1,2), fed by a not gate at (1,3) facing
  // north, whose back is a lever at (1,4): the lever off, the gate gives 15.
  // Without logic the washer stands alone and runs as any machine does.
  function line(logic: boolean): World {
    const world = grid([
      ["te.t_spark2000", 0, 1],
      ["te.washer", 1, 1],
      ...(logic
        ? ([
            ["te.machine_switch", 1, 2],
            ["te.not_gate", 1, 3],
            ["te.lever", 1, 4],
          ] as [string, number, number][])
        : []),
    ]);
    if (logic) setState(world, 1, 3, { facing: "n" });
    // A pass of signals turns the switch on before the washer starts.
    world.tick(seconds(balance.signals.everySec * 2));
    return world;
  }
  const laddered = (world: World) => world.state.counters["laddered"] ?? 0;

  test("a chunk washed by a line with a sensor and a gate, with nobody near, counts", () => {
    const world = line(true);
    load(world, 1, 1, [one("item.copper_chunk", 3)], { fluid: "fluid.water", mb: 4000 });
    world.tick(seconds(s.sec.wash * 3 + 2));
    expect(laddered(world)).toBe(3);
    expect(world.state.counters["laddered:te.washer"]).toBe(3);
  });

  test("a line with no logic, or a player watching, counts nothing", () => {
    const plain = line(false);
    load(plain, 1, 1, [one("item.copper_chunk", 2)], { fluid: "fluid.water", mb: 4000 });
    plain.tick(seconds(s.sec.wash * 2 + 2));
    expect(made(plain, 1, 1)["item.copper_clean_grit"]).toBeGreaterThan(0);
    expect(laddered(plain)).toBe(0);

    const watched = line(true).join("a", 3.5, 2.5);
    load(watched, 1, 1, [one("item.copper_chunk", 2)], { fluid: "fluid.water", mb: 4000 });
    watched.tick(seconds(s.sec.wash * 2 + 2));
    expect(laddered(watched)).toBe(0);
  });
});

describe("Spark gear (5.9)", () => {
  // A pulverizer at (1,1) on no network; the thrower stands at (4,1) facing west.
  function home(accessories: (ItemStack | null)[]): World {
    const world = grid([["te.pulverizer", 1, 1]]).join("a", 4.5, 1.5, [one("item.charge_glove")]);
    world.patch("a", { aim: { dx: -1, dy: 0 }, accessories });
    return world;
  }
  const glove = (world: World) =>
    world.act("a", {
      type: "useItem",
      slot: world.player("a").inventory.findIndex((one) => one?.item === "item.charge_glove"),
    });
  const wait = seconds(balance.foundryIsland.gloveWaitSec);

  test("the glove waits between throws at home; the battery belt throws twice first", () => {
    const plain = home([null, null, null]);
    expect(glove(plain)).toBeUndefined();
    expect(glove(plain)).toBe("not_ready");

    const belted = home([one("item.battery_belt"), null, null]);
    expect(glove(belted)).toBeUndefined();
    expect(glove(belted)).toBeUndefined();
    expect(glove(belted)).toBe("not_ready");
    belted.tick(wait);
    expect(glove(belted)).toBeUndefined();
    expect(glove(belted)).toBeUndefined();
  });
});
