import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { stacks, World } from "../testing/game";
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
