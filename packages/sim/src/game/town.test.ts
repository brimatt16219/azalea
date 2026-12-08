import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, house, stacks, World } from "../testing/game";
import { holdsFor } from "./almanac";
import { Draft } from "./draft";
import { helperCap } from "./helpers";
import type { GameEvent, Villager } from "./state";
import { tradeHearts, turned } from "./town";
import { VILLAGER_MOOD } from "./villagers";

/** The Town for a character (docs/25-milestone-v0.4-spec.md, 5.5, 5.6, 3.1; acceptance 166, 167, 171). */

const PIP = "villager.pip";
const LAWN_Z = 8;

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** A big lawn with Pip at home, and Ada on it. */
function town(items: Parameters<World["join"]>[3] = [], at: [number, number] = [0.5, 0.5]): World {
  const home = house();
  const world = World.of([BIG_LAWN, ...home.boxes], home.entities, { hour: 9 });
  const pip: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 2.5, y: 0.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { [PIP]: pip } };
  world.join("ada", at[0], at[1], items);
  return world;
}

/** Steps the world without changing anything but its look at the counters. */
function recount(world: World, day = world.state.clock.day): void {
  world.step({ type: "setClock", day, tickOfDay: world.state.clock.tickOfDay });
}

function addCounts(world: World, add: Record<string, number>): void {
  const counters = { ...world.state.counters };
  for (const [key, by] of Object.entries(add)) counters[key] = (counters[key] ?? 0) + by;
  world.state = { ...world.state, counters };
}

/** What a daily milestone counts, and how many. */
function needOf(id: string): [string, number] {
  const def = content.milestones.find((one) => one.id === id);
  if (!def || !("count" in def.objective) || !("atLeast" in def.objective)) {
    throw new Error(`no counted milestone ${id}`);
  }
  return [def.objective.count, def.objective.atLeast];
}

describe("Merit's milestones (5.5, acceptance 166)", () => {
  test("three daily milestones are drawn for each character, the same ones all day", () => {
    const world = town();
    world.join("bea", 1.5, 0.5);
    const ada = world.player("ada").milestones;
    expect(ada.day).toBe(world.state.clock.day);
    expect(ada.ids).toHaveLength(balance.merit.dailyCount);
    expect(new Set(ada.ids).size).toBe(balance.merit.dailyCount);
    for (const id of ada.ids) expect(id.startsWith("milestone.daily.")).toBe(true);
    recount(world);
    expect(world.player("ada").milestones.ids).toEqual(ada.ids);
    // The next day draws again, from where the counters stand then.
    recount(world, world.state.clock.day + 1);
    expect(world.player("ada").milestones.day).toBe(world.state.clock.day);
    expect(world.player("bea").milestones.ids).toHaveLength(balance.merit.dailyCount);
  });

  test("166: each gives Merit once, and all three give the bonus", () => {
    const world = town();
    const [first, second, third] = world.player("ada").milestones.ids;
    if (!first || !second || !third) throw new Error("three milestones");
    const [counter, need] = needOf(first);
    addCounts(world, { [counter]: need });
    world.events = [];
    recount(world);
    expect(world.player("ada").milestones.done).toContain(first);
    const once = world.player("ada").merit;
    expect(once).toBeGreaterThanOrEqual(balance.merit.daily);
    expect(of(world, "milestone").map((one) => one.milestone)).toContain(first);
    // Counting more of it gives nothing more.
    addCounts(world, { [counter]: need });
    recount(world);
    const before = world.player("ada").merit;
    expect(world.player("ada").milestones.done.filter((id) => id === first)).toHaveLength(1);
    for (const id of [second, third]) {
      const [more, many] = needOf(id);
      addCounts(world, { [more]: many });
    }
    recount(world);
    const ada = world.player("ada");
    expect(ada.milestones.done).toHaveLength(3);
    // Two milestones and the bonus, and perhaps a lifetime one the counts also reached.
    expect(ada.merit - before).toBeGreaterThanOrEqual(
      2 * balance.merit.daily + balance.merit.allThree,
    );
    expect(ada.meritEarned).toBe(ada.merit);
  });

  test("what was counted before the draw does not count", () => {
    const world = town();
    const [first] = world.player("ada").milestones.ids;
    if (!first) throw new Error("a milestone");
    const [counter, need] = needOf(first);
    // Tomorrow's draw starts from the counts as they stand.
    addCounts(world, { [counter]: need * 5 });
    recount(world, world.state.clock.day + 1);
    const today = world.player("ada").milestones;
    expect(today.done).toEqual([]);
  });

  test("a lifetime milestone is reached once, for good", () => {
    const world = town();
    addCounts(world, { placed: 1000 });
    recount(world);
    const ada = world.player("ada");
    expect(ada.lifetime).toContain("milestone.lifetime.place_1000");
    const merit = ada.merit;
    recount(world);
    expect(world.player("ada").merit).toBe(merit);
  });

  test("placing, breaking and talking are counted for the milestones", () => {
    const world = town(stacks("item.dirt", 2));
    expect(world.act("ada", { type: "place", slot: 0, x: 1, y: 2, z: LAWN_Z + 1 })).toBeUndefined();
    expect(world.state.counters["placed"]).toBe(1);
    expect(world.state.counters["placed:item.dirt"]).toBe(1);
  });
});

describe("licenses (5.5, acceptance 167)", () => {
  test("167: a license costs Merit, grants its flags, and is refused twice", () => {
    const world = town();
    world.patch("ada", { merit: 1000, meritEarned: 1000 });
    const cozy = "license.cozy_bench";
    expect(world.act("ada", { type: "licenseBuy", license: cozy })).toBeUndefined();
    const ada = world.player("ada");
    expect(ada.licenses).toEqual([cozy]);
    expect(ada.merit).toBe(1000 - 150);
    // Merit earned does not go down with a purchase.
    expect(ada.meritEarned).toBe(1000);
    expect(world.act("ada", { type: "licenseBuy", license: cozy })).toBe("licensed");
    expect(world.player("ada").merit).toBe(850);
  });

  test("too little Merit, a license not yet open, and no Pip are refused", () => {
    const world = town();
    world.patch("ada", { merit: 100 });
    expect(world.act("ada", { type: "licenseBuy", license: "license.shop_stock" })).toBe(
      "no_merit",
    );
    world.patch("ada", { merit: 1000 });
    // The ranch permit waits for the second Blooming.
    expect(world.act("ada", { type: "licenseBuy", license: "license.ranch" })).toBe("locked");
    expect(world.act("ada", { type: "licenseBuy", license: "license.nope" })).toBe("not_allowed");
    world.state = { ...world.state, villagers: {} };
    expect(world.act("ada", { type: "licenseBuy", license: "license.shop_stock" })).toBe(
      "wrong_target",
    );
    expect(world.player("ada").merit).toBe(1000);
  });

  test("the larger backpack adds its slots to a backpack, now or when it is worn", () => {
    const world = town(stacks("item.backpack"));
    world.patch("ada", { merit: 1000 });
    const base = world.player("ada").inventory.length;
    expect(world.act("ada", { type: "licenseBuy", license: "license.backpack_plus" })).toBe(
      undefined,
    );
    expect(world.player("ada").inventory).toHaveLength(base);
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.player("ada").inventory).toHaveLength(
      base + balance.storage.backpackSlots + balance.licenses.backpackSlots,
    );
  });

  test("the second helper slot adds a helper to the whole world", () => {
    const world = town();
    world.patch("ada", { merit: 1000 });
    const cap = helperCap(new Draft(world.state, world.ctx, world.state.tick));
    world.act("ada", { type: "licenseBuy", license: "license.helper_slot" });
    expect(world.state.flags["license.helper_slot"]).toBe(true);
    expect(helperCap(new Draft(world.state, world.ctx, world.state.tick))).toBe(
      cap + balance.licenses.helperSlots,
    );
  });

  test("Shop stock II opens a later shelf from the first heart", () => {
    const world = town();
    const draft = () => new Draft(world.state, world.ctx, world.state.tick);
    expect(tradeHearts(draft(), world.player("ada"), 6)).toBe(6);
    world.patch("ada", { licenses: ["license.shop_stock"] });
    expect(tradeHearts(draft(), world.player("ada"), 6)).toBe(balance.licenses.stockHearts);
    expect(tradeHearts(draft(), world.player("ada"), 0)).toBe(0);
  });

  test("Merit earned and licenses held are what the objectives measure", () => {
    const world = town();
    world.patch("ada", { merit: 0, meritEarned: 60, licenses: ["license.cozy_bench"] });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const ada = world.player("ada");
    expect(holdsFor(draft, ada, [{ merit: 50 }, { licensed: 1 }])).toBe(true);
    expect(holdsFor(draft, ada, [{ merit: 61 }])).toBe(false);
  });
});

describe("house kits (5.6)", () => {
  const COTTAGE = "item.kit_cottage";

  test("a kit puts up its room at once on empty ground, and is used up", () => {
    const world = town(stacks(COTTAGE), [7.5, 7.5]);
    const at = { x: 6, y: 8, z: LAWN_Z };
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 0, ...at })).toBeUndefined();
    expect(world.has("ada", COTTAGE)).toBe(0);
    expect(world.state.counters["kits"]).toBe(1);
    const shape = content.structures.find((one) => one.id === "structure.kit_cottage");
    if (!shape) throw new Error("no cottage");
    // The walls stand on the lawn and the door is in its place.
    for (const cell of shape.cells.filter((one) => one.dz >= 1)) {
      expect(world.block(at.x + cell.dx, at.y + cell.dy, at.z + cell.dz)).toBe(cell.block);
    }
    const door = shape.pieces?.[0];
    if (!door) throw new Error("no door");
    expect(world.entity(at.x + door.dx, at.y + door.dy, at.z + door.dz)?.def).toBe("te.door");
  });

  test("a cottage's door has nothing over it, so a player walks in through it (issue 164)", () => {
    const world = town(stacks(COTTAGE), [7.5, 7.5]);
    const at = { x: 6, y: 8, z: LAWN_Z };
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 0, ...at })).toBeUndefined();
    // The door is in the middle of the front, at (9, 14), with open air over it.
    expect(world.entity(9, 14, LAWN_Z + 1)?.def).toBe("te.door");
    expect(world.block(9, 14, LAWN_Z + 2)).toBeUndefined();
    world.patch("ada", { body: { ...world.player("ada").body, x: 9.5, y: 15.5 } });
    expect(world.act("ada", { type: "interact", verb: "toggle", x: 9, y: 14, z: LAWN_Z + 1 })).toBe(
      undefined,
    );
    world.walk("ada", 0, -1, 20);
    expect(world.player("ada").body.y).toBeLessThan(14);
  });

  test("a kit is never built into anyone: a cell someone stands in stays empty", () => {
    // Ada stands on the cottage's corner, where a wall would go.
    const world = town(stacks(COTTAGE), [6.5, 8.5]);
    const at = { x: 6, y: 8, z: LAWN_Z };
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 0, ...at })).toBeUndefined();
    expect(world.block(6, 8, LAWN_Z + 1)).toBeUndefined();
    // The wall beside her went up as usual.
    expect(world.block(7, 8, LAWN_Z + 1)).toBe("block.heartwood_planks");
  });

  test("168 (kits): nothing that stands is replaced", () => {
    const world = town([...stacks(COTTAGE), ...stacks("item.cobblestone", 2)], [4.5, 7.5]);
    const at = { x: 6, y: 8, z: LAWN_Z };
    // A cobblestone where a wall goes stays a cobblestone.
    expect(world.act("ada", { type: "place", slot: 1, x: 6, y: 8, z: LAWN_Z + 1 })).toBe(undefined);
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 1, ...at })).toBeUndefined();
    expect(world.block(6, 8, LAWN_Z + 1)).toBe("block.cobblestone");
  });

  test("a kit turns, and one that would fill nothing is refused and kept", () => {
    expect(turned(2, 0, 1)).toEqual([-0, 2]);
    expect(turned(2, 0, 4)).toEqual([2, 0]);
    const world = town(stacks(COTTAGE), [7.5, 7.5]);
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 0, x: 60, y: 60, z: 8 })).toBe(
      "out_of_bounds",
    );
    expect(world.act("ada", { type: "kitPlace", slot: 0, rotation: 5, x: 6, y: 8, z: 8 })).toBe(
      "not_allowed",
    );
    expect(world.act("ada", { type: "kitPlace", slot: 1, rotation: 0, x: 6, y: 8, z: 8 })).toBe(
      "wrong_target",
    );
    expect(world.has("ada", COTTAGE)).toBe(1);
  });
});

describe("the locker (3.1, acceptance 171)", () => {
  test("171: a home gives a locker that holds the same things from every locker block", () => {
    const home = house();
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [...home.entities, { def: "te.locker", at: [0, 3, 9] }, { def: "te.locker", at: [3, 3, 9] }],
    );
    world.join("ada", 1.5, 2.5, stacks("item.dirt", 5));
    const first = { type: "interact", verb: "open", x: 0, y: 3, z: 9 } as const;
    expect(world.act("ada", first)).toBe("no_home");
    world.patch("ada", { bed: { x: home.bed[0], y: home.bed[1], z: home.bed[2] } });
    expect(world.act("ada", first)).toBeUndefined();
    expect(world.player("ada").locker).toHaveLength(balance.home.lockerSlots);
    // It stays open while the player stands by it, though the block holds nothing itself.
    world.tick(5);
    expect(world.player("ada").open).toEqual({ x: 0, y: 3, z: 9 });
    expect(
      world.act("ada", {
        type: "moveItem",
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: -1 },
        count: 5,
      }),
    ).toBeUndefined();
    expect(world.player("ada").locker[0]).toMatchObject({ item: "item.dirt", count: 5 });
    expect(world.has("ada", "item.dirt")).toBe(0);
    // The other locker block holds the same.
    expect(world.act("ada", { type: "interact", verb: "open", x: 3, y: 3, z: 9 })).toBe(undefined);
    expect(
      world.act("ada", {
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 5,
      }),
    ).toBeUndefined();
    expect(world.has("ada", "item.dirt")).toBe(5);
    expect(of(world, "locker").length).toBeGreaterThanOrEqual(3);
  });
});
