import { layoutOf } from "@azalea/content";
import type { DungeonView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * The cells of a dungeon a player may build in (D-224): a room's `build` cells,
 * for a cable to a socket or a logic room's gates, in rooms whose puzzle is not
 * solved yet. Everywhere else the host refuses a placing, so these are marked.
 * Pure, so it is tested without a scene.
 */
export function buildCells(view: DungeonView | null): { x: number; y: number }[] {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!view || !def) return [];
  const out: { x: number; y: number }[] = [];
  for (const placed of layoutOf(def, lookups.room)) {
    if (view.solved.includes(placed.def.id)) continue;
    for (const [bx, by] of placed.def.build ?? []) out.push({ x: placed.x + bx, y: placed.y + by });
  }
  return out;
}
