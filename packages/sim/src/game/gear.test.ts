import {
  balance,
  content,
  lecternOffers,
  levelCap,
  type ItemDef,
  type QuirkDef,
} from "@azalea/content";
import type { Player } from "./state";
import { describe, expect, test } from "vitest";
import { HOME, World } from "../testing/game";
import type { Box } from "../testing/zones";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { Draft } from "./draft";
import {
  enchantsOf,
  foundGear,
  gardenMul,
  quirkMagnet,
  shelvesOf,
  thriftySpares,
  unsetGems,
  withEnchants,
  withGear,
} from "./gear";
import { statOf } from "./skills";

/**
 * The Enchanting Lectern and armor (docs/28-milestone-v0.7-spec.md, 5.7 and
 * 5.8, D-238, D-240, D-259), acceptance 321 to 323. The lectern stands at
 * (6, 5, 9) with shelves in a ring two tiles round it and a living pool to
 * the south-west.
 */

const Z = 9;
const LECTERN = { x: 6, y: 5, z: Z } as const;
const POOL = { x: 2, y: 8, z: Z } as const;
const GROUND: Box = { block: "block.grass", from: [0, 0, 8], to: [14, 10, 8] };
const SWORD = "item.twig_blade";
const one = (item: string, count = 1): ItemStack => ({ item, count });

type At = { readonly x: number; readonly y: number; readonly z: number };

/** The cells two tiles round the lectern where its shelves stand, up to 15. */
const RING: At[] = [];
for (let dy = -2; dy <= 2; dy++) {
  for (let dx = -2; dx <= 2; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) RING.push({ x: 6 + dx, y: 5 + dy, z: Z });
  }
}

function put(world: World, at: At, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${at.x},${at.y},${at.z}`, entity);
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

function study(
  options: { shelves?: number; essence?: { family: string; count: number } } = {},
): World {
  const count = options.shelves ?? 0;
  const essences = options.essence?.count ?? 0;
  const shelves = RING.slice(0, count).map((at, index) => ({
    def: index < essences ? "te.essence_shelf" : "te.bookshelf",
    at: [at.x, at.y, Z] as const,
  }));
  const world = World.of(
    [GROUND],
    [
      { def: "te.enchanting_lectern", at: [LECTERN.x, LECTERN.y, Z] as const },
      { def: "te.living_pool", at: [POOL.x, POOL.y, Z] as const },
      ...shelves,
    ],
    { hour: 10 },
  );
  for (const at of RING.slice(0, essences)) {
    lay(world, at, one(`item.essence_${options.essence?.family ?? "grove"}`));
  }
  const pool = world.entity(POOL.x, POOL.y, Z);
  if (pool)
    put(world, POOL, { ...pool, state: { ...pool.state, store: { stored: 50_000, rate: 0 } } });
  world.join("a", 6.5, 6.5);
  return world;
}

const ask = (world: World) => {
  const refused = world.act("a", { type: "enchant", ...LECTERN });
  if (refused) throw new Error(refused);
  const told = world.events.filter((event) => event.type === "lectern").at(-1);
  if (told?.type !== "lectern") throw new Error("the lectern said nothing");
  return told;
};

/** A bag full of every essence and rune an offer could ask for. */
function stock(world: World): void {
  const families = [
    "grove",
    "tide",
    "blaze",
    "frost",
    "zephyr",
    "solar",
    "lunar",
    "stellar",
    "arcane",
    "fairy",
    "shadow",
    "storm",
  ];
  const runes = [...new Set(content.enchants.map((one) => one.rune))];
  world.patch("a", {
    inventory: [
      ...families.map((family) => one(`item.essence_${family}`, 30)),
      ...runes.map((rune) => one(rune, 5)),
      ...world.player("a").inventory.slice(families.length + runes.length),
    ],
  });
}

describe("the Enchanting Lectern (acceptance 321, 322)", () => {
  test("321: the offers stay the same until an enchant is taken, then move on", () => {
    const world = study({ shelves: 6 });
    lay(world, LECTERN, one(SWORD));
    stock(world);
    const first = ask(world).offers;
    expect(first.length).toBe(balance.lectern.offers);
    // Asking again, or taking the item off and back, changes nothing.
    expect(ask(world).offers).toEqual(first);
    lay(world, LECTERN, null);
    lay(world, LECTERN, one(SWORD));
    expect(ask(world).offers).toEqual(first);
    expect(world.act("a", { type: "enchant", ...LECTERN, offer: 0 })).toBeUndefined();
    const sword = world.entity(LECTERN.x, LECTERN.y, Z)?.state.container?.slots[0];
    expect(enchantsOf(sword)).toEqual([{ id: first[0]?.enchant, level: first[0]?.level }]);
    expect(world.player("a").enchantSeed).toBe(1);
    // The enchant it holds is never offered again.
    const next = ask(world).offers;
    expect(next.map((offer) => offer.enchant)).not.toContain(first[0]?.enchant);
  });

  test("321: shelves raise the level cap by bands, and essence shelves lean toward their family", () => {
    expect(levelCap(4, balance.lectern)).toBe(1);
    expect(levelCap(5, balance.lectern)).toBe(2);
    expect(levelCap(10, balance.lectern)).toBe(3);
    const bare = study();
    lay(bare, LECTERN, one(SWORD));
    expect(Math.max(...ask(bare).offers.map((offer) => offer.level))).toBe(1);
    const full = study({ shelves: 15, essence: { family: "blaze", count: 6 } });
    const draft = new Draft(full.state, full.ctx, full.state.tick);
    const zone = draft.zone(HOME);
    if (!zone) throw new Error("no home");
    const shelves = shelvesOf(draft, zone, LECTERN);
    expect(shelves.power).toBe(15);
    expect(shelves.weights).toEqual({ blaze: 6 * balance.lectern.familyWeight });
    // Over many seeds, Mighty (blaze) comes up far more often with blaze shelves than without.
    const sword = content.items.find((item) => item.id === SWORD) as ItemDef;
    const tally = (weights: Record<string, number>) => {
      let mighty = 0;
      for (let seed = 0; seed < 300; seed++) {
        const offers = lecternOffers(
          `s${seed}`,
          sword,
          [],
          { power: 15, weights },
          content.enchants,
          balance.lectern,
          1,
        );
        if (offers[0]?.enchant === "enchant.mighty") mighty++;
      }
      return mighty;
    };
    expect(tally(shelves.weights)).toBeGreaterThan(tally({}) * 3);
  });

  test("321: an enchant costs its essences and Nectar, and short of either nothing is taken", () => {
    const world = study({ shelves: 4 });
    lay(world, LECTERN, one(SWORD));
    const offer = ask(world).offers[0];
    expect(world.act("a", { type: "enchant", ...LECTERN, offer: 0 })).toBe("missing");
    stock(world);
    const before = world.has("a", offer?.essence ?? "");
    expect(world.act("a", { type: "enchant", ...LECTERN, offer: 0 })).toBeUndefined();
    expect(world.has("a", offer?.essence ?? "")).toBe(before - (offer?.essences ?? 0));
    expect(world.entity(POOL.x, POOL.y, Z)?.state.store?.stored).toBeCloseTo(
      50_000 - (offer?.nectar ?? 0),
    );
  });

  test("322: an item holds three enchants at most, and a fourth is refused", () => {
    const world = study({ shelves: 4 });
    stock(world);
    const three = content.enchants.filter((one) => one.fits.includes("weapon")).slice(0, 3);
    lay(
      world,
      LECTERN,
      withEnchants(
        one(SWORD),
        three.map((one) => ({ id: one.id, level: 1 })),
      ),
    );
    expect(ask(world).offers).toEqual([]);
    expect(world.act("a", { type: "enchant", ...LECTERN, offer: 0 })).toBe("enchant_full");
    expect(
      enchantsOf(world.entity(LECTERN.x, LECTERN.y, Z)?.state.container?.slots[0]),
    ).toHaveLength(3);
  });

  test("322: an enchanted weapon worn counts its enchant", () => {
    const world = study();
    const mighty = withEnchants(one(SWORD), [{ id: "enchant.mighty", level: 2 }]);
    world.patch("a", { weapons: [mighty, null, null] });
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    expect(statOf(draft, world.player("a"), ["attackPower"]).add).toBeCloseTo(0.1);
  });
});

test("322: a tool counts its enchant only while in hand", () => {
  const world = study();
  const axe = withEnchants(one("item.stone_axe"), [{ id: "enchant.swift", level: 3 }]);
  world.patch("a", { inventory: [one("item.dirt"), axe, ...world.player("a").inventory.slice(2)] });
  const speed = () =>
    statOf(new Draft(world.state, world.ctx, world.state.tick), world.player("a"), ["breakSpeed"])
      .add;
  const plain = speed();
  world.patch("a", { selected: 1 });
  expect(speed() - plain).toBeCloseTo(0.3);
});

test("322: Thrifty spares a throw at home by its chance, and counts nowhere else", () => {
  const world = study();
  const charm = withEnchants(one("item.iron_hat"), [{ id: "enchant.thrifty", level: 3 }]);
  world.patch("a", { armor: [charm, null, null] });
  const draft = new Draft(world.state, world.ctx, world.state.tick);
  expect(statOf(draft, world.player("a"), ["thrifty"]).add).toBeCloseTo(0.3);
  let spared = 0;
  for (let throws = 0; throws < 200; throws++)
    if (thriftySpares(draft, world.player("a"))) spared++;
  expect(spared).toBeGreaterThan(30);
  expect(spared).toBeLessThan(90);
  const away = { ...world.player("a"), zoneId: "elsewhere" };
  expect(thriftySpares(draft, away)).toBe(false);
});

describe("armor (acceptance 323)", () => {
  test("323: armor in its slot adds its defense and effects, and the wrong slot is refused", () => {
    const world = study();
    world.patch("a", {
      inventory: [
        one("item.iron_hat"),
        one("item.iron_top"),
        one("item.skysilver_boots"),
        ...world.player("a").inventory.slice(3),
      ],
    });
    expect(
      world.act("a", { type: "equip", from: { c: "inv", slot: 0 }, to: { c: "armor", slot: 1 } }),
    ).toBe("wrong_slot");
    for (const [slot, from] of [0, 1, 2].entries()) {
      expect(
        world.act("a", { type: "equip", from: { c: "inv", slot: from }, to: { c: "armor", slot } }),
      ).toBeUndefined();
    }
    const draft = new Draft(world.state, world.ctx, world.state.tick);
    const player = world.player("a");
    expect(player.armor.map((stack) => stack?.item)).toEqual([
      "item.iron_hat",
      "item.iron_top",
      "item.skysilver_boots",
    ]);
    expect(statOf(draft, player, ["defense"]).add).toBe(2 + 3 + 2);
    expect(statOf(draft, player, ["moveSpeed"]).mul).toBeCloseTo(1 + balance.armor.airyPerPiece);
    // Taken off, it goes back to the bag.
    expect(
      world.act("a", { type: "equip", from: { c: "armor", slot: 0 }, to: { c: "inv", slot: 0 } }),
    ).toBeUndefined();
    expect(world.player("a").armor[0]).toBeNull();
    expect(world.has("a", "item.iron_hat")).toBe(1);
  });
});

describe("rarity, quirks and gems (acceptance 324, 325)", () => {
  const draftOf = (world: World) => new Draft(world.state, world.ctx, world.state.tick);
  const rarityOf = (stack: ItemStack | undefined) => stack?.inst?.gear?.rarity ?? "common";

  test("324: a found weapon rolls the same rarity for the same character and chest, and other loot is left alone", () => {
    const world = study();
    const draft = draftOf(world);
    const player = world.player("a");
    const loot = [one(SWORD), one("item.dirt", 4), one("item.wind_charm")];
    const first = foundGear(draft, player, loot, "chest:1:a");
    expect(foundGear(draft, player, loot, "chest:1:a")).toEqual(first);
    expect(first[1]).toEqual(one("item.dirt", 4));
    // Already rolled, it never rolls again.
    expect(foundGear(draft, player, first, "chest:2:a")).toEqual(first);
    // Over many chests the rarities come out near 55, 30, 12 and 3 in 100.
    const tally: Record<string, number> = {};
    for (let n = 0; n < 2000; n++) {
      const [sword] = foundGear(draft, player, [one(SWORD)], `chest:${n}:a`);
      const rarity = rarityOf(sword);
      tally[rarity] = (tally[rarity] ?? 0) + 1;
      const gear = sword?.inst?.gear;
      const step = ["common", "fine", "rare", "wondrous"].indexOf(rarity);
      expect(gear?.quirks?.length ?? 0).toBe(balance.rarity.quirks[step]);
      expect(gear?.sockets?.length ?? 0).toBe(balance.rarity.sockets[step]);
    }
    expect(tally["common"]).toBeGreaterThan(1000);
    expect(tally["fine"]).toBeGreaterThan(450);
    expect(tally["rare"]).toBeGreaterThan(150);
    expect(tally["wondrous"]).toBeGreaterThan(20);
  });

  test("324: luck moves rolls from common to wondrous, and quirks never touch attack, cooldown, crit or defense", () => {
    const world = study();
    const draft = draftOf(world);
    const lucky = world.player("a");
    const count = (player: Player) => {
      let wondrous = 0;
      for (let n = 0; n < 1000; n++) {
        const [sword] = foundGear(draft, player, [one(SWORD)], `chest:${n}:a`);
        if (rarityOf(sword) === "wondrous") wondrous++;
      }
      return wondrous;
    };
    const plain = count(lucky);
    world.patch("a", {
      accessories: [
        withGear(one("item.wind_charm"), { quirks: ["quirk.lucky_find", "quirk.lucky_find"] }),
        null,
      ],
    });
    expect(count(world.player("a"))).toBeGreaterThan(plain);
    for (const quirk of content.quirks as readonly QuirkDef[]) {
      for (const effect of quirk.effects ?? []) {
        expect(["attackPower", "attackCooldown", "critChance", "defense"]).not.toContain(
          effect.stat,
        );
      }
    }
  });

  test("324: a homebody's quirk counts only at home, and a hoarder pulls drops from farther", () => {
    const world = study();
    const charm = withGear(one("item.wind_charm"), { quirks: ["quirk.homebody", "quirk.hoarder"] });
    world.patch("a", { accessories: [charm, null] });
    const draft = draftOf(world);
    const player = world.player("a");
    expect(statOf(draft, player, ["moveSpeed"]).mul).toBeCloseTo(1.04);
    expect(statOf(draft, { ...player, zoneId: "elsewhere" }, ["moveSpeed"]).mul).toBeCloseTo(1);
    expect(quirkMagnet(draft, player)).toBe(3);
  });

  test("325: a gem sets into a free socket and counts, and Odette's service gives it back", () => {
    const world = study();
    const sword = withGear(one(SWORD), { rarity: "rare", sockets: [null] });
    world.patch("a", {
      inventory: [
        one("item.ruby", 2),
        sword,
        one("item.dirt"),
        ...world.player("a").inventory.slice(3),
      ],
    });
    const socket = (slot: number) =>
      world.act("a", { type: "socket", slot: 0, at: { c: "inv", slot } });
    expect(socket(2)).toBe("no_socket");
    expect(socket(1)).toBeUndefined();
    expect(world.player("a").inventory[1]?.inst?.gear?.sockets).toEqual(["item.ruby"]);
    expect(world.has("a", "item.ruby")).toBe(1);
    // Full now.
    expect(socket(1)).toBe("no_socket");
    world.patch("a", { weapons: [world.player("a").inventory[1] ?? null, null, null] });
    const draft = draftOf(world);
    expect(statOf(draft, world.player("a"), ["attackPower"]).add).toBeCloseTo(0.04);
    // Odette takes it out for her Pels, and it comes back whole.
    world.patch("a", { pels: 100 });
    const unset = unsetGems(world.player("a").weapons[0] ?? one(SWORD));
    expect(unset?.gems).toEqual([one("item.ruby")]);
    expect(unset?.stack.inst?.gear?.sockets).toEqual([null]);
    expect(unsetGems(one(SWORD))).toBeUndefined();
  });
});

describe("the gear made with magic (row 9c, D-261)", () => {
  test("9c: a ring of the garden hurries crops within 4 tiles of its wearer, read from what the nearest wearer has on", () => {
    const world = study();
    const near = { x: 7, y: 7, z: Z };
    const far = { x: 13, y: 0, z: Z };
    const mul = (cell: At) => {
      const draft = new Draft(world.state, world.ctx, world.state.tick);
      const zone = draft.zone(HOME);
      if (!zone) throw new Error("no home");
      return gardenMul(draft, zone, cell);
    };
    expect(mul(near)).toBe(1);
    world.patch("a", { accessories: [one("item.ring_of_the_garden"), null, null] });
    expect(mul(near)).toBeCloseTo(1 + balance.gear.gardenRing);
    expect(mul(far)).toBe(1);
  });

  test("9c: thaumium parts make a tier 7 tool at the Tool Bench, with a livingwood handle", () => {
    const tool = content.items.find((item) => item.id === "item.thaumium_pickaxe");
    expect(tool && "tool" in tool ? tool.tool?.parts : undefined).toEqual({
      head: "material.thaumium",
      handle: "material.livingwood",
      binding: "material.thaumium",
    });
    expect(content.materials.find((m) => m.id === "material.thaumium")?.tier).toBe(7);
    const world = World.of([GROUND], [{ def: "te.tool_bench", at: [3, 3, Z] as const }]).join(
      "a",
      3.5,
      4.5,
      [
        one("item.thaumium_pickaxe_head"),
        one("item.livingwood_handle"),
        one("item.thaumium_binding"),
      ],
    );
    expect(
      world.act("a", { type: "toolBuild", x: 3, y: 3, z: Z, head: 0, handle: 1, binding: 2 }),
    ).toBeUndefined();
    expect(world.has("a", "item.thaumium_pickaxe")).toBe(1);
  });

  test("324: the weapons made with magic and the calling weapons are crafted, so they never roll", () => {
    for (const id of ["item.bloomsteel_blade", "item.nectar_bow", "item.thaumium_focus"]) {
      const item = content.items.find((one) => one.id === id);
      expect(item && "weapon" in item ? item.weapon : undefined, id).toBeDefined();
      expect(
        content.recipes.some((recipe) => recipe.outputs.some((out) => out.item === id)),
        id,
      ).toBe(true);
    }
  });
});

describe("an enchanted page at the lectern (D-267, acceptance 322)", () => {
  const page = (id: string, level = 1): ItemStack => ({
    item: "item.enchanted_page",
    count: 1,
    inst: { page: { id, level } },
  });
  const putPage = (world: World, slot: number) =>
    world.act("a", { type: "enchant", ...LECTERN, page: slot });

  test("322: the page's enchant goes on the item resting there, for nothing but the page", () => {
    const world = study();
    world.patch("a", {
      inventory: [page("enchant.mighty", 2), ...world.player("a").inventory.slice(1)],
    });
    expect(putPage(world, 0)).toBe("missing_items");
    lay(world, LECTERN, one("item.stone_axe"));
    expect(putPage(world, 0)).toBe("wrong_target");
    lay(world, LECTERN, withEnchants(one(SWORD), [{ id: "enchant.mighty", level: 1 }]));
    expect(putPage(world, 0)).toBe("already_known");
    lay(world, LECTERN, one(SWORD));
    const seed = world.player("a").enchantSeed ?? 0;
    expect(putPage(world, 0)).toBeUndefined();
    expect(enchantsOf(world.entity(LECTERN.x, LECTERN.y, Z)?.state.container?.slots[0])).toEqual([
      { id: "enchant.mighty", level: 2 },
    ]);
    expect(world.player("a").inventory[0]).toBeNull();
    expect(world.player("a").enchantSeed ?? 0).toBe(seed);
    expect(world.state.counters["pages_used"]).toBe(1);
  });

  test("322: a full item refuses a page too, and the page is kept", () => {
    const world = study();
    const three = content.enchants.filter((e) => e.fits.includes("weapon")).slice(0, 3);
    lay(
      world,
      LECTERN,
      withEnchants(
        one(SWORD),
        three.map((e) => ({ id: e.id, level: 1 })),
      ),
    );
    world.patch("a", { inventory: [page("enchant.far"), ...world.player("a").inventory.slice(1)] });
    expect(putPage(world, 0)).toBe("enchant_full");
    expect(world.player("a").inventory[0]?.item).toBe("item.enchanted_page");
  });
});
