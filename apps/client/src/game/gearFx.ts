import { balance } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import { cellKey, type GameLookups } from "@azalea/sim";

/**
 * Gear pieces on screen (v0.7, 5.6, D-264): which hungry chest took a drop
 * that vanished with nobody near, and when a warded door has just opened.
 * Drawing only: the host has already done both.
 */

type Cell = { x: number; y: number; z: number };

/**
 * The hungry chest nearest a drop that just went, as the host looks for it
 * (`gear.hungryTiles` on the drop's layer), or null when none stands there.
 */
export function hungryChestNear(
  entities: ReadonlyMap<string, PublicTileEntity>,
  lookups: GameLookups,
  at: { x: number; y: number; h: number },
): Cell | null {
  const reach = balance.gear.hungryTiles;
  const z = Math.floor(at.h / 2);
  const x0 = Math.floor(at.x);
  const y0 = Math.floor(at.y);
  let best: { cell: Cell; distance: number } | null = null;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const entity = entities.get(cellKey(x0 + dx, y0 + dy, z));
      if (!entity || !lookups.tileEntityDef(entity.def)?.tags.includes("hungry")) continue;
      const distance = Math.hypot(entity.x + 0.5 - at.x, entity.y + 0.5 - at.y);
      if (distance > reach || (best && distance >= best.distance)) continue;
      best = { cell: { x: entity.x, y: entity.y, z: entity.z }, distance };
    }
  }
  return best?.cell ?? null;
}

/** True when a warded door was shut (or unseen) and is open now. */
export function wardOpened(
  lookups: GameLookups,
  before: boolean | undefined,
  entity: PublicTileEntity | undefined,
): boolean {
  if (!entity?.state.door?.open || before !== false) return false;
  return lookups.tileEntityDef(entity.def)?.tags.includes("warded") === true;
}
