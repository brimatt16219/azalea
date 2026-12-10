import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { LAWN, World } from "../testing/game";
import type { ItemStack, Stars } from "../world/tileEntities";

/**
 * Artisan goods (docs/29-milestone-v0.8-spec.md, 5.5, acceptance 348): goods
 * keep the stars of what went in, and the aging cask adds a star every three
 * game days up to three.
 */

const GAME_DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const AT = { x: 2, y: 1, z: 9 };
const starred = (item: string, stars: Stars, count = 1): ItemStack => ({
  item,
  count,
  inst: { stars },
});

function machine(def: string, held: ItemStack[]): World {
  const world = World.of([LAWN], [{ def, at: [AT.x, AT.y, AT.z] }], { hour: 7 });
  world.state = { ...world.state, flags: { ...world.state.flags, "bud.1": true } };
  return world.join("a", 1.5, 1.5, held);
}

const put = (world: World) =>
  world.act("a", {
    type: "machineMove",
    ...AT,
    from: { c: "inv", slot: 0 },
    to: { c: "in", slot: -1 },
    count: 1,
  });

const out = (world: World) => world.entity(AT.x, AT.y, AT.z)?.state.processor?.out[0] ?? null;

describe("artisan goods (5.5, 348)", () => {
  test("348: an apple of two stars makes wine of two stars in two game days", () => {
    const world = machine("te.keg", [starred("item.apple", 2)]);
    expect(put(world)).toBeUndefined();
    world.catchUp(2 * GAME_DAY - 1);
    expect(out(world)).toBeNull();
    world.catchUp(1);
    expect(out(world)).toEqual(starred("item.wine", 2));
    expect(world.state.counters["artisan_goods:item.wine"]).toBe(1);
  });

  test("a vegetable makes juice in a day, and a good of no stars has none", () => {
    const world = machine("te.keg", [{ item: "item.turnip", count: 1 }]);
    put(world);
    world.catchUp(GAME_DAY);
    expect(out(world)).toEqual({ item: "item.juice", count: 1 });
  });

  test("348: the cask adds a star every three days up to three, and a good at the top waits", () => {
    const world = machine("te.aging_cask", [starred("item.cheese", 1), starred("item.cheese", 3)]);
    expect(put(world)).toBeUndefined();
    // Two stars to come: six game days.
    world.catchUp(6 * GAME_DAY - 1);
    expect(out(world)).toBeNull();
    world.catchUp(1);
    expect(out(world)).toEqual(starred("item.cheese", 3));
    expect(world.state.counters["aged:item.cheese"]).toBe(1);
    // A cheese already at three stars does not start.
    world.act("a", {
      type: "machineMove",
      ...AT,
      from: { c: "out", slot: 0 },
      to: { c: "inv", slot: -1 },
      count: 1,
    });
    world.act("a", {
      type: "machineMove",
      ...AT,
      from: { c: "inv", slot: 1 },
      to: { c: "in", slot: -1 },
      count: 1,
    });
    expect(world.entity(AT.x, AT.y, AT.z)?.state.processor?.recipe).toBeNull();
  });

  test("goods keep their stars through banked time", () => {
    const world = machine("te.cheese_press", [starred("item.milk", 3)]);
    put(world);
    world.catchUp(GAME_DAY);
    expect(out(world)).toEqual(starred("item.cheese", 3));
  });
});
