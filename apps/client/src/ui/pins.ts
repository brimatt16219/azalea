import { HOME_ZONE, content, type StringKey } from "@azalea/content";
import type { MapPin } from "@azalea/protocol";

/** Pins, the minimap and the atlas (docs/27-milestone-v0.6-spec.md, call 44, 5.10). */

/** The name a zone goes by on the atlas: home, an island, a dungeon island, or a place. */
export function zoneName(zoneId: string): StringKey {
  if (zoneId === HOME_ZONE) return "ui.atlas.home";
  const dungeon = content.dungeons.find((one) => one.template === zoneId);
  if (dungeon) {
    const island = content.islands.find((one) => one.dungeon === dungeon.id);
    return (island?.name ?? dungeon.name) as StringKey;
  }
  return "ui.atlas.place";
}

/** The pins of one zone, the world's first, then our own. */
export function pinsOf(
  pins: { readonly shared: readonly MapPin[]; readonly mine: readonly MapPin[] },
  zoneId: string,
): MapPin[] {
  return [...pins.shared, ...pins.mine].filter((one) => one.zone === zoneId);
}

/** Whether a pin is the world's (anyone may change it) or our own. */
export const isShared = (pin: MapPin): boolean => pin.id.startsWith("s");

/**
 * The minimap's cells: every cell within its radius of the middle, as
 * offsets, so the map is a round of whole pixels with no soft edge (D-048).
 */
export function minimapCells(radius: number): readonly (readonly [number, number])[] {
  const cells: [number, number][] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius + radius) cells.push([dx, dy]);
    }
  }
  return cells;
}
