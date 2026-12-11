import { describe, expect, test } from "vitest";
import { World, stacks } from "../testing/game";
import { wardTakes } from "./charms";
import { Draft } from "./draft";

/**
 * Heartcraft's charms (docs/30-milestone-v0.9-spec.md, 5.2 and 6.2,
 * acceptance 375).
 */

const GROUND = { block: "block.grass", from: [0, 0, 8], to: [8, 6, 8] } as const;
const FARM = { block: "block.farmland", from: [5, 3, 8], to: [5, 3, 8] } as const;

function world(stored = 1000) {
  const w = World.of([GROUND, FARM], [], { hour: 8 });
  w.join("a", 2.5, 3.5, [
    ...stacks("item.charm_pouch"),
    ...stacks("item.charm_swiftness"),
    ...stacks("item.charm_water"),
    ...stacks("item.wood_bucket"),
    ...stacks("item.charm_homecoming"),
  ]);
  w.patch("a", { vitality: { stored, orb: 1 } });
  expect(w.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
  return w;
}

const slotOf = (w: World, item: string) =>
  w.player("a").inventory.findIndex((stack) => stack?.item === item);
const put = (w: World, item: string, slot: number) =>
  w.act("a", { type: "charm", op: "put", slot, from: slotOf(w, item) });

describe("the charm pouch (5.2)", () => {
  test("is taken up once, with 4 empty slots", () => {
    const w = world();
    expect(w.player("a").charms?.slots).toEqual([null, null, null, null]);
    w.patch("a", {
      inventory: [...stacks("item.charm_pouch"), ...w.player("a").inventory.slice(1)],
    });
    expect(w.act("a", { type: "useItem", slot: 0 })).toBe("already_claimed");
  });

  test("a charm goes in and comes back out", () => {
    const w = world();
    expect(put(w, "item.charm_swiftness", 0)).toBeUndefined();
    expect(w.player("a").charms?.slots[0]?.item).toBe("item.charm_swiftness");
    expect(slotOf(w, "item.charm_swiftness")).toBe(-1);
    expect(w.act("a", { type: "charm", op: "take", slot: 0 })).toBeUndefined();
    expect(slotOf(w, "item.charm_swiftness")).toBeGreaterThanOrEqual(0);
  });
});

describe("a charm that toggles (acceptance 375)", () => {
  test("holds its modifier while on, drains each second, and turns off at 0 with nothing else lost", () => {
    const drain = 4;
    const w = world(drain * 3 - 1);
    const health = w.player("a").health;
    put(w, "item.charm_swiftness", 0);
    expect(w.act("a", { type: "charm", op: "on", slot: 0 })).toBeUndefined();
    expect(w.player("a").modifiers).toContainEqual(
      expect.objectContaining({ id: "modifier.charm_swiftness", from: "charm" }),
    );
    w.tick(20);
    expect(w.player("a").vitality?.stored).toBe(drain * 2 - 1);
    w.tick(40);
    // Dry: off, its modifier gone, the charm still in the pouch and full health.
    expect(w.player("a").vitality?.stored).toBe(0);
    expect(w.player("a").charms?.on[0]).toBe(false);
    expect(w.player("a").modifiers.some((held) => held.from === "charm")).toBe(false);
    expect(w.player("a").charms?.slots[0]?.item).toBe("item.charm_swiftness");
    expect(w.player("a").health).toBe(health);
    expect(w.act("a", { type: "charm", op: "on", slot: 0 })).toBe("no_vitality");
  });

  test("taking a charm out turns it off", () => {
    const w = world();
    put(w, "item.charm_swiftness", 0);
    w.act("a", { type: "charm", op: "on", slot: 0 });
    w.act("a", { type: "charm", op: "take", slot: 0 });
    expect(w.player("a").modifiers.some((held) => held.from === "charm")).toBe(false);
  });
});

describe("a charm that is used (5.2)", () => {
  test("the water charm fills the bucket in hand for its drain", () => {
    const w = world();
    put(w, "item.charm_water", 1);
    w.patch("a", { selected: slotOf(w, "item.wood_bucket") });
    expect(w.act("a", { type: "charm", op: "use", slot: 1 })).toBeUndefined();
    expect(slotOf(w, "item.wood_bucket_water")).toBeGreaterThanOrEqual(0);
    expect(w.player("a").vitality?.stored).toBe(1000 - 50);
  });

  test("and waters farmland aimed at", () => {
    const w = world();
    put(w, "item.charm_water", 1);
    w.patch("a", { selected: slotOf(w, "item.charm_homecoming") });
    expect(w.act("a", { type: "charm", op: "use", slot: 1, x: 5, y: 3, z: 8 })).toBeUndefined();
    expect(w.block(5, 3, 8)).toBe("block.farmland_wet");
  });

  test("the homecoming charm works once a day, and is refused short of its drain", () => {
    const w = world(400);
    put(w, "item.charm_homecoming", 2);
    expect(w.act("a", { type: "charm", op: "use", slot: 2 })).toBe("no_vitality");
    w.patch("a", { vitality: { stored: 1200, orb: 1 } });
    expect(w.act("a", { type: "charm", op: "use", slot: 2 })).toBeUndefined();
    expect(w.act("a", { type: "charm", op: "use", slot: 2 })).toBe("not_ready");
    expect(w.player("a").vitality?.stored).toBe(700);
  });
});

describe("the bridge charm (5.2)", () => {
  test("a step off an edge lays a phantom plank for its drain, gone 10 s after it is left", () => {
    const w = World.of([{ block: "block.grass", from: [0, 0, 8], to: [4, 4, 8] }], [], { hour: 8 });
    w.join("a", 4.7, 2.5, [...stacks("item.charm_pouch"), ...stacks("item.charm_bridge")]);
    w.patch("a", { vitality: { stored: 100, orb: 1 } });
    w.act("a", { type: "useItem", slot: 0 });
    w.act("a", { type: "charm", op: "put", slot: 0, from: 1 });
    expect(w.act("a", { type: "charm", op: "on", slot: 0 })).toBeUndefined();
    w.walk("a", 1, 0, 1);
    expect(w.block(5, 2, 8)).toBe("block.phantom_plank");
    expect(w.player("a").vitality?.stored).toBe(80);
    // Walking on over the plank lays the next one.
    w.walk("a", 1, 0, 8);
    expect(w.block(6, 2, 8)).toBe("block.phantom_plank");
    // Back on the island, the plank goes in time.
    w.walk("a", -1, 0, 20);
    w.tick(20 * 11);
    expect(w.block(5, 2, 8)).toBeUndefined();
    expect(w.block(6, 2, 8)).toBeUndefined();
  });
});

describe("the ward charm (5.2)", () => {
  test("its shield takes hits and is whole again 10 s after the last", () => {
    const w = world();
    w.patch("a", {
      modifiers: [{ id: "modifier.charm_ward", untilTick: Number.MAX_SAFE_INTEGER, from: "charm" }],
    });
    const draftOf = () => new Draft(w.state, w.ctx, w.state.tick);
    const first = wardTakes(draftOf(), w.player("a"), 15);
    expect(first.amount).toBe(0);
    if (first.ward) w.patch("a", { ward: first.ward });
    const second = wardTakes(draftOf(), w.player("a"), 15);
    expect(second.amount).toBe(10);
    if (second.ward) w.patch("a", { ward: second.ward });
    w.tick(20 * 10);
    expect(wardTakes(draftOf(), w.player("a"), 15).amount).toBe(0);
  });
});
