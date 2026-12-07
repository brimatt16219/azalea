import { BIG_LAWN } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Pets over real messages (docs/25-milestone-v0.4-spec.md, 5.9, call 24,
 * acceptance 181): the basket chosen from, the pet everyone sees following,
 * and the pup's slots kept across sessions. The rules are tested in packages/sim.
 */
async function lawn() {
  return Rig.of([BIG_LAWN], [], {
    a: {
      at: [2.5, 2.5],
      items: [
        { item: "item.pet_basket", count: 1 },
        { item: "item.dirt", count: 7 },
      ],
    },
  });
}

describe("pets over messages (acceptance 181)", () => {
  test("a pup is chosen, follows where everyone sees, and keeps its bag across sessions", async () => {
    const rig = await lawn();
    const a = await rig.join("a");
    expect(a.got("welcome")[0]?.pet).toBeNull();
    expect(a.send("petAdopt", { slot: 0, pet: "pet.pup" })).toBeUndefined();
    expect(a.send("petName", { name: "Biscuit" })).toBeUndefined();
    expect(a.got("pet").at(-1)).toMatchObject({
      pet: { species: "pet.pup", name: "Biscuit" },
      open: false,
    });
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)).toMatchObject({ pet: "pet.pup" });

    expect(a.send("petOpen", {})).toBeUndefined();
    expect(a.got("pet").at(-1)?.open).toBe(true);
    expect(
      a.send("moveItem", {
        from: { c: "inv", slot: 1 },
        to: { c: "container", slot: -1 },
        count: 7,
      }),
    ).toBeUndefined();
    expect(a.got("pet").at(-1)?.pet?.bag[0]).toEqual({ item: "item.dirt", count: 7 });

    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.pet).toMatchObject({
      species: "pet.pup",
      name: "Biscuit",
    });
    expect(back.got("welcome")[0]?.pet?.bag[0]).toEqual({ item: "item.dirt", count: 7 });
  });

  test("a pet leaves the world with its player", async () => {
    const rig = await lawn();
    const a = await rig.join("a");
    await rig.join("b");
    a.send("petAdopt", { slot: 0, pet: "pet.kitten" });
    rig.run(2);
    expect(rig.transport.view.players.get(a.sessionId)?.pet).toBe("pet.kitten");
    a.leave();
    rig.run(2);
    const seen = [...rig.transport.view.players.values()].filter((one) => one.pet !== "");
    expect(seen).toEqual([]);
  });
});
