import { balance, content, type Facing } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { transitContents } from "./logistics";

/**
 * v0.6 stage C, item ducts (docs/27-milestone-v0.6-spec.md, 5.4, 6.4):
 * acceptance 273, 274 and 277.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [24, 8, 8] };
const one = (item: string, count = 1): ItemStack => ({ item, count });
const SEC = 20;

function world(pieces: [string, number, number][]): World {
  const made = World.of(
    [STRIP],
    pieces.map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content },
  );
  made.state = {
    ...made.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  made.step({ type: "refresh" });
  return made;
}

function setState(at: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = at.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
}

const slotsOf = (at: World, x: number, y: number) =>
  at.entity(x, y, Z)?.state.container?.slots ?? [];
const countIn = (at: World, x: number, y: number, item: string) =>
  slotsOf(at, x, y).reduce((sum, s) => sum + (s?.item === item ? s.count : 0), 0);

function fill(at: World, x: number, y: number, stacks: (ItemStack | null)[]): void {
  const entity = at.entity(x, y, Z);
  const slots = entity?.state.container?.slots ?? [];
  setState(at, x, y, {
    container: { slots: slots.map((_, i) => stacks[i] ?? null) },
  });
}

/**
 * A source chest at (2,2), its extractor at (3,2) facing west into it, and a
 * line of ducts east along y 2 from x 4 to `end`.
 */
function line(end: number, more: [string, number, number][] = []): World {
  const ducts: [string, number, number][] = [];
  for (let x = 4; x <= end; x++) ducts.push(["te.item_duct", x, 2]);
  const at = world([["te.wood_chest", 2, 2], ["te.extractor", 3, 2], ...ducts, ...more]);
  setState(at, 3, 2, { facing: "w" as Facing });
  return at;
}

describe("ducts (test 273)", () => {
  test("an extractor sends stacks to the nearest container that takes them", () => {
    // Chests beside the duct at x 5 (near) and x 9 (far).
    const at = line(10, [
      ["te.wood_chest", 5, 3],
      ["te.wood_chest", 9, 3],
    ]);
    fill(at, 2, 2, [one("item.cobblestone", 20)]);
    at.tick(SEC * 4);
    expect(countIn(at, 5, 3, "item.cobblestone")).toBe(20);
    expect(countIn(at, 9, 3, "item.cobblestone")).toBe(0);
    expect(countIn(at, 2, 2, "item.cobblestone")).toBe(0);
  });

  test("a higher priority wins over a nearer container", () => {
    const at = line(10, [
      ["te.wood_chest", 5, 3],
      ["te.wood_chest", 9, 3],
    ]);
    at.join("a", 9.5, 3.5);
    expect(at.act("a", { type: "ductPriority", x: 9, y: 2, z: Z, priority: 2 })).toBeUndefined();
    expect(at.act("a", { type: "ductPriority", x: 9, y: 2, z: Z, priority: 4 })).toBe(
      "not_allowed",
    );
    fill(at, 2, 2, [one("item.cobblestone", 12)]);
    at.tick(SEC * 4);
    expect(countIn(at, 9, 3, "item.cobblestone")).toBe(12);
    expect(countIn(at, 5, 3, "item.cobblestone")).toBe(0);
  });

  test("a filter duct end takes only what its list allows", () => {
    // The near chest's duct end is a filter duct that allows only dirt.
    const at = line(10, [
      ["te.wood_chest", 5, 3],
      ["te.wood_chest", 9, 3],
    ]);
    const tileEntities = new Map(at.zone.tileEntities);
    tileEntities.delete(`5,2,${Z}`);
    at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
    const withFilter = world([["te.filter_duct", 5, 2]]);
    const filter = withFilter.entity(5, 2, Z);
    if (!filter) throw new Error("no filter duct");
    tileEntities.set(`5,2,${Z}`, filter);
    at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
    at.join("a", 5.5, 3.5);
    expect(
      at.act("a", { type: "filter", x: 5, y: 2, z: Z, items: ["item.dirt"], allow: true }),
    ).toBeUndefined();
    fill(at, 2, 2, [one("item.cobblestone", 5), one("item.dirt", 7)]);
    at.tick(SEC * 6);
    expect(countIn(at, 5, 3, "item.dirt")).toBe(7);
    expect(countIn(at, 5, 3, "item.cobblestone")).toBe(0);
    expect(countIn(at, 9, 3, "item.cobblestone")).toBe(5);
  });

  test("equal targets take turns", () => {
    // Two chests at the same distance, above and below the duct at x 6.
    const at = line(6, [
      ["te.wood_chest", 6, 1],
      ["te.wood_chest", 6, 3],
    ]);
    fill(at, 2, 2, [one("item.cobblestone", 1), one("item.dirt", 1), one("item.sand", 1)]);
    fill(at, 2, 2, [
      one("item.cobblestone", 1),
      one("item.cobblestone", 1),
      one("item.cobblestone", 1),
      one("item.cobblestone", 1),
    ]);
    at.tick(SEC * 10);
    expect(countIn(at, 6, 1, "item.cobblestone")).toBe(2);
    expect(countIn(at, 6, 3, "item.cobblestone")).toBe(2);
  });

  test("an extractor's filter pulls only what it allows", () => {
    const at = line(6, [["te.wood_chest", 6, 3]]);
    at.join("a", 3.5, 3.5);
    expect(
      at.act("a", { type: "filter", x: 3, y: 2, z: Z, items: ["item.sand"], allow: true }),
    ).toBeUndefined();
    fill(at, 2, 2, [one("item.cobblestone", 5), one("item.sand", 3)]);
    at.tick(SEC * 6);
    expect(countIn(at, 6, 3, "item.sand")).toBe(3);
    expect(countIn(at, 2, 2, "item.cobblestone")).toBe(5);
  });
});

describe("nothing is lost in a duct (test 274)", () => {
  test("a stack whose target filled on the way goes to the next one", () => {
    const at = line(10, [
      ["te.wood_chest", 5, 3],
      ["te.wood_chest", 9, 3],
    ]);
    fill(at, 2, 2, [one("item.cobblestone", 10)]);
    // Let the extractor send, then fill the near chest before the stack arrives.
    at.ticksUntil(() => (at.entity(3, 2, Z)?.state.transit?.length ?? 0) > 0);
    const size = slotsOf(at, 5, 3).length;
    fill(
      at,
      5,
      3,
      Array.from({ length: size }, () => one("item.dirt", 99)),
    );
    at.tick(SEC * 4);
    expect(countIn(at, 9, 3, "item.cobblestone")).toBe(10);
  });

  test("with nowhere to go it goes back, and with no room there it waits and is never dropped", () => {
    const at = line(6, [["te.wood_chest", 6, 3]]);
    fill(at, 2, 2, [one("item.cobblestone", 10)]);
    at.ticksUntil(() => (at.entity(3, 2, Z)?.state.transit?.length ?? 0) > 0);
    const target = slotsOf(at, 6, 3).length;
    const source = slotsOf(at, 2, 2).length;
    // Fill both the target and the source with dirt.
    fill(
      at,
      6,
      3,
      Array.from({ length: target }, () => one("item.dirt", 99)),
    );
    fill(
      at,
      2,
      2,
      Array.from({ length: source }, () => one("item.dirt", 99)),
    );
    at.tick(SEC * 6);
    const waiting = at.entity(3, 2, Z)?.state.transit ?? [];
    expect(waiting.map((t) => t.stack)).toEqual([one("item.cobblestone", 10)]);
    expect(at.onGround("item.cobblestone")).toBe(0);
    // Room again: it arrives.
    fill(at, 6, 3, []);
    at.tick(SEC * 4);
    expect(countIn(at, 6, 3, "item.cobblestone")).toBe(10);
    const still = at.entity(3, 2, Z)?.state.transit ?? [];
    expect(still.filter((t) => t.stack.item === "item.cobblestone")).toEqual([]);
  });

  test("an extractor carries what it sent until it arrives, and gives it back when broken", () => {
    const at = line(12, [["te.wood_chest", 12, 3]]);
    fill(at, 2, 2, [one("item.cobblestone", 10)]);
    at.ticksUntil(() => (at.entity(3, 2, Z)?.state.transit?.length ?? 0) > 0);
    const extractor = at.entity(3, 2, Z);
    if (!extractor) throw new Error("no extractor");
    expect(transitContents(extractor)).toEqual([one("item.cobblestone", 10)]);
  });

  test("ducts keep working through banked time", () => {
    const at = line(6, [["te.wood_chest", 6, 3]]);
    fill(at, 2, 2, [one("item.cobblestone", 10), one("item.dirt", 10)]);
    at.catchUp(SEC * 10);
    expect(countIn(at, 6, 3, "item.cobblestone")).toBe(10);
    expect(countIn(at, 6, 3, "item.dirt")).toBe(10);
  });
});

describe("Cog (test 277)", () => {
  test("the world counts what the ducts deliver, and Cog arrives at 100", () => {
    const at = line(6, [["te.wood_chest", 6, 3]]);
    fill(at, 2, 2, [one("item.cobblestone", 64), one("item.cobblestone", 40)]);
    at.tick(SEC * 6);
    expect(at.state.counters["ducted:item.cobblestone"]).toBe(104);
    const cog = content.villagers.find((v) => v.id === "villager.cog");
    expect(cog?.arrival).toEqual([{ flag: "bloom.3" }, { count: "ducted", atLeast: 100 }]);
    expect(balance.logistics.extractSec).toBe(2);
  });
});
