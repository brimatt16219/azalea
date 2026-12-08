import { HOME_ZONE } from "@azalea/content";
import type { SkyView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * Buried chests as the client marks them (D-186): an island's, once its map
 * was read and while nobody has dug it up (from the sky view), and the one
 * Fennick buried at home for us today. Pure, so it is tested without a scene.
 */
export function buriedSpots(
  sky: SkyView,
  zoneId: string | null,
  home: readonly [number, number] | null,
): [number, number][] {
  if (zoneId === HOME_ZONE) return home ? [[home[0], home[1]]] : [];
  const out: [number, number][] = [];
  for (const island of sky.islands) {
    const def = lookups.islands.find((one) => one.id === island.id);
    const template = def ? lookups.dungeon(def.dungeon)?.template : undefined;
    if (template === zoneId && island.treasure) out.push([island.treasure[0], island.treasure[1]]);
  }
  return out;
}

/** The cell Fennick's dig names, sent as "x,y". */
export function digCell(text: string | undefined): [number, number] | null {
  const [x, y] = (text ?? "").split(",").map(Number);
  return x === undefined || y === undefined || !Number.isInteger(x) || !Number.isInteger(y)
    ? null
    : [x, y];
}
