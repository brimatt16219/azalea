import {
  FLOOR_SCREENS,
  HOME_ZONE,
  SCREEN,
  floorOrigin,
  layoutOf,
  type StringKey,
} from "@azalea/content";
import type { DungeonView } from "@azalea/protocol";
import type { DungeonEvent } from "../net/WorldMirror";
import { lookups } from "../net/WorldMirror";
import { t } from "../i18n";

/**
 * What the HUD says about where we are and what happens in a dungeon
 * (docs/25-milestone-v0.4-spec.md, 6.9 and 7.2). Pure, so it is tested
 * without a scene.
 */

/** One line for the HUD: a string and what fills it. */
export interface Note {
  readonly key: StringKey;
  readonly vars: Record<string, string | number>;
}

/**
 * The name of the place a player stands in: home, or the floor of the
 * dungeon they are in (floors lie side by side, D-109). Null when the zone
 * is neither, or the dungeon is not known yet.
 */
export function placeAt(
  zoneId: string | null,
  dungeon: string | null,
  x: number,
): StringKey | null {
  if (zoneId === HOME_ZONE) return "ui.place.home";
  const def = dungeon ? lookups.dungeon(dungeon) : undefined;
  if (!def) return null;
  const floor = def.floors[Math.min(def.floors.length - 1, floorIndexAt(x))];
  return (floor?.name as StringKey | undefined) ?? null;
}

/** Which floor of a dungeon a spot is on: floors lie side by side, the surface first (D-109). */
export function floorIndexAt(x: number): number {
  return Math.max(0, Math.floor(x / (FLOOR_SCREENS * SCREEN.w)));
}

/** The name of a dungeon's island: its first floor, the surface (D-109). */
export function islandName(dungeon: string): StringKey | null {
  return (lookups.dungeon(dungeon)?.floors[0]?.name as StringKey | undefined) ?? null;
}

/**
 * A line for something that happened in the dungeon, or null when there is
 * nothing to say (the bag's own lines already show what came in). `me` is
 * our own profile id: a rest or a gift is told only to whoever it was for.
 */
export function dungeonNote(event: DungeonEvent, me: string | null): Note | null {
  switch (event.kind) {
    case "roomCleared":
      return { key: "ui.toast.roomCleared", vars: {} };
    case "unlocked":
      return { key: "ui.toast.unlocked", vars: {} };
    case "chestOpened":
      if (event.key === "small") return { key: "ui.toast.smallKey", vars: {} };
      if (event.key === "keeper") return { key: "ui.toast.keeperKey", vars: {} };
      return null;
    case "rested":
      return event.profileId === me ? { key: "ui.toast.rested", vars: {} } : null;
    case "mural":
      return { key: "ui.toast.mural", vars: { fragment: event.fragment } };
    case "shortcutOpened":
      return { key: "ui.toast.shortcut", vars: {} };
    case "puzzleSolved":
      return { key: "ui.toast.puzzleSolved", vars: {} };
    case "carried":
      return null;
    case "gave": {
      if (event.profileId !== me) return null;
      const name = lookups.creature(event.creature)?.name as StringKey | undefined;
      return name ? { key: "ui.toast.gave", vars: { name: t(name) } } : null;
    }
    case "trialWave": {
      const waves = lookups.room(event.room)?.waves?.length ?? 0;
      return { key: "ui.toast.trialWave", vars: { wave: event.wave + 1, waves } };
    }
    case "champion": {
      if (event.profileId !== me) return null;
      const name = lookups.creature(event.creature)?.name as StringKey | undefined;
      return name ? { key: "ui.toast.champion", vars: { name: t(name) } } : null;
    }
    case "freed": {
      const name = lookups.villager(event.villager)?.name as StringKey | undefined;
      return name ? { key: "ui.toast.freed", vars: { name: t(name) } } : null;
    }
    case "treasure":
      if (event.profileId !== me) return null;
      return { key: event.what === "marked" ? "ui.toast.mapRead" : "ui.toast.dugUp", vars: {} };
  }
}

/** One room of the map: where it lies on its floor, in tiles, and what is known of it. */
export interface MapRoom {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly cleared: boolean;
  readonly solved: boolean;
  readonly here: boolean;
  /** Anyone has walked into it (or it is cleared, solved or here). */
  readonly explored: boolean;
}

/**
 * Whether the group can see the dungeon's map (issue #180): anyone found it,
 * or it is in our own bag.
 */
export function hasDungeonMap(
  view: DungeonView | null,
  inventory: readonly ({ item: string } | null)[],
  sight = false,
): boolean {
  if (!view) return false;
  // The owl familiar shows the map from the start (v0.9, 5.5).
  if (view.mapFound || sight) return true;
  const maps = dungeonMapItems(view.dungeon);
  return inventory.some((stack) => stack !== null && maps.includes(stack.item));
}

/**
 * The rooms of the floor we stand on, for the map (D-106, issue #180). There
 * is no map until the dungeon's map is found; then every room shows, and the
 * ones nobody has walked into are marked unexplored.
 */
export function floorMap(
  view: DungeonView | null,
  at: { x: number; y: number } | null,
  hasMap: boolean,
): { floor: number; w: number; h: number; rooms: MapRoom[] } | null {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!view || !def || !at || !hasMap) return null;
  const floor = Math.min(def.floors.length - 1, floorIndexAt(at.x));
  const [ox, oy] = floorOrigin(floor);
  const rooms: MapRoom[] = [];
  let w = 0;
  let h = 0;
  for (const placed of layoutOf(def, lookups.room)) {
    if (placed.floorIndex !== floor) continue;
    const x = placed.x - ox;
    const y = placed.y - oy;
    w = Math.max(w, x + placed.w);
    h = Math.max(h, y + placed.h);
    const here =
      at.x >= placed.x &&
      at.x < placed.x + placed.w &&
      at.y >= placed.y &&
      at.y < placed.y + placed.h;
    const cleared = view.cleared.includes(placed.def.id);
    const solved = view.solved.includes(placed.def.id);
    const explored = here || cleared || solved || view.visited.includes(placed.def.id);
    rooms.push({
      id: placed.def.id,
      x,
      y,
      w: placed.w,
      h: placed.h,
      cleared,
      solved,
      here,
      explored,
    });
  }
  return { floor, w, h, rooms };
}

/** The items that map a dungeon: those tagged `map` that its own chests hold. */
export function dungeonMapItems(dungeon: string): string[] {
  const def = lookups.dungeon(dungeon);
  if (!def) return [];
  const found = new Set<string>();
  for (const placed of layoutOf(def, lookups.room)) {
    for (const chest of placed.def.chests ?? []) {
      for (const { item } of chest.items ?? []) {
        if (lookups.item(item)?.tags?.includes("map")) found.add(item);
      }
    }
  }
  return [...found];
}
