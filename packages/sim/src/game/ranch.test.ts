import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, defs, house, World } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import { barnChores } from "./ranch";
import type { Animal, GameEvent } from "./state";

/**
 * Barn animals (docs/25-milestone-v0.4-spec.md, 5.9 and 6.11), acceptance
 * 179 and 180. The barn is the test house with no bed: inside x 7 to 10,
 * y 1 to 3 on layer 9, a trough at (7, 3) and a feeder at (10, 1).
 */

const Z = 9;
const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const TROUGH = [7, 3, Z] as const;
const FEEDER = [10, 1, Z] as const;
const hay = (count: number): ItemStack => ({ item: "item.hay", count });
const basket = (animal = "clucker", count = 1): ItemStack => ({
  item: `item.${animal}_basket`,
  count,
});

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

interface BarnOptions {
  bed?: boolean;
  trough?: boolean;
  feed?: ItemStack[];
  waterMb?: number;
  held?: ItemStack[];
  seed?: number;
  weather?: string;
  /** A plank fence around the lawn below the barn door, making a pen. */
  pen?: boolean;
}

function barn(options: BarnOptions = {}): World {
  const built = house({ without: ["stool", "torch"] });
  const entities = built.entities.filter((one) => options.bed || one.def !== "te.bed");
  if (options.trough !== false) entities.push({ def: "te.trough", at: TROUGH });
  entities.push({ def: "te.feeder", at: FEEDER });
  const fence = "block.plank_fence";
  // The barn door is at (8, 4): the pen is x 6 to 11, y 5 to 8, fenced on layer 9.
  const pen: typeof built.boxes = options.pen
    ? [
        { block: fence, from: [5, 4, Z], to: [5, 9, Z] },
        { block: fence, from: [12, 4, Z], to: [12, 9, Z] },
        { block: fence, from: [5, 9, Z], to: [12, 9, Z] },
      ]
    : [];
  const world = World.of([BIG_LAWN, ...built.boxes, ...pen], entities, {
    hour: 12,
    seed: options.seed ?? 1,
    ...(options.weather ? { weather: options.weather } : {}),
  });
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home zone");
  const tileEntities = new Map(home.tileEntities);
  const set = (at: readonly [number, number, number], state: TileEntity["state"]) => {
    const key = at.join(",");
    const piece = tileEntities.get(key);
    if (piece) tileEntities.set(key, { ...piece, state: { ...piece.state, ...state } });
  };
  const slots = Array<ItemStack | null>(balance.animals.feederSlots).fill(null);
  (options.feed ?? []).forEach((stack, i) => (slots[i] = stack));
  set(FEEDER, { container: { slots } });
  set(TROUGH, { tank: { fluid: "fluid.water", mb: options.waterMb ?? 1000 } });
  world.state = {
    ...world.state,
    blooms: 2,
    flags: { "bloom.1": true, "bloom.2": true },
    zones: { ...world.state.zones, home: { ...home, tileEntities } },
  };
  world.join("ada", 9.5, 2.5, options.held ?? [basket()]);
  return world;
}

const animals = (world: World): Animal[] => Object.values(world.state.animals);
const only = (world: World): Animal => {
  const [animal] = animals(world);
  if (!animal) throw new Error("no animal");
  return animal;
};

/** Runs the clock to the first morning of the next day (the morning pass runs). */
function nextMorning(world: World): void {
  const day = world.state.clock.day;
  world.step({ type: "setClock", day, tickOfDay: DAY - 1 });
  world.tick(1);
  expect(world.state.clock.day).toBe(day + 1);
}

const placeAt = (world: World, x: number, y: number, slot = 0) =>
  world.act("ada", { type: "place", slot, x, y, z: Z });

describe("barns (5.9, acceptance 180)", () => {
  test("180: a basket set down in a closed room with a trough and a feeder moves in", () => {
    const world = barn();
    expect(placeAt(world, 8, 2)).toBeUndefined();
    expect(world.has("ada", "item.clucker_basket")).toBe(0);
    expect(only(world)).toMatchObject({
      def: "animal.clucker",
      barn: { x: FEEDER[0], y: FEEDER[1], z: Z },
      affection: 0,
    });
    expect(of(world, "animals")).toHaveLength(1);
  });

  test("180: no trough, a bed or an open room is no barn, and the basket is kept", () => {
    for (const world of [barn({ trough: false }), barn({ bed: true })]) {
      expect(placeAt(world, 8, 2)).toBe("no_barn");
      expect(world.has("ada", "item.clucker_basket")).toBe(1);
    }
    const world = barn();
    // Outside the walls, on the open lawn.
    world.patch("ada", { body: { ...world.player("ada").body, x: 9.5, y: 6.5 } });
    expect(placeAt(world, 9, 6)).toBe("no_barn");
  });

  test("180: a barn holds 8 animals", () => {
    const world = barn({ held: [basket("clucker", 1), basket("woolie", 1)] });
    const filled: Record<string, Animal> = {};
    for (let i = 0; i < balance.animals.barnMax; i++) {
      filled[`a${i}`] = {
        id: `a${i}`,
        def: "animal.clucker",
        zoneId: "home",
        barn: { x: FEEDER[0], y: FEEDER[1], z: Z },
        pos: { x: 8.5, y: 3.5, h: 2 * Z },
        affection: 0,
        fedDay: 0,
        pettedDay: 0,
        madeDay: 1,
        ready: null,
        moveAt: 1e9,
        out: null,
      };
    }
    world.state = { ...world.state, animals: filled };
    expect(placeAt(world, 8, 2)).toBe("barn_full");
  });
});

describe("feeding, petting and products (5.9, acceptance 179)", () => {
  test("179: fed from the feeder at 6:00, a product the next morning", () => {
    const world = barn({ feed: [hay(5)] });
    placeAt(world, 8, 2);
    const day = world.state.clock.day;
    nextMorning(world);
    // The first morning: breakfast from the feeder, with water from the trough.
    expect(only(world)).toMatchObject({ fedDay: day + 1, ready: null });
    expect(world.entity(...FEEDER)?.state.container?.slots[0]).toEqual(hay(4));
    expect(world.entity(...TROUGH)?.state.tank?.mb).toBe(1000 - balance.animals.waterPerDay);
    nextMorning(world);
    // Fed yesterday: an egg today.
    expect(only(world).ready).toMatchObject({ item: "item.egg", count: 1 });
  });

  test("179: an animal nobody fed makes nothing, and a dry trough feeds nobody", () => {
    const world = barn({ feed: [hay(5)], waterMb: 0 });
    placeAt(world, 8, 2);
    nextMorning(world);
    nextMorning(world);
    expect(only(world)).toMatchObject({ fedDay: 0, ready: null });
    expect(world.entity(...FEEDER)?.state.container?.slots[0]).toEqual(hay(5));
  });

  test("179: the feed in hand, once a day; a woolie makes wool every three days", () => {
    const world = barn({ held: [basket("woolie"), hay(9)] });
    placeAt(world, 8, 2);
    const start = world.state.clock.day;
    const feed = () => {
      world.patch("ada", { selected: 1 });
      return world.act("ada", { type: "interact", verb: "feed", x: 8, y: 2, z: Z });
    };
    world.patch("ada", { selected: 0 });
    expect(world.act("ada", { type: "interact", verb: "feed", x: 8, y: 2, z: Z })).toBe(
      "missing_items",
    );
    expect(feed()).toBeUndefined();
    expect(feed()).toBe("not_hungry");
    for (let day = 1; day <= 3; day++) {
      const pos = only(world).pos;
      nextMorning(world);
      // Keep it where the hand can reach.
      world.state = {
        ...world.state,
        animals: { [only(world).id]: { ...only(world), pos, moveAt: 1e9 } },
      };
      if (day < 3) expect(only(world).ready).toBeNull();
      feed();
    }
    expect(world.state.clock.day).toBe(start + 3);
    expect(only(world).ready).toMatchObject({ item: "item.wool" });
  });

  test("179: petting once a day raises affection the next morning, and picks up the product", () => {
    const world = barn({ feed: [hay(9)] });
    placeAt(world, 8, 2);
    // Plain genes, so its temperament adds nothing (v0.8, call 29).
    const plain = { yield: 1, speed: 1, temperament: 1, coat: 0 };
    world.state = {
      ...world.state,
      animals: { [only(world).id]: { ...only(world), moveAt: 1e9, genes: plain } },
    };
    const pet = () => world.act("ada", { type: "interact", verb: "pet", x: 8, y: 2, z: Z });
    expect(pet()).toBeUndefined();
    expect(pet()).toBe("already_claimed");
    expect(of(world, "petted")).toHaveLength(1);
    nextMorning(world);
    expect(only(world).affection).toBe(balance.animals.affectionPerPet);
    // Not petted that day: no more affection the morning after, but an egg.
    nextMorning(world);
    expect(only(world).affection).toBe(balance.animals.affectionPerPet);
    expect(only(world).ready).not.toBeNull();
    expect(pet()).toBeUndefined();
    expect(world.has("ada", "item.egg")).toBe(1);
    expect(only(world).ready).toBeNull();
  });

  test("179: stars follow affection", () => {
    const stars = (affection: number) => {
      const counts = [0, 0, 0, 0];
      for (let seed = 1; seed <= 60; seed++) {
        const world = barn({ feed: [hay(9)], seed });
        placeAt(world, 8, 2);
        const animal = only(world);
        world.state = {
          ...world.state,
          animals: { [animal.id]: { ...animal, affection, fedDay: world.state.clock.day } },
        };
        nextMorning(world);
        const ready = only(world).ready;
        const got = ready?.inst && "stars" in ready.inst ? ready.inst.stars : 0;
        counts[got] = (counts[got] ?? 0) + 1;
      }
      return counts;
    };
    const fond = stars(100);
    const shy = stars(0);
    expect((fond[2] ?? 0) + (fond[3] ?? 0)).toBeGreaterThan((shy[2] ?? 0) + (shy[3] ?? 0));
    expect(shy[0] ?? 0).toBeGreaterThan(fond[0] ?? 0);
  });

  test("animals wander inside their barn and sleep at night", () => {
    const world = barn();
    placeAt(world, 8, 2);
    const inside = (a: Animal) => a.pos.x > 7 && a.pos.x < 11 && a.pos.y > 1 && a.pos.y < 4;
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      world.tick(60);
      expect(inside(only(world))).toBe(true);
      seen.add(`${only(world).pos.x},${only(world).pos.y}`);
    }
    expect(seen.size).toBeGreaterThan(1);
    world.step({ type: "setClock", tickOfDay: 15 * balance.time.ticksPerHour });
    const before = only(world).pos;
    world.tick(600);
    expect(only(world).pos).toEqual(before);
  });
});

describe("the Rancher's bell (v0.7, 5.1, acceptance 302)", () => {
  test("302: rung in a barn, it takes every product waiting there into the bag", () => {
    const world = barn({ held: [basket("clucker", 2), { item: "item.shepherds_bell", count: 1 }] });
    placeAt(world, 8, 2);
    placeAt(world, 8, 3);
    const ring = () => world.act("ada", { type: "useItem", slot: 1 });
    expect(ring()).toBe("wrong_target");
    const egg: ItemStack = { item: "item.egg", count: 1, inst: { stars: 1 } };
    world.state = {
      ...world.state,
      animals: Object.fromEntries(animals(world).map((one) => [one.id, { ...one, ready: egg }])),
    };
    expect(ring()).toBeUndefined();
    expect(world.has("ada", "item.egg")).toBe(2);
    expect(animals(world).every((one) => one.ready === null)).toBe(true);
    expect(world.state.counters["animal_products"]).toBe(2);
    // Out on the lawn there is no barn to ring in.
    world.patch("ada", { body: { ...world.player("ada").body, x: 2.5, y: 8.5 } });
    expect(ring()).toBe("wrong_target");
  });
});

describe("the animals job (6.7)", () => {
  test("chores: products into the chest, the feeder topped up, one animal petted", () => {
    const world = barn({ held: [basket("clucker", 2)] });
    placeAt(world, 8, 2);
    placeAt(world, 9, 3);
    const [first, second] = animals(world);
    if (!first || !second) throw new Error("two animals");
    const egg: ItemStack = { item: "item.egg", count: 1, inst: { stars: 1 } };
    world.state = {
      ...world.state,
      animals: { [first.id]: { ...first, ready: egg }, [second.id]: second },
    };
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone("home");
    if (!zone) throw new Error("no home zone");
    const chest = {
      def: "te.wood_chest",
      x: 9,
      y: 1,
      z: Z,
      state: { container: { slots: [hay(6), null, null] } },
    } as TileEntity;
    zone.putEntity(chest);
    const kept: ItemStack[] = [];
    const waiting = barnChores(draft, zone, { x: FEEDER[0], y: FEEDER[1], z: Z }, chest, (s) => {
      kept.push(...s);
      return true;
    });
    expect(waiting).toBeNull();
    expect(kept).toEqual([egg]);
    expect(draft.animals[first.id]?.ready).toBeNull();
    expect(zone.entity(...FEEDER)?.state.container?.slots[0]).toEqual(hay(6));
    expect(zone.entity(9, 1, Z)?.state.container?.slots[0]).toBeNull();
    const petted = Object.values(draft.animals).filter((a) => a.pettedDay === draft.clock.day);
    expect(petted).toHaveLength(1);
  });
});

describe("the pen (5.9)", () => {
  const outside = (a: Animal) => a.pos.y > 4;
  const wander = (world: World) => {
    placeAt(world, 8, 3);
    let out = false;
    for (let i = 0; i < 200 && !out; i++) {
      world.tick(60);
      // Stay in the pen hours.
      world.step({ type: "setClock", tickOfDay: 6 * balance.time.ticksPerHour });
      const animal = only(world);
      out = outside(animal);
      expect(animal.pos.y).toBeLessThan(9);
      expect(animal.pos.x).toBeGreaterThan(5);
      expect(animal.pos.x).toBeLessThan(12);
    }
    return out;
  };

  test("on a clear day an animal hops out into a fenced pen, and never past its fence", () => {
    const world = barn({ pen: true, weather: "weather.clear" });
    expect(wander(world)).toBe(true);
    expect(only(world).out).not.toBeNull();
    // When the outing ends it goes back in through the door, before the night.
    world.step({ type: "setClock", tickOfDay: 12 * balance.time.ticksPerHour });
    world.tick(200);
    expect(only(world).out).toBeNull();
    expect(only(world).pos.y).toBeLessThan(4);
  });

  test("with no fence, or on a rainy day, it stays in the barn", () => {
    expect(wander(barn({ pen: false, weather: "weather.clear" }))).toBe(false);
    expect(wander(barn({ pen: true, weather: "weather.rain" }))).toBe(false);
  });
});

describe("the Feeding Fern (v0.7, 5.3)", () => {
  test("at 6:00 a Feeding Fern at work feeds the barn's animals the feeder could not, 30 each", () => {
    const world = barn();
    expect(placeAt(world, 8, 2)).toBeUndefined();
    const home = world.state.zones["home"];
    if (!home) throw new Error("no home");
    const tileEntities = new Map(home.tileEntities);
    tileEntities.set(`9,1,${Z}`, {
      def: "te.stone_pool",
      x: 9,
      y: 1,
      z: Z,
      state: { store: { stored: 100, rate: 0 } },
    });
    tileEntities.set(`8,1,${Z}`, { def: "te.feeding_fern", x: 8, y: 1, z: Z, state: {} });
    world.state = {
      ...world.state,
      blooms: 3,
      zones: { ...world.state.zones, home: { ...home, tileEntities } },
    };
    world.step({ type: "refresh" });
    nextMorning(world);
    expect(only(world).fedDay).toBe(world.state.clock.day);
    expect(world.state.counters["fern_fed"]).toBe(1);
    const pool = world.state.zones["home"]?.tileEntities.get(`9,1,${Z}`);
    expect(pool?.state.store?.stored).toBeCloseTo(100 - balance.nectar.feeder.cost, 5);
  });
});

describe("love and babies (v0.8, 5.4, acceptance 347)", () => {
  const wheat = (count: number): ItemStack => ({ item: "item.wheat", count });

  /** Two cluckers in the barn, kept still where a hand reaches them. */
  function pair(seed = 1): World {
    const world = barn({ feed: [hay(30)], held: [basket("clucker", 2), wheat(10)], seed });
    placeAt(world, 8, 2);
    placeAt(world, 9, 2);
    still(world);
    return world;
  }
  const still = (world: World) => {
    const kept: Record<string, Animal> = {};
    for (const one of animals(world)) {
      const x = one.pos.x < 9 ? 8.5 : 9.5;
      kept[one.id] = { ...one, pos: { ...one.pos, x, y: 2.5 }, moveAt: 1e9 };
    }
    world.state = { ...world.state, animals: kept };
  };
  const love = (world: World, x: number) => {
    world.patch("ada", { selected: 1 });
    return world.act("ada", { type: "interact", verb: "feed", x, y: 2, z: Z });
  };

  test("a new animal has stats of 1 to 2 and the plain coat", () => {
    const world = pair();
    for (const one of animals(world)) {
      for (const stat of [one.genes?.yield, one.genes?.speed, one.genes?.temperament]) {
        expect(stat).toBeGreaterThanOrEqual(1);
        expect(stat).toBeLessThanOrEqual(balance.animals.startMax);
      }
      expect(one.genes?.coat).toBe(0);
    }
  });

  test("347: two loved animals of a kind have a baby at 6:00 with genes from both, and the cooldown holds", () => {
    const world = pair();
    expect(love(world, 8)).toBeUndefined();
    expect(love(world, 8)).toBe("already_claimed");
    expect(love(world, 9)).toBeUndefined();
    const parents = animals(world);
    nextMorning(world);
    const baby = animals(world).find((one) => !parents.some((p) => p.id === one.id));
    expect(baby).toBeDefined();
    if (!baby?.genes) throw new Error("no baby");
    const [a, b] = parents.map((one) => one.genes);
    for (const stat of ["yield", "speed", "temperament"] as const) {
      const low = Math.min(a?.[stat] ?? 1, b?.[stat] ?? 1);
      const high = Math.max(a?.[stat] ?? 1, b?.[stat] ?? 1);
      expect(baby.genes[stat]).toBeGreaterThanOrEqual(low);
      expect(baby.genes[stat]).toBeLessThanOrEqual(Math.min(5, high + 1));
    }
    expect(baby.youngUntil).toBe(world.state.clock.day + balance.animals.youngDays);
    expect(world.state.counters["animals_bred:animal.clucker"]).toBe(1);
    // Loved again the next day, they wait out the cooldown.
    still(world);
    love(world, 8);
    love(world, 9);
    nextMorning(world);
    expect(animals(world)).toHaveLength(3);
  });

  test("one loved animal alone has no baby, and a young one makes no product", () => {
    const world = pair();
    love(world, 8);
    nextMorning(world);
    expect(animals(world)).toHaveLength(2);
    const [first] = animals(world);
    if (!first) throw new Error("none");
    world.state = {
      ...world.state,
      animals: {
        ...world.state.animals,
        [first.id]: {
          ...first,
          youngUntil: world.state.clock.day + 2,
          fedDay: world.state.clock.day,
        },
      },
    };
    nextMorning(world);
    expect(world.state.animals[first.id]?.ready).toBeNull();
  });

  test("a golden morning gives the next baby one more on every stat", () => {
    const world = pair();
    const plain = { yield: 1, speed: 1, temperament: 1, coat: 0 };
    world.state = {
      ...world.state,
      animals: Object.fromEntries(
        animals(world).map((one) => [one.id, { ...one, genes: plain, golden: true as const }]),
      ),
    };
    love(world, 8);
    love(world, 9);
    nextMorning(world);
    const baby = animals(world).find((one) => one.youngUntil !== undefined);
    for (const stat of ["yield", "speed", "temperament"] as const) {
      expect(baby?.genes?.[stat]).toBeGreaterThanOrEqual(2);
    }
  });

  test("the first rare coat of a kind is sure by its rareCoatPity-th baby (D-313)", () => {
    const world = pair();
    const bred = balance.animals.rareCoatPity - 1;
    world.state = {
      ...world.state,
      counters: { ...world.state.counters, "animals_bred:animal.clucker": bred },
    };
    love(world, 8);
    love(world, 9);
    nextMorning(world);
    const coats = defs.animal("animal.clucker")?.coats.length ?? 0;
    const baby = animals(world).find((one) => one.youngUntil !== undefined);
    expect(baby?.genes?.coat).toBeGreaterThanOrEqual(coats - 2);
    expect(world.state.counters["rare_coats:animal.clucker"]).toBe(1);
  });
});

/** Puts a stack in the first free slot of Ada's bag. */
function give(world: World, stack: ItemStack): void {
  const inventory = [...world.player("ada").inventory];
  inventory[inventory.indexOf(null)] = stack;
  world.patch("ada", { inventory });
}

describe("an animal lifted back into its basket (D-313)", () => {
  test("an empty hand lifts an animal into its basket with its genes, and set down again it is as it was", () => {
    const world = barn();
    expect(placeAt(world, 8, 2)).toBeUndefined();
    const placed = only(world);
    const genes = { yield: 5, speed: 4, temperament: 3, coat: 2 };
    world.state = {
      ...world.state,
      animals: { [placed.id]: { ...placed, genes, affection: 40 } },
    };
    const lift = () => world.act("ada", { type: "interact", verb: "lift", x: 8, y: 2, z: Z });
    // Holding something, the lift is the wrench's: nothing happens to the animal.
    give(world, hay(1));
    world.act("ada", { type: "selectSlot", slot: 0 });
    expect(lift()).toBeDefined();
    expect(animals(world)).toHaveLength(1);
    world.act("ada", { type: "selectSlot", slot: 5 });
    expect(lift()).toBeUndefined();
    expect(animals(world)).toHaveLength(0);
    const slot = world
      .player("ada")
      .inventory.findIndex((stack) => stack?.item === "item.clucker_basket");
    expect(world.player("ada").inventory[slot]?.inst).toEqual({
      animal: { ...genes, affection: 40 },
    });
    expect(placeAt(world, 9, 2, slot)).toBeUndefined();
    expect(only(world)).toMatchObject({ genes, affection: 40 });
  });

  test("a full barn has room again once an animal is lifted out", () => {
    const world = barn();
    const basketSlot = () =>
      world.player("ada").inventory.findIndex((stack) => stack?.item === "item.clucker_basket");
    // The barn's free floor, round its trough and feeder.
    const floor = [7, 8, 9, 10].flatMap((x) => [1, 2, 3].map((y) => [x, y] as const));
    const free = floor.filter(([x, y]) => !(x === 7 && y === 3) && !(x === 10 && y === 1));
    for (let i = 0; i < balance.animals.barnMax; i++) {
      if (basketSlot() < 0) give(world, basket());
      const [x, y] = free[i] ?? [0, 0];
      expect(placeAt(world, x, y, basketSlot())).toBeUndefined();
    }
    give(world, basket());
    expect(placeAt(world, 9, 3, basketSlot())).toBe("barn_full");
    const one = animals(world)[0];
    if (!one) throw new Error("no animal");
    world.act("ada", { type: "selectSlot", slot: 8 });
    const [x, y] = [Math.floor(one.pos.x), Math.floor(one.pos.y)];
    expect(world.act("ada", { type: "interact", verb: "lift", x, y, z: Z })).toBeUndefined();
    expect(placeAt(world, 9, 3, basketSlot())).toBeUndefined();
  });
});
