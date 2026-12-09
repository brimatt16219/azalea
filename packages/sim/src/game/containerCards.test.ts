import { balance, content, type Facing, type TileEntityDef } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, World, defs } from "../testing/game";
import type { GameContent } from "../game/lookups";
import type { Box } from "../testing/zones";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";

/**
 * v0.6 stage B, backpack and chest cards (docs/27-milestone-v0.6-spec.md,
 * call 45): acceptance 258 and 259.
 */

const Z = 9;
const STRIP: Box = { block: "block.grass", from: [0, 0, 8], to: [20, 6, 8] };
const one = (item: string, count = 1): ItemStack => ({ item, count });
const start = balance.inventory.hotbarSlots + balance.inventory.bagSlots;

const crusher = defs.tileEntityDef("te.crusher") as TileEntityDef;
/** A Torque source that always turns. */
const TEST_CONTENT: GameContent = {
  ...content,
  tileEntities: [
    ...content.tileEntities,
    {
      ...crusher,
      id: "te.t_engine16",
      components: [{ kind: "networkNode", network: "network.torque", role: "producer", rate: 16 }],
      tags: [],
    },
  ],
};

function world(pieces: [string, number, number][] = []): World {
  const made = World.of(
    [STRIP],
    pieces
      .filter(([def]) => defs.tileEntityDef(def))
      .map(([def, x, y]) => ({ def, at: [x, y, Z] as const })),
    { hour: 12, content: TEST_CONTENT },
  );
  const tileEntities = new Map(made.zone.tileEntities);
  for (const [id, x, y] of pieces) {
    if (defs.tileEntityDef(id)) continue;
    const def = TEST_CONTENT.tileEntities.find((d) => d.id === id);
    if (def) tileEntities.set(`${x},${y},${Z}`, createTileEntity(def, x, y, Z));
  }
  made.state = {
    ...made.state,
    zones: { ...made.state.zones, [HOME]: { ...made.zone, tileEntities } },
    blooms: 3,
    flags: { "bloom.1": true, "bloom.2": true, "bloom.3": true },
  };
  made.step({ type: "refresh" });
  return made;
}

/** A player with a worn backpack holding these cards. */
function wearing(at: World, cards: string[], bag: (ItemStack | null)[] = []): World {
  at.join("a", 2.5, 2.5, bag);
  const inventory = [
    ...at.player("a").inventory,
    ...Array<null>(balance.storage.backpackSlots).fill(null),
  ];
  return at.patch("a", {
    inventory,
    backpack: true,
    backpackCards: [...cards.map((card) => one(card)), null].slice(0, balance.cards.backpack),
  });
}

function setState(at: World, x: number, y: number, change: Partial<TileEntity["state"]>): void {
  const entity = at.entity(x, y, Z);
  if (!entity) throw new Error(`nothing at ${x},${y}`);
  const tileEntities = new Map(at.zone.tileEntities);
  tileEntities.set(`${x},${y},${Z}`, { ...entity, state: { ...entity.state, ...change } });
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, tileEntities } } };
}

function drop(at: World, item: string, x: number, y: number, count = 1): void {
  const drops = [
    ...at.zone.drops,
    { id: at.zone.drops.length + 100, stack: one(item, count), x, y, h: 18, despawnAtTick: 99_999 },
  ];
  at.state = { ...at.state, zones: { ...at.state.zones, [HOME]: { ...at.zone, drops } } };
}

describe("backpack cards (test 258)", () => {
  test("a magnet card takes drops within 4 tiles, and none farther", () => {
    const plain = wearing(world(), []);
    drop(plain, "item.cobblestone", 6, 2.5);
    plain.tick(60);
    expect(plain.has("a", "item.cobblestone")).toBe(0);

    const magnet = wearing(world(), ["item.magnet_card"]);
    drop(magnet, "item.cobblestone", 6, 2.5);
    drop(magnet, "item.dirt", 9, 2.5);
    magnet.tick(60);
    expect(magnet.has("a", "item.cobblestone")).toBe(1);
    expect(magnet.has("a", "item.dirt")).toBe(0);
  });

  test("restock fills a spent hotbar stack from the backpack", () => {
    const at = wearing(world(), ["item.restock_card"], [one("item.cobblestone")]);
    const bag = [...at.player("a").inventory];
    bag[start] = one("item.cobblestone", 20);
    at.patch("a", { inventory: bag, selected: 0 });
    expect(at.act("a", { type: "place", x: 3, y: 3, z: Z, slot: 0 })).toBeUndefined();
    expect(at.block(3, 3, Z)).toBe("block.cobblestone");
    expect(at.player("a").inventory[0]).toEqual(one("item.cobblestone", 20));
    expect(at.player("a").inventory[start]).toBeNull();
  });

  test("feeding eats the best food in the backpack below half health, and not above", () => {
    const at = wearing(world(), ["item.feeding_card"]);
    const bag = [...at.player("a").inventory];
    bag[start] = one("item.turnip", 3);
    bag[start + 1] = one("item.apple", 3);
    const max = at.player("a").maxHearts * balance.character.hpPerHeart;
    at.patch("a", { inventory: bag, health: max * 0.8 });
    at.tick(80);
    expect(at.has("a", "item.turnip") + at.has("a", "item.apple")).toBe(6);

    at.patch("a", { health: max * 0.3 });
    at.tick(Math.round(balance.cards.feedEverySec * 20) + 1);
    // One bite, of whichever heals more.
    expect(at.has("a", "item.turnip") + at.has("a", "item.apple")).toBe(5);
    expect(at.player("a").health).toBeGreaterThan(max * 0.3);
  });

  test("a card goes in and out of the backpack; only a card that fits", () => {
    const at = wearing(world(), [], [one("item.magnet_card"), one("item.sorting_card")]);
    expect(at.act("a", { type: "card", put: true, slot: 1 })).toBe("wrong_card");
    expect(at.act("a", { type: "card", put: true, slot: 0 })).toBeUndefined();
    expect(at.player("a").backpackCards?.[0]).toEqual(one("item.magnet_card"));
    expect(at.has("a", "item.magnet_card")).toBe(0);
    expect(at.act("a", { type: "card", put: false, slot: 0 })).toBeUndefined();
    expect(at.has("a", "item.magnet_card")).toBe(1);
  });
});

describe("compacting and filter cards (test 259)", () => {
  test("a compacting card turns 9 nuggets into an ingot as they arrive", () => {
    const at = wearing(world(), ["item.compacting_card"], [one("item.copper_nugget", 8)]);
    drop(at, "item.copper_nugget", 2.5, 2.5);
    at.tick(5);
    expect(at.has("a", "item.copper_nugget")).toBe(0);
    expect(at.has("a", "item.copper_ingot")).toBe(1);
  });

  test("a filter card makes a chest refuse what its list does not allow", () => {
    const at = world([
      ["te.t_engine16", 1, 1],
      ["te.belt", 1, 2],
      ["te.funnel", 2, 2],
      ["te.iron_chest", 3, 2],
    ]);
    at.join("a", 3.5, 3.5);
    for (const x of [1, 2]) setState(at, x, 2, { facing: "e" as Facing });
    const chest = at.entity(3, 2, Z);
    expect(chest?.state.cards).toHaveLength(balance.cards.chest.iron);
    setState(at, 3, 2, { cards: [one("item.filter_card"), null] });
    expect(
      at.act("a", { type: "filter", x: 3, y: 2, z: Z, items: ["item.cobblestone"], allow: true }),
    ).toBeUndefined();
    setState(at, 1, 2, { belt: { items: [one("item.cobblestone", 3), one("item.dirt", 2)] } });
    at.step({ type: "refresh" });
    at.tick(200);
    const slots = at.entity(3, 2, Z)?.state.container?.slots ?? [];
    expect(slots.filter(Boolean)).toEqual([one("item.cobblestone", 3)]);
    expect(at.entity(1, 2, Z)?.state.belt?.items).toEqual([one("item.dirt", 2)]);
  });

  test("a sorting card tidies a chest when it closes", () => {
    const at = world([["te.copper_chest", 3, 2]]);
    at.join("a", 3.5, 3.5);
    setState(at, 3, 2, {
      cards: [one("item.sorting_card")],
      container: {
        slots: [
          one("item.dirt", 3),
          null,
          one("item.cobblestone", 2),
          one("item.dirt", 4),
          ...Array<null>(23).fill(null),
        ],
      },
    });
    at.act("a", { type: "interact", verb: "open", x: 3, y: 2, z: Z });
    at.act("a", { type: "containerClose" });
    const slots = at.entity(3, 2, Z)?.state.container?.slots ?? [];
    expect(slots.slice(0, 3)).toEqual([one("item.cobblestone", 2), one("item.dirt", 7), null]);
  });
});
