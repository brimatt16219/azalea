import { balance } from "@azalea/content";
import { VILLAGER_MOOD, type Villager } from "@azalea/sim";
import { BIG_LAWN, house, LAWN, World } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, WORLD } from "./testing/rig";

/**
 * Signs, the profanity filter and the wardrobe over real messages
 * (docs/25-milestone-v0.4-spec.md, calls 26 and 27, acceptance 183 and 184).
 * The rules are tested in packages/sim.
 */
const SIGN = { x: 2, y: 1, z: 9 } as const;
const MIRROR = { x: 3, y: 1, z: 9 } as const;
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };

async function home() {
  const world = World.of(
    [LAWN],
    [
      { def: "te.sign", at: [SIGN.x, SIGN.y, SIGN.z] },
      { def: "te.mirror", at: [MIRROR.x, MIRROR.y, MIRROR.z] },
    ],
  );
  return Rig.ofGame(
    { ...world.state, flags: { "bloom.1": true } },
    { owner: { at: [2.5, 2.5] }, friend: { at: [3.5, 2.5] } },
  );
}

describe("signs and the filter over messages (call 26, acceptance 183)", () => {
  test("a member writes a sign everyone sees, filtered while the filter is on", async () => {
    const rig = await home();
    const owner = await rig.join("owner", { owner: true });
    const friend = await rig.join("friend");
    owner.send("requestChunks", HOME_CHUNK);
    expect(owner.got("welcome")[0]).toMatchObject({ filter: true, owner: true });
    expect(friend.got("welcome")[0]).toMatchObject({ filter: true, owner: false });
    expect(friend.send("signWrite", { ...SIGN, lines: ["oh shit", "hi"] })).toBeUndefined();
    rig.run();
    const seen = () => owner.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen().at(-1)).toMatchObject({ ...SIGN, state: { sign: { lines: ["oh ****", "hi"] } } });
  });

  test("only the owner turns the filter and blanks a sign", async () => {
    const rig = await home();
    const owner = await rig.join("owner", { owner: true });
    const friend = await rig.join("friend");
    owner.send("requestChunks", HOME_CHUNK);
    expect(friend.send("setFilter", { on: false })).toBe("not_owner");
    expect(friend.send("signClear", SIGN)).toBe("not_owner");
    expect(owner.send("setFilter", { on: false })).toBeUndefined();
    expect(friend.got("filter")).toEqual([{ on: false }]);
    friend.send("signWrite", { ...SIGN, lines: ["oh shit"] });
    rig.run();
    const seen = () => owner.got("tileEntityDelta").flatMap((delta) => delta.changes);
    expect(seen().at(-1)).toMatchObject({ state: { sign: { lines: ["oh shit", ""] } } });
    expect(owner.send("signClear", SIGN)).toBeUndefined();
    rig.run();
    expect(seen().at(-1)).toMatchObject({ state: { sign: { lines: ["", ""] } } });
    // The setting is the world's, and is saved with it.
    await rig.host.save();
    const saved = rig.storage.worlds.get(WORLD)?.state;
    expect(saved && "filter" in saved ? saved.filter : undefined).toBe(false);
  });

  test("chat is filtered while the filter is on", async () => {
    const rig = await home();
    const owner = await rig.join("owner", { owner: true });
    const friend = await rig.join("friend");
    friend.send("chat", { text: "well shit" });
    expect(owner.got("chat").at(-1)?.text).toBe("well ****");
    owner.send("setFilter", { on: false });
    friend.send("chat", { text: "well shit" });
    expect(owner.got("chat").at(-1)?.text).toBe("well shit");
  });
});

describe("the wardrobe over messages (call 27, acceptance 184)", () => {
  test("a look at a mirror is kept, synced and comes back after a restart", async () => {
    const rig = await home();
    const friend = await rig.join("friend");
    const look = { ...MIRROR, skin: 3, eyes: 2, hair: 1, outfit: 2, dye: "blue" };
    expect(friend.send("wardrobe", { ...look, x: 9 })).toBe("wrong_target");
    expect(friend.send("wardrobe", look)).toBeUndefined();
    expect(friend.got("appearance").at(-1)).toEqual({
      profileId: "friend",
      appearance: { hair: 1, outfit: 2, skin: 3, eyes: 2, dye: "blue" },
    });
    rig.run(2);
    expect(rig.transport.view.players.get(friend.sessionId)).toMatchObject({
      skin: 3,
      eyes: 2,
      hair: 1,
      outfit: 2,
      dye: "blue",
    });
    await rig.restart();
    const back = await rig.join("friend");
    expect(back.got("welcome")[0]?.character.appearance).toEqual({
      hair: 1,
      outfit: 2,
      skin: 3,
      eyes: 2,
      dye: "blue",
    });
  });
});

describe("Posy's dye over messages (D-135)", () => {
  test("a dyed outfit goes on the look everyone sees, and is kept", async () => {
    const built = house({ at: [6, 0] });
    const world = World.of([BIG_LAWN, ...built.boxes], built.entities, { hour: 9 });
    const posy: Villager = {
      arrivedOnDay: 1,
      home: { x: built.bed[0], y: built.bed[1], z: built.bed[2] },
      pos: { x: 3.5, y: 2.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const points = 3 * balance.villagers.pointsPerHeart;
    const friendship = {
      "villager.posy": { points, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
    };
    const rig = await Rig.ofGame(
      {
        ...world.state,
        blooms: 1,
        flags: { "bloom.1": true },
        villagers: { "villager.posy": posy },
      },
      { a: { at: [2.5, 2.5], more: { pels: 100, friendship } }, b: { at: [4.5, 2.5] } },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    const use = { service: "service.posy.dye", item: "item.dye_green" };
    expect(a.send("service", use)).toBeUndefined();
    expect(b.got("appearance").at(-1)).toMatchObject({
      profileId: "a",
      appearance: { dye: "green" },
    });
    await rig.restart();
    const back = await rig.join("a");
    expect(back.got("welcome")[0]?.character.appearance).toMatchObject({ dye: "green" });
  });
});
