import { balance } from "@azalea/content";
import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Start } from "./testing/rig";

/**
 * Craft minigames and storage through real messages
 * (docs/24-milestone-v0.3-spec.md, 6.10, 6.11, 7 and 8): acceptance tests
 * 132 to 135. The rules themselves are tested in packages/sim.
 */
const AT = { x: 2, y: 1, z: 9 } as const;
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };

async function at(def: string, items: Start["items"] = []) {
  const world = World.of([LAWN], [{ def, at: [AT.x, AT.y, AT.z] }]);
  const rig = await Rig.ofGame(
    { ...world.state, flags: { "bloom.1": true } },
    {
      a: { at: [1.5, 1.5], items },
    },
  );
  const a = await rig.join("a");
  a.send("requestChunks", HOME_CHUNK);
  return { rig, a };
}

describe("craft minigames over messages (test 132)", () => {
  test("a craft starts a session, inputs are judged on arrival, and the end gives stars", async () => {
    const { a } = await at("te.anvil", stacks("item.copper_ingot", 3));
    expect(
      a.send("craft", { recipeId: "recipe.forge_copper_axe_head", count: 1, ...AT }),
    ).toBeUndefined();
    const play = a.got("minigame").at(-1);
    if (play?.state !== "play") throw new Error("no session");
    expect(play).toMatchObject({ kind: "hammer", done: 0, good: 0, pressTick: null });
    expect(play.pattern.rounds).toBe(balance.minigame.strikes);

    // An input for another session is refused, and the client's own tick changes nothing.
    expect(a.send("minigameInput", { session: play.session + 1, kind: "tap" })).toBe("no_session");
    expect(a.send("minigameInput", { session: play.session, kind: "tap", clientTick: 0 })).toBe(
      undefined,
    );
    expect(a.got("minigame").at(-1)).toMatchObject({ state: "play", done: 1 });

    expect(a.send("minigameSkip", { session: play.session })).toBeUndefined();
    expect(a.got("minigame").at(-1)).toEqual({
      state: "done",
      session: play.session,
      good: 0,
      quality: 1,
    });
    expect(a.seen.find((s) => s?.item === "item.copper_axe_head")?.inst).toEqual({ stars: 1 });
  });

  test("a session is not saved: leaving hands over what was made", async () => {
    const { rig, a } = await at("te.loom", stacks("item.fiber", 4));
    a.send("craft", { recipeId: "recipe.linen", count: 1, ...AT });
    expect(a.player.craftGame).not.toBeNull();
    a.leave();
    await rig.restart();
    const back = await rig.join("a");
    expect(back.player.craftGame).toBeNull();
    expect(back.has("item.linen")).toBe(1);
  });
});

describe("storage over messages (tests 133 to 135)", () => {
  test("a kit upgrades a chest everyone sees, and a wrong kit is refused", async () => {
    const { rig, a } = await at("te.wood_chest", [
      ...stacks("item.iron_chest_kit"),
      ...stacks("item.copper_chest_kit"),
    ]);
    expect(a.send("interact", { verb: "upgrade", ...AT })).toBe("kit_tier");
    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "upgrade", ...AT })).toBeUndefined();
    rig.run();
    const changes = a.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(changes.at(-1)).toMatchObject({ def: "te.copper_chest", ...AT });
  });

  test("a drawer shows its item and count to everyone", async () => {
    const { rig, a } = await at("te.drawer", stacks("item.dirt", 12));
    expect(a.send("interact", { verb: "store", ...AT })).toBeUndefined();
    rig.run();
    const seen = () => a.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen().at(-1)).toMatchObject({ state: { drawer: { item: "item.dirt", count: 12 } } });
    expect(a.send("interact", { verb: "take", ...AT })).toBeUndefined();
    rig.run();
    expect(seen().at(-1)).toMatchObject({ state: { drawer: { item: null, count: 0 } } });
    expect(a.has("item.dirt")).toBe(12);
  });

  test("a backpack adds 9 slots that come back with the character", async () => {
    const { rig, a } = await at("te.anvil", [
      ...stacks("item.backpack"),
      ...stacks("item.dirt", 3),
    ]);
    expect(a.send("interact", { verb: "use", slot: 0 })).toBeUndefined();
    rig.run();
    const size = balance.inventory.hotbarSlots + balance.inventory.bagSlots;
    expect(a.player.inventory).toHaveLength(size + balance.storage.backpackSlots);
    expect(a.seen).toHaveLength(size + balance.storage.backpackSlots);

    // A stack in a backpack slot is kept across a save.
    a.send("moveItem", { from: { c: "inv", slot: 1 }, to: { c: "inv", slot: 40 }, count: 3 });
    a.leave();
    await rig.restart();
    const back = await rig.join("a");
    const welcome = back.got("welcome")[0];
    expect(welcome?.character.backpack).toBe(true);
    expect(welcome?.character.inventory).toHaveLength(size + balance.storage.backpackSlots);
    expect(welcome?.character.inventory[40]).toEqual({ item: "item.dirt", count: 3 });
  });
});
