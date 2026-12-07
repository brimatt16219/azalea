import { FLOOR_SCREENS, HOME_ZONE, SCREEN, type StringKey } from "@azalea/content";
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
  const index = Math.floor(x / (FLOOR_SCREENS * SCREEN.w));
  const floor = def.floors[Math.max(0, Math.min(def.floors.length - 1, index))];
  return (floor?.name as StringKey | undefined) ?? null;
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
  }
}
