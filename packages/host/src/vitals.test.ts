import { balance } from "@azalea/content";
import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { MemoryStorage } from "./memory";
import type { CharacterState, WorldState } from "./save";
import { Rig, WORLD, type Client } from "./testing/rig";

/**
 * v0.3 stage A through real messages (docs/24-milestone-v0.3-spec.md, 7 and
 * 8): hearts on the wire, the furnace's XP, and a v0.2 save.
 * The rules themselves are tested in packages/sim.
 */
const LOG = { block: "block.heartwood_log", from: [2, 1, 9] } as const;
const AT = { x: 2, y: 1, z: 9 };
const one = (item: string, count = 1) => ({ item, count });
const welcome = (client: Client) => {
  const [first] = client.got("welcome");
  if (!first) throw new Error("no welcome");
  return first;
};

describe("hearts (7.2 and 7.3, D-087)", () => {
  test("the welcome carries them, food heals them, and friends see hearts", async () => {
    const full = 5 * balance.character.hpPerHeart;
    const rig = await Rig.of([LAWN, LOG], [], {
      a: {
        at: [1.5, 1.5],
        items: [...stacks("item.wood_axe"), one("item.turnip", 2)],
        more: { health: full / 2 },
      },
      b: { at: [1.5, 2.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(welcome(a).character).toMatchObject({
      health: full / 2,
      maxHearts: 5,
      pels: 0,
      journal: [],
      cookbook: [],
      backpack: false,
    });
    expect(rig.transport.view.players.get(a.sessionId)).toMatchObject({ hearts: 3, maxHearts: 5 });

    // A tool use costs nothing.
    expect(a.send("breakStart", AT)).toBeUndefined();
    rig.runUntil(() => !rig.block(2, 1, 9));
    expect(a.got("vitalsDelta")).toEqual([]);

    a.send("selectSlot", { slot: 1 });
    expect(a.send("interact", { verb: "use", slot: 1 })).toBeUndefined();
    expect(a.got("vitalsDelta")).toEqual([{ health: full / 2 + 8 }]);
    // Hearts are the player's own to hear about, and friends see them on the player.
    expect(b.got("vitalsDelta")).toEqual([]);
    expect(rig.transport.view.players.get(a.sessionId)).toMatchObject({ hearts: 3 });
    expect(a.has("item.turnip")).toBe(1);
  });

  test("a character saved with energy loses it, and its hearts stay as they were", async () => {
    const rig = await Rig.of([LAWN], [], {
      a: { at: [1.5, 1.5], more: { health: 6, energy: 40, maxEnergy: 100 } as never },
    });
    const a = await rig.join("a");
    // 3 of 5 hearts, at 2 a heart then.
    expect(welcome(a).character.health).toBe(3 * balance.character.hpPerHeart);
    expect(welcome(a).character).not.toHaveProperty("energy");
    a.leave();
    await rig.host.settled();
    expect(rig.storage.worlds.get(WORLD)?.characters.get("a")).not.toHaveProperty("maxEnergy");
  });
});

describe("the furnace through the wire (acceptance test 94)", () => {
  test("Smithing XP for an ingot goes to whoever takes it out (D-061)", async () => {
    const world = World.of([LAWN], [{ def: "te.furnace", at: [2, 1, 9] }]);
    const rig = await Rig.ofGame(
      { ...world.state, flags: { "bloom.1": true } },
      {
        a: { at: [1.5, 1.5], items: [one("item.copper_chunk"), one("item.charcoal")] },
        b: { at: [2.5, 2.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    const into = (slot: number) => ({
      ...AT,
      from: { c: "inv", slot },
      to: { c: "in", slot: -1 },
      count: 1,
    });
    expect(a.send("interact", { verb: "open", ...AT })).toBeUndefined();
    expect(a.send("machineMove", into(0))).toBeUndefined();
    expect(a.send("machineMove", into(1))).toBeUndefined();
    rig.run(balance.furnace.smeltSec * 20);
    expect(b.send("interact", { verb: "collect", ...AT })).toBeUndefined();
    expect(b.has("item.copper_ingot")).toBe(1);
    expect(b.got("skillDelta").at(-1)?.skill).toBe("skill.smithing");
    expect(a.got("skillDelta")).toEqual([]);
  });
});

describe("a save from v0.2 (acceptance test 105)", () => {
  test("a version 3 save loads as version 6, and its characters get full hearts", async () => {
    const first = await Rig.starter({ a: { at: [1.5, 4.5], items: stacks("item.wood_axe") } });
    await first.host.stop();
    const stored = first.storage.worlds.get(WORLD);
    if (!stored) throw new Error("nothing saved");
    // Turn the save back into what v0.2 wrote.
    const { sold: _sold, unpaid: _unpaid, ...v3 } = stored.state as WorldState;
    void [_sold, _unpaid];
    const storage = new MemoryStorage();
    storage.worlds.set(WORLD, { ...stored, state: { ...v3, saveVersion: 3 } as never });
    const character = stored.characters.get("a");
    if (!character) throw new Error("no character");
    // A v0.2 character has none of what v0.3 adds.
    const { health, maxHearts, pels, journal, cookbook, backpack, catches, casts, ...old } =
      character as CharacterState;
    void [health, maxHearts, pels, journal, cookbook, backpack, catches, casts];
    storage.worlds.get(WORLD)?.characters.set("a", old as never);

    const rig = await Rig.fresh(storage);
    const a = await rig.join("a");
    expect(welcome(a).character).toMatchObject({ health: 100, maxHearts: 5 });
    // A tool saved before modular tools reads as one (D-076).
    expect(a.has("item.wood_axe")).toBe(1);
    a.leave();
    await rig.host.settled();
    const saved = storage.worlds.get(WORLD);
    expect(saved?.state).toMatchObject({ saveVersion: 6, sold: {}, unpaid: {} });
    expect(saved?.characters.get("a")).toMatchObject({ health: 100, journal: [] });
  });
});
