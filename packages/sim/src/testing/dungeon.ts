import { balance, content, GROUND_Z, type DungeonDef } from "@azalea/content";
import { expect } from "vitest";
import { createGameState, openDungeon } from "../game/step";
import { roomAt, roomsOf } from "../game/dungeons";
import type { Creature, DungeonState, GameEvent, ZoneState } from "../game/state";
import { blockAt } from "../world/grid";
import type { LinkEnd, TileEntity } from "../world/tileEntities";
import { defs, HOME, LAWN, World } from "./game";

/** The Hollow Burrow, built for a test, and ways to move about in it (rows 7a and 7b). */

export const ZONE = "zone.meadow_shelf";
export const PLANK = "te.gangplank";
export const HOME_PLANK = [3, 1, 9] as const;
export const DOCK_PLANK = [42, 27, 9] as const;
export const FEET = 2 * GROUND_Z + 2;

function burrowDef(): DungeonDef {
  const found = content.dungeons.find((one) => one.id === "dungeon.hollow_burrow");
  if (!found) throw new Error("no Hollow Burrow");
  return found;
}
export const BURROW = burrowDef();
export const ROOMS = roomsOf(BURROW, defs);
export const BACK_HOME: LinkEnd = { zoneId: HOME, x: 4.5, y: 1.5, h: 18 };

export const built = (): ZoneState => {
  const zone = openDungeon(createGameState({}), BURROW, { content, balance }, BACK_HOME).zones[
    ZONE
  ];
  if (!zone) throw new Error("not built");
  return zone;
};

/** Home with a gangplank to the Hollow Burrow, and Ada at its dock. */
export function burrow(): World {
  const world = World.of([LAWN], [{ def: PLANK, at: HOME_PLANK }]);
  world.state = openDungeon(world.state, BURROW, { content, balance }, BACK_HOME);
  const home = world.zone;
  const key = HOME_PLANK.join(",");
  const plank = home.tileEntities.get(key);
  if (!plank) throw new Error("no plank");
  const tileEntities = new Map(home.tileEntities);
  const spawn = { zoneId: ZONE, x: 41.5, y: 27.5, h: FEET };
  tileEntities.set(key, { ...plank, state: { ...plank.state, link: { to: spawn } } });
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [HOME]: { ...home, tileEntities } },
  };
  world.join("ada", 2.5, 1.5);
  expect(world.act("ada", travel(HOME_PLANK))).toBeUndefined();
  return world;
}

export const travel = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "travel", seq: 1, x, y, z } as const;
};
export const use = (at: readonly [number, number, number]) => {
  const [x, y, z] = at;
  return { type: "interact", verb: "activate", seq: 1, x, y, z } as const;
};

export function zoneOf(world: World): ZoneState {
  const zone = world.state.zones[ZONE];
  if (!zone) throw new Error("no dungeon zone");
  return zone;
}

export function dungeonOf(world: World): DungeonState {
  const dungeon = zoneOf(world).dungeon;
  if (!dungeon) throw new Error("no dungeon state");
  return dungeon;
}

export function piece(world: World, at: readonly [number, number, number]): TileEntity {
  const found = zoneOf(world).tileEntities.get(at.join(","));
  if (!found) throw new Error(`nothing at ${at.join(",")}`);
  return found;
}

/** A cell of plain ground: solid underfoot, nothing standing in it. */
export function open(zone: ZoneState, x: number, y: number): boolean {
  return (
    blockAt(zone.grid, x, y, GROUND_Z) !== 0 &&
    blockAt(zone.grid, x, y, GROUND_Z + 1) === 0 &&
    !zone.tileEntities.has(`${x},${y},${GROUND_Z + 1}`)
  );
}

/** Puts a player on plain ground next to a cell, in the same room. */
export function beside(world: World, profileId: string, x: number, y: number): void {
  const zone = zoneOf(world);
  const room = roomAt(ROOMS, x, y);
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const) {
    const cx = x + dx;
    const cy = y + dy;
    if (open(zone, cx, cy) && roomAt(ROOMS, cx, cy) === room) {
      put(world, profileId, cx + 0.5, cy + 0.5);
      return;
    }
  }
  throw new Error(`no ground beside ${x},${y}`);
}

export function put(world: World, profileId: string, x: number, y: number): void {
  world.patch(profileId, { body: { ...world.player(profileId).body, x, y, h: FEET } });
}

/** Steps a player into a room at one of its creature spawns, and lets a tick pass. */
export function enter(world: World, profileId: string, room: string): void {
  const placed = ROOMS.find((one) => one.def.id === room);
  const [spawn] = placed?.def.spawns ?? [];
  if (!placed || !spawn) throw new Error(`no spawn in ${room}`);
  beside(world, profileId, placed.x + spawn.at[0], placed.y + spawn.at[1]);
  world.tick(1);
}

export const creaturesIn = (world: World, room: string): Creature[] =>
  (zoneOf(world).combat?.creatures ?? []).filter((one) => one.room === room);

/** Soothes every creature of a room at once. */
export function soothe(world: World, room: string): void {
  const zone = zoneOf(world);
  if (!zone.combat) throw new Error("no fight");
  const creatures = zone.combat.creatures.map((one) =>
    one.room === room ? { ...one, health: 0 } : one,
  );
  world.state = {
    ...world.state,
    zones: { ...world.state.zones, [ZONE]: { ...zone, combat: { ...zone.combat, creatures } } },
  };
  world.tick(1);
}

/** Marks a room's puzzle solved (puzzles are row 7b). */
export function solve(world: World, room: string): void {
  const zone = zoneOf(world);
  const dungeon = dungeonOf(world);
  world.state = {
    ...world.state,
    zones: {
      ...world.state.zones,
      [ZONE]: { ...zone, dungeon: { ...dungeon, solved: [...dungeon.solved, room] } },
    },
  };
}

/** Back home by the dock's gangplank, and in again. */
export function leaveAndReturn(world: World, profileId: string): void {
  beside(world, profileId, DOCK_PLANK[0], DOCK_PLANK[1]);
  expect(world.act(profileId, travel(DOCK_PLANK))).toBeUndefined();
  expect(world.player(profileId).zoneId).toBe(HOME);
  expect(zoneOf(world).pausedAt).toBeDefined();
  world.tick(20);
  expect(world.act(profileId, travel(HOME_PLANK))).toBeUndefined();
}

export const of = <T extends GameEvent["type"]>(world: World, type: T) =>
  world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);
