import { CHAR_GUIDE } from "@azalea/art";
import type { VillagerDef } from "@azalea/content";
import type { SyncedVillager } from "../net/GameConnection";
import { lookups } from "../net/WorldMirror";
import { TILE, worldToPixel } from "./strips";

/** A character frame is 16 wide and 24 tall, standing on the middle of its bottom edge. */
const WIDTH = 16;
const HEIGHT = 24;

export function villagerDef(id: string): VillagerDef | undefined {
  return lookups.villager(id);
}

/**
 * A villager's look as a hair style and an outfit of the shared character
 * (PR 13): their definition names them, the character guide numbers them.
 */
export function villagerLook(id: string): { hair: number; outfit: number } {
  const look = lookups.villager(id)?.look;
  const hair = look ? CHAR_GUIDE.hairStyles.indexOf(look.hair as never) : -1;
  const outfit = look ? CHAR_GUIDE.outfits.indexOf(look.outfit as never) : -1;
  return { hair: Math.max(0, hair), outfit: Math.max(0, outfit) };
}

/** The cell a villager stands in, as the host finds them for `talk` (sim `villagerCell`). */
export function villagerCell(villager: Pick<SyncedVillager, "x" | "y" | "h">): {
  x: number;
  y: number;
  z: number;
} {
  return { x: Math.floor(villager.x), y: Math.floor(villager.y), z: Math.floor(villager.h / 2) };
}

/**
 * The villager drawn at a point of the picture, in world pixels: the one whose
 * sprite covers it, the one in front when two overlap. A point on the ground
 * just at their feet counts too, so aiming at the cell they stand in finds them.
 */
export function villagerAt(
  villagers: readonly SyncedVillager[],
  px: number,
  py: number,
): SyncedVillager | null {
  let best: SyncedVillager | null = null;
  for (const villager of villagers) {
    const feet = worldToPixel(villager.x, villager.y, villager.h);
    const inside =
      px >= feet.px - WIDTH / 2 &&
      px < feet.px + WIDTH / 2 &&
      py >= feet.py - HEIGHT &&
      py < feet.py + TILE / 2;
    if (!inside) continue;
    if (!best || villager.y > best.y || (villager.y === best.y && villager.h > best.h)) {
      best = villager;
    }
  }
  return best;
}
