import { balance } from "@azalea/content";
import { VILLAGER_MOOD, type GameState } from "@azalea/sim";
import { World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, WORLD, type Start } from "./testing/rig";

/**
 * Combat over real messages (docs/25-milestone-v0.4-spec.md, 6.8 and 7,
 * acceptance test 163). The rules are tested in packages/sim.
 */

/** A meadow of grass in a zone that fights: home, with a dungeon's template. */
function arena(): GameState {
  const world = World.of([{ block: "block.grass", from: [-6, -6, 8], to: [8, 6, 8] }]);
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home");
  return { ...world.state, zones: { home: { ...home, template: "zone.meadow_shelf" } } };
}

async function rigOf(players: Record<string, Start>): Promise<Rig> {
  const rig = await Rig.ofGame(arena(), players);
  await rig.allowDevTools();
  return rig;
}

describe("down and revive (test 163)", () => {
  test("two players in a dungeon: one is downed, the other walks over and revives them", async () => {
    const rig = await rigOf({
      a: { at: [1.5, 1.5], more: { health: 1 } },
      b: { at: [5.5, 1.5] },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    // A snapdragon, rooted, a step below a.
    expect(a.send("dev", { do: "creature", creature: "creature.snapdragon", x: 1.5, y: 2.5 })).toBe(
      undefined,
    );
    rig.run(2);
    expect([...rig.transport.seenBy(b.sessionId).creatures.values()]).toEqual([
      expect.objectContaining({ def: "creature.snapdragon", x: 1.5, y: 2.5 }),
    ]);

    rig.runUntil(() => a.got("down").length > 0);
    // Each bite was shown before it landed, to both.
    expect(a.got("telegraph").length).toBeGreaterThan(0);
    expect(b.got("telegraph")).toEqual(a.got("telegraph"));
    expect(b.got("down")).toEqual([{ profileId: "a", seconds: balance.combat.downSec }]);
    rig.run(2);
    expect(rig.transport.seenBy(b.sessionId).players.get(a.sessionId)?.down).toBe(true);
    // While down, a can do nothing but wait.
    expect(a.send("selectSlot", { slot: 3 })).toBe("downed");

    // b walks over, and stands by.
    b.walk(-1, 0, 8);
    const ticks = rig.runUntil(() => b.got("revived").length > 0);
    expect(ticks).toBeLessThan(balance.combat.downSec * 20);
    expect(b.got("revived")).toEqual([{ profileId: "a", by: "b" }]);
    expect(a.player).toMatchObject({
      health: balance.character.hpPerHeart,
      combat: { down: null },
    });
    rig.run(2);
    expect(rig.transport.seenBy(b.sessionId).players.get(a.sessionId)?.down).toBe(false);
  });
});

describe("weapons over messages", () => {
  test("equipping a weapon is told to its player, and it fires at a creature in reach", async () => {
    const rig = await rigOf({ a: { at: [1.5, 1.5], items: stacks("item.twig_blade") } });
    const a = await rig.join("a");
    expect(
      a.send("equip", { from: { c: "inv", slot: 0 }, to: { c: "weapon", slot: 0 } }),
    ).toBeUndefined();
    expect(a.got("inventoryDelta")).toContainEqual({
      container: "weapon",
      slots: [{ slot: 0, stack: { item: "item.twig_blade", count: 1 } }],
    });
    a.send("dev", { do: "creature", creature: "creature.puffbun", x: 1.5, y: 2.5 });
    rig.runUntil(() => a.got("hit").some((hit) => hit.target.kind === "creature"));
    expect(a.got("fired")[0]).toMatchObject({ profileId: "a", weapon: "weapon.twig_blade" });
    // The hit names the weapon and attack that landed it, for its look (D-337).
    expect(a.got("hit").find((hit) => hit.target.kind === "creature")).toMatchObject({
      weapon: "weapon.twig_blade",
      attack: 0,
    });
  });

  test("a dodge is a flag on the input, and rolls the player", async () => {
    const rig = await rigOf({ a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    a.send("input", { seq: 1, dx: 1, dy: 0, leap: false, dodge: true, dtMs: 50 });
    expect(a.player.body.dodge).toMatchObject({ dx: 1, dy: 0 });
  });

  test("a creature can only be put in with dev tools on", async () => {
    const rig = await Rig.ofGame(arena(), { a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    expect(a.send("dev", { do: "creature", creature: "creature.puffbun" })).toBe("not_allowed");
  });
});

describe("companions and Assist over messages (call 40, 6.8)", () => {
  const BRAM = "villager.bram";

  /** Home with a gangplank by Ada and Bram on the lawn; Ada at 4 hearts with him. */
  async function withBram(): Promise<Rig> {
    const world = World.of(
      [{ block: "block.grass", from: [-4, -4, 8], to: [8, 6, 8] }],
      [{ def: "te.gangplank", at: [2, 1, 9] }],
    );
    const bram = {
      arrivedOnDay: 1,
      home: null,
      pos: { x: 5.5, y: 4.5, h: 18 },
      goal: "home" as const,
      facing: "down" as const,
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const points = 4 * balance.villagers.pointsPerHeart;
    const friendship = {
      [BRAM]: { points, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] },
    };
    return Rig.ofGame(
      { ...world.state, blooms: 1, villagers: { [BRAM]: bram } },
      {
        a: { at: [1.5, 1.5], more: { friendship } },
        b: { at: [0.5, 0.5] },
      },
    );
  }

  test("asked along by the gangplank, told to its player only; sent home with null", async () => {
    const rig = await withBram();
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(b.send("companionInvite", { villager: BRAM })).toBe("few_hearts");
    expect(a.send("companionInvite", { villager: BRAM })).toBeUndefined();
    expect(a.got("companion")).toEqual([{ villager: BRAM, worn: false }]);
    expect(b.got("companion")).toEqual([]);
    expect(a.send("companionInvite", { villager: null })).toBeUndefined();
    expect(a.got("companion").at(-1)).toEqual({ villager: null, worn: false });
  });

  test("Assist is told to everyone, is in the welcome, and is kept in the save", async () => {
    const rig = await withBram();
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.got("welcome")[0]?.assist).toBe(false);
    expect(b.send("setAssist", { on: true })).toBeUndefined();
    expect(a.got("assist")).toEqual([{ on: true }]);
    expect(b.got("assist")).toEqual([{ on: true }]);
    await rig.host.save();
    const saved = rig.storage.worlds.get(WORLD)?.state;
    expect(saved && "assist" in saved ? saved.assist : undefined).toBe(true);
  });
});
