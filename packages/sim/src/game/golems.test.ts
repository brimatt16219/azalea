import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { stacks, World } from "../testing/game";
import { makeZone } from "../testing/zones";
import type { ItemStack } from "../world/tileEntities";
import type { Golem } from "./state";

/**
 * Golems (docs/30-milestone-v0.9-spec.md 5.5 and 6.5, D-362; acceptance 390,
 * 391, 392 and 396).
 */

const Z = 9;
const BENCH = { x: 2, y: 2, z: Z };
const FLAG = { x: 7, y: 3, z: Z };
const PUT = { x: 2, y: 6, z: Z };
const TAKE = { x: 2, y: 9, z: Z };
const POOL = { x: 4, y: 1, z: Z };
const TURNIP = content.species.find((one) => one.id === "species.turnip");
const STAGES = TURNIP?.kind === "crop" ? TURNIP.stages : 4;
const SEC = 20;

/** A lawn with a 5 x 5 field, a bench, a flag, a take and a put chest and a pool. */
type Piece = { def: string; at: [number, number, number] };
type Box = Parameters<typeof World.of>[0][number];

function farm(extra: Piece[] = [], hour = 8, boxes: Box[] = []) {
  const w = World.of(
    [
      { block: "block.grass", from: [0, 0, 8], to: [16, 16, 8] },
      { block: "block.farmland", from: [5, 5, 8], to: [9, 9, 8] },
      ...boxes,
    ],
    [
      { def: "te.golem_bench", at: [BENCH.x, BENCH.y, BENCH.z] },
      { def: "te.field_flag", at: [FLAG.x, FLAG.y, FLAG.z] },
      { def: "te.wood_chest", at: [PUT.x, PUT.y, PUT.z] },
      { def: "te.wood_chest", at: [TAKE.x, TAKE.y, TAKE.z] },
      { def: "te.stone_pool", at: [POOL.x, POOL.y, POOL.z] },
      ...extra,
    ],
    { hour },
  );
  w.state = { ...w.state, flags: { ...w.state.flags, "bloom.3": true } };
  w.setState(POOL.x, POOL.y, POOL.z, { store: { stored: 5_000, rate: 0 } });
  w.join("a", BENCH.x + 0.5, BENCH.y + 1.5);
  return w;
}

function give(w: World, items: ItemStack[]) {
  const inventory = w.player("a").inventory.slice();
  items.forEach((stack, i) => (inventory[i] = stack));
  w.patch("a", { inventory });
}

/** Builds a golem of a body and a job on the bench, and sets it to the farm. */
function build(w: World, body: string, job: string, power = "nectar") {
  give(w, [...stacks(`item.golem_body_${body}`), ...stacks(`item.golem_core_${job}_${power}`)]);
  expect(w.act("a", { type: "golemBuild", ...BENCH, body: 0, core: 1 })).toBeUndefined();
  const golem = w.state.golems?.at(-1);
  if (!golem) throw new Error("no golem");
  expect(
    w.act("a", { type: "golemSet", golem: golem.id, flags: [FLAG], take: [TAKE], put: [PUT] }),
  ).toBeUndefined();
  return golem.id;
}

const golemOf = (w: World, id: string): Golem => {
  const found = w.state.golems?.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
};

function slotsAt(w: World, cell: { x: number; y: number; z: number }) {
  return w.entity(cell.x, cell.y, cell.z)?.state.container?.slots ?? [];
}

const inChest = (w: World, cell: { x: number; y: number; z: number }, item: string) =>
  slotsAt(w, cell).reduce((sum, stack) => sum + (stack?.item === item ? stack.count : 0), 0);

function fill(w: World, cell: { x: number; y: number; z: number }, items: ItemStack[]) {
  const slots: (ItemStack | null)[] = Array<null>(27).fill(null);
  items.forEach((stack, i) => (slots[i] = stack));
  w.setState(cell.x, cell.y, cell.z, { container: { slots } });
}

/** Turnips on every farmland cell, as pieces for `farm`. */
function cropPieces(): Piece[] {
  const pieces: Piece[] = [];
  for (let y = 5; y <= 9; y++)
    for (let x = 5; x <= 9; x++) pieces.push({ def: "te.crop_turnip", at: [x, y, Z] });
  return pieces;
}

/** Sets every turnip to a stage. */
function crops(w: World, stage: number) {
  for (let y = 5; y <= 9; y++)
    for (let x = 5; x <= 9; x++) w.setState(x, y, Z, { growable: { stage, thirsty: false } });
}

function removeEntity(w: World, cell: { x: number; y: number; z: number }) {
  const tileEntities = new Map(w.zone.tileEntities);
  tileEntities.delete(`${cell.x},${cell.y},${cell.z}`);
  w.state = { ...w.state, zones: { ...w.state.zones, home: { ...w.zone, tileEntities } } };
}

describe("building (5.5, acceptance 392)", () => {
  test("a body and a core make a golem; a body refuses a job above it; the cap follows the buds", () => {
    const w = farm([{ def: "te.golem_bench", at: [2, 12, Z] }]);
    give(w, [...stacks("item.golem_body_clay"), ...stacks("item.golem_core_build_nectar")]);
    expect(w.act("a", { type: "golemBuild", ...BENCH, body: 0, core: 1 })).toBe("wrong_body");
    give(w, [...stacks("item.golem_body_iron"), ...stacks("item.golem_core_build_nectar")]);
    expect(w.act("a", { type: "golemBuild", ...BENCH, body: 0, core: 1 })).toBeUndefined();
    expect(w.state.counters["golems:iron"]).toBe(1);
    give(w, [...stacks("item.golem_body_clay"), ...stacks("item.golem_core_harvest_nectar")]);
    expect(w.act("a", { type: "golemBuild", ...BENCH, body: 0, core: 1 })).toBe("busy");

    // Fill the world to its cap with golems on other benches.
    const one = golemOf(w, "golem.1");
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        ...one,
        id: `golem.${i + 1}`,
        bench: { x: 20 + i, y: 0, z: Z },
      }));
    const second = { x: 2, y: 12, z: Z };
    w.state = { ...w.state, golems: many(balance.golems.caps[0] ?? 8) };
    w.patch("a", { body: { ...w.player("a").body, x: second.x + 0.5, y: second.y + 1.5 } });
    expect(w.act("a", { type: "golemBuild", ...second, body: 0, core: 1 })).toBe("golem_cap");
    w.state = { ...w.state, buds: 2 };
    expect(w.act("a", { type: "golemBuild", ...second, body: 0, core: 1 })).toBeUndefined();
  });

  test("recalled, its body, its core and its load come back to the bag", () => {
    const w = farm();
    const id = build(w, "clay", "carry");
    expect(w.act("a", { type: "golemRecall", golem: id })).toBeUndefined();
    expect(w.state.golems ?? []).toHaveLength(0);
    expect(w.has("a", "item.golem_body_clay")).toBe(1);
    expect(w.has("a", "item.golem_core_carry_nectar")).toBe(1);
  });
});

describe("the jobs (5.5, acceptance 390)", () => {
  test("390: a harvest golem takes ripe crops into its put chest", () => {
    const w = farm(cropPieces());
    crops(w, STAGES);
    build(w, "clay", "harvest");
    w.tick(60 * SEC);
    expect(inChest(w, PUT, "item.turnip")).toBeGreaterThan(0);
    expect(w.state.counters["golem_jobs:harvest"]).toBeGreaterThanOrEqual(5);
  });

  test("390: a plant golem sows seeds from its take chest on empty farmland", () => {
    const w = farm();
    fill(w, TAKE, stacks("item.turnip_seeds", 30));
    build(w, "clay", "plant");
    w.tick(60 * SEC);
    let planted = 0;
    for (let y = 5; y <= 9; y++)
      for (let x = 5; x <= 9; x++) if (w.entity(x, y, Z)?.def === "te.crop_turnip") planted++;
    expect(planted).toBeGreaterThanOrEqual(10);
    expect(inChest(w, TAKE, "item.turnip_seeds")).toBeLessThan(30);
  });

  test("390: a water golem wets the farmland under its crops", () => {
    const w = farm(cropPieces());
    crops(w, 1);
    build(w, "clay", "water");
    w.tick(30 * SEC);
    expect(w.block(7, 7, 8)).toBe("block.farmland_wet");
  });

  test("390: a chop golem fells a grown tree and plants a sapling where it stood", () => {
    const w = farm([], 8, [{ block: "block.heartwood_log", from: [11, 4, Z], to: [11, 4, Z + 3] }]);
    fill(w, TAKE, stacks("item.sapling", 2));
    build(w, "copper", "chop");
    w.tick(20 * SEC);
    expect(w.block(11, 4, Z)).toBeUndefined();
    expect(w.entity(11, 4, Z)?.def).toBe("te.sapling");
    w.tick(20 * SEC);
    expect(inChest(w, PUT, "item.heartwood_log")).toBe(4);
  });

  test("390: a feed golem fills a feeder from its take chest", () => {
    const w = farm([{ def: "te.feeder", at: [11, 6, Z] }]);
    fill(w, TAKE, stacks("item.hay", 10));
    build(w, "clay", "feed");
    w.tick(20 * SEC);
    expect(inChest(w, { x: 11, y: 6, z: Z }, "item.hay")).toBe(10);
  });

  test("390: a carry golem moves what its take chest holds into its put chest, a stack at a time", () => {
    const w = farm();
    fill(w, TAKE, [...stacks("item.pebble", 10), ...stacks("item.twig", 5)]);
    build(w, "copper", "carry");
    w.tick(30 * SEC);
    expect(inChest(w, PUT, "item.pebble")).toBe(10);
    expect(inChest(w, PUT, "item.twig")).toBe(5);
    expect(slotsAt(w, TAKE).every((stack) => stack === null)).toBe(true);
    // Each delivery is a carry job, the count the Almanac's carry line reads (D-373).
    expect(w.state.counters["golem_jobs:carry"]).toBeGreaterThan(0);
  });
});

describe("resting (6.5, acceptance 391)", () => {
  test("391: with no power it rests at its bench and says why", () => {
    const w = farm(cropPieces());
    crops(w, STAGES);
    w.setState(POOL.x, POOL.y, POOL.z, { store: { stored: 0, rate: 0 } });
    const id = build(w, "clay", "harvest");
    w.tick(5 * SEC);
    expect(golemOf(w, id).why).toBe("no_power");
    expect(w.state.counters["golem_jobs:harvest"]).toBeUndefined();
  });

  test("391: with nothing to do, a full put chest or no way there, it says so", () => {
    const w = farm(cropPieces());
    crops(w, 1);
    const id = build(w, "clay", "harvest");
    w.tick(5 * SEC);
    expect(golemOf(w, id).why).toBe("nothing");

    crops(w, STAGES);
    fill(
      w,
      PUT,
      Array.from({ length: 27 }, () => ({ item: "item.cobblestone", count: 64 })),
    );
    w.tick(30 * SEC);
    expect(golemOf(w, id).why).toBe("full");
    // What it carries stays with it.
    expect(golemOf(w, id).carry.some((stack) => stack?.item === "item.turnip")).toBe(true);
  });

  test("391: no path to its work sends it home", () => {
    // A wall round the field, three high.
    const wall = (from: [number, number], to: [number, number]): Box => ({
      block: "block.cobblestone",
      from: [from[0], from[1], Z],
      to: [to[0], to[1], Z + 2],
    });
    const w = farm(cropPieces(), 8, [
      wall([4, 4], [10, 4]),
      wall([4, 10], [10, 10]),
      wall([4, 4], [4, 10]),
      wall([10, 4], [10, 10]),
    ]);
    crops(w, STAGES);
    const id = build(w, "clay", "harvest");
    w.tick(5 * SEC);
    expect(golemOf(w, id).why).toBe("no_path");
  });

  test("391: from 22:00 it sleeps at its bench", () => {
    const w = farm(cropPieces(), 23);
    crops(w, STAGES);
    const id = build(w, "clay", "harvest");
    w.tick(5 * SEC);
    expect(golemOf(w, id).why).toBe("asleep");
  });

  test("391: a bench broken under it lets its body, core and load fall there", () => {
    const w = farm();
    const id = build(w, "clay", "carry");
    removeEntity(w, BENCH);
    // Away from the bench, so nothing is picked up.
    w.patch("a", { body: { ...w.player("a").body, x: 14.5, y: 14.5 } });
    w.tick(15 * SEC);
    expect(w.state.golems?.find((one) => one.id === id)).toBeUndefined();
    expect(w.onGround("item.golem_body_clay")).toBe(1);
    expect(w.onGround("item.golem_core_carry_nectar")).toBe(1);
  });
});

describe("a golem crew (acceptance 396)", () => {
  test("396: a harvest and a plant golem keep a field through banked time", () => {
    const w = farm([...cropPieces(), { def: "te.golem_bench", at: [8, 1, Z] }]);
    crops(w, STAGES);
    fill(w, TAKE, stacks("item.turnip_seeds", 40));
    build(w, "clay", "harvest");
    w.patch("a", { body: { ...w.player("a").body, x: 8.5, y: 2.5 } });
    give(w, [...stacks("item.golem_body_wood"), ...stacks("item.golem_core_plant_nectar")]);
    expect(w.act("a", { type: "golemBuild", x: 8, y: 1, z: Z, body: 0, core: 1 })).toBeUndefined();
    expect(
      w.act("a", { type: "golemSet", golem: "golem.2", flags: [FLAG], take: [TAKE], put: [PUT] }),
    ).toBeUndefined();
    expect(w.step({ type: "leave", profileId: "a" })).toBeUndefined();
    w.catchUp(balance.time.ticksPerHour * 6);
    // Every ripe turnip was taken, and the field sown again behind it.
    expect(w.state.counters["golem_jobs:harvest"]).toBeGreaterThanOrEqual(25);
    expect(w.state.counters["golem_jobs:plant"]).toBeGreaterThanOrEqual(25);
    expect(inChest(w, PUT, "item.turnip")).toBeGreaterThanOrEqual(25);
    let sown = 0;
    for (let y = 5; y <= 9; y++)
      for (let x = 5; x <= 9; x++) if (w.entity(x, y, Z)?.def === "te.crop_turnip") sown++;
    expect(sown).toBeGreaterThanOrEqual(20);
  });
});

describe("crafting, building and program cards (D-363, acceptance 390)", () => {
  test("390: a craft golem makes its recipe from its take chests into its put chest", () => {
    const w = farm();
    fill(w, TAKE, [...stacks("item.twig", 6), ...stacks("item.linen", 3)]);
    const id = build(w, "copper", "craft");
    expect(
      w.act("a", {
        type: "golemSet",
        golem: id,
        flags: [],
        take: [TAKE],
        put: [PUT],
        recipe: "recipe.field_flag",
      }),
    ).toBeUndefined();
    w.tick(40 * SEC);
    expect(inChest(w, PUT, "item.field_flag")).toBe(6);
    expect(inChest(w, TAKE, "item.twig")).toBe(0);
    expect(w.state.counters["golem_jobs:craft"]).toBe(3);
  });

  test("390: a craft golem's recipe is refused on another job, and a clay body cannot craft", () => {
    const w = farm();
    const id = build(w, "copper", "carry");
    const set = { type: "golemSet", golem: id, flags: [], take: [TAKE], put: [PUT] } as const;
    expect(w.act("a", { ...set, recipe: "recipe.field_flag" })).toBe("not_allowed");
    give(w, [...stacks("item.golem_body_clay"), ...stacks("item.golem_core_craft_nectar")]);
    expect(
      w.act("a", { type: "golemBuild", x: 2, y: 12, z: Z, body: 0, core: 1 }),
    ).not.toBeUndefined();
  });

  test("390: a build golem lays its ghost's missing blocks from its take chest, lowest first", () => {
    const w = farm([{ def: "te.field_flag", at: [12, 13, Z] }]);
    const cells = [0, 1, 2].map((dx) => ({ dx, dy: 0, dz: 0, block: "block.cobblestone" }));
    w.state = {
      ...w.state,
      ghosts: [
        {
          id: 1,
          name: "wall",
          code: "ABCDEFGH",
          by: "a",
          zone: "home",
          at: { x: 11, y: 12, z: Z },
          turn: 0,
          data: { size: [3, 2, 1], cells },
        },
      ],
    };
    fill(w, TAKE, stacks("item.cobblestone", 10));
    const id = build(w, "iron", "build");
    w.act("a", {
      type: "golemSet",
      golem: id,
      flags: [{ x: 12, y: 13, z: Z }],
      take: [TAKE],
      put: [PUT],
    });
    w.tick(40 * SEC);
    for (const x of [11, 12, 13]) expect(w.block(x, 12, Z)).toBe("block.cobblestone");
    // What it took and did not lay stays with it or in the chest.
    const carried = golemOf(w, id).carry.reduce((sum, stack) => sum + (stack?.count ?? 0), 0);
    expect(inChest(w, TAKE, "item.cobblestone") + carried).toBe(7);
    expect(w.state.counters["golem_jobs:build"]).toBe(3);
  });

  test("a program card is written at a Scribe's Table and a golem runs its steps in a loop", () => {
    const w = farm([{ def: "te.scribes_table", at: [3, 4, Z] }]);
    fill(w, TAKE, stacks("item.pebble", 20));
    const id = build(w, "copper", "carry");
    give(w, stacks("item.program_card"));
    const steps = [
      { op: "take", item: "item.pebble", count: 3 },
      { op: "put", if: { kind: "count", item: "item.pebble", below: 6 } },
    ] as const;
    const table = { x: 3, y: 4, z: Z };
    expect(w.act("a", { type: "programWrite", ...table, slot: 0, steps: [] })).toBe("not_allowed");
    expect(
      w.act("a", { type: "programWrite", ...table, slot: 0, steps: [{ op: "go", flag: 9 }] }),
    ).toBe("not_allowed");
    expect(w.act("a", { type: "programWrite", ...table, slot: 0, steps })).toBeUndefined();
    expect(w.player("a").inventory[0]?.inst).toEqual({ program: steps });
    expect(
      w.act("a", { type: "golemSet", golem: id, flags: [], take: [TAKE], put: [PUT], card: 0 }),
    ).toBeUndefined();
    expect(w.has("a", "item.program_card")).toBe(0);
    w.tick(60 * SEC);
    // It puts while the put chest holds fewer than 6: twice, three at a time.
    expect(inChest(w, PUT, "item.pebble")).toBe(6);
    expect(w.act("a", { type: "golemRecall", golem: id })).toBeUndefined();
    expect(w.has("a", "item.program_card")).toBe(1);
  });
});

describe("guards (D-363)", () => {
  test("a guard golem comes into a zone that fights beside its builder, and goes with them", () => {
    const PLANK = "te.gangplank";
    const w = farm([{ def: PLANK, at: [12, 2, Z] }]);
    const dungeon = {
      template: "zone.meadow_shelf",
      ...makeZone(
        [{ block: "block.grass", from: [-4, -4, 8], to: [12, 8, 8] }],
        [{ def: PLANK, at: [1, 1, Z] }],
      ),
      events: [],
      drops: [],
      nextDropId: 1,
      breaking: new Map(),
      pausedAt: 0,
    };
    w.state = { ...w.state, zones: { ...w.state.zones, "zone.t_dungeon": dungeon } };
    w.setState(12, 2, Z, { link: { to: { zoneId: "zone.t_dungeon", x: 2.5, y: 1.5, h: 18 } } });
    const id = build(w, "copper", "guard");
    w.patch("a", { body: { ...w.player("a").body, x: 12.5, y: 3.5 } });
    const travel = { type: "interact", verb: "travel", seq: 1, x: 12, y: 2, z: Z } as const;
    expect(w.act("a", travel)).toBeUndefined();
    w.tick(5);
    const zone = () => w.state.zones["zone.t_dungeon"];
    const guard = zone()?.combat?.companions.find((one) => one.villager === id);
    expect(guard?.maxHealth).toBe(
      Math.round(balance.companion.health * balance.golems.guardHealth * 3),
    );
    expect(w.step({ type: "leave", profileId: "a" })).toBeUndefined();
    w.tick(5);
    expect(zone()?.combat?.companions ?? []).toHaveLength(0);
  });
});
