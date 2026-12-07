import { balance } from "@azalea/content";
import { BIG_LAWN, World } from "@azalea/sim/testing";
import { PLAYER_ACTIONS } from "@azalea/protocol";
import { describe, expect, test } from "vitest";
import { Rig } from "./testing/rig";

/**
 * Seats and feasts over real messages (docs/25-milestone-v0.4-spec.md, 5.7
 * and 6.10): `sit` on a chair, the action everyone sees, a second sitter
 * refused, and the feast's news to whoever sat at it. The rules are tested in
 * packages/sim.
 */
const Z = 9;
const dish = (name: string) => ({
  item: `item.${name}`,
  count: 1,
  inst: {
    dish: { stars: 1 as const, heal: 20, buffs: [{ modifier: `modifier.dish.${name}`, sec: 600 }] },
  },
});

async function dining() {
  const world = World.of(
    [BIG_LAWN],
    [
      { def: "te.dining_table", at: [1, 3, Z] },
      { def: "te.dining_table", at: [2, 3, Z] },
      { def: "te.cafe_chair", at: [1, 4, Z] },
    ],
    { hour: 12 },
  );
  const game = world.state;
  const home = game.zones["home"];
  if (!home) throw new Error("no home zone");
  const tileEntities = new Map(home.tileEntities);
  const laid = [
    [1, [dish("omelette"), dish("pancakes")]],
    [2, [dish("custard"), null]],
  ] as const;
  for (const [x, slots] of laid) {
    const key = `${x},3,${Z}`;
    const piece = tileEntities.get(key);
    if (!piece) throw new Error("no table piece");
    tileEntities.set(key, {
      ...piece,
      state: { ...piece.state, container: { slots: [...slots] } },
    });
  }
  return Rig.ofGame(
    { ...game, zones: { ...game.zones, home: { ...home, tileEntities } } },
    { a: { at: [1.5, 5.5] }, b: { at: [2.5, 5.5] } },
  );
}

describe("seats and feasts over messages", () => {
  test("sitting at a feast: the buff, the news, the action, and one sitter a seat", async () => {
    const rig = await dining();
    const a = await rig.join("a");
    const b = await rig.join("b");
    expect(a.send("interact", { verb: "sit", x: 1, y: 4, z: Z })).toBeUndefined();
    expect(a.events("feast")).toEqual([
      {
        kind: "feast",
        data: { dishes: ["item.omelette", "item.pancakes", "item.custard"] },
      },
    ]);
    expect(b.events("feast")).toEqual([]);
    expect(b.send("interact", { verb: "sit", x: 1, y: 4, z: Z })).toBe("seat_taken");
    rig.run(2);
    const action = rig.transport.view.players.get(a.sessionId)?.action;
    expect(action === undefined ? undefined : PLAYER_ACTIONS[action]).toBe("sit");
    const held = rig.host.state.players.get("a")?.modifiers.map((one) => one.id) ?? [];
    expect(held).toContain(balance.feast.modifier);
  });
});
