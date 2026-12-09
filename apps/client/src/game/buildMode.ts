import { balance } from "@azalea/content";
import { blockAt, cellKey, strokeCells, type GameLookups } from "@azalea/sim";
import type { BuildFacing, BuildTool } from "../input/hub";
import { skyCell, type AimWorld } from "./aim";
import { TILE } from "./strips";

interface Cell {
  x: number;
  y: number;
  z: number;
}

/**
 * The cell of layer `z` whose floor (the top of layer `z - 1`) is under a
 * point of the world, in world pixels: where a block goes when that floor is
 * tapped. A stroke stays on the layer it started on (v0.3 spec, 11.2),
 * whatever the pointer passes over.
 */
export function cellOnLayer(px: number, py: number, z: number): Cell {
  return { ...skyCell({ x: Math.floor(px / TILE), py }, z - 1), z };
}

/**
 * The cells a stroke from `from` to `to` covers, as the host will walk them,
 * cut to the most one stroke may place. A single tool covers its first cell.
 */
export function strokePreview(from: Cell, to: Cell, tool: BuildTool): Cell[] {
  if (tool === "single" || tool === "swap") return [from];
  const flat = { ...to, z: from.z };
  const cells = strokeCells(from, flat, tool === "blueprint" ? "rect" : tool) ?? [from];
  return cells.slice(0, balance.buildMode.maxPerStroke);
}

/**
 * What the pick button finds in a cell (11.2): the item that places the
 * block or the thing standing there, and the way a block faces. Null for
 * air, or for something no item places (grass grows, nobody crafts it).
 */
export function pickedItem(
  world: Pick<AimWorld, "grid" | "tileEntities">,
  lookups: GameLookups,
  cell: Cell,
): { item: string; facing: BuildFacing | null } | null {
  const entity = world.tileEntities.get(cellKey(cell.x, cell.y, cell.z));
  const places = (id: string) => lookups.items.find((item) => item.places === id)?.id;
  if (entity) {
    const item = places(entity.def);
    return item ? { item, facing: null } : null;
  }
  const number = blockAt(world.grid, cell.x, cell.y, cell.z);
  const def = lookups.blockTable.defOf(number);
  if (!def) return null;
  const item = places(def.id);
  if (!item) return null;
  return { item, facing: lookups.blockTable.facingOf(number) ?? null };
}

/** The hotbar slot holding an item, if any. */
export function hotbarSlotOf(
  inventory: readonly ({ item: string } | null)[],
  item: string,
): number {
  return inventory
    .slice(0, balance.inventory.hotbarSlots)
    .findIndex((stack) => stack?.item === item);
}
