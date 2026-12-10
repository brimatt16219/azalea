import { layoutOf } from "@azalea/content";
import type { DungeonView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * Trapped villagers (D-152) as the client draws them: dozing where their room
 * says, in the dungeon we are in, until the world's `freed.<villager>` flag is
 * set. Pure, so it is tested without a scene.
 */

export interface CaptiveSpot {
  readonly villager: string;
  /** The middle of their cell, in world tiles. */
  readonly x: number;
  readonly y: number;
  /** Under a glass bell jar (Wick). */
  readonly jar: boolean;
  /** In a sealed seed pod (Hollis, v0.8). */
  readonly pod: boolean;
}

export function captiveSpots(view: DungeonView | null, flags: readonly string[]): CaptiveSpot[] {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!def) return [];
  const out: CaptiveSpot[] = [];
  for (const placed of layoutOf(def, lookups.room)) {
    const captive = placed.def.captive;
    if (!captive || flags.includes(`freed.${captive.villager}`)) continue;
    const [rx, ry] = captive.at ?? [Math.floor(placed.w / 2), Math.floor(placed.h / 2)];
    out.push({
      villager: captive.villager,
      x: placed.x + rx + 0.5,
      y: placed.y + ry + 0.5,
      jar: captive.jar === true,
      pod: captive.pod === true,
    });
  }
  return out;
}
