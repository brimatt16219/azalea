import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, World } from "../testing/game";
import type { ItemStack, Stars, TileEntity } from "../world/tileEntities";
import { isTrend, ratingOf, trendOf } from "./cafe";
import { Draft, ticks } from "./draft";
import { unitPrice } from "./economy";
import type { Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * The cafe v2 (docs/29-milestone-v0.8-spec.md, 5.9, call 38; acceptance 355
 * and 356): plates, staff, trends and the critic. The same house as the v0.4
 * cafe test, with a skillet beside the fridge.
 */

const Z = 9;
const FERN = "villager.fern";
const BRAM = "villager.bram";
const BELL = { x: 12, y: 1, z: Z } as const;
const FRIDGE = { x: 10, y: 1, z: Z } as const;
const { cafe } = balance;
const at = (x: number, y: number) => [x, y, Z] as const;
const ring = { type: "interact", verb: "ring", ...BELL } as const;
const PER_HOUR = balance.time.ticksPerHour;

const dish = (name: string, stars: Stars = 1, count = 1): ItemStack => ({
  item: `item.${name}`,
  count,
  inst: { dish: { stars, heal: 20, buffs: [] } },
});

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

function stock(world: World, items: readonly ItemStack[]): void {
  const fridge = world.entity(FRIDGE.x, FRIDGE.y, Z);
  const slots = fridge?.state.container?.slots;
  if (!fridge || !slots) throw new Error("no fridge");
  setEntity(world, {
    ...fridge,
    state: { ...fridge.state, container: { slots: slots.map((_, i) => items[i] ?? null) } },
  });
}

const fridgeHas = (world: World, item: string) =>
  (world.entity(FRIDGE.x, FRIDGE.y, Z)?.state.container?.slots ?? []).reduce(
    (sum, stack) => sum + (stack?.item === item ? stack.count : 0),
    0,
  );

function villager(home: readonly [number, number, number], x: number, y: number): Villager {
  return {
    arrivedOnDay: 1,
    home: { x: home[0], y: home[1], z: home[2] },
    pos: { x, y, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
}

/** The first calendar day of a week whose trend is the one given. */
function dayOfTrend(world: World, trend: string): number {
  for (let week = 0; week < 200; week++) {
    const day = week * 7 + 1;
    const draft = new Draft(
      { ...world.state, clock: { ...world.state.clock, day } },
      world.ctx,
      world.state.tick,
    );
    if (trendOf(draft) === trend) return day;
  }
  throw new Error(`no week with the trend ${trend}`);
}

/** The cafe with a skillet, Fern and Bram living by it, Ada inside with the permit. */
function cafeWorld(day?: (world: World) => number, hour = 12) {
  const home = house({ width: 6, without: ["stool", "torch"] });
  const other = house({ at: [16, 0] });
  const pieces = [
    { def: "te.skillet", at: at(9, 1) },
    { def: "te.fridge", at: at(FRIDGE.x, FRIDGE.y) },
    { def: "te.cafe_bell", at: at(BELL.x, BELL.y) },
    { def: "te.cafe_table", at: at(7, 3) },
    { def: "te.cafe_chair", at: at(8, 3) },
    { def: "te.cafe_table", at: at(10, 3) },
    { def: "te.cafe_chair", at: at(11, 3) },
    { def: "te.cafe_counter", at: at(11, 1) },
  ];
  const world = World.of(
    [BIG_LAWN, ...home.boxes, ...other.boxes],
    [...home.entities, ...other.entities, ...pieces],
    { hour },
  );
  world.state = { ...world.state, blooms: 2, flags: { "bloom.1": true, "bloom.2": true } };
  if (day) world.state = { ...world.state, clock: { ...world.state.clock, day: day(world) } };
  world.state = {
    ...world.state,
    villagers: {
      [FERN]: { ...villager(home.bed, 11.5, 2.5), goal: "work", work: { steps: 300 } },
      [BRAM]: villager(other.bed, 9.5, 2.5),
    },
  };
  stock(world, [dish("omelette", 1, 5)]);
  world.join("ada", 11.5, 2.5, []);
  world.patch("ada", { licenses: ["license.cafe"], pels: 0 });
  return world;
}

const cafeOf = (world: World) => world.entity(BELL.x, BELL.y, Z)?.state.cafe;

function serveFirst(world: World, stack: ItemStack): void {
  const guest = cafeOf(world)?.guests[0];
  if (!guest) throw new Error("no guest");
  world.patch("ada", {
    inventory: [stack, ...world.player("ada").inventory.slice(1)],
    selected: 0,
    body: { ...world.player("ada").body, x: guest.table.x + 0.5, y: 2.5 },
  });
  expect(world.act("ada", { type: "interact", verb: "serve", ...guest.table })).toBeUndefined();
}

describe("plates (acceptance 355)", () => {
  test("355: a served table holds its plates until cleared, and no guest sits there", () => {
    const world = cafeWorld();
    world.state = {
      ...world.state,
      villagers: { [BRAM]: world.state.villagers[BRAM] as Villager },
    };
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    const table = cafeOf(world)?.guests[0]?.table;
    if (!table) throw new Error("no guest");
    serveFirst(world, dish("omelette"));
    expect(cafeOf(world)?.plates).toEqual([table]);
    world.tick(ticks(cafe.arriveSec));
    expect(cafeOf(world)?.guests[0]?.table).not.toEqual(table);
    expect(world.act("ada", { type: "interact", verb: "clear", ...table })).toBeUndefined();
    expect(cafeOf(world)?.plates).toEqual([]);
    expect(world.act("ada", { type: "interact", verb: "clear", ...table })).toBe("wrong_target");
  });
});

describe("staff (acceptance 355)", () => {
  test("355: a staffed server serves a waiting guest from the larder, paid to whoever rang", () => {
    const world = cafeWorld(undefined, 9);
    expect(
      world.act("ada", {
        type: "jobAssign",
        villager: FERN,
        kind: "cafe",
        role: "server",
        site: BELL,
        chest: FRIDGE,
      }),
    ).toBeUndefined();
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    expect(cafeOf(world)?.guests).toHaveLength(1);
    world.ticksUntil(() => (world.state.counters["served"] ?? 0) > 0, 2 * PER_HOUR);
    expect(fridgeHas(world, "item.omelette")).toBe(4);
    expect(world.player("ada").pels).toBeGreaterThan(0);
    // With nobody waiting, the server clears the plates.
    world.ticksUntil(() => (cafeOf(world)?.plates ?? []).length === 0, 2 * PER_HOUR);
  });

  test("355: one cafe takes a server and a cook, one of each (D-313)", () => {
    const world = cafeWorld(undefined, 9);
    const staff = (villager: string, role: "server" | "cook") =>
      world.act("ada", {
        type: "jobAssign",
        villager,
        kind: "cafe",
        role,
        site: BELL,
        chest: FRIDGE,
      });
    expect(staff(FERN, "server")).toBeUndefined();
    expect(staff(BRAM, "server")).toBe("already_claimed");
    expect(staff(BRAM, "cook")).toBeUndefined();
    expect(world.state.villagers[BRAM]?.job?.role).toBe("cook");
    expect(world.state.villagers[FERN]?.job?.role).toBe("server");
  });

  test("355: a staffed cook cooks a menu dish when it runs out", () => {
    const world = cafeWorld(undefined, 9);
    const egg = { item: "item.egg", count: 4 };
    const onion = { item: "item.onion", count: 2 };
    stock(world, [egg, onion]);
    const bell = world.entity(BELL.x, BELL.y, Z);
    if (!bell) throw new Error("no bell");
    setEntity(world, {
      ...bell,
      state: {
        ...bell.state,
        cafe: { openUntil: null, guests: [], servings: [], ordered: ["item.omelette"] },
      },
    });
    world.act("ada", {
      type: "jobAssign",
      villager: FERN,
      kind: "cafe",
      role: "cook",
      site: BELL,
      chest: FRIDGE,
    });
    world.ticksUntil(() => fridgeHas(world, "item.omelette") > 0, 2 * PER_HOUR);
    expect(fridgeHas(world, "item.egg")).toBe(2);
    expect(fridgeHas(world, "item.onion")).toBe(1);
  });
});

describe("trends and the critic (acceptance 356)", () => {
  test("356: a trend dish pays 30 percent more and counts twice toward the rating", () => {
    const world = cafeWorld((one) => dayOfTrend(one, "station.skillet"));
    world.state = {
      ...world.state,
      villagers: { [BRAM]: world.state.villagers[BRAM] as Villager },
    };
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(isTrend(draft, "item.omelette")).toBe(true);
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    serveFirst(world, dish("omelette", 0));
    const unit = unitPrice(draft, dish("omelette", 0)) ?? 0;
    expect(world.player("ada").pels).toBe(Math.round(unit * cafe.priceMul * cafe.trendMul));
    expect(cafeOf(world)?.servings).toHaveLength(2);
  });

  test("356: from rating 4 on a caravan day the critic comes, orders the trend, and a fine dish lifts the rating", () => {
    const world = cafeWorld((one) => dayOfTrend(one, "station.skillet"));
    world.state = {
      ...world.state,
      villagers: { [BRAM]: world.state.villagers[BRAM] as Villager },
      caravan: { id: "caravan.sky", day: world.state.clock.day, trades: [] },
    };
    const bell = world.entity(BELL.x, BELL.y, Z);
    if (!bell) throw new Error("no bell");
    const good = { stars: 3 as const, waitTicks: 1 };
    setEntity(world, {
      ...bell,
      state: { ...bell.state, cafe: { openUntil: null, guests: [], servings: [good, good] } },
    });
    world.act("ada", ring);
    world.tick(ticks(cafe.arriveSec));
    const guest = cafeOf(world)?.guests[0];
    expect(guest).toMatchObject({ critic: true, dish: "item.omelette" });
    serveFirst(world, dish("omelette", 2));
    expect(cafeOf(world)?.bump).toBe(cafe.criticBump);
    expect(cafeOf(world)?.critic?.served).toBe(true);
    expect(world.state.counters["critics"]).toBe(1);
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const state = cafeOf(world);
    if (!state) throw new Error("no cafe");
    expect(ratingOf(draft, state)).toBe(5);
    // Five stars with a critic served: a plaque.
    expect(world.has("ada", "item.critic_plaque")).toBe(1);
  });
});
