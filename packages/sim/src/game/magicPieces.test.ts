import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World, stacks } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import type { Drop } from "./state";

/**
 * The hungry chest, the warded door and the wrench's pick-up
 * (docs/28-milestone-v0.7-spec.md, 5.1 and 5.6, row 9d, D-262).
 */

const Z = 9;
const one = (item: string, count = 1): ItemStack => ({ item, count });
const drop = (id: number, stack: ItemStack, x: number, y: number): Drop => ({
  id,
  stack,
  x,
  y,
  h: 18,
  despawnAtTick: 100_000,
});

describe("the hungry chest (row 9d)", () => {
  test("9d: drops within 2 tiles go into a hungry chest, and nothing farther, nor a drop rolled for one player", () => {
    const world = World.of([LAWN], [{ def: "te.hungry_chest", at: [1, 1, Z] }], {
      drops: [
        drop(1, one("item.twig", 3), 2.5, 2.5),
        drop(2, one("item.pebble", 2), 5.5, 3.5),
        { ...drop(3, one("item.clay", 1), 1.5, 2.5), for: "someone" },
      ],
    });
    world.tick(Math.ceil(balance.gear.hungryEverySec * 20) + 1);
    const slots = world.entity(1, 1, Z)?.state.container?.slots ?? [];
    expect(slots.find((stack) => stack?.item === "item.twig")?.count).toBe(3);
    expect(world.onGround("item.twig")).toBe(0);
    expect(world.onGround("item.pebble")).toBe(2);
    expect(world.onGround("item.clay")).toBe(1);
  });

  test("9d: a plain chest takes nothing", () => {
    const world = World.of([LAWN], [{ def: "te.wood_chest", at: [1, 1, Z] }], {
      drops: [drop(1, one("item.twig", 3), 2.5, 2.5)],
    });
    world.tick(20);
    expect(world.onGround("item.twig")).toBe(3);
  });
});

describe("the warded door (row 9d)", () => {
  test("9d: a warded door opens by itself for a player walking up and shuts once they have gone", () => {
    const world = World.of([LAWN], [{ def: "te.warded_door", at: [5, 2, Z] }]).join("a", 0.5, 2.5);
    const open = () => world.entity(5, 2, Z)?.state.door?.open;
    world.tick(2);
    expect(open()).toBe(false);
    world.patch("a", { body: { ...world.player("a").body, x: 3.7, y: 2.5 } });
    world.tick(1);
    expect(open()).toBe(true);
    world.patch("a", { body: { ...world.player("a").body, x: 0.5, y: 2.5 } });
    world.tick(Math.ceil(balance.gear.wardSec * 20) + 1);
    expect(open()).toBe(false);
  });

  test("9d: a plain door does not open by itself", () => {
    const world = World.of([LAWN], [{ def: "te.door", at: [5, 2, Z] }]).join("a", 4.5, 2.5);
    world.tick(2);
    expect(world.entity(5, 2, Z)?.state.door?.open).toBe(false);
  });
});

describe("the wrench's pick-up (row 9d)", () => {
  test("9d: the wrench picks a machine up whole and it is set down as it was", () => {
    const world = World.of([LAWN], [{ def: "te.kiln", at: [2, 1, Z] }]).join(
      "a",
      1.5,
      2.5,
      stacks("item.wrench"),
    );
    const kiln = world.entity(2, 1, Z);
    if (!kiln?.state.processor) throw new Error("no kiln");
    const held = [one("item.clay", 5), null];
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        home: {
          ...world.zone,
          tileEntities: new Map(world.zone.tileEntities).set(`2,1,${Z}`, {
            ...kiln,
            state: { ...kiln.state, processor: { ...kiln.state.processor, in: held } },
          }),
        },
      },
    };
    const lift = (x: number) => world.act("a", { type: "interact", verb: "lift", x, y: 1, z: Z });
    // Nothing to lift, and a block is not a machine.
    expect(lift(4)).toBe("wrong_target");
    expect(lift(2)).toBeUndefined();
    expect(world.entity(2, 1, Z)).toBeUndefined();
    const item = world.player("a").inventory.find((stack) => stack?.item === "item.kiln");
    expect(item?.inst && "machine" in item.inst ? item.inst.machine.in : undefined).toEqual(held);
    const slot = world.player("a").inventory.indexOf(item ?? null);
    expect(world.act("a", { type: "place", slot, x: 3, y: 2, z: Z })).toBeUndefined();
    expect(world.entity(3, 2, Z)?.state.processor?.in).toEqual(held);
    expect(world.has("a", "item.kiln")).toBe(0);
  });

  test("9d: without the wrench in hand, or with a job under way, nothing is lifted", () => {
    const world = World.of([LAWN], [{ def: "te.kiln", at: [2, 1, Z] }]).join("a", 1.5, 2.5, [
      ...stacks("item.twig"),
      ...stacks("item.wrench"),
    ]);
    const lift = () => world.act("a", { type: "interact", verb: "lift", x: 2, y: 1, z: Z });
    expect(lift()).toBe("wrong_target");
    world.patch("a", { selected: 1 });
    const kiln = world.entity(2, 1, Z);
    if (!kiln?.state.processor) throw new Error("no kiln");
    world.state = {
      ...world.state,
      zones: {
        ...world.state.zones,
        home: {
          ...world.zone,
          tileEntities: new Map(world.zone.tileEntities).set(`2,1,${Z}`, {
            ...kiln,
            state: {
              ...kiln.state,
              processor: { ...kiln.state.processor, recipe: "recipe.brick", doneAtTick: 999 },
            },
          }),
        },
      },
    };
    expect(lift()).toBe("busy");
  });
});
