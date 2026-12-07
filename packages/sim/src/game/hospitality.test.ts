import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, World, type House } from "../testing/game";
import type { ItemStack, Stars, TileEntity } from "../world/tileEntities";
import { maxHealthOf } from "./combat";
import { kitchenAt } from "./cooking";
import { Draft, ticks } from "./draft";
import type { GameEvent, Villager } from "./state";
import { VILLAGER_MOOD } from "./villagers";

/**
 * Seats and feasts (docs/25-milestone-v0.4-spec.md, 5.7 and 6.10),
 * acceptance 176 and 177. A dining table of two pieces stands at (1, 3)
 * and (2, 3), with a chair under its west end and one east of it. Ada
 * joins just south of the first chair.
 */

const Z = 9;
const FERN = "villager.fern";
const CHAIR = { x: 1, y: 4, z: Z } as const;
const EAST_CHAIR = { x: 3, y: 3, z: Z } as const;
const { feast } = balance;
const sit = (at: { x: number; y: number; z: number } = CHAIR) =>
  ({ type: "interact", verb: "sit", ...at }) as const;

const dish = (name: string, stars: Stars = 1): ItemStack => ({
  item: `item.${name}`,
  count: 1,
  inst: { dish: { stars, heal: 20, buffs: [{ modifier: `modifier.dish.${name}`, sec: 600 }] } },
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

/** Lays dishes on a table piece. */
function lay(world: World, x: number, items: readonly ItemStack[]): void {
  const entity = world.entity(x, 3, Z);
  const slots = entity?.state.container?.slots;
  if (!entity || !slots) throw new Error("no table piece there");
  const next = slots.map((_, i) => items[i] ?? null);
  setEntity(world, { ...entity, state: { ...entity.state, container: { slots: next } } });
}

const TABLE = [
  { def: "te.dining_table", at: [1, 3, Z] as const },
  { def: "te.dining_table", at: [2, 3, Z] as const },
  { def: "te.cafe_chair", at: [CHAIR.x, CHAIR.y, Z] as const },
  { def: "te.cafe_chair", at: [EAST_CHAIR.x, EAST_CHAIR.y, Z] as const },
];

function settle(world: World, id: string, home: House): void {
  const villager: Villager = {
    arrivedOnDay: 1,
    home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
    pos: { x: 2.5, y: 0.5, h: 18 },
    goal: "home",
    facing: "down",
    path: null,
    asleep: false,
    ...VILLAGER_MOOD,
  };
  world.state = { ...world.state, villagers: { ...world.state.villagers, [id]: villager } };
}

/** The table and chairs on a lawn with a home, at an hour, and Ada beside the chair. */
function dining(hour = 12, withFern = false): World {
  const home = house();
  const world = World.of([BIG_LAWN, ...home.boxes], [...home.entities, ...TABLE], { hour });
  world.state = { ...world.state, blooms: 1, flags: { "bloom.1": true } };
  if (withFern) settle(world, FERN, home);
  world.join("ada", 1.5, 5.5);
  return world;
}

const holds = (world: World, id: string, who = "ada") =>
  world.player(who).modifiers.find((held) => held.id === id);

describe("seats (6.10)", () => {
  test("a seat holds a character until they move, and one seat holds one", () => {
    const world = dining();
    world.join("ben", 2.5, 5.5);
    expect(world.act("ada", sit())).toBeUndefined();
    expect(world.player("ada").sitting).toMatchObject(CHAIR);
    expect(world.act("ben", sit())).toBe("seat_taken");
    world.walk("ada", 1, 0, 2);
    expect(world.player("ada").sitting).toBeNull();
    expect(world.act("ben", sit())).toBeUndefined();
  });

  test("only a seat can be sat on", () => {
    const world = dining();
    expect(world.act("ada", sit({ x: 1, y: 3, z: Z }))).toBe("wrong_target");
  });

  test("a seat that gives a modifier (the warm bath) gives it while it lasts", () => {
    const world = World.of([BIG_LAWN], [{ def: "te.warm_bath", at: [1, 4, Z] }]);
    world.join("ada", 1.5, 5.5);
    expect(world.act("ada", sit())).toBeUndefined();
    const held = holds(world, "modifier.refreshed");
    expect(held?.untilTick).toBe(world.state.tick + ticks(10 * 60));
  });

  test("with the cozy bench a seated character heals a little every second", () => {
    const world = dining();
    world.patch("ada", { health: 40, licenses: ["license.cozy_bench"] });
    world.act("ada", sit());
    world.tick(ticks(3));
    expect(world.player("ada").health).toBe(40 + 3 * balance.licenses.benchHealPerSec);
    // Without it, a seat heals nothing.
    const plain = dining();
    plain.patch("ada", { health: 40 });
    plain.act("ada", sit());
    plain.tick(ticks(3));
    expect(plain.player("ada").health).toBe(40);
  });

  test("a seat that is broken stands its sitter up", () => {
    const world = dining();
    world.act("ada", sit());
    const tileEntities = new Map(world.zone.tileEntities);
    tileEntities.delete(`${CHAIR.x},${CHAIR.y},${CHAIR.z}`);
    world.state = {
      ...world.state,
      zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
    };
    world.tick();
    expect(world.player("ada").sitting).toBeNull();
  });
});

describe("feasts (5.7, acceptance 176)", () => {
  test("176: two dishes are no feast, three different ones on one table are", () => {
    const world = dining();
    lay(world, 1, [dish("omelette"), dish("omelette")]);
    lay(world, 2, [dish("pancakes")]);
    world.act("ada", sit());
    expect(holds(world, feast.modifier)).toBeUndefined();
    expect(world.state.counters["feasts"]).toBeUndefined();

    world.walk("ada", 1, 0, 2);
    lay(world, 2, [dish("pancakes"), dish("custard")]);
    world.walk("ada", -1, 0, 2);
    const tick = world.state.tick;
    expect(world.act("ada", sit())).toBeUndefined();
    const hours = feast.hours * balance.time.ticksPerHour;
    expect(holds(world, feast.modifier)?.untilTick).toBe(tick + hours);
    // Each dish's buff at half its length.
    const half = ticks(600 * feast.buffMul);
    for (const name of ["omelette", "pancakes", "custard"]) {
      expect(holds(world, `modifier.dish.${name}`)?.untilTick).toBe(tick + half);
    }
    expect(world.state.counters["feasts"]).toBe(1);
    expect(of(world, "feast").at(-1)?.dishes).toHaveLength(3);
  });

  test("176: the feast lifts max health, and comes once a day", () => {
    const world = dining();
    lay(world, 1, [dish("omelette"), dish("pancakes")]);
    lay(world, 2, [dish("custard")]);
    const base = balance.character.hpPerHeart * world.player("ada").maxHearts;
    world.act("ada", sit());
    expect(
      maxHealthOf(new Draft(world.state, world.ctx, world.state.tick), world.player("ada")),
    ).toBe(base + feast.maxHealth);
    world.walk("ada", 1, 0, 2);
    world.walk("ada", -1, 0, 2);
    expect(world.act("ada", sit())).toBeUndefined();
    expect(world.state.counters["feasts"]).toBe(1);
  });

  test("176: a seat beside any piece of the table counts", () => {
    const world = dining();
    world.join("ben", 4.5, 3.5);
    lay(world, 1, [dish("omelette"), dish("pancakes")]);
    lay(world, 2, [dish("custard")]);
    expect(world.act("ben", sit(EAST_CHAIR))).toBeUndefined();
    expect(holds(world, feast.modifier, "ben")).toBeDefined();
  });

  test("176: in the evening a villager sits at a feast, and is friendship once a day", () => {
    const world = dining(feast.fromHour + 0.5, true);
    lay(world, 1, [dish("omelette"), dish("pancakes")]);
    lay(world, 2, [dish("custard")]);
    world.act("ada", sit());
    // Fern walks to the free chair, east of the table.
    world.ticksUntil(() => (world.state.counters["feast_guests"] ?? 0) > 0, 4000);
    const fern = world.state.villagers[FERN];
    expect(Math.abs(Math.floor(fern?.pos.x ?? 0) - EAST_CHAIR.x)).toBeLessThanOrEqual(1);
    expect(world.state.counters["feast_guests"]).toBe(1);
    const points = world.player("ada").friendship[FERN]?.points ?? 0;
    expect(points).toBe(balance.villagers.feastSeat);
    // The next steps give nothing more today.
    world.tick(200);
    expect(world.player("ada").friendship[FERN]?.points).toBe(points);
  });

  test("before the evening villagers keep their own day", () => {
    const world = dining(12, true);
    lay(world, 1, [dish("omelette"), dish("pancakes")]);
    lay(world, 2, [dish("custard")]);
    world.act("ada", sit());
    world.tick(400);
    expect(world.state.counters["feast_guests"]).toBeUndefined();
  });
});

describe("the fridge and the Hospitality counters (acceptance 177)", () => {
  test("177: a fridge beside a pot is part of its kitchen, and holds dishes only", () => {
    const world = World.of(
      [BIG_LAWN],
      [
        { def: "te.pot", at: [1, 3, Z] },
        { def: "te.fridge", at: [2, 3, Z] },
      ],
    );
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home zone");
    const kitchen = kitchenAt(zone, { x: 1, y: 3, z: Z });
    expect(kitchen.map((piece) => piece.def)).toContain("te.fridge");
    const fridge = kitchen.find((piece) => piece.def === "te.fridge");
    if (!fridge) throw new Error("no fridge in the kitchen");
    const def = zone.entityDef(fridge);
    const container = def?.components.find((component) => component.kind === "container");
    expect(container && "filter" in container ? container.filter : []).toEqual(["dish"]);
  });

  test("the largest food journal is counted", () => {
    const world = dining();
    world.patch("ada", { inventory: [dish("omelette"), dish("pancakes")], health: 20 });
    expect(world.act("ada", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.act("ada", { type: "useItem", slot: 1 })).toBeUndefined();
    expect(world.state.counters["journal"]).toBe(2);
  });

  test("a three star favorite dish given is counted, a plainer one is not", () => {
    const world = dining(9, true);
    world.patch("ada", { inventory: [dish("garden_salad", 2), dish("garden_salad", 3)] });
    const gift = { type: "interact", verb: "gift", x: 2, y: 0, z: Z } as const;
    world.walk("ada", 0, -1, 30);
    world.patch("ada", { body: { ...world.player("ada").body, x: 1.5, y: 0.5 }, selected: 0 });
    expect(world.act("ada", gift)).toBeUndefined();
    expect(world.state.counters["favorite_dish"]).toBeUndefined();
    world.patch("ada", { selected: 1 });
    expect(world.act("ada", gift)).toBeUndefined();
    expect(world.state.counters["favorite_dish"]).toBe(1);
  });
});
