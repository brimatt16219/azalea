import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import { instabilityOf, mirroredPairs, wobble } from "./infusion";
import { pedestalsOf } from "./rituals";
import { toolOf, toolStats } from "./tools";

/**
 * The Alembic, aspect jars and infusion (docs/28-milestone-v0.7-spec.md, 5.5
 * and 5.6, D-237, D-256), acceptance 315 and 318. The altar stands at
 * (6, 4, 9) with pedestals west and east of it, jars north of it, and an
 * Alembic beside a campfire in the far corner.
 */

const Z = 9;
const SEC = 20;
const ALTAR = { x: 6, y: 4, z: Z } as const;
const WEST = { x: 5, y: 4, z: Z } as const;
const EAST = { x: 7, y: 4, z: Z } as const;
const JAR_A = { x: 5, y: 2, z: Z } as const;
const JAR_B = { x: 7, y: 2, z: Z } as const;
const ALEMBIC = { x: 11, y: 8, z: Z } as const;
const GROUND: Box = { block: "block.grass", from: [0, 0, 8], to: [14, 10, 8] };
const THAUMIUM = "recipe.ritual_thaumium";
const MENDING = "recipe.ritual_mending";
const one = (item: string, count = 1): ItemStack => ({ item, count });
const phial = (key: string) => `item.phial_${key}`;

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

function lay(world: World, at: At, stack: ItemStack | null): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error(`nothing at ${at.x},${at.y}`);
  put(world, at, { ...entity, state: { ...entity.state, container: { slots: [stack] } } });
}

function fillJar(world: World, at: At, key: string, count: number): void {
  const entity = world.entity(at.x, at.y, at.z);
  if (!entity) throw new Error("no jar");
  put(world, at, {
    ...entity,
    state: { ...entity.state, jar: { aspect: `aspect.${key}`, count } },
  });
}

const slot = (world: World, at: At) => world.entity(at.x, at.y, at.z)?.state.container?.slots[0];
const jar = (world: World, at: At) => world.entity(at.x, at.y, at.z)?.state.jar;
const rite = (world: World) => world.entity(ALTAR.x, ALTAR.y, Z)?.state.ritual;

function circle(options: { candles?: number; known?: readonly string[] } = {}): World {
  const candles = [
    { x: 4, y: 6 },
    { x: 8, y: 6 },
    { x: 6, y: 7 },
    { x: 3, y: 4 },
  ].slice(0, options.candles ?? 0);
  const pieces = [
    { def: "te.ritual_altar", at: [ALTAR.x, ALTAR.y, Z] as const },
    { def: "te.pedestal", at: [WEST.x, WEST.y, Z] as const },
    { def: "te.pedestal", at: [EAST.x, EAST.y, Z] as const },
    { def: "te.aspect_jar", at: [JAR_A.x, JAR_A.y, Z] as const },
    { def: "te.aspect_jar", at: [JAR_B.x, JAR_B.y, Z] as const },
    { def: "te.living_pool", at: [4, 7, Z] as const },
    { def: "te.alembic", at: [ALEMBIC.x, ALEMBIC.y, Z] as const },
    { def: "te.campfire", at: [ALEMBIC.x + 1, ALEMBIC.y, Z] as const },
    ...candles.map((at) => ({ def: "te.candle", at: [at.x, at.y, Z] as const })),
  ];
  const world = World.of([GROUND], pieces, { hour: 10 });
  world.state = {
    ...world.state,
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  world.join("a", 6.5, 3.5);
  const known = options.known ?? ["research.first_steps", "research.thaumium", "research.mending"];
  world.patch("a", { research: { points: {}, known, scanned: [] } });
  return world;
}

/** Iron on the altar and enough Craft and Change in the jars for thaumium. */
function readyThaumium(world: World): void {
  lay(world, ALTAR, one("item.iron_ingot"));
  fillJar(world, JAR_A, "craft", 6);
  fillJar(world, JAR_B, "change", 4);
}

/** All the Arcana XP a character has gathered, across levels. */
function arcanaXp(world: World): number {
  const skill = world.player("a").skills["skill.arcana"] ?? { level: 1, xp: 0 };
  const { xpBase, xpPower } = balance.skills;
  let sum = skill.xp;
  for (let level = 1; level < skill.level; level++) sum += Math.round(xpBase * level ** xpPower);
  return sum;
}

const begin = (world: World, ritual: string) =>
  world.act("a", { type: "ritual", ...ALTAR, ritual });

const interact = (verb: "store" | "take" | "open", at: At) =>
  ({ type: "interact", verb, ...at }) as const;

describe("the Alembic and aspect jars (acceptance 315, 318)", () => {
  test("315: the Alembic distills a thing into one phial an aspect point, and takes no phial", () => {
    const world = circle();
    world.patch("a", { body: { ...world.player("a").body, x: 10.5, y: 8.5 } });
    world.patch("a", {
      inventory: [
        one("item.cobblestone", 2),
        one(phial("stone")),
        ...world.player("a").inventory.slice(2),
      ],
    });
    const move = (from: number, count = 1) =>
      world.act("a", {
        type: "machineMove",
        ...ALEMBIC,
        from: { c: "inv", slot: from },
        to: { c: "in", slot: -1 },
        count,
      });
    // A phial is already as far as it goes.
    expect(move(1)).toBe("wrong_target");
    expect(move(0, 2)).toBeUndefined();
    const processor = () => world.entity(ALEMBIC.x, ALEMBIC.y, Z)?.state.processor;
    expect(processor()?.recipe).toBe("recipe.distill");
    expect(processor()?.distilling).toBe("item.cobblestone");
    world.tick(SEC * balance.alembic.sec * 2 + SEC);
    const aspects = defs.aspectsOf("item.cobblestone");
    expect(aspects.length).toBeGreaterThan(0);
    const out = (processor()?.out ?? []).filter((one): one is ItemStack => one !== null);
    for (const want of aspects) {
      const key = want.aspect.replace("aspect.", "");
      const made = out.filter((s) => s.item === phial(key)).reduce((n, s) => n + s.count, 0);
      expect(made).toBe(want.amount * 2);
    }
    expect(processor()?.recipe).toBeNull();
    expect(processor()?.distilling).toBeUndefined();
  });

  test("318: a jar keeps phials of one aspect, gives a stack back, and cannot be broken while it holds any", () => {
    const world = circle();
    world.patch("a", {
      inventory: [
        one(phial("craft"), 20),
        one(phial("dream"), 3),
        ...world.player("a").inventory.slice(2),
      ],
    });
    expect(world.act("a", interact("store", JAR_A))).toBeUndefined();
    expect(jar(world, JAR_A)).toEqual({ aspect: "aspect.craft", count: 20 });
    expect(world.has("a", phial("craft"))).toBe(0);
    world.patch("a", { selected: 1 });
    expect(world.act("a", interact("store", JAR_A))).toBe("drawer_other");
    expect(world.has("a", phial("dream"))).toBe(3);
    expect(world.act("a", { type: "breakStart", ...JAR_A })).toBe("not_empty");
    expect(world.act("a", interact("take", JAR_A))).toBeUndefined();
    expect(world.has("a", phial("craft"))).toBe(20);
    expect(jar(world, JAR_A)).toBeUndefined();
    expect(world.act("a", interact("take", JAR_A))).toBe("missing_items");
  });
});

describe("infusion (acceptance 318)", () => {
  test("318: what an infusion lacks names the phials short in the jars, and a refusal takes nothing", () => {
    const world = circle();
    lay(world, ALTAR, one("item.iron_ingot"));
    fillJar(world, JAR_A, "craft", 4);
    expect(begin(world, THAUMIUM)).toBe("missing");
    world.act("a", interact("open", ALTAR));
    const told = world.events.filter((event) => event.type === "rituals").at(-1) as
      { list: { ritual: string; lacks: string[] }[] } | undefined;
    expect(told?.list.find((one) => one.ritual === THAUMIUM)?.lacks).toEqual([phial("change")]);
    expect(jar(world, JAR_A)?.count).toBe(4);
    expect(slot(world, ALTAR)).toEqual(one("item.iron_ingot"));
  });

  test("318: it takes its phials from the jars, makes thaumium and pays Arcana by its instability", () => {
    const world = circle();
    readyThaumium(world);
    expect(begin(world, THAUMIUM)).toBeUndefined();
    expect(jar(world, JAR_A)).toEqual({ aspect: "aspect.craft", count: 2 });
    expect(jar(world, JAR_B)).toBeUndefined();
    expect(rite(world)?.instability).toBe(2);
    world.tick(SEC * 40);
    expect(rite(world)).toBeUndefined();
    expect(slot(world, ALTAR)).toEqual(one("item.thaumium_ingot"));
    expect(world.state.counters[`infusions:${THAUMIUM}`]).toBe(1);
    const want = balance.ritual.infusionXp + balance.ritual.perInstabilityXp * 2;
    expect(arcanaXp(world)).toBe(want);
  });

  test("an infusion is Aspectry's ritual: the Arcanist earns it all, the Heartwright none (D-272)", () => {
    for (const [calling, earns] of [
      ["calling.arcanist", true],
      ["calling.heartwright", false],
    ] as const) {
      const world = circle();
      world.patch("a", { callings: { active: calling, ranks: { [calling]: { rank: 1, xp: 0 } } } });
      readyThaumium(world);
      expect(begin(world, THAUMIUM)).toBeUndefined();
      world.tick(SEC * 40);
      const want = balance.ritual.infusionXp + balance.ritual.perInstabilityXp * 2;
      expect(world.player("a").callings?.ranks[calling]?.xp).toBe(earns ? want : 0);
    }
  });

  test("318: instability follows mirrored pairs, candles and Arcana, and is never below 0", () => {
    const pairs = circle();
    readyThaumium(pairs);
    lay(pairs, WEST, one("item.cobblestone"));
    lay(pairs, EAST, one("item.cobblestone"));
    expect(begin(pairs, THAUMIUM)).toBeUndefined();
    expect(rite(pairs)?.instability).toBe(1);

    const lonely = circle();
    readyThaumium(lonely);
    // One side holding something is no pair.
    lay(lonely, WEST, one("item.cobblestone"));
    expect(begin(lonely, THAUMIUM)).toBeUndefined();
    expect(rite(lonely)?.instability).toBe(2);

    const candles = circle({ candles: 4 });
    readyThaumium(candles);
    expect(begin(candles, THAUMIUM)).toBeUndefined();
    // At most three candles count, and it stops at 0.
    expect(rite(candles)?.instability).toBe(0);

    const one1 = circle({ candles: 1 });
    readyThaumium(one1);
    expect(begin(one1, THAUMIUM)).toBeUndefined();
    expect(rite(one1)?.instability).toBe(1);

    const scholar = circle();
    readyThaumium(scholar);
    scholar.patch("a", { skills: { "skill.arcana": { level: 11, xp: 0 } } });
    expect(begin(scholar, THAUMIUM)).toBeUndefined();
    expect(rite(scholar)?.instability).toBeCloseTo(2 * (1 - 0.1), 9);
  });

  test("318: the scrying lens tells an infusion's instability before it begins, as begin sets it (D-258)", () => {
    const told = (world: World) =>
      (
        world.events.filter((event) => event.type === "rituals").at(-1) as
          { list: { ritual: string; instability?: number }[] } | undefined
      )?.list.find((one) => one.ritual === THAUMIUM);
    const plain = circle();
    readyThaumium(plain);
    plain.act("a", interact("open", ALTAR));
    expect(told(plain)).toBeDefined();
    expect(told(plain)?.instability).toBeUndefined();

    const lens = circle();
    readyThaumium(lens);
    lay(lens, WEST, one("item.cobblestone"));
    lay(lens, EAST, one("item.cobblestone"));
    lens.patch("a", {
      inventory: [one("item.scrying_lens"), ...lens.player("a").inventory.slice(1)],
    });
    lens.act("a", interact("open", ALTAR));
    expect(told(lens)?.instability).toBe(1);
    expect(begin(lens, THAUMIUM)).toBeUndefined();
    expect(rite(lens)?.instability).toBe(1);

    const steady = circle();
    readyThaumium(steady);
    steady.patch("a", {
      inventory: [one("item.scrying_lens"), ...steady.player("a").inventory.slice(1)],
      callings: { active: null, ranks: {}, steady: true },
    });
    steady.act("a", interact("open", ALTAR));
    expect(told(steady)?.instability).toBe(0);
  });

  test("318: the Arcanist's Steady hands makes the next infusion 0, once", () => {
    const world = circle();
    readyThaumium(world);
    world.patch("a", { callings: { active: null, ranks: {}, steady: true } });
    expect(begin(world, THAUMIUM)).toBeUndefined();
    expect(rite(world)?.instability).toBe(0);
    expect(world.player("a").callings?.steady).toBeUndefined();
  });

  test("318: a wobble never takes or breaks anything in the circle", () => {
    const world = circle();
    lay(world, WEST, one("item.cobblestone", 3));
    lay(world, EAST, one("item.iron_ingot", 2));
    lay(world, ALTAR, one("item.daisy"));
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    const pedestals = pedestalsOf(draft, zone, ALTAR);
    expect(mirroredPairs(zone, ALTAR, pedestals)).toBe(1);
    const before = zone.tileEntities.size;
    let wobbles = 0;
    for (let i = 0; i < 400; i++) {
      const at = draft.out.length;
      const extra = wobble(draft, zone, ALTAR, pedestals, 10);
      expect(extra === 0 || extra === balance.ritual.wobbleSec * SEC).toBe(true);
      if (draft.out.length > at) wobbles += 1;
    }
    expect(wobbles).toBeGreaterThan(50);
    const held = pedestals
      .map((at) => zone.entity(at.x, at.y, at.z)?.state.container?.slots[0])
      .filter((s): s is ItemStack => s !== null && s !== undefined)
      .sort((a, b) => a.item.localeCompare(b.item));
    expect(held).toEqual([one("item.cobblestone", 3), one("item.iron_ingot", 2)]);
    expect(zone.entity(ALTAR.x, ALTAR.y, Z)?.state.container?.slots[0]).toEqual(one("item.daisy"));
    // Flowers may spring up; nothing went away.
    expect(zone.tileEntities.size).toBeGreaterThanOrEqual(before);
    for (const [key, entity] of world.zone.tileEntities) {
      expect(zone.tileEntities.get(key)?.def).toBe(entity.def);
    }
  });

  test("an infusion with no instability never wobbles", () => {
    const world = circle();
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    for (let i = 0; i < 100; i++) expect(wobble(draft, zone, ALTAR, [WEST, EAST], 0)).toBe(0);
    expect(draft.out).toHaveLength(0);
    const recipe = defs.recipe(THAUMIUM);
    if (!recipe) throw new Error("no recipe");
    expect(instabilityOf(draft, zone, ALTAR, [WEST, EAST], recipe, undefined)).toBe(2);
  });
});

describe("the Rite of Mending (5.5)", () => {
  test("every tool in the bag of whoever began it is whole again", () => {
    const world = circle();
    const base = toolOf(defs, balance.tools, { item: "item.stone_pickaxe" });
    if (!base) throw new Error("no tool");
    const worn: ItemStack = {
      item: "item.stone_pickaxe",
      count: 1,
      inst: { tool: { ...base, durability: 3 } },
    };
    world.patch("a", { inventory: [worn, ...world.player("a").inventory.slice(1)] });
    fillJar(world, JAR_A, "order", 8);
    const pool = world.entity(4, 7, Z);
    if (!pool) throw new Error("no pool");
    put(
      world,
      { x: 4, y: 7, z: Z },
      { ...pool, state: { ...pool.state, store: { stored: 10_000, rate: 0 } } },
    );
    expect(begin(world, MENDING)).toBeUndefined();
    expect(jar(world, JAR_A)).toBeUndefined();
    world.tick(SEC * 20);
    const max = toolStats(defs, balance.tools, base).maxDurability;
    const mended = toolOf(defs, balance.tools, world.player("a").inventory[0]);
    expect(mended?.durability).toBe(max);
    expect(world.state.counters[`rituals:${MENDING}`]).toBe(1);
  });
});
