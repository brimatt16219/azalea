import { balance, content, type ItemDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, stacks, tickOfDayAt, World } from "../testing/game";
import type { GameEvent, Villager } from "./state";
import { projectNeed } from "./projects";
import { VILLAGER_MOOD } from "./villagers";

/** Community projects and orders (docs/25-milestone-v0.4-spec.md, 5.4, 5.6, 6.6; acceptance 168 to 170, 173). */

const HEARTH = "project.town_hearth";
const LAWN = 8;
/** The notice board stands at (0, 2), on the lawn. */
const BOARD = { x: 0, y: 2, z: LAWN + 1 };
/** The Town Hearth's origin, and its site: the communal oven's cell. */
const ORIGIN = { x: 4, y: 4, z: LAWN };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

function hearthSite(rotation = 0): { x: number; y: number; z: number } {
  const shape = content.structures.find((one) => one.id === "structure.town_hearth");
  const piece = shape?.pieces?.find((one) => one.te === "te.communal_oven");
  if (!piece) throw new Error("no oven");
  if (rotation !== 0) throw new Error("only the plain turn here");
  return { x: ORIGIN.x + piece.dx, y: ORIGIN.y + piece.dy, z: ORIGIN.z + piece.dz };
}

/** A lawn with a notice board, Linden met, and players standing by the site. */
function town(players: string[] = ["ada"], board = true): World {
  const world = World.of([BIG_LAWN], board ? [{ def: "te.notice_board", at: [0, 2, 9] }] : [], {
    hour: 9,
  });
  world.state = {
    ...world.state,
    blooms: 1,
    flags: { "bloom.1": true },
    counters: { "met:villager.linden": 1 },
  };
  players.forEach((id, index) => world.join(id, 5.5 + index * 0.3, 6.5));
  return world;
}

function place(world: World, who = "ada"): ReturnType<World["act"]> {
  return world.act(who, { type: "projectPlace", project: HEARTH, rotation: 0, ...ORIGIN });
}

/** Everything the Town Hearth needs, given by Ada. */
function fill(world: World): void {
  const project = content.projects.find((one) => one.id === HEARTH);
  const state = world.state.projects[HEARTH];
  if (!project || !state) throw new Error("no hearth");
  const site = hearthSite();
  for (const need of project.needs) {
    let left = projectNeed(state, need.count);
    while (left > 0) {
      const max = content.items.find((one) => one.id === need.item)?.maxStack ?? 1;
      const count = Math.min(left, max);
      world.patch("ada", { inventory: [stacks(need.item, count)[0] ?? null], selected: 0 });
      expect(world.act("ada", { type: "interact", verb: "donate", ...site })).toBeUndefined();
      left -= count;
    }
  }
}

function untilMorning(world: World): void {
  world.state = {
    ...world.state,
    clock: { ...world.state.clock, tickOfDay: tickOfDayAt(25.99) },
  };
  world.events = [];
  world.ticksUntil(() => of(world, "morning").length > 0);
}

describe("community projects (5.6, 6.6)", () => {
  test("a project is placed only with a notice board and its needs met, once", () => {
    expect(place(town(["ada"], false))).toBe("locked");
    const early = town();
    early.state = { ...early.state, counters: {} };
    expect(place(early)).toBe("locked");
    const world = town();
    expect(place(world)).toBeUndefined();
    expect(world.entity(hearthSite().x, hearthSite().y, hearthSite().z)?.def).toBe(
      "te.project_site",
    );
    expect(place(world)).toBe("already_claimed");
    // The Bakery waits for the Town Hearth.
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 10.5 } });
    expect(
      world.act("ada", {
        type: "projectPlace",
        project: "project.bakery",
        rotation: 0,
        x: 0,
        y: 11,
        z: LAWN,
      }),
    ).toBe("locked");
  });

  test("168: the site goes only where its piece's cell is empty", () => {
    const world = town();
    const site = hearthSite();
    world.patch("ada", { inventory: [stacks("item.cobblestone", 1)[0] ?? null] });
    expect(world.act("ada", { type: "place", slot: 0, ...site })).toBeUndefined();
    expect(place(world)).toBe("project_blocked");
    expect(world.block(site.x, site.y, site.z)).toBe("block.cobblestone");
  });

  test("169: amounts grow with the members here when placed, and stay after", () => {
    const solo = town();
    place(solo);
    expect(solo.state.projects[HEARTH]?.mul).toBe(1);
    const three = town(["ada", "bea", "cy"]);
    place(three);
    const mul = 1 + 2 * balance.projects.perMember;
    expect(three.state.projects[HEARTH]?.mul).toBe(mul);
    three.join("dee", 6.5, 6.5);
    three.join("eve", 6.5, 7.5);
    expect(three.state.projects[HEARTH]?.mul).toBe(mul);
    const state = three.state.projects[HEARTH];
    if (!state) throw new Error("placed");
    expect(projectNeed(state, 200)).toBe(Math.ceil(200 * mul));
    const many = town(["a", "b", "c", "d", "e", "f", "g", "h"]);
    place(many, "a");
    expect(many.state.projects[HEARTH]?.mul).toBe(balance.projects.maxMul);
  });

  test("a donation takes only what is still needed and counts for the milestones", () => {
    const world = town();
    place(world);
    world.patch("ada", { inventory: [stacks("item.turnip_soup", 1)[0] ?? null], selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "donate", ...hearthSite() })).toBe(undefined);
    expect(world.state.projects[HEARTH]?.given["item.turnip_soup"]).toBe(1);
    expect(world.state.counters["donated"]).toBe(1);
    world.patch("ada", { inventory: [stacks("item.turnip_soup", 1)[0] ?? null], selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "donate", ...hearthSite() })).toBe(
      "not_allowed",
    );
    world.patch("ada", { inventory: [stacks("item.dirt", 1)[0] ?? null], selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "donate", ...hearthSite() })).toBe(
      "wrong_target",
    );
    expect(world.has("ada", "item.dirt")).toBe(1);
  });

  test("170: the morning after it is full, it opens, fills only empty cells and grants its perk", () => {
    const world = town();
    place(world);
    // A block a player put where the structure goes stays.
    const shape = content.structures.find((one) => one.id === "structure.town_hearth");
    const cell = shape?.cells.find((one) => one.dz === 1 && one.block !== "block.cobblestone");
    if (!shape || !cell) throw new Error("no wall");
    const at = { x: ORIGIN.x + cell.dx, y: ORIGIN.y + cell.dy, z: ORIGIN.z + 1 };
    world.patch("ada", { inventory: [stacks("item.cobblestone", 1)[0] ?? null], selected: 0 });
    expect(world.act("ada", { type: "place", slot: 0, ...at })).toBeUndefined();
    fill(world);
    expect(world.state.projects[HEARTH]?.full).toBe(true);
    expect(world.state.flags[HEARTH]).toBeUndefined();
    untilMorning(world);
    expect(world.state.projects[HEARTH]?.done).toBe(true);
    expect(world.state.flags[HEARTH]).toBe(true);
    expect(of(world, "projectOpened")).toEqual([{ type: "projectOpened", project: HEARTH }]);
    const site = hearthSite();
    expect(world.entity(site.x, site.y, site.z)?.def).toBe("te.communal_oven");
    expect(world.block(at.x, at.y, at.z)).toBe("block.cobblestone");
    const other = shape.cells.find(
      (one) => one.dz === 1 && (one.dx !== cell.dx || one.dy !== cell.dy),
    );
    if (!other) throw new Error("another wall");
    expect(world.block(ORIGIN.x + other.dx, ORIGIN.y + other.dy, ORIGIN.z + 1)).toBe(other.block);
  });

  test("the bathhouse takes its water from buckets, a charge at a time", () => {
    const world = town();
    place(world);
    fill(world);
    untilMorning(world);
    world.patch("ada", { body: { ...world.player("ada").body, x: 6.5, y: 10.5 } });
    expect(
      world.act("ada", {
        type: "projectPlace",
        project: "project.bathhouse",
        rotation: 0,
        x: 4,
        y: 12,
        z: LAWN,
      }),
    ).toBeUndefined();
    const bath = content.structures.find((one) => one.id === "structure.bathhouse");
    const piece = bath?.pieces?.[0];
    if (!piece) throw new Error("no bath");
    const site = { x: 4 + piece.dx, y: 12 + piece.dy, z: LAWN + piece.dz };
    world.patch("ada", {
      body: { ...world.player("ada").body, x: site.x + 0.5, y: site.y - 1.5 },
      inventory: [stacks("item.clay_bucket_water", 1)[0] ?? null],
      selected: 0,
    });
    expect(world.act("ada", { type: "interact", verb: "donate", ...site })).toBeUndefined();
    const charges = (content.items as readonly ItemDef[]).find(
      (one) => one.id === "item.clay_bucket_water",
    )?.charges?.max;
    expect(world.state.projects["project.bathhouse"]?.given["fluid.water"]).toBe(
      (charges ?? 0) * balance.fluids.chargeMb,
    );
    expect(world.has("ada", "item.clay_bucket")).toBe(1);
  });
});

describe("orders (5.4, acceptance 173)", () => {
  function withOrders(): World {
    const world = town(["ada", "bea"]);
    const bram: Villager = {
      arrivedOnDay: 1,
      home: null,
      pos: { x: 10.5, y: 10.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    world.state = { ...world.state, villagers: { "villager.bram": bram } };
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 3.5 } });
    world.patch("bea", { body: { ...world.player("bea").body, x: 0.5, y: 3.5 } });
    untilMorning(world);
    return world;
  }

  test("a morning with a notice board posts an order, up to four", () => {
    const world = withOrders();
    expect(world.state.orders).toHaveLength(1);
    const [order] = world.state.orders;
    expect(order?.count).toBeGreaterThanOrEqual(balance.orders.count[0]);
    expect(order?.count).toBeLessThanOrEqual(balance.orders.count[1]);
    for (let i = 0; i < 5; i++) untilMorning(world);
    expect(world.state.orders.length).toBeLessThanOrEqual(balance.orders.max);
    const none = town();
    untilMorning(none);
    expect(none.state.orders).toEqual([]);
  });

  test("173: orders take deposits in parts and pay for what was given when they close", () => {
    const world = withOrders();
    const [order] = world.state.orders;
    if (!order) throw new Error("an order");
    const give = (who: string, count: number) => {
      world.patch(who, { inventory: [stacks(order.item, count)[0] ?? null], selected: 0 });
      return world.act(who, { type: "interact", verb: "fill_order", ...BOARD });
    };
    expect(give("ada", 2)).toBeUndefined();
    expect(give("bea", 1)).toBeUndefined();
    expect(world.state.orders[0]?.given).toEqual({ ada: 2, bea: 1 });
    expect(world.state.counters["orders"]).toBe(3);
    const pels = { ada: world.player("ada").pels, bea: world.player("bea").pels };
    // Bea leaves; the order runs out with what was given and pays each for their part.
    world.step({ type: "leave", profileId: "bea" });
    world.state = {
      ...world.state,
      orders: world.state.orders.map((one) => ({ ...one, lastDay: world.state.clock.day })),
    };
    untilMorning(world);
    expect(world.state.orders.some((one) => one.id === order.id)).toBe(false);
    const unit = content.items.find((one) => one.id === order.item);
    expect(unit).toBeDefined();
    const adaGot = world.player("ada").pels - pels.ada;
    expect(adaGot).toBeGreaterThan(0);
    expect(world.player("ada").merit).toBeGreaterThanOrEqual(balance.orders.merit);
    const owed = world.state.unpaid["bea"];
    expect(owed?.pels).toBe(adaGot / 2);
    expect(owed?.merit).toBe(balance.orders.merit);
    world.join("bea", 0.5, 3.5);
    expect(world.player("bea").pels).toBe(owed?.pels);
    expect(world.player("bea").merit).toBeGreaterThanOrEqual(balance.orders.merit);
  });

  test("a full order closes and pays at once", () => {
    const world = withOrders();
    const [order] = world.state.orders;
    if (!order) throw new Error("an order");
    const max = content.items.find((one) => one.id === order.item)?.maxStack ?? 1;
    let left = order.count;
    while (left > 0) {
      const count = Math.min(left, max);
      world.patch("ada", { inventory: [stacks(order.item, count)[0] ?? null], selected: 0 });
      expect(world.act("ada", { type: "interact", verb: "fill_order", ...BOARD })).toBe(undefined);
      left -= count;
    }
    expect(world.state.orders.some((one) => one.id === order.id)).toBe(false);
    expect(world.player("ada").pels).toBeGreaterThan(0);
    world.patch("ada", { inventory: [stacks(order.item, 1)[0] ?? null], selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "fill_order", ...BOARD })).toBe(
      "wrong_target",
    );
  });
});
