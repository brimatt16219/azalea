import { balance, content, zoneTemplates } from "@azalea/content";
import { describe, expect, test } from "vitest";
import { HOME, LAWN, World, stacks } from "../testing/game";
import { makeZone } from "../testing/zones";
import type { LinkEnd } from "../world/tileEntities";
import type { Drop, ZoneState } from "./state";
import { openZone } from "./step";

/** Second zones and the gangplank (docs/25-milestone-v0.4-spec.md, 3.2, D-110). */

const ISLAND = "zone.t_island";
const PLANK = "te.gangplank";
/** The gangplank on home's lawn, and the one on the island. */
const HOME_PLANK = [3, 1, 9] as const;
const ISLAND_PLANK = [1, 1, 9] as const;

function drop(id: number, despawnAtTick: number): Drop {
  const [stack] = stacks("item.pebble");
  if (!stack) throw new Error("no stack");
  // Away from where travellers arrive, so nobody picks it up.
  return { id, stack, x: 6.5, y: 3.5, h: 18, despawnAtTick };
}

/** Sets where the link in a cell of a zone leads. */
function link(world: World, zoneId: string, at: readonly number[], to: LinkEnd | null): void {
  const zone = world.state.zones[zoneId];
  const key = at.join(",");
  const entity = zone?.tileEntities.get(key);
  if (!zone || !entity) throw new Error(`no link at ${key} in ${zoneId}`);
  const tileEntities = new Map(zone.tileEntities);
  tileEntities.set(key, { ...entity, state: { ...entity.state, link: { to } } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [zoneId]: { ...zone, tileEntities } },
  };
}

/** Home with a gangplank to a small island, frozen and nobody on it, with a pebble that would fade at tick 50. */
function withIsland(): World {
  const world = World.of([LAWN], [{ def: PLANK, at: HOME_PLANK }]);
  const island: ZoneState = {
    template: "zone.home_start",
    ...makeZone([LAWN], [{ def: PLANK, at: ISLAND_PLANK }]),
    events: [],
    drops: [drop(1, 50)],
    nextDropId: 2,
    breaking: new Map(),
    pausedAt: 0,
  };
  world.state = { ...world.state, zones: { ...world.state.zones, [ISLAND]: island } };
  link(world, HOME, HOME_PLANK, { zoneId: ISLAND, x: 2.5, y: 1.5, h: 18 });
  link(world, ISLAND, ISLAND_PLANK, { zoneId: HOME, x: 4.5, y: 1.5, h: 18 });
  return world;
}

const travel = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "travel", seq: 1, x, y, z } as const;
};

const island = (world: World): ZoneState => {
  const zone = world.state.zones[ISLAND];
  if (!zone) throw new Error("no island");
  return zone;
};

describe("travel", () => {
  test("a gangplank takes its player to the far end, in the other zone", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    expect(world.act("a", travel(HOME_PLANK))).toBeUndefined();
    const player = world.player("a");
    expect(player.zoneId).toBe(ISLAND);
    expect(player.body).toMatchObject({ x: 2.5, y: 1.5, h: 18 });
    expect(world.events).toContainEqual({
      type: "zoneChanged",
      profileId: "a",
      from: HOME,
      to: ISLAND,
    });
    // And back.
    expect(world.act("a", travel(ISLAND_PLANK))).toBeUndefined();
    expect(world.player("a")).toMatchObject({ zoneId: HOME, body: { x: 4.5, y: 1.5 } });
  });

  test("a link that leads nowhere, or out of reach, goes nowhere", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    link(world, HOME, HOME_PLANK, null);
    expect(world.act("a", travel(HOME_PLANK))).toBe("not_allowed");
    link(world, HOME, HOME_PLANK, { zoneId: "zone.nowhere", x: 0.5, y: 0.5, h: 18 });
    expect(world.act("a", travel(HOME_PLANK))).toBe("not_allowed");
    link(world, HOME, HOME_PLANK, { zoneId: ISLAND, x: 900.5, y: 0.5, h: 18 });
    expect(world.act("a", travel(HOME_PLANK))).toBe("not_allowed");
    // Grass with nothing on it is not a link.
    expect(world.act("a", travel([2, 1, 9]))).toBe("not_allowed");
    const far = withIsland().join("b", -18.5, 1.5);
    expect(far.act("b", travel(HOME_PLANK))).toBe("too_far");
    expect(far.player("b").zoneId).toBe(HOME);
  });

  test("a player in the middle of something finishes it first", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    world.patch("a", {
      activity: { kind: "craft", recipe: "recipe.planks", count: 1, endsAtTick: 40 },
    });
    expect(world.act("a", travel(HOME_PLANK))).toBe("busy");
    expect(world.player("a").zoneId).toBe(HOME);
  });
});

describe("frozen zones", () => {
  test("nothing runs in a zone nobody is in, and its timers wait out the gap", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    world.tick(100);
    // The pebble would have faded at tick 50.
    expect(island(world).drops).toHaveLength(1);
    world.act("a", travel(HOME_PLANK));
    expect(island(world).pausedAt).toBeUndefined();
    expect(island(world).drops[0]?.despawnAtTick).toBe(150);
    world.tick(49);
    expect(island(world).drops).toHaveLength(1);
  });

  test("the last one out freezes a zone, by a link or by leaving the world", () => {
    const world = withIsland().join("a", 1.5, 1.5).join("b", 1.5, 2.5);
    world.act("a", travel(HOME_PLANK));
    world.act("b", travel(HOME_PLANK));
    world.tick(5);
    world.act("a", travel(ISLAND_PLANK));
    // b is still there.
    expect(island(world).pausedAt).toBeUndefined();
    world.step({ type: "leave", profileId: "b" });
    expect(island(world).pausedAt).toBe(5);
  });

  test("home never freezes, so the day goes on while everyone is away", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    world.act("a", travel(HOME_PLANK));
    expect(world.state.zones[HOME]?.pausedAt).toBeUndefined();
    const minute = world.state.clock.tickOfDay;
    world.tick(10);
    expect(world.state.clock.tickOfDay).toBe(minute + 10);
  });

  test("banked time passes a frozen zone by", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    world.catchUp(1000);
    expect(island(world).drops[0]?.despawnAtTick).toBe(50);
    expect(island(world).pausedAt).toBe(0);
  });

  test("a character who comes back into a frozen zone wakes it", () => {
    const world = withIsland().join("a", 1.5, 1.5);
    world.act("a", travel(HOME_PLANK));
    world.tick(10);
    world.step({ type: "leave", profileId: "a" });
    expect(island(world).pausedAt).toBe(10);
    world.tick(20);
    const back = world.events.find((event) => event.type === "left");
    if (back?.type !== "left") throw new Error("no left event");
    expect(world.step({ type: "join", player: back.player })).toBeUndefined();
    expect(island(world).pausedAt).toBeUndefined();
    // Frozen at 10 with 40 left, back at 30.
    expect(island(world).drops[0]?.despawnAtTick).toBe(70);
  });
});

describe("openZone", () => {
  test("makes an island from its template once, frozen until someone walks in", () => {
    const world = withIsland();
    const template = zoneTemplates.find((zone) => zone.id === "zone.meadow_shelf");
    if (!template) throw new Error("no template");
    world.tick(3);
    const opened = openZone(world.state, template, { content, balance });
    expect(opened.zones["zone.meadow_shelf"]).toMatchObject({
      template: "zone.meadow_shelf",
      bounds: template.bounds,
      pausedAt: 3,
    });
    expect(openZone(opened, template, { content, balance })).toBe(opened);
  });
});
