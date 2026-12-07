import { balance } from "@azalea/content";
import type { GameState, LinkEnd, ZoneState } from "@azalea/sim";
import { LAWN, World, stacks } from "@azalea/sim/testing";
import { describe, expect, test } from "vitest";
import { Rig, type Start } from "./testing/rig";

/**
 * Second zones over real messages (docs/25-milestone-v0.4-spec.md, 3.2 and
 * D-110): acceptance test 162. The rules are tested in packages/sim.
 */
const ISLAND = "zone.t_island";
const PLANK = "te.gangplank";
const PLANKS = "item.heartwood_planks";
const HOME_PLANK = { x: 3, y: 1, z: 9 };
const ISLAND_PLANK = { x: 1, y: 1, z: 9 };
const HOME_CHUNK = { zoneId: "home", coords: [{ cx: 0, cy: 0 }] };
const ISLAND_CHUNK = { zoneId: ISLAND, coords: [{ cx: 0, cy: 0 }] };

function withLink(
  zone: ZoneState,
  at: { x: number; y: number; z: number },
  to: LinkEnd,
): ZoneState {
  const key = `${at.x},${at.y},${at.z}`;
  const entity = zone.tileEntities.get(key);
  if (!entity) throw new Error(`no link at ${key}`);
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, link: { to } } });
  return { ...zone, tileEntities };
}

/** Home's lawn with a gangplank to a small island, which has a pebble lying on it. */
function islandGame(): GameState {
  // Home's lawn runs far west, so a player can stand out of reach of the gangplank.
  const world = World.of(
    [{ block: "block.grass", from: [-16, 0, 8], to: [6, 4, 8] }],
    [{ def: PLANK, at: [3, 1, 9] }],
  );
  const [pebble] = stacks("item.pebble");
  if (!pebble) throw new Error("no pebble");
  const home = world.state.zones["home"];
  if (!home) throw new Error("no home");
  const land = World.of([LAWN], [{ def: PLANK, at: [1, 1, 9] }]).state.zones["home"];
  if (!land) throw new Error("no island");
  const island: ZoneState = {
    ...land,
    events: [],
    drops: [{ id: 1, stack: pebble, x: 6.5, y: 3.5, h: 18, despawnAtTick: 100_000 }],
    nextDropId: 2,
    breaking: new Map(),
    pausedAt: 0,
  };
  return {
    ...world.state,
    zones: {
      home: withLink(home, HOME_PLANK, { zoneId: ISLAND, x: 2.5, y: 1.5, h: 18 }),
      [ISLAND]: withLink(island, ISLAND_PLANK, { zoneId: "home", x: 4.5, y: 1.5, h: 18 }),
    },
  };
}

async function rigOf(players: Record<string, Start>): Promise<Rig> {
  return Rig.ofGame(islandGame(), players);
}

const travel = (at: { x: number; y: number; z: number }) => ({ verb: "travel", ...at });

describe("the gangplank (test 162)", () => {
  test("a player who uses it is in the other zone, with its chunks and only its entities", async () => {
    const rig = await rigOf({
      a: { at: [1.5, 1.5] },
      b: { at: [1.5, 2.5], items: stacks(PLANKS, 4) },
    });
    const a = await rig.join("a");
    const b = await rig.join("b");
    a.send("requestChunks", HOME_CHUNK);
    b.send("requestChunks", HOME_CHUNK);
    // Both at home: each sees the other.
    expect([...rig.transport.seenBy(a.sessionId).players.keys()].sort()).toEqual(
      [a.sessionId, b.sessionId].sort(),
    );

    expect(a.send("interact", travel(HOME_PLANK))).toBeUndefined();
    expect(a.player.zoneId).toBe(ISLAND);
    expect(a.got("zone")).toEqual([{ zoneId: ISLAND, bounds: islandGame().zones[ISLAND]?.bounds }]);

    // The island's chunks, and not home's any more.
    expect(a.send("requestChunks", ISLAND_CHUNK)).toBeUndefined();
    expect(a.got("chunk").at(-1)).toMatchObject({ zoneId: ISLAND, cx: 0, cy: 0 });
    expect(a.send("requestChunks", HOME_CHUNK)).toBe("not_allowed");

    // Only the island's players and drops.
    const seenByA = rig.transport.seenBy(a.sessionId);
    expect([...seenByA.players.keys()]).toEqual([a.sessionId]);
    expect([...seenByA.drops.values()]).toMatchObject([{ item: "item.pebble", zoneId: ISLAND }]);
    // Home's players no longer get theirs.
    const seenByB = rig.transport.seenBy(b.sessionId);
    expect([...seenByB.players.keys()]).toEqual([b.sessionId]);
    expect(seenByB.drops.size).toBe(0);
    // Everyone is still on the players list.
    expect([...rig.transport.players.keys()].sort()).toEqual([a.sessionId, b.sessionId].sort());

    // A block placed at home reaches b and not a.
    rig.transport.clear();
    expect(
      b.send("buildLine", {
        from: { x: 1, y: 3, z: 9 },
        to: { x: 1, y: 3, z: 9 },
        shape: "line",
        slot: 0,
      }),
    ).toBeUndefined();
    expect(b.got("blockDelta")).toHaveLength(1);
    expect(a.got("blockDelta")).toHaveLength(0);

    // And back home.
    expect(a.send("interact", travel(ISLAND_PLANK))).toBeUndefined();
    expect(a.player.zoneId).toBe("home");
    expect(a.got("zone").at(-1)).toMatchObject({ zoneId: "home" });
    expect(rig.transport.seenBy(a.sessionId).players.size).toBe(2);
  });

  test("a link out of reach, or one that leads nowhere, is refused", async () => {
    const rig = await rigOf({ a: { at: [-15.5, 1.5] } });
    const a = await rig.join("a");
    expect(a.send("interact", travel(HOME_PLANK))).toBe("too_far");
    expect(a.send("interact", travel({ x: -15, y: 1, z: 9 }))).toBe("not_allowed");
    expect(a.got("zone")).toHaveLength(0);
  });
});

describe("frozen zones over a save", () => {
  test("a character who leaves on the island comes back there, and the island waits for them", async () => {
    const rig = await rigOf({ a: { at: [1.5, 1.5] } });
    const a = await rig.join("a");
    a.send("interact", travel(HOME_PLANK));
    rig.run(20);
    const leftAt = rig.host.tick;
    a.leave();
    rig.runUntil(() => !rig.host.state.players.has("a"), balance.player.disconnectGraceSec * 25);
    const island = () => rig.host.state.zones[ISLAND];
    expect(island()?.pausedAt).toBeGreaterThanOrEqual(leftAt);
    await rig.restart();
    expect(rig.host.state.zones[ISLAND]?.pausedAt).toBeDefined();

    const back = await rig.join("a");
    expect(back.player.zoneId).toBe(ISLAND);
    expect(back.got("welcome")[0]?.zoneId).toBe(ISLAND);
    expect(island()?.pausedAt).toBeUndefined();
    expect(island()?.drops).toHaveLength(1);
  });
});
