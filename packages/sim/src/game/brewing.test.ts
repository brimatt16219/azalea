import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, stacks } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { growHome, marksOf, pressByHand, readBrew } from "./brewing";
import { Draft } from "./draft";
import { processDone, startMachine } from "./machines";

/**
 * Brewing (docs/28-milestone-v0.7-spec.md, 5.4 and 6.4, D-235, D-252),
 * acceptance 311 and 312. The cauldron stands at (2, 1, 9) over a campfire
 * at (2, 2, 9), the brewer just west of it.
 */

const Z = 9;
const AT = { x: 2, y: 1, z: Z } as const;
const { brewing } = balance;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const bag = (...items: ItemStack[]): (ItemStack | null)[] => [
  ...items,
  ...Array<null>(20).fill(null),
];
const essence = (type: string, count = 1) => one(`item.essence_${type}`, count);

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

/** Puts stacks straight into the cauldron's slots: base, four reagents, bottles, output. */
function fill(world: World, slots: readonly (ItemStack | null)[]): void {
  const entity = world.entity(AT.x, AT.y, AT.z);
  if (!entity?.state.container) throw new Error("no cauldron");
  const next = entity.state.container.slots.map((_, at) => slots[at] ?? null);
  setEntity(world, { ...entity, state: { ...entity.state, container: { slots: next } } });
}

const slotsOf = (world: World) => world.entity(AT.x, AT.y, AT.z)?.state.container?.slots ?? [];

function cauldron(fire = true): World {
  const pieces: { def: string; at: readonly [number, number, number] }[] = [
    { def: "te.cauldron", at: [2, 1, Z] },
  ];
  if (fire) pieces.push({ def: "te.campfire", at: [2, 2, Z] });
  return World.of([LAWN], pieces, { hour: 12 }).join("a", 1.5, 1.5);
}

const bucket = () => stacks("item.wood_bucket_water")[0] ?? null;
const stir = (world: World) => world.act("a", { type: "interact", verb: "work", ...AT });
const settle = (world: World) => world.tick(brewing.settleSec * 20 + 1);

describe("a matching brew (acceptance 311)", () => {
  test("311: base, reagents in order and the stirs give bottles and join the brew book", () => {
    const world = cauldron();
    fill(world, [
      bucket(),
      essence("zephyr"),
      one("item.sugar"),
      null,
      null,
      one("item.bottle", 4),
    ]);
    expect(stir(world)).toBeUndefined();
    expect(stir(world)).toBeUndefined();
    // Nothing settles while the stirring goes on.
    world.tick(10);
    expect(slotsOf(world)[6]).toBeNull();
    settle(world);
    const slots = slotsOf(world);
    expect(slots[6]).toEqual({ item: "item.potion_swiftness", count: brewing.bottles });
    expect(slots[1]).toBeNull();
    expect(slots[2]).toBeNull();
    expect(slots[5]).toEqual(one("item.bottle", 1));
    // The bucket gave one charge of its water.
    expect(slots[0]?.item).toBe("item.wood_bucket_water");
    expect(slots[0]?.inst).toEqual({ charges: 3 });
    expect(world.state.brewBook?.known).toEqual(["recipe.brew_potion_swiftness"]);
    expect(world.state.counters["brewed:recipe.brew_potion_swiftness"]).toBe(1);
    expect(world.entity(AT.x, AT.y, AT.z)?.state.brew?.last?.made).toBe(
      "recipe.brew_potion_swiftness",
    );
    expect(world.events.some((event) => event.type === "brewBook")).toBe(true);
  });

  test("a brew is Florabinding: the Florist earns its Arcana (D-272)", () => {
    const world = cauldron();
    world.patch("a", {
      callings: { active: "calling.florist", ranks: { "calling.florist": { rank: 1, xp: 0 } } },
    });
    fill(world, [
      bucket(),
      essence("zephyr"),
      one("item.sugar"),
      null,
      null,
      one("item.bottle", 4),
    ]);
    stir(world);
    stir(world);
    settle(world);
    expect(world.player("a").callings?.ranks["calling.florist"]?.xp).toBe(brewing.xp);
  });

  test("311: a stir needs a fire, a base, a reagent, the bottles and an empty output", () => {
    const cold = cauldron(false);
    fill(cold, [bucket(), essence("zephyr"), null, null, null, one("item.bottle", 3)]);
    expect(stir(cold)).toBe("needs_heat");
    const world = cauldron();
    fill(world, [null, essence("zephyr"), null, null, null, one("item.bottle", 3)]);
    expect(stir(world)).toBe("missing");
    fill(world, [bucket(), essence("zephyr"), null, null, null, one("item.bottle", 2)]);
    expect(stir(world)).toBe("missing");
    fill(world, [
      bucket(),
      essence("zephyr"),
      null,
      null,
      null,
      one("item.bottle", 3),
      one("item.cloudy_brew"),
    ]);
    expect(stir(world)).toBe("busy");
  });

  test("311: nothing goes in or out of the cauldron while it is stirred", () => {
    const world = cauldron();
    world.patch("a", { inventory: bag(one("item.sugar")) });
    fill(world, [bucket(), essence("zephyr"), null, null, null, one("item.bottle", 3)]);
    expect(world.act("a", { type: "interact", verb: "open", ...AT })).toBeUndefined();
    expect(stir(world)).toBeUndefined();
    const move = () =>
      world.act("a", {
        type: "moveItem",
        from: { c: "inv", slot: 0 },
        to: { c: "container", slot: 2 },
        count: 1,
      });
    expect(move()).toBe("busy");
    settle(world);
    // A cloudy brew settled out of the one reagent; now it can be filled again.
    expect(slotsOf(world)[6]?.item).toBe("item.cloudy_brew");
    expect(move()).toBeUndefined();
  });
});

describe("a cloudy brew (acceptance 311)", () => {
  test("311: reagents swapped give cloudy brews, marked moved against the nearest recipe", () => {
    const world = cauldron();
    fill(world, [
      bucket(),
      one("item.sugar"),
      essence("zephyr"),
      null,
      null,
      one("item.bottle", 3),
    ]);
    stir(world);
    stir(world);
    settle(world);
    const slots = slotsOf(world);
    expect(slots[6]).toEqual({ item: "item.cloudy_brew", count: brewing.bottles });
    expect(slots[5]).toBeNull();
    expect(slots[1]).toBeNull();
    const last = world.entity(AT.x, AT.y, AT.z)?.state.brew?.last;
    expect(last).toEqual({
      made: null,
      slots: ["item.sugar", "item.essence_zephyr"],
      marks: ["moved", "moved"],
      stirs: "right",
    });
    expect(world.state.brewBook?.known).toEqual([]);
    expect(world.state.brewBook?.hints).toEqual([
      {
        recipe: "recipe.brew_potion_swiftness",
        base: "item.wood_bucket_water",
        slots: ["item.sugar", "item.essence_zephyr"],
        marks: ["moved", "moved"],
        stirs: "right",
      },
    ]);
    expect(world.state.counters["cloudy:item.cloudy_brew"]).toBe(1);
  });

  test("311: the right reagents with too few stirs say more, and a better try replaces the hint", () => {
    const world = cauldron();
    fill(world, [
      bucket(),
      essence("zephyr"),
      one("item.sugar"),
      null,
      null,
      one("item.bottle", 3),
    ]);
    stir(world);
    settle(world);
    const last = world.entity(AT.x, AT.y, AT.z)?.state.brew?.last;
    expect(last?.marks).toEqual(["right", "right"]);
    expect(last?.stirs).toBe("more");
    expect(world.state.brewBook?.hints[0]?.marks).toEqual(["right", "right"]);
    // A worse try later keeps the better hint.
    fill(world, [
      bucket(),
      one("item.sugar"),
      essence("zephyr"),
      null,
      null,
      one("item.bottle", 3),
    ]);
    stir(world);
    settle(world);
    expect(world.state.brewBook?.hints[0]?.marks).toEqual(["right", "right"]);
    // Made at last, the hint goes and the recipe is known; it counts as a hint followed.
    fill(world, [
      bucket(),
      essence("zephyr"),
      one("item.sugar"),
      null,
      null,
      one("item.bottle", 3),
    ]);
    stir(world);
    stir(world);
    settle(world);
    expect(world.state.brewBook?.hints).toEqual([]);
    expect(world.state.counters["hint_brewed:recipe.brew_potion_swiftness"]).toBe(1);
  });

  test("311: marks are right, moved or none per slot", () => {
    const world = cauldron();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const recipe = draft.lookups.recipe("recipe.brew_potion_lucky");
    if (!recipe) throw new Error("no recipe");
    expect(
      marksOf(draft, recipe, ["item.essence_fairy", "item.essence_stellar", "item.salt"]),
    ).toEqual(["right", "moved", "none"]);
  });

  test("311: a cloudy brew heals a little, and is refused at full health", () => {
    const world = cauldron();
    world.patch("a", { inventory: bag(one("item.cloudy_brew", 2)) });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBe("not_hungry");
    const full = world.player("a").health;
    world.patch("a", { health: full - 30 });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.player("a").health).toBe(full - 30 + brewing.cloudyHeal);
  });
});

describe("drinking (acceptance 312)", () => {
  test("312: a potion holds its modifier for its time", () => {
    const world = cauldron();
    world.patch("a", { inventory: bag(one("item.potion_swiftness")) });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    const held = world.player("a").modifiers.find((one) => one.id === "modifier.potion_swiftness");
    expect(held?.from).toBe("potion");
    expect(held?.untilTick).toBe(world.state.tick + brewing.potionSec * 20);
  });

  test("312: an elixir is for good and is refused a second time per character", () => {
    const world = cauldron().join("b", 1.5, 3.5);
    world.patch("a", { inventory: bag(one("item.elixir_hearty", 2)) });
    world.patch("b", { inventory: bag(one("item.elixir_hearty")) });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.act("a", { type: "useItem", slot: 0 })).toBe("already_known");
    expect(world.has("a", "item.elixir_hearty")).toBe(1);
    // Another character may drink their own.
    expect(world.act("b", { type: "useItem", slot: 0 })).toBeUndefined();
    expect(world.state.counters["elixirs:item.elixir_hearty"]).toBe(2);
    // Banked time and a long wait never end it.
    world.catchUp(20 * 3600);
    world.tick(20 * 600);
    const held = world.player("a").modifiers.find((one) => one.id === "modifier.elixir_hearty");
    expect(held?.from).toBe("elixir");
  });

  test("312: a splash tonic heals everyone up within its reach", () => {
    const world = cauldron().join("b", 3.5, 3.5).join("c", 6.5, 4.5);
    const full = world.player("a").health;
    for (const who of ["a", "b", "c"]) world.patch(who, { health: full - 50 });
    world.patch("a", { inventory: bag(one("item.splash_mending")) });
    expect(world.act("a", { type: "useItem", slot: 0 })).toBeUndefined();
    const heal = 2 * balance.character.hpPerHeart;
    expect(world.player("a").health).toBe(full - 50 + heal);
    expect(world.player("b").health).toBe(full - 50 + heal);
    expect(world.player("c").health).toBe(full - 50);
  });
});

describe("the Eclipse Tonic (acceptance 312)", () => {
  const LONG = { block: "block.grass", from: [0, 0, 8], to: [12, 6, 8] } as const;

  function garden(): World {
    const world = World.of([LONG], [{ def: "te.azalea", at: [6, 3, Z] }], { hour: 12 }).join(
      "a",
      4.5,
      3.5,
      [...stacks("item.daisy_seeds"), one("item.eclipse_tonic", 2)],
    );
    expect(world.act("a", { type: "place", slot: 0, x: 3, y: 1, z: Z })).toBeUndefined();
    return world;
  }
  const stage = (world: World) => world.entity(3, 1, Z)?.state.growable?.stage;

  test("312: drunk by the Azalea, home's growing things grow one growth day", () => {
    const world = garden();
    expect(world.act("a", { type: "useItem", slot: 1 })).toBeUndefined();
    // The daisy blooms in 6000 ticks; a growth day is 2400 of them.
    const day = balance.farming.growthDaySec * 20;
    expect(world.ticksUntil(() => stage(world) === 2)).toBe(6000 - day);
    expect(world.state.eclipseDay).toBe(world.state.clock.day);
    expect(world.state.counters["eclipse:home"]).toBe(1);
  });

  test("312: once a week for the world, and only near the Azalea", () => {
    const world = garden();
    world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 0.5 } });
    expect(world.act("a", { type: "useItem", slot: 1 })).toBe("too_far");
    world.patch("a", { body: { ...world.player("a").body, x: 4.5, y: 3.5 } });
    expect(world.act("a", { type: "useItem", slot: 1 })).toBeUndefined();
    expect(world.act("a", { type: "useItem", slot: 1 })).toBe("not_ready");
    world.state = {
      ...world.state,
      clock: { ...world.state.clock, day: world.state.clock.day + brewing.eclipseDays },
    };
    expect(world.act("a", { type: "useItem", slot: 1 })).toBeUndefined();
  });

  test("312: growHome runs what falls due inside the budget and moves the rest", () => {
    const world = garden();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    growHome(draft, zone, 6000);
    world.state = draft.finish();
    expect(stage(world)).toBe(2);
  });
});

describe("the press and Juniper (5.2, 5.4)", () => {
  test("a mutated flower pressed gives one more essence", () => {
    const world = World.of([LAWN], [{ def: "te.essence_press", at: [2, 1, Z] }]);
    world.state = { ...world.state, flags: { ...world.state.flags, "bloom.3": true } };
    const press = world.entity(2, 1, Z);
    const processor = press?.state.processor;
    if (!press || !processor) throw new Error("no press");
    const daisy: ItemStack = {
      item: "item.daisy",
      count: 2,
      inst: { stars: 1, mutation: "gilded" },
    };
    setEntity(world, {
      ...press,
      state: { ...press.state, processor: { ...processor, in: [daisy] } },
    });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    startMachine(draft, zone, { x: 2, y: 1, z: Z });
    processDone(draft, zone, { x: 2, y: 1, z: Z });
    world.state = draft.finish();
    expect(world.entity(2, 1, Z)?.state.processor?.out[0]).toEqual(
      one("item.essence_solar", balance.press.essences + balance.press.mutated),
    );
    expect(world.state.counters["crafted:item.essence_solar"]).toBe(3);
  });

  test("Juniper presses up to eight flowers by hand", () => {
    const world = cauldron();
    world.patch("a", { inventory: bag(one("item.windwisp", 10)) });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const player = draft.player("a");
    if (!player) throw new Error("no player");
    expect(pressByHand(draft, player, 0)).toBeUndefined();
    world.state = draft.finish();
    expect(world.has("a", "item.windwisp")).toBe(2);
    expect(world.has("a", "item.essence_zephyr")).toBe(8 * balance.press.essences);
  });

  test("Juniper reads one reagent of a brew nobody has made, and the book keeps it", () => {
    const world = cauldron();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const read = readBrew(draft, "item.milk");
    expect(read).toBeDefined();
    const hint = draft.brewBook.hints.find((one) => one.recipe === read?.recipe);
    expect(hint?.marks[read?.slot ?? -1]).toBe("right");
    expect(hint?.slots[read?.slot ?? -1]).toBe(read?.item);
    // Asked again, she reads the next reagent of the same brew.
    const again = readBrew(draft, "item.milk");
    expect(again?.recipe).toBe(read?.recipe);
    expect(again?.slot).not.toBe(read?.slot);
  });
});
