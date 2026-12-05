import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, defs, stacks } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { durabilityOf } from "./inventory";
import type { InteractVerb } from "./state";

/**
 * Stage B of v0.2 (docs/23-milestone-v0.2-spec.md, 6.2, 6.4 and 6.5):
 * acceptance tests 47 to 53 and 55. Everything stands at (2, 1, 9) on the
 * lawn, with the player just west of it.
 */

const AT = { x: 2, y: 1, z: 9 } as const;
const at = (def: string, x = 2, y = 1) => ({ def, at: [x, y, 9] as const });
const interact = (verb: InteractVerb, cell: { x: number; y: number; z: number } = AT) => ({
  type: "interact" as const,
  verb,
  ...cell,
});
const maxStack = (item: string) => defs.item(item)?.maxStack ?? 1;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const bucket = (item: string, charges: number): ItemStack => ({
  item,
  count: 1,
  inst: { charges },
});

/** Changes what a tile entity holds directly, to set up what would take long to make. */
function setState(world: World, change: Partial<TileEntity["state"]>, x = 2, y = 1): void {
  const entity = world.entity(x, y, 9);
  if (!entity) throw new Error("nothing there");
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${x},${y},9`, { ...entity, state: { ...entity.state, ...change } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

const machine = (world: World, x = 2, y = 1) => {
  const state = world.entity(x, y, 9)?.state.processor;
  if (!state) throw new Error("no machine there");
  return state;
};
const tank = (world: World, x = 2, y = 1) => world.entity(x, y, 9)?.state.tank;
const held = (world: World) => world.player("a").inventory[world.player("a").selected];

describe("the sieve (6.5, acceptance test 47)", () => {
  const sieveWith = (...items: ItemStack[]) =>
    World.of([LAWN], [at("te.sieve")]).join("a", 1.5, 1.5, items);
  const shake = (world: World) => {
    expect(world.act("a", interact("work"))).toBeUndefined();
    world.ticksUntil(() => world.player("a").activity === null, 100);
  };

  test("with no mesh it is refused, the player hears it needs a part, and nothing is taken", () => {
    const world = sieveWith(one("item.dirt", 5));
    const before = world.state;
    expect(world.act("a", interact("work"))).toBe("needs_part");
    expect(world.state).toBe(before);
    // Something no sieve takes is not a sieving at all.
    const twigs = sieveWith(one("item.twig", 5), one("item.string_mesh"));
    expect(twigs.act("a", interact("work"))).toBe("wrong_target");
  });

  test("one shake takes 1.5 s and one block, keeps the mesh and rolls that mesh's table", () => {
    const string = sieveWith(one("item.dirt", 30), one("item.string_mesh"));
    expect(string.act("a", interact("work"))).toBeUndefined();
    expect(string.player("a").activity).toMatchObject({
      kind: "work",
      recipe: "recipe.sieve_dirt_string",
      ...AT,
    });
    expect(string.act("a", interact("work"))).toBe("busy");
    expect(string.ticksUntil(() => string.player("a").activity === null)).toBe(
      balance.sieve.workSec * 20,
    );
    expect(string.has("a", "item.dirt")).toBe(29);
    expect(string.has("a", "item.string_mesh")).toBe(1);
    const first = string.has("a", "item.pebble");
    expect(first).toBeGreaterThanOrEqual(2);
    expect(first).toBeLessThanOrEqual(4);
    expect(string.player("a").skills["skill.foraging"]?.xp).toBeGreaterThan(0);

    // The string mesh gives 2 to 4 pebbles a shake, the flint mesh 3 to 5.
    for (const [mesh, min, max] of [
      ["item.string_mesh", 2, 4],
      ["item.flint_mesh", 3, 5],
    ] as const) {
      const world = sieveWith(one("item.dirt", 30), one(mesh));
      let least = 99;
      let most = 0;
      for (let i = 0; i < 30; i++) {
        const before = world.has("a", "item.pebble") + world.onGround("item.pebble");
        shake(world);
        const got = world.has("a", "item.pebble") + world.onGround("item.pebble") - before;
        least = Math.min(least, got);
        most = Math.max(most, got);
      }
      expect([least, most]).toEqual([min, max]);
      expect(world.has("a", "item.dirt")).toBe(0);
    }
  });

  test("a mesh left in the sieve works for anyone, and is used before one in the bag", () => {
    const world = sieveWith(one("item.gravel", 4), one("item.flint_mesh"), one("item.string_mesh"));
    expect(world.act("a", interact("open"))).toBeUndefined();
    const move = { type: "moveItem", count: 1, to: { c: "container", slot: -1 } } as const;
    expect(world.act("a", { ...move, from: { c: "inv", slot: 0 } })).toBe("not_allowed");
    expect(world.act("a", { ...move, from: { c: "inv", slot: 1 } })).toBeUndefined();
    world.act("a", { type: "containerClose" });
    expect(world.act("a", interact("work"))).toBeUndefined();
    expect(world.player("a").activity).toMatchObject({ recipe: "recipe.sieve_gravel_flint" });
    shake(world.tick(40));
    expect(world.has("a", "item.string_mesh")).toBe(1);
    expect(world.entity(2, 1, 9)?.state.container?.slots[0]?.item).toBe("item.flint_mesh");
    // A sieve with a mesh in it is not picked up by accident.
    expect(world.act("a", { type: "breakStart", ...AT })).toBe("not_empty");
  });
});

describe("the hammer (6.5, acceptance test 48)", () => {
  const smash = (block: string, tool: string) => {
    const world = World.of([LAWN, { block, from: [2, 1, 9] }]).join("a", 1.5, 1.5, stacks(tool));
    expect(world.act("a", { type: "breakStart", ...AT })).toBeUndefined();
    const took = world.ticksUntil(() => !world.block(2, 1, 9), 2000);
    return { world, took };
  };

  test("a hammer turns cobblestone to gravel, gravel to sand and sand to dust", () => {
    expect(smash("block.cobblestone", "item.stone_hammer").world.onGround("item.gravel")).toBe(1);
    expect(smash("block.gravel", "item.stone_hammer").world.onGround("item.sand")).toBe(1);
    expect(smash("block.sand", "item.stone_hammer").world.onGround("item.dust")).toBe(1);
  });

  test("a pickaxe still gives the cobblestone, and the hammer is as quick and wears the same", () => {
    const pick = smash("block.cobblestone", "item.stone_pickaxe");
    expect(pick.world.onGround("item.cobblestone")).toBe(1);
    expect(pick.world.onGround("item.gravel")).toBe(0);
    const hammer = smash("block.cobblestone", "item.stone_hammer");
    expect(hammer.took).toBe(pick.took);
    const full = durabilityOf(stacks("item.stone_hammer")[0]);
    const left = durabilityOf(hammer.world.player("a").inventory[0]);
    const picked = durabilityOf(pick.world.player("a").inventory[0]);
    // One use each, unless the rugged stone spared it.
    expect(left).toBe(picked);
    expect([full - 1, full]).toContain(left);
  });
});

describe("the kiln (6.4, acceptance test 49)", () => {
  const kiln = (...items: ItemStack[]) =>
    World.of([LAWN], [at("te.kiln")]).join("a", 1.5, 1.5, items);

  test("clay and a twig make a brick in 12 s, and it rests when the fuel is gone", () => {
    const world = kiln(one("item.clay", 2), one("item.twig"), one("item.pebble"));
    expect(world.act("a", interact("deposit"))).toBeUndefined();
    expect(machine(world).recipe).toBeNull();
    world.act("a", { type: "selectSlot", slot: 2 });
    // Nothing the kiln bakes is made of pebbles.
    expect(world.act("a", interact("deposit"))).toBe("wrong_target");
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("deposit"))).toBeUndefined();
    expect(machine(world)).toMatchObject({
      recipe: "recipe.brick",
      doneAtTick: world.state.tick + 240,
    });
    expect(world.has("a", "item.clay") + world.has("a", "item.twig")).toBe(0);

    expect(world.ticksUntil(() => machine(world).out[0] !== null)).toBe(240);
    expect(machine(world).out[0]).toEqual(one("item.brick"));
    // One clay is left and nothing to burn: it rests, and runs no timer.
    expect(machine(world)).toMatchObject({ recipe: null, doneAtTick: null });
    expect(machine(world).in.filter(Boolean)).toEqual([one("item.clay")]);
    expect(world.zone.events).toEqual([]);

    expect(world.act("a", interact("collect"))).toBeUndefined();
    expect(world.has("a", "item.brick")).toBe(1);
    expect(world.player("a").skills["skill.smithing"]?.xp).toBeGreaterThan(0);
    expect(world.act("a", interact("collect"))).toBe("wrong_target");
  });

  test("it stops while its output is full and starts again when emptied", () => {
    const world = kiln();
    const full = one("item.brick", maxStack("item.brick"));
    setState(world, {
      processor: {
        in: [one("item.clay"), one("item.twig")],
        out: [full],
        recipe: null,
        doneAtTick: null,
      },
    });
    world.step({ type: "refresh" });
    world.tick(300);
    expect(machine(world)).toMatchObject({ recipe: null, out: [full] });

    expect(world.act("a", interact("collect"))).toBeUndefined();
    expect(world.has("a", "item.brick")).toBe(full.count);
    expect(machine(world).recipe).toBe("recipe.brick");
    world.tick(240);
    expect(machine(world).out[0]).toEqual(one("item.brick"));
  });

  test("the slots move one way: in through the input, out of either side, never into the output", () => {
    const world = kiln(one("item.clay", 3), one("item.twig", 2));
    const move = (from: [string, number], to: [string, number], count = 1) =>
      world.act("a", {
        type: "machineMove",
        ...AT,
        from: { c: from[0] as "inv", slot: from[1] },
        to: { c: to[0] as "inv", slot: to[1] },
        count,
      });
    expect(move(["inv", 0], ["out", 0])).toBe("not_allowed");
    expect(move(["inv", 0], ["in", 1], 3)).toBeUndefined();
    expect(move(["in", 1], ["inv", 5], 2)).toBeUndefined();
    expect(world.player("a").inventory[5]).toEqual(one("item.clay", 2));
    expect(move(["in", 0], ["inv", -1])).toBe("missing_items");
    expect(move(["inv", 1], ["in", -1], 2)).toBeUndefined();
    expect(machine(world).recipe).toBe("recipe.brick");
    // What is baking has left the slots: only the spare twig can come back out.
    expect(machine(world).in.filter(Boolean)).toEqual([one("item.twig")]);
    world.tick(240);
    expect(move(["out", 0], ["inv", -1])).toBeUndefined();
    expect(world.has("a", "item.brick")).toBe(1);

    const far = World.of([LAWN], [at("te.kiln", 6, 4)]).join("a", 1.5, 1.5, [one("item.clay")]);
    const reach = { type: "machineMove", x: 6, y: 4, z: 9, count: 1 } as const;
    expect(far.act("a", { ...reach, from: { c: "inv", slot: 0 }, to: { c: "in", slot: -1 } })).toBe(
      "too_far",
    );
  });
});

describe("the crucible and the campfire (6.4, acceptance test 50)", () => {
  test("cold, it does nothing. Beside a campfire it melts 250 mb a cobblestone, up to 1,000", () => {
    const world = World.of([LAWN], [at("te.crucible")]).join("a", 1.5, 1.5, [
      one("item.cobblestone", 5),
      one("item.campfire"),
    ]);
    expect(world.act("a", interact("deposit"))).toBe("needs_heat");
    expect(world.has("a", "item.cobblestone")).toBe(5);
    // Through its screen the stone goes in, and waits.
    const fill = { from: { c: "inv", slot: 0 }, to: { c: "in", slot: -1 }, count: 5 } as const;
    expect(world.act("a", { type: "machineMove", ...AT, ...fill })).toBeUndefined();
    world.tick(600);
    expect(machine(world).recipe).toBeNull();
    expect(tank(world)).toEqual({ fluid: null, mb: 0 });

    expect(world.act("a", { type: "place", slot: 1, x: 2, y: 2, z: 9 })).toBeUndefined();
    expect(machine(world).recipe).toBe("recipe.magma");
    world.tick(400);
    expect(tank(world)).toEqual({ fluid: "fluid.magma", mb: 250 });
    world.tick(3 * 400 + 200);
    expect(tank(world)).toEqual({ fluid: "fluid.magma", mb: 1000 });
    expect(machine(world)).toMatchObject({ recipe: null, in: [one("item.cobblestone")] });

    // The fire goes out of reach: what is melting finishes, and nothing new begins.
    setState(world, { tank: { fluid: "fluid.magma", mb: 0 } });
    world.step({ type: "refresh" });
    expect(machine(world).recipe).toBe("recipe.magma");
    expect(world.act("a", { type: "breakStart", x: 2, y: 2, z: 9 })).toBeUndefined();
    world.ticksUntil(() => !world.entity(2, 2, 9), 400);
    world.tick(400);
    expect(tank(world)).toEqual({ fluid: "fluid.magma", mb: 250 });
    expect(machine(world).recipe).toBeNull();
  });
});

describe("buckets and tanks (6.4, acceptance test 51)", () => {
  const barrel = (...items: ItemStack[]) =>
    World.of([LAWN], [at("te.rain_barrel")]).join("a", 1.5, 1.5, items);
  const crucible = (mb: number, ...items: ItemStack[]) => {
    const world = World.of([LAWN], [at("te.crucible")]).join("a", 1.5, 1.5, items);
    setState(world, { tank: { fluid: mb > 0 ? "fluid.magma" : null, mb } });
    return world;
  };

  test("a bucket pours 250 mb a charge and is handed back empty", () => {
    const single = barrel(bucket("item.wood_bucket_water", 1));
    expect(single.act("a", interact("pour"))).toBeUndefined();
    expect(tank(single)).toEqual({ fluid: "fluid.water", mb: 250 });
    expect(held(single)).toEqual(one("item.wood_bucket"));

    const whole = barrel(...stacks("item.clay_bucket_water"));
    expect(whole.act("a", interact("pour"))).toBeUndefined();
    expect(tank(whole)).toEqual({ fluid: "fluid.water", mb: 1000 });
    expect(held(whole)).toEqual(one("item.clay_bucket"));
    expect(whole.act("a", interact("pour"))).toBe("wrong_target");
  });

  test("a tank takes what fits, keeps the rest in the bucket, and refuses when full", () => {
    const world = barrel(bucket("item.wood_bucket_water", 4));
    setState(world, { tank: { fluid: "fluid.water", mb: 3500 } });
    expect(world.act("a", interact("pour"))).toBeUndefined();
    expect(tank(world)).toEqual({ fluid: "fluid.water", mb: 4000 });
    expect(held(world)).toEqual(bucket("item.wood_bucket_water", 2));
    const before = world.state;
    expect(world.act("a", interact("pour"))).toBe("tank_full");
    expect(world.state).toBe(before);
  });

  test("water does not go in a crucible, and a wood bucket cannot take magma", () => {
    const water = crucible(0, bucket("item.wood_bucket_water", 4));
    expect(water.act("a", interact("pour"))).toBe("wrong_fluid");

    const wood = crucible(1000, one("item.wood_bucket"), one("item.clay_bucket"));
    const before = wood.state;
    expect(wood.act("a", interact("fill"))).toBe("wrong_fluid");
    expect(wood.state).toBe(before);
    wood.act("a", { type: "selectSlot", slot: 1 });
    expect(wood.act("a", interact("fill"))).toBeUndefined();
    expect(held(wood)).toEqual(stacks("item.clay_bucket_magma")[0]);
    expect(tank(wood)).toEqual({ fluid: null, mb: 0 });
    // And back again: magma is poured like water.
    expect(wood.act("a", interact("pour"))).toBeUndefined();
    expect(tank(wood)).toEqual({ fluid: "fluid.magma", mb: 1000 });
    expect(held(wood)).toEqual(one("item.clay_bucket"));
  });

  test("a tank fills a whole bucket or none", () => {
    const low = crucible(750, one("item.clay_bucket"));
    expect(low.act("a", interact("fill"))).toBe("tank_empty");
    expect(tank(low)).toEqual({ fluid: "fluid.magma", mb: 750 });
  });

  test("a barrel with water turns dust into clay by itself", () => {
    const world = barrel(one("item.dust", 2), bucket("item.wood_bucket_water", 1));
    expect(world.act("a", interact("deposit"))).toBeUndefined();
    expect(machine(world).recipe).toBeNull();
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(world.act("a", interact("pour"))).toBeUndefined();
    // The water is taken as it starts, like the dust.
    expect(machine(world).recipe).toBe("recipe.clay");
    expect(tank(world)).toEqual({ fluid: null, mb: 0 });
    world.tick(200);
    expect(machine(world).out[0]).toEqual(one("item.clay"));
    expect(machine(world)).toMatchObject({ recipe: null, in: [one("item.dust")] });
  });
});

describe("rain (6.4, acceptance test 52)", () => {
  const world = () =>
    World.of(
      [LAWN, { block: "block.heartwood_planks", from: [4, 1, 12] }],
      [at("te.rain_barrel"), at("te.rain_barrel", 4)],
    );

  test("a barrel under open sky fills in the rain, one under a roof does not", () => {
    const wet = world();
    wet.step({ type: "setWeather", weather: "weather.rain" });
    wet.tick(60 * 20);
    expect(tank(wet)).toEqual({ fluid: "fluid.water", mb: 1000 });
    expect(tank(wet, 4)).toEqual({ fluid: null, mb: 0 });
    wet.tick(4 * 60 * 20);
    expect(tank(wet)).toEqual({ fluid: "fluid.water", mb: 4000 });

    wet.step({ type: "setWeather", weather: "weather.clear" });
    setState(wet, { tank: { fluid: null, mb: 0 } });
    wet.tick(60 * 20);
    expect(tank(wet)).toEqual({ fluid: null, mb: 0 });
  });

  test("a clear sky fills nothing", () => {
    const dry = world().tick(60 * 20);
    expect(tank(dry)).toEqual({ fluid: null, mb: 0 });
  });
});

describe("the stone spring (6.4, acceptance test 53)", () => {
  const spring = (...items: ItemStack[]) =>
    World.of([LAWN], [at("te.stone_spring")]).join("a", 1.5, 1.5, items);
  const holds = (world: World) => world.entity(2, 1, 9)?.state.container?.slots[0] ?? null;

  test("it makes a cobblestone every 20 s from the moment it is put down", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [one("item.stone_spring")]);
    expect(world.act("a", { type: "place", slot: 0, ...AT })).toBeUndefined();
    world.tick(399);
    expect(holds(world)).toBeNull();
    world.tick(1);
    expect(holds(world)).toEqual(one("item.cobblestone"));
    world.tick(800);
    expect(holds(world)).toEqual(one("item.cobblestone", 3));
  });

  test("it stops at a full slot, and goes on when someone takes the stone", () => {
    const world = spring();
    const most = maxStack("item.cobblestone");
    setState(world, { container: { slots: [one("item.cobblestone", most - 1)] } });
    world.step({ type: "refresh" });
    world.tick(400);
    expect(holds(world)).toEqual(one("item.cobblestone", most));
    world.tick(2000);
    expect(holds(world)).toEqual(one("item.cobblestone", most));
    expect(world.zone.events).toEqual([]);
    expect(world.onGround("item.cobblestone")).toBe(0);

    expect(world.act("a", interact("collect"))).toBeUndefined();
    expect(world.has("a", "item.cobblestone")).toBe(most);
    expect(world.player("a").skills["skill.mining"]?.xp).toBeGreaterThan(0);
    world.tick(400);
    expect(holds(world)).toEqual(one("item.cobblestone"));
  });

  test("nobody learns mining by putting stone back in", () => {
    const world = spring(one("item.cobblestone", 9));
    expect(world.act("a", interact("open"))).toBeUndefined();
    const move = { type: "moveItem", count: 9 } as const;
    expect(
      world.act("a", { ...move, from: { c: "inv", slot: 0 }, to: { c: "container", slot: 0 } }),
    ).toBe("not_allowed");
    expect(world.has("a", "item.cobblestone")).toBe(9);
  });
});

describe("stairs, ladders, fences and doors (6.2, acceptance test 55)", () => {
  const body = (world: World) => world.player("a").body;
  /** Walks one input at a time until the player's middle is in a column. */
  const walkInto = (world: World, dx: -1 | 1, column: number) => {
    for (let i = 0; i < 40 && Math.floor(body(world).x) !== column; i++) world.walk("a", dx, 0, 1);
    expect(Math.floor(body(world).x)).toBe(column);
  };

  test("stairs climb like a slab: half a block, then the rest", () => {
    const step = { block: "block.dirt", from: [4, 1, 9] } as const;
    const wall = World.of([LAWN, step]).join("a", 1.5, 1.5).walk("a", 1, 0, 40);
    expect(body(wall).h).toBe(18);
    expect(body(wall).x).toBeLessThan(4);

    const stairs = { block: "block.plank_stairs", from: [3, 1, 9] } as const;
    const world = World.of([LAWN, step, stairs]).join("a", 1.5, 1.5);
    walkInto(world, 1, 3);
    expect(body(world).h).toBe(19);
    walkInto(world, 1, 4);
    expect(body(world).h).toBe(20);
    expect(body(world).pauseMs).toBe(0);
  });

  test("a ladder takes a player up three layers and down again with no pause", () => {
    const world = World.of([
      LAWN,
      { block: "block.cobblestone", from: [4, 0, 9], to: [6, 4, 11] },
      { block: "block.ladder@e", from: [3, 1, 9], to: [3, 1, 11] },
    ]).join("a", 1.5, 1.5);
    world.walk("a", 1, 0, 30);
    expect(body(world).h).toBe(24);
    expect(body(world).x).toBeGreaterThan(4);
    expect(body(world).pauseMs).toBe(0);

    walkInto(world, -1, 4);
    expect(body(world).h).toBe(24);
    walkInto(world, -1, 3);
    expect(body(world).h).toBe(18);
    expect(body(world).pauseMs).toBe(0);
    expect(body(world).fallMs).toBe(0);
    world.walk("a", -1, 0, 20);
    expect(body(world).x).toBeLessThan(2);

    // With no ladder the same wall is just a wall.
    const bare = World.of([LAWN, { block: "block.cobblestone", from: [4, 0, 9], to: [6, 4, 11] }]);
    bare.join("a", 1.5, 1.5).walk("a", 1, 0, 30);
    expect(body(bare).h).toBe(18);
    expect(body(bare).x).toBeLessThan(4);
  });

  test("a fence blocks the way", () => {
    const fence = { block: "block.plank_fence", from: [3, 0, 9], to: [3, 4, 9] } as const;
    const world = World.of([LAWN, fence]).join("a", 1.5, 1.5).walk("a", 1, 0, 40);
    expect(body(world).x).toBeLessThan(3);
    expect(body(world).h).toBe(18);
  });

  test("a closed door blocks, an open one does not, and it never shuts on anyone", () => {
    const wall = [
      { block: "block.cobblestone", from: [3, 0, 9], to: [3, 0, 10] },
      { block: "block.cobblestone", from: [3, 2, 9], to: [3, 4, 10] },
    ] as const;
    const world = World.of([LAWN, ...wall], [at("te.door", 3)]).join("a", 1.5, 1.5);
    const door = { x: 3, y: 1, z: 9 };
    world.walk("a", 1, 0, 30);
    expect(body(world).x).toBeLessThan(3);

    expect(world.act("a", interact("toggle", door))).toBeUndefined();
    expect(world.entity(3, 1, 9)?.state.door).toEqual({ open: true });
    walkInto(world, 1, 3);
    expect(world.act("a", interact("toggle", door))).toBe("blocked");
    world.walk("a", 1, 0, 20);
    expect(body(world).x).toBeGreaterThan(4);

    expect(world.act("a", interact("toggle", door))).toBeUndefined();
    expect(world.entity(3, 1, 9)?.state.door).toEqual({ open: false });
    world.walk("a", -1, 0, 30);
    expect(body(world).x).toBeGreaterThan(4);
    expect(world.act("a", interact("toggle", AT))).toBe("wrong_target");
  });

  test("a block that turns faces the way it was put down, and comes back as the same item", () => {
    const world = World.of([LAWN]).join("a", 1.5, 1.5, [
      one("item.plank_stairs", 4),
      one("item.ladder", 3),
      one("item.plank_fence", 3),
    ]);
    const place = (slot: number, x: number, facing?: "n" | "e" | "s" | "w") =>
      world.act("a", { type: "place", slot, x, y: 1, z: 9, ...(facing ? { facing } : {}) });
    expect(place(0, 2, "n")).toBeUndefined();
    expect(world.block(2, 1, 9)).toBe("block.plank_stairs@n");
    expect(place(0, 2, "e")).toBe("blocked");
    expect(place(1, 3, "w")).toBeUndefined();
    expect(world.block(3, 1, 9)).toBe("block.ladder@w");
    expect(place(0, 1)).toBe("blocked");
    expect(world.act("a", { type: "place", slot: 0, x: 2, y: 2, z: 9 })).toBeUndefined();
    expect(world.block(2, 2, 9)).toBe("block.plank_stairs@s");
    // A fence does not turn.
    expect(
      world.act("a", { type: "place", slot: 2, x: 1, y: 2, z: 9, facing: "e" }),
    ).toBeUndefined();
    expect(world.block(1, 2, 9)).toBe("block.plank_fence");

    expect(world.act("a", { type: "breakStart", ...AT })).toBeUndefined();
    world.ticksUntil(() => !world.block(2, 1, 9), 500);
    world.tick(20);
    expect(world.has("a", "item.plank_stairs")).toBe(3);
  });
});
