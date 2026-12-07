import { balance } from "@azalea/content";
import { BIG_LAWN, house, World } from "@azalea/sim/testing";
import { VILLAGER_MOOD, type Villager } from "@azalea/sim";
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

describe("the cafe over messages", () => {
  test("ringing the bell opens it, a guest's order reaches everyone, and serving pays", async () => {
    const home = house({ width: 6, without: ["stool", "torch"] });
    const cell = (x: number, y: number) => [x, y, Z] as const;
    const world = World.of(
      [BIG_LAWN, ...home.boxes],
      [
        ...home.entities,
        { def: "te.pot", at: cell(9, 1) },
        { def: "te.fridge", at: cell(10, 1) },
        { def: "te.cafe_counter", at: cell(11, 1) },
        { def: "te.cafe_bell", at: cell(12, 1) },
        { def: "te.cafe_table", at: cell(7, 3) },
        { def: "te.cafe_chair", at: cell(8, 3) },
        { def: "te.cafe_table", at: cell(10, 3) },
        { def: "te.cafe_chair", at: cell(11, 3) },
      ],
      { hour: 12 },
    );
    const game = world.state;
    const zone = game.zones["home"];
    if (!zone) throw new Error("no home zone");
    const tileEntities = new Map(zone.tileEntities);
    const fridge = tileEntities.get(`10,1,${Z}`);
    if (!fridge) throw new Error("no fridge");
    const slots = fridge.state.container?.slots.map((_, i) => (i === 0 ? dish("omelette") : null));
    tileEntities.set(`10,1,${Z}`, {
      ...fridge,
      state: { ...fridge.state, container: { slots: slots ?? [] } },
    });
    const fern: Villager = {
      arrivedOnDay: 1,
      home: { x: home.bed[0], y: home.bed[1], z: home.bed[2] },
      pos: { x: 9.5, y: 2.5, h: 18 },
      goal: "home",
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
    };
    const rig = await Rig.ofGame(
      {
        ...game,
        blooms: 2,
        flags: { "bloom.1": true, "bloom.2": true },
        villagers: { "villager.fern": fern },
        zones: { ...game.zones, home: { ...zone, tileEntities } },
      },
      {
        a: { at: [9.5, 2.5], items: [dish("omelette")], more: { licenses: ["license.cafe"] } },
        b: { at: [10.5, 2.5] },
      },
    );
    const a = await rig.join("a");
    const b = await rig.join("b");
    b.send("requestChunks", { zoneId: "home", coords: [{ cx: 0, cy: 0 }] });
    expect(b.send("interact", { verb: "ring", x: 12, y: 1, z: Z })).toBe("locked");
    expect(a.send("interact", { verb: "ring", x: 12, y: 1, z: Z })).toBeUndefined();
    expect(a.events("cafeOpened")).toEqual([
      { kind: "cafeOpened", data: { rating: 1, menu: ["item.omelette"] } },
    ]);
    rig.run(balance.cafe.arriveSec * 20 + 1);
    const seen = b.got("tileEntityDelta").flatMap((delta) => delta.changes);
    const bell = seen.filter((one) => "def" in one && one.def === "te.cafe_bell").at(-1);
    const guests = bell && "state" in bell ? (bell.state.cafe?.guests ?? []) : [];
    expect(guests).toHaveLength(1);
    const guest = guests[0];
    if (!guest) throw new Error("no guest");
    expect(guest).toMatchObject({ villager: "villager.fern", dish: "item.omelette" });
    expect(
      a.send("interact", { verb: "serve", x: guest.x, y: guest.y, z: guest.z }),
    ).toBeUndefined();
    expect(a.events("served")).toHaveLength(1);
  });
});
