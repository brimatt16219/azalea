import { balance } from "@azalea/content";
import { LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Client } from "./testing/rig";

/**
 * Cooking through real messages (docs/24-milestone-v0.3-spec.md, 6.7, 7 and
 * 8): acceptance tests 121 and 122. The rules themselves are tested in
 * packages/sim. A pot stands at (2, 1, 9) by a campfire, a counter and a
 * pantry beside it make a kitchen.
 */
const POT = { x: 2, y: 1, z: 9 };
const COUNTER = { x: 3, y: 1, z: 9 };
const one = (item: string, count = 1, stars?: 0 | 1 | 2 | 3) =>
  stars === undefined ? { item, count } : { item, count, inst: { stars } };
const KITCHEN = [
  { def: "te.pot", at: [2, 1, 9] as const },
  { def: "te.campfire", at: [2, 2, 9] as const },
  { def: "te.counter", at: [3, 1, 9] as const },
  { def: "te.pantry", at: [4, 1, 9] as const },
];

/** Opens a container and puts every stack of the bag into it, in order. */
function stock(client: Client, at: { x: number; y: number; z: number }, slots: number): void {
  expect(client.send("interact", { verb: "open", ...at })).toBeUndefined();
  for (let slot = 0; slot < slots; slot++) {
    expect(
      client.send("moveItem", {
        from: { c: "inv", slot },
        to: { c: "container", slot: -1 },
        count: 1,
      }),
    ).toBeUndefined();
  }
  client.send("containerClose");
}

describe("kitchenCook (acceptance test 121)", () => {
  test("it takes the lowest-star ingredients from the kitchen's containers", async () => {
    const rig = await Rig.of([LAWN], KITCHEN, {
      a: {
        at: [1.5, 1.5],
        items: [one("item.turnip", 1, 3), one("item.turnip", 1, 0), one("item.water_cup")],
        more: { cookbook: ["item.turnip_soup"] },
      },
    });
    const a = await rig.join("a");
    stock(a, COUNTER, 3);

    expect(a.send("kitchenCook", { ...POT, recipeId: "cook.turnip_soup" })).toBeUndefined();
    const left = rig.entity(3, 1, 9)?.state.container?.slots.filter(Boolean);
    // The 3 star turnip waits for a hand-made mix.
    expect(left).toEqual([one("item.turnip", 1, 3)]);
    rig.run(balance.cooking.potSec * 20);
    const dish = rig.entity(2, 1, 9)?.state.container?.slots.find(Boolean);
    expect(dish?.item).toBe("item.turnip_soup");
  });

  test("it refuses with what is missing, and nothing is taken", async () => {
    const rig = await Rig.of([LAWN], KITCHEN, {
      a: {
        at: [1.5, 1.5],
        items: [one("item.turnip")],
        more: { cookbook: ["item.turnip_soup"] },
      },
    });
    const a = await rig.join("a");
    stock(a, COUNTER, 1);

    // Opening the pot says what the kitchen can make, and what it lacks.
    expect(a.send("interact", { verb: "open", ...POT })).toBeUndefined();
    expect(a.got("kitchen")).toEqual([
      {
        ...POT,
        can: [{ recipeId: "cook.turnip_soup", missing: [{ item: "item.water_cup" }] }],
      },
    ]);
    expect(a.send("kitchenCook", { ...POT, recipeId: "cook.turnip_soup" })).toBe("missing");
    expect(a.got("reject").at(-1)).toMatchObject({
      reason: "missing",
      missing: [{ item: "item.water_cup" }],
    });
    expect(rig.entity(3, 1, 9)?.state.container?.slots.filter(Boolean)).toEqual([
      one("item.turnip"),
    ]);
  });
});

describe("discovery (acceptance test 122)", () => {
  test("the first cook of a named recipe adds it to the cookbook and sends the dish event", async () => {
    const rig = await Rig.of([LAWN], KITCHEN, {
      a: { at: [1.5, 1.5], items: [one("item.turnip", 2), one("item.water_cup", 2)] },
    });
    const a = await rig.join("a");
    expect(a.send("interact", { verb: "open", ...POT })).toBeUndefined();
    for (const slot of [0, 1]) {
      a.send("moveItem", { from: { c: "inv", slot }, to: { c: "container", slot }, count: 2 });
    }

    expect(a.send("cook", POT)).toBeUndefined();
    expect(a.events("dish")).toEqual([
      { kind: "dish", data: { dish: "item.turnip_soup", discovered: true } },
    ]);
    expect(a.got("skillDelta").at(-1)).toMatchObject({ skill: "skill.cooking", xp: 34 });
    // Friends see the pot at work.
    expect(rig.entity(2, 1, 9)?.state.cooking?.doneAtTick).not.toBeNull();

    // Eating it the first time puts it in the journal, and the player hears so.
    rig.run(balance.cooking.potSec * 20);
    a.send("moveItem", { from: { c: "container", slot: 2 }, to: { c: "inv", slot: -1 }, count: 1 });
    const slot = a.player.inventory.findIndex((stack) => stack?.item === "item.turnip_soup");
    expect(a.send("interact", { verb: "use", slot })).toBeUndefined();
    expect(a.events("journal")).toEqual([{ kind: "journal", data: { dish: "item.turnip_soup" } }]);
    expect(a.player.journal).toEqual(["item.turnip_soup"]);

    // The second time it is nothing new.
    expect(a.send("cook", POT)).toBeUndefined();
    expect(a.events("dish").at(-1)).toEqual({
      kind: "dish",
      data: { dish: "item.turnip_soup", discovered: false },
    });

    // The cookbook is saved with the character and comes back in the welcome.
    a.leave();
    rig.run(2000);
    await rig.host.settled();
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.character.cookbook).toEqual(["item.turnip_soup"]);
  });
});
