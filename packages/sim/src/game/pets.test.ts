import { balance } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { burrow } from "../testing/dungeon";
import { BIG_LAWN, World } from "../testing/game";
import type { ItemStack } from "../world/tileEntities";
import type { GameEvent } from "./state";

/**
 * Pets (docs/25-milestone-v0.4-spec.md, 5.9 and 6.11, call 24), acceptance
 * 181: a pet follows its player, is removed when they leave, and the pup's
 * slots keep their items across sessions (the save is tested in the host).
 */

const DAY = balance.time.hoursPerDay * balance.time.ticksPerHour;
const BASKET: ItemStack = { item: "item.pet_basket", count: 1 };

const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

function lawn(held: ItemStack[] = [BASKET]): World {
  const world = World.of([BIG_LAWN], [], { hour: 12 });
  world.join("ada", 2.5, 2.5, held);
  return world;
}

const adopt = (world: World, pet: string, slot = 0) =>
  world.act("ada", { type: "petAdopt", slot, pet });

describe("choosing a pet (call 24)", () => {
  test("the pet basket gives one pet, chosen once", () => {
    const world = lawn([BASKET, { ...BASKET }]);
    expect(adopt(world, "pet.dragon")).toBe("wrong_target");
    expect(adopt(world, "pet.pup")).toBeUndefined();
    expect(world.player("ada").pet).toEqual({
      species: "pet.pup",
      name: "",
      bag: Array(balance.animals.pupSlots).fill(null),
    });
    expect(world.has("ada", "item.pet_basket")).toBe(1);
    expect(adopt(world, "pet.kitten", 1)).toBe("already_claimed");
    expect(of(world, "pet")).toHaveLength(1);
  });

  test("a name is cleaned, cut and filtered", () => {
    const world = lawn();
    expect(world.act("ada", { type: "petName", name: "Biscuit" })).toBe("wrong_target");
    adopt(world, "pet.kitten");
    world.act("ada", { type: "petName", name: "  Sir Biscuit the Third of Many  " });
    expect(world.player("ada").pet?.name).toBe("Sir Biscuit the ");
    world.act("ada", { type: "petName", name: "shit" });
    expect(world.player("ada").pet?.name).toBe("****");
  });
});

describe("following (acceptance 181)", () => {
  test("181: a pet keeps within its few tiles of its player and hops with them", () => {
    const world = lawn();
    adopt(world, "pet.pup");
    world.walk("ada", 1, 0, 60);
    const { x, y } = world.player("ada").body;
    world.tick(40);
    const at = world.player("ada").petAt;
    if (!at) throw new Error("no pet");
    expect(Math.hypot(at.x - x, at.y - y)).toBeLessThanOrEqual(balance.animals.petFollow + 0.01);
    // Far away at once (a fall, a zone): it appears beside them.
    world.patch("ada", { body: { ...world.player("ada").body, x: 15.5, y: 12.5 } });
    world.tick(1);
    expect(world.player("ada").petAt).toMatchObject({ x: 15.5 });
  });

  test("181: a pet leaves with its player", () => {
    const world = lawn();
    adopt(world, "pet.pup");
    world.step({ type: "leave", profileId: "ada" });
    expect(world.state.players.has("ada")).toBe(false);
  });
});

describe("the pup, the kitten (5.9)", () => {
  test("181: the pup's bag opens like a chest and keeps what is put in it", () => {
    const world = lawn([BASKET, { item: "item.dirt", count: 12 }]);
    adopt(world, "pet.pup");
    expect(world.act("ada", { type: "petOpen" })).toBeUndefined();
    expect(world.player("ada").petOpen).toBe(true);
    expect(
      world.act("ada", {
        type: "moveItem",
        from: { c: "inv", slot: 1 },
        to: { c: "container", slot: -1 },
        count: 12,
      }),
    ).toBeUndefined();
    expect(world.player("ada").pet?.bag[0]).toEqual({ item: "item.dirt", count: 12 });
    expect(world.has("ada", "item.dirt")).toBe(0);
    world.act("ada", { type: "containerClose" });
    expect(world.player("ada").petOpen).toBe(false);
    // Closed, the container side is not the pup's.
    expect(
      world.act("ada", {
        type: "moveItem",
        from: { c: "container", slot: 0 },
        to: { c: "inv", slot: -1 },
        count: 1,
      }),
    ).toBe("not_allowed");
  });

  test("only the pup has a bag", () => {
    const world = lawn();
    adopt(world, "pet.kitten");
    expect(world.act("ada", { type: "petOpen" })).toBe("wrong_target");
  });

  test("a kitten brings one small thing each morning", () => {
    const world = lawn();
    adopt(world, "pet.kitten");
    const before = world.player("ada").inventory.filter((stack) => stack !== null).length;
    world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
    world.tick(1);
    const found = of(world, "petFound");
    expect(found).toHaveLength(1);
    const item = found[0]?.item ?? "";
    expect(world.has("ada", item)).toBeGreaterThan(0);
    expect(world.player("ada").inventory.filter((stack) => stack !== null).length).toBe(before + 1);
  });
});

describe("the Rancher's keen noses (v0.7, 5.1)", () => {
  test("a kitten brings one more of what it found, with no roll of its own", () => {
    const counts = [false, true].map((keen) => {
      const world = lawn();
      adopt(world, "pet.kitten");
      if (keen) {
        world.patch("ada", {
          callings: { active: "calling.rancher", ranks: { "calling.rancher": { rank: 6, xp: 0 } } },
        });
      }
      world.step({ type: "setClock", day: world.state.clock.day, tickOfDay: DAY - 1 });
      world.tick(1);
      const found = of(world, "petFound")[0];
      return { item: found?.item, count: found?.count ?? 0 };
    });
    expect(counts[1]?.item).toBe(counts[0]?.item);
    expect(counts[1]?.count).toBe((counts[0]?.count ?? 0) + 1);
  });
});

describe("dungeons (5.9)", () => {
  test("a pet waits at the gangplank, the firefly comes along", () => {
    for (const [pet, along] of [
      ["pet.pup", false],
      ["pet.firefly", true],
    ] as const) {
      const world = burrow();
      world.patch("ada", {
        pet: { species: pet, name: "", bag: [] },
        petAt: { ...world.player("ada").body },
      });
      world.tick(1);
      expect(world.player("ada").petAt !== null).toBe(along);
    }
  });
});
