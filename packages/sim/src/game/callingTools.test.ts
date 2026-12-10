import { balance, content } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { BIG_LAWN, HOME, house, LAWN, stacks, World } from "../testing/game";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import type { CallingsState } from "./state";

/**
 * The calling tools and weapons (docs/28-milestone-v0.7-spec.md, 5.1,
 * D-245), acceptance 302 and 303: each signature tool does its use where the
 * systems it acts on stand, and a calling's weapons are made from its rank.
 */

const Z = 9;

function rank(world: World, calling: string, at: number, who = "a"): void {
  const callings: CallingsState = { active: calling, ranks: { [calling]: { rank: at, xp: 0 } } };
  world.patch(who, { callings });
}

function setEntity(world: World, entity: TileEntity): void {
  const tileEntities = new Map(world.zone.tileEntities);
  tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...world.zone, tileEntities } },
  };
}

describe("the Engineer's wrench (acceptance 302)", () => {
  test("302: a piece that faces turns a quarter clockwise, a rotating block too", () => {
    const world = World.of(
      [LAWN, { block: "block.plank_stairs@n", from: [3, 2, Z] }],
      [{ def: "te.belt", at: [2, 1, Z] }],
    ).join("a", 1.5, 1.5, [...stacks("item.wrench"), ...stacks("item.dirt")]);
    const belt = world.entity(2, 1, Z);
    if (!belt) throw new Error("no belt");
    setEntity(world, { ...belt, state: { ...belt.state, facing: "e" } });
    const turn = (x: number, y: number) =>
      world.act("a", { type: "interact", verb: "turn", x, y, z: Z });
    expect(turn(2, 1)).toBeUndefined();
    expect(world.entity(2, 1, Z)?.state.facing).toBe("s");
    expect(turn(2, 1)).toBeUndefined();
    expect(world.entity(2, 1, Z)?.state.facing).toBe("w");
    expect(turn(3, 2)).toBeUndefined();
    expect(world.block(3, 2, Z)).toBe("block.plank_stairs@e");
    // Grass neither faces nor rotates, and the wrench has to be in hand.
    expect(world.act("a", { type: "interact", verb: "turn", x: 1, y: 2, z: 8 })).toBe(
      "wrong_target",
    );
    world.act("a", { type: "selectSlot", slot: 1 });
    expect(turn(2, 1)).toBe("wrong_target");
  });
});

describe("the Chef's knife (acceptance 302)", () => {
  test("302: carried, it works a station anywhere in the closed room it stands in", () => {
    const built = house({ at: [0, 0], width: 14, without: ["torch", "stool"] });
    const world = World.of(
      [BIG_LAWN, ...built.boxes],
      [...built.entities, { def: "te.mixing_bowl", at: [14, 2, Z] }],
      { hour: 12 },
    ).join("a", 1.5, 2.5);
    const cook = () => world.act("a", { type: "cook", x: 14, y: 2, z: Z });
    expect(cook()).toBe("too_far");
    world.patch("a", {
      inventory: [...world.player("a").inventory.slice(0, 5), ...stacks("item.chefs_knife")],
    });
    expect(world.has("a", "item.chefs_knife")).toBe(1);
    // In reach now: the bowl is empty, so it asks for ingredients.
    expect(cook()).toBe("missing_items");
  });

  test("302: outside the room, or in a room with a gap, it reaches no farther than a hand", () => {
    const built = house({ at: [0, 0], width: 14, without: ["torch", "stool", "wall"] });
    const world = World.of(
      [BIG_LAWN, ...built.boxes],
      [...built.entities, { def: "te.mixing_bowl", at: [14, 2, Z] }],
      { hour: 12 },
    ).join("a", 1.5, 2.5, stacks("item.chefs_knife"));
    expect(world.act("a", { type: "cook", x: 14, y: 2, z: Z })).toBe("too_far");
  });
});

describe("the Mason's trowel (acceptance 302)", () => {
  const line = (from: number, to: number) => ({
    type: "buildLine" as const,
    from: { x: from, y: 2, z: Z },
    to: { x: to, y: 2, z: Z },
    shape: "line" as const,
    slot: 0,
  });

  test("302: a stroke that starts in reach lays every cell, however far", () => {
    const planks = stacks("item.heartwood_planks", 20);
    const plain = World.of([BIG_LAWN], [], { hour: 12 }).join("a", 0.5, 2.5, planks);
    plain.act("a", line(1, 14));
    const far = [...Array(14).keys()].filter((i) => plain.block(i + 1, 2, Z)).length;
    expect(far).toBeLessThan(14);

    const world = World.of([BIG_LAWN], [], { hour: 12 }).join("a", 0.5, 2.5, [
      ...planks,
      ...stacks("item.trowel"),
    ]);
    expect(world.act("a", line(1, 14))).toBeUndefined();
    for (let x = 1; x <= 14; x++) expect(world.block(x, 2, Z)).toBe("block.heartwood_planks");
    expect(world.has("a", "item.heartwood_planks")).toBe(6);
  });

  test("302: a stroke longer than the trowel's cells keeps to plain reach", () => {
    const world = World.of([BIG_LAWN], [], { hour: 12 }).join("a", -5.5, 2.5, [
      ...stacks("item.heartwood_planks", 60),
      ...stacks("item.trowel"),
    ]);
    world.act("a", line(-5, -5 + balance.callings.trowelCells));
    expect(world.block(-5 + balance.callings.trowelCells, 2, Z)).toBeUndefined();
  });

  test("302: swap takes the old block into the bag and lays the held one", () => {
    const world = World.of([LAWN, { block: "block.heartwood_planks", from: [3, 2, Z] }]).join(
      "a",
      1.5,
      1.5,
      stacks("item.cobblestone", 2),
    );
    const swap = () => world.act("a", { type: "swap", slot: 0, x: 3, y: 2, z: Z });
    expect(swap()).toBe("not_allowed");
    world.patch("a", {
      inventory: world
        .player("a")
        .inventory.map((stack, i) => (i === 1 ? (stacks("item.trowel")[0] ?? null) : stack)),
    });
    expect(swap()).toBeUndefined();
    expect(world.block(3, 2, Z)).toBe("block.cobblestone");
    expect(world.has("a", "item.heartwood_planks")).toBe(1);
    expect(world.has("a", "item.cobblestone")).toBe(1);
    expect(swap()).toBe("same");
    // An empty cell is a place, not a swap.
    expect(world.act("a", { type: "swap", slot: 0, x: 4, y: 2, z: Z })).toBe("wrong_target");
  });
});

describe("calling weapons (acceptance 303)", () => {
  const bench = { def: "te.workbench", at: [2, 1, Z] } as const;
  const mallet = (world: World) =>
    world.act("a", {
      type: "craft",
      recipeId: "recipe.masons_mallet",
      count: 1,
      station: { x: 2, y: 1, z: Z },
    });
  const inputs = (): ItemStack[] => [
    ...stacks("item.cobblestone", 8),
    ...stacks("item.heartwood_planks", 2),
    ...stacks("item.rope", 1),
  ];

  test("303: a calling's weapon is made from its rank, active or not", () => {
    const world = World.of([LAWN], [bench]).join("a", 1.5, 1.5, inputs());
    expect(mallet(world)).toBe("locked");
    rank(world, "calling.mason", 2);
    expect(mallet(world)).toBe("locked");
    rank(world, "calling.mason", 3);
    world.patch("a", {
      callings: { ...world.player("a").callings, active: "calling.chef" } as CallingsState,
    });
    expect(mallet(world)).toBeUndefined();
    world.ticksUntil(() => world.has("a", "item.masons_mallet") > 0, 400);
    expect(world.has("a", "item.masons_mallet")).toBe(1);
  });

  test("303: the Mason's chisel (row 9c) is made at the workbench from rank 7", () => {
    const world = World.of([LAWN], [bench]).join("a", 1.5, 1.5, [
      ...stacks("item.steel_ingot", 2),
      ...stacks("item.heartwood_planks", 1),
    ]);
    const chisel = () =>
      world.act("a", {
        type: "craft",
        recipeId: "recipe.masons_chisel",
        count: 1,
        station: { x: 2, y: 1, z: Z },
      });
    rank(world, "calling.mason", 6);
    expect(chisel()).toBe("locked");
    rank(world, "calling.mason", 7);
    expect(chisel()).toBeUndefined();
    world.ticksUntil(() => world.has("a", "item.masons_chisel") > 0, 400);
    expect(world.has("a", "item.masons_chisel")).toBe(1);
  });

  test("303: every calling weapon is a weapon item, with a rank and a calling to its recipe", () => {
    const made = content.recipes.filter((recipe) =>
      recipe.outputs.some((out) =>
        content.items.find((i) => i.id === out.item)?.tags.includes("calling_weapon"),
      ),
    );
    // All sixteen since row 9c (D-261), two to a calling, at ranks 3 and 7.
    expect(made).toHaveLength(16);
    for (const calling of content.callings) {
      expect(
        calling.weapons.map((one) => one.rank),
        calling.id,
      ).toEqual([3, 7]);
      for (const one of calling.weapons) {
        expect(made.some((recipe) => recipe.outputs[0]?.item === one.item)).toBe(true);
      }
    }
    for (const recipe of made) {
      const condition = recipe.requires;
      const calling =
        condition && "calling" in condition
          ? condition
          : condition && "all" in condition
            ? condition.all.find((one) => "calling" in one)
            : undefined;
      expect(calling, recipe.id).toBeDefined();
      const item = content.items.find((i) => i.id === recipe.outputs[0]?.item);
      expect(item && "weapon" in item ? item.weapon : undefined, recipe.id).toBeDefined();
    }
  });
});
