import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, World, type House } from "../testing/game";
import type { ItemStack, Stars, TileEntity } from "../world/tileEntities";
import { cafeRoom, isTrend, ratingOf } from "./cafe";
import { Draft, ticks } from "./draft";
import { unitPrice } from "./economy";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * The cafe (docs/25-milestone-v0.4-spec.md, 5.7 and 6.10), acceptance 175.
 * A house six tiles wide, its inside x 7 to 12 and y 1 to 3 on layer 9:
 * Fern's bed, a pot, a fridge, the counter and the bell along the back
 * wall, and two tables with a chair each along the front.
 */

const Z = 9;
const FERN = "villager.fern";
const BELL = { x: 12, y: 1, z: Z } as const;
const TABLE = { x: 7, y: 3, z: Z } as const;
const { cafe } = balance;
const at = (x: number, y: number) => [x, y, Z] as const;
const ring = { type: "interact", verb: "ring", ...BELL } as const;
const serve = (table: { x: number; y: number; z: number } = TABLE) =>
  ({ type: "interact", verb: "serve", ...table }) as const;

const dish = (name: string, stars: Stars = 1, count = 1): ItemStack => ({
  item: `item.${name}`,
  count,
  inst: { dish: { stars, heal: 20, buffs: [] } },
});

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

function stock(world: World, items: readonly ItemStack[]): void {
  const fridge = world.entity(10, 1, Z);
  const slots = fridge?.state.container?.slots;
  if (!fridge || !slots) throw new Error("no fridge");
  const next = slots.map((_, i) => items[i] ?? null);
  setEntity(world, { ...fridge, state: { ...fridge.state, container: { slots: next } } });
}

function settle(world: World, home: House): void {
  const fern: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 9.5, y: 2.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { [FERN]: fern } };
}

/** The first day of a week whose trend is not the skillet's. */
function plainWeek(world: World): number {
  for (let day = 1; ; day += 7) {
    const draft = new Draft(
      { ...world.state, clock: { ...world.state.clock, day } },
      world.ctx,
      world.state.tick,
    );
    if (!isTrend(draft, "item.omelette")) return day;
  }
}

/** The cafe, Fern living in it, and Ada inside with the permit and what she holds. */
function cafeWorld(options: { counter?: boolean; permit?: boolean; held?: ItemStack[] } = {}) {
  const home = house({ width: 6, without: ["stool", "torch"] });
  const pieces = [
    { def: "te.pot", at: at(9, 1) },
    { def: "te.fridge", at: at(10, 1) },
    { def: "te.cafe_bell", at: at(BELL.x, BELL.y) },
    { def: "te.cafe_table", at: at(TABLE.x, TABLE.y) },
    { def: "te.cafe_chair", at: at(8, 3) },
    { def: "te.cafe_table", at: at(10, 3) },
    { def: "te.cafe_chair", at: at(11, 3) },
    ...(options.counter === false ? [] : [{ def: "te.cafe_counter", at: at(11, 1) }]),
  ];
  const world = World.of([BIG_LAWN, ...home.boxes], [...home.entities, ...pieces], { hour: 12 });
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
  // A week whose trend leaves the omelette at its plain price (v0.8, 5.9).
  world.state = { ...world.state, clock: { ...world.state.clock, day: plainWeek(world) } };
  settle(world, home);
  stock(world, [dish("omelette")]);
  world.join("ada", 11.5, 2.5, options.held ?? []);
  world.patch("ada", {
    licenses: options.permit === false ? [] : ["license.cafe"],
    pels: 0,
  });
  return world;
}

const guestsOf = (world: World) => world.entity(BELL.x, BELL.y, Z)?.state.cafe?.guests ?? [];

describe("the cafe (5.7, acceptance 175)", () => {
  test("175: the bell needs the permit and a whole cafe, and opens it with its menu", () => {
    expect(cafeWorld({ permit: false }).act("ada", ring)).toBe("locked");
    expect(cafeWorld({ counter: false }).act("ada", ring)).toBe("cafe_incomplete");
    const world = cafeWorld();
    expect(world.act("ada", ring)).toBeUndefined();
    expect(of(world, "cafeOpened").at(-1)).toMatchObject({ menu: ["item.omelette"], rating: 1 });
    const state = world.entity(BELL.x, BELL.y, Z)?.state.cafe;
    const hours = cafe.serviceHours * balance.time.ticksPerHour;
    expect(state?.openUntil).toBe(world.state.tick + hours);
  });

  test("177: the menu is what the room's kitchens hold, the fridge included", () => {
    const world = cafeWorld();
    stock(world, [dish("omelette"), dish("pancakes", 1, 3), dish("omelette")]);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home zone");
    const room = cafeRoom(draft, zone, BELL);
    expect(typeof room === "string" ? room : room.menu).toEqual(["item.omelette", "item.pancakes"]);
    expect(typeof room === "string" ? [] : room.tables).toHaveLength(2);
  });

  test("175: a guest comes, orders from the menu and walks to their table", () => {
    const world = cafeWorld();
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    expect(guestsOf(world)).toHaveLength(1);
    expect(guestsOf(world)[0]).toMatchObject({ villager: FERN, dish: "item.omelette" });
    expect(of(world, "cafeGuest")).toHaveLength(1);
    // Fern walks to the chair at her table and waits there.
    world.ticksUntil(() => world.state.villagers[FERN]?.path?.length === 0, 2000);
    const fern = world.state.villagers[FERN];
    const seat = guestsOf(world)[0]?.seat;
    const dx = Math.abs(Math.floor(fern?.pos.x ?? 0) - (seat?.x ?? 0));
    const dy = Math.abs(Math.floor(fern?.pos.y ?? 0) - (seat?.y ?? 0));
    expect(dx + dy).toBe(1);
  });

  test("175: a served dish pays its price times 1.2 and its tip, with XP and friendship", () => {
    const world = cafeWorld({ held: [dish("pancakes"), dish("omelette", 2)] });
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    const table = guestsOf(world)[0]?.table ?? TABLE;
    world.patch("ada", { body: { ...world.player("ada").body, x: table.x + 0.5, y: 2.5 } });
    expect(world.act("ada", serve(table))).toBe("wrong_dish");
    world.patch("ada", { selected: 1 });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const unit = unitPrice(draft, dish("omelette", 2)) ?? 0;
    const base = Math.round(unit * cafe.priceMul);
    const tip = Math.round(base * (cafe.tipByStars[2] ?? 0));
    expect(world.act("ada", serve(table))).toBeUndefined();
    expect(world.player("ada").pels).toBe(base + tip);
    expect(world.has("ada", "item.omelette")).toBe(0);
    expect(world.player("ada").friendship[FERN]?.points).toBe(balance.villagers.cafeServe);
    expect(world.player("ada").skills["skill.cooking"]?.xp).toBe(cafe.xp);
    expect(world.state.counters["served"]).toBe(1);
    expect(guestsOf(world)).toHaveLength(0);
    expect(of(world, "served").at(-1)).toMatchObject({ pels: base, tip });
    // With nobody at the table, there is nothing to serve.
    expect(world.act("ada", serve(table))).toBe("wrong_target");
  });

  test("the Chef's warm service makes a tip a fifth larger (v0.7, 5.1)", () => {
    const world = cafeWorld({ held: [dish("omelette", 2)] });
    world.patch("ada", {
      callings: { active: "calling.chef", ranks: { "calling.chef": { rank: 6, xp: 0 } } },
    });
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    const table = guestsOf(world)[0]?.table ?? TABLE;
    world.patch("ada", { body: { ...world.player("ada").body, x: table.x + 0.5, y: 2.5 } });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const base = Math.round((unitPrice(draft, dish("omelette", 2)) ?? 0) * cafe.priceMul);
    const tip = Math.round(base * (cafe.tipByStars[2] ?? 0) * 1.2);
    expect(world.act("ada", serve(table))).toBeUndefined();
    expect(of(world, "served").at(-1)).toMatchObject({ pels: base, tip });
  });

  test("175: a guest who waits too long leaves, and nothing is lost", () => {
    const world = cafeWorld();
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    expect(guestsOf(world)).toHaveLength(1);
    world.tick(ticks(cafe.patienceSec));
    expect(of(world, "cafeLeft")).toHaveLength(1);
    expect(world.player("ada").pels).toBe(0);
    expect(world.player("ada").friendship[FERN]).toBeUndefined();
  });

  test("the cafe closes after its hours, and no guest comes then", () => {
    const world = cafeWorld();
    world.act("ada", ring);
    world.tick(cafe.serviceHours * balance.time.ticksPerHour + ticks(cafe.patienceSec) + 20);
    expect(world.entity(BELL.x, BELL.y, Z)?.state.cafe?.openUntil).toBeNull();
    const arrivals = of(world, "cafeGuest").length;
    world.tick(ticks(cafe.arriveSec) * 3);
    expect(of(world, "cafeGuest")).toHaveLength(arrivals);
    expect(guestsOf(world)).toHaveLength(0);
  });

  test("the rating: one plus mean stars, a half for quick service and a half for a wide menu", () => {
    const world = cafeWorld();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const quick = { stars: 2 as const, waitTicks: 10 };
    const slow = { stars: 2 as const, waitTicks: ticks(cafe.patienceSec) };
    expect(ratingOf(draft, { openUntil: null, guests: [], servings: [] })).toBe(1);
    expect(ratingOf(draft, { openUntil: null, guests: [], servings: [slow, slow] })).toBe(3);
    expect(ratingOf(draft, { openUntil: null, guests: [], servings: [quick, quick] }, 4)).toBe(4);
    const best = { stars: 3 as const, waitTicks: 10 };
    expect(ratingOf(draft, { openUntil: null, guests: [], servings: [best] }, 6)).toBe(5);
  });
});
