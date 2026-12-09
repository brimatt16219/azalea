import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import { nectarHeld } from "./nectar";

/**
 * Rituals (docs/28-milestone-v0.7-spec.md, 5.3, 5.5 and 6.6, D-237, D-253),
 * acceptance 310 and 313. The altar stands at (6, 4, 9) on a 3 by 3 of
 * livingstone, with pedestals west and east of it and two living pools south.
 */

const Z = 9;
const SEC = 20;
const ALTAR = { x: 6, y: 4, z: Z } as const;
const WEST = { x: 5, y: 4, z: Z } as const;
const EAST = { x: 7, y: 4, z: Z } as const;
const GROUND: Box = { block: "block.grass", from: [0, 0, 8], to: [14, 10, 8] };
const STONE: Box = { block: "block.livingstone", from: [5, 3, 8], to: [7, 5, 8] };
const one = (item: string, count = 1): ItemStack => ({ item, count });
const E = (type: string) => `item.essence_${type}`;

type At = { readonly x: number; readonly y: number; readonly z: number };

function put(world: World, at: At, entity: TileEntity | undefined): void {
  const tileEntities = new Map(world.zone.tileEntities);
  const key = `${at.x},${at.y},${at.z}`;
  if (entity) tileEntities.set(key, entity);
  else tileEntities.delete(key);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

/** Puts a stack in the one slot of an altar or a pedestal. */
function lay(world: World, at: At, stack: ItemStack | null): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error(`nothing at ${at.x},${at.y}`);
  put(world, at, { ...entity, state: { ...entity.state, container: { slots: [stack] } } });
}

/** Fills a pool's store, at rest. */
function fillPool(world: World, at: At, stored: number): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error("no pool");
  put(world, at, { ...entity, state: { ...entity.state, store: { stored, rate: 0 } } });
}

const slot = (world: World, at: At) => world.entity(at.x, at.y, at.z)?.state.container?.slots[0];

function held(world: World, at: At): number {
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  const zone = draft.zone(HOME);
  if (!zone) throw new Error("no home");
  return nectarHeld(draft, zone, at);
}

const POOLS = [
  { x: 4, y: 7, z: Z },
  { x: 8, y: 7, z: Z },
] as const;

function circle(options: { pools?: number; hour?: number; stone?: boolean } = {}): World {
  const pieces = [
    { def: "te.ritual_altar", at: [ALTAR.x, ALTAR.y, Z] as const },
    { def: "te.pedestal", at: [WEST.x, WEST.y, Z] as const },
    { def: "te.pedestal", at: [EAST.x, EAST.y, Z] as const },
    ...POOLS.map((at) => ({ def: "te.living_pool", at: [at.x, at.y, Z] as const })),
  ];
  const boxes = options.stone === false ? [GROUND] : [GROUND, STONE];
  const world = World.of(boxes, pieces, { hour: options.hour ?? 10 });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("a", 6.5, 2.5);
  for (const at of POOLS) fillPool(world, at, options.pools ?? balance.nectar.pool.living);
  return world;
}

const begin = (world: World, ritual: string, profileId = "a") =>
  world.act(profileId, { type: "ritual", ...ALTAR, ritual });

const conclave = (world: World) => {
  lay(world, ALTAR, one("item.bloomsteel_ingot"));
  lay(world, WEST, one("item.skysilver_ingot"));
  lay(world, EAST, one("item.verdant_blend"));
};

const told = (world: World) =>
  world.events.filter((event) => event.type === "rituals").at(-1) as
    { list: { ritual: string; lacks: string[] }[] } | undefined;

const lacksOf = (world: World, ritual: string) => {
  world.act("a", { type: "interact", verb: "open", ...ALTAR });
  return told(world)?.list.find((one) => one.ritual === ritual)?.lacks;
};

describe("the Verdant Conclave (acceptance 310)", () => {
  test("310: takes exactly its inputs and 200,000 Nectar, and makes a verdant ingot", () => {
    const world = circle();
    conclave(world);
    // A spare on the pedestal stays there.
    lay(world, WEST, one("item.skysilver_ingot", 3));
    const before = held(world, POOLS[0]) + held(world, POOLS[1]);
    expect(before).toBe(200_000);
    expect(begin(world, "recipe.ritual_verdant_conclave")).toBeUndefined();
    expect(slot(world, ALTAR)).toBeNull();
    expect(slot(world, WEST)).toEqual(one("item.skysilver_ingot", 2));
    expect(slot(world, EAST)).toBeNull();
    expect(held(world, POOLS[0]) + held(world, POOLS[1])).toBeCloseTo(0, 5);
    const recipe = defs.recipe("recipe.ritual_verdant_conclave");
    world.tick(SEC * (recipe?.timeSec ?? 0) + SEC);
    expect(slot(world, ALTAR)).toEqual(one("item.verdant_ingot"));
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual).toBeUndefined();
    expect(slot(world, WEST)).toEqual(one("item.skysilver_ingot", 2));
    expect(world.state.counters["rituals:recipe.ritual_verdant_conclave"]).toBe(1);
  });

  test("310: it asks for livingstone under the altar and a living pool", () => {
    const world = circle({ stone: false });
    conclave(world);
    expect(begin(world, "recipe.ritual_verdant_conclave")).toBe("missing");
    expect(lacksOf(world, "recipe.ritual_verdant_conclave")).toEqual(["livingstone"]);
    const short = circle({ pools: 60_000 });
    conclave(short);
    expect(begin(short, "recipe.ritual_verdant_conclave")).toBe("missing");
    expect(lacksOf(short, "recipe.ritual_verdant_conclave")).toEqual(["nectar"]);
    // Nothing was taken by a refusal.
    expect(slot(short, ALTAR)).toEqual(one("item.bloomsteel_ingot"));
  });
});

describe("a ritual's circle (acceptance 313)", () => {
  test("313: a ritual that lacks something is refused with the list, and takes nothing", () => {
    const world = circle();
    lay(world, ALTAR, one(E("grove")));
    lay(world, WEST, one("item.bone_meal", 4));
    expect(begin(world, "recipe.ritual_blossoming")).toBe("missing");
    expect(lacksOf(world, "recipe.ritual_blossoming")).toEqual([E("solar"), E("fairy")]);
    expect(slot(world, ALTAR)).toEqual(one(E("grove")));
    expect(slot(world, WEST)).toEqual(one("item.bone_meal", 4));
  });

  test("313: a pedestal broken pauses it, and put back it goes on with nothing lost", () => {
    const world = circle();
    conclave(world);
    expect(begin(world, "recipe.ritual_verdant_conclave")).toBeUndefined();
    expect(begin(world, "recipe.ritual_verdant_conclave")).toBe("busy");
    world.tick(SEC * 5);
    const pedestal = world.entity(EAST.x, EAST.y, Z);
    put(world, EAST, undefined);
    world.tick(SEC * 2);
    const paused = world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual;
    expect(paused?.paused).toBe(true);
    const left = paused?.left ?? 0;
    // Paused for a long while, it neither finishes nor loses anything.
    world.tick(SEC * 60);
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual?.left).toBe(left);
    expect(slot(world, ALTAR)).toBeNull();
    if (!pedestal) throw new Error("no pedestal");
    put(world, EAST, pedestal);
    world.tick(SEC * 2);
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual?.paused).toBe(false);
    world.tick(SEC * 30);
    expect(slot(world, ALTAR)).toEqual(one("item.verdant_ingot"));
  });

  test("313: the altar cannot be broken while a ritual runs", () => {
    const world = circle();
    conclave(world);
    begin(world, "recipe.ritual_verdant_conclave");
    expect(world.act("a", { type: "breakStart", ...ALTAR })).toBe("not_empty");
    expect(world.entity(ALTAR.x, ALTAR.y, Z)?.def).toBe("te.ritual_altar");
  });

  test("the Font key begins a ritual from anywhere in the zone; without it, out of reach is too far", () => {
    const world = circle();
    conclave(world);
    world.join("b", 13.5, 9.5);
    expect(begin(world, "recipe.ritual_verdant_conclave", "b")).toBe("too_far");
    world.patch("b", {
      inventory: [one("item.font_key"), ...world.player("b").inventory.slice(1)],
    });
    expect(begin(world, "recipe.ritual_verdant_conclave", "b")).toBeUndefined();
  });
});

describe("asking a far circle (D-254)", () => {
  test("a ritual with none named tells what the altar lacks, from afar only with the Font key", () => {
    const world = circle();
    conclave(world);
    world.join("b", 13.5, 9.5);
    const ask = () => world.act("b", { type: "ritual", ...ALTAR });
    expect(ask()).toBe("too_far");
    world.patch("b", {
      inventory: [one("item.font_key"), ...world.player("b").inventory.slice(1)],
    });
    expect(ask()).toBeUndefined();
    const list = told(world)?.list;
    expect(list?.find((one) => one.ritual === "recipe.ritual_verdant_conclave")?.lacks).toEqual([]);
    // Asking opens nothing and takes nothing.
    expect(world.player("b").open).toBeNull();
    expect(slot(world, ALTAR)).toEqual(one("item.bloomsteel_ingot"));
    expect(world.act("b", { type: "ritual", x: 1, y: 1, z: Z })).toBe("wrong_target");
  });
});

describe("the Florabinding rituals (5.5)", () => {
  test("Gentle Rain rains at home until 18:00, once a day", () => {
    const world = circle();
    const rain = () => {
      lay(world, ALTAR, one(E("tide")));
      lay(world, WEST, one("item.rune_water"));
      lay(world, EAST, one(E("storm"), 2));
    };
    rain();
    const before = world.state.weather.today;
    expect(begin(world, "recipe.ritual_gentle_rain")).toBeUndefined();
    world.tick(SEC * 11);
    expect(world.state.weather.today).toBe("weather.rain");
    rain();
    expect(begin(world, "recipe.ritual_gentle_rain")).toBe("missing");
    expect(lacksOf(world, "recipe.ritual_gentle_rain")).toContain("once_a_day");
    world.tick(balance.time.ticksPerHour * 8 + 1);
    expect(world.state.weather.today).toBe(before);
  });

  test("the Rite of Seasons lets crops round the altar grow out of season for its days", () => {
    const world = circle();
    lay(world, ALTAR, one(E("arcane")));
    lay(world, WEST, one("item.rune_spring"));
    lay(world, EAST, one("item.rune_summer"));
    // The other two runes on two more pedestals.
    for (const [x, y, rune] of [
      [6, 3, "item.rune_autumn"],
      [6, 5, "item.rune_winter"],
    ] as const) {
      const def = defs.tileEntityDef("te.pedestal");
      if (!def) throw new Error("no pedestal");
      put(world, { x, y, z: Z }, createTileEntity(def, x, y, Z));
      lay(world, { x, y, z: Z }, one(rune));
    }
    expect(begin(world, "recipe.ritual_seasons")).toBeUndefined();
    world.tick(SEC * 16);
    const areas = world.state.seasonAreas ?? [];
    expect(areas).toHaveLength(1);
    expect(areas[0]).toMatchObject({ x: ALTAR.x, y: ALTAR.y, half: balance.ritual.seasonsHalf });
  });
});
