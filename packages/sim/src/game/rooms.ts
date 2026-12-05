import { componentOf, type Draft, type ZoneDraft } from "./draft";
import type { Cell, RoomProblem } from "./state";

/**
 * Rooms (docs/23-milestone-v0.2-spec.md, 6.11): whether a bed stands in a
 * home a villager would move into, and if not, what it lacks.
 */

export interface Room {
  readonly valid: boolean;
  /** Floor tiles the fill reached. */
  readonly tiles: number;
  /** What is missing, in a fixed order. Empty for a valid home. */
  readonly missing: readonly RoomProblem[];
}

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** A cell that stops the fill: a solid block, a fence, glass or a door. */
function wallCell(zone: ZoneDraft, x: number, y: number, z: number): "wall" | "door" | null {
  const def = zone.blockDef(x, y, z);
  if (def && (def.solid || def.shape === "fence")) return "wall";
  const entity = zone.entity(x, y, z);
  if (entity && componentOf(zone.entityDef(entity), "door")) return "door";
  return null;
}

/** True when something in the cell is of one of these component kinds. */
function hasComponent(zone: ZoneDraft, cell: Cell, kinds: readonly string[]): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  return def?.components.some((component) => kinds.includes(component.kind)) === true;
}

/**
 * Flood fills over the floor from a bed, on the layer the bed stands on, and
 * stops at walls that are at least `wallHeight` layers high. A door stops it
 * on its own, since anything above a door would leave no room to walk
 * through it. A block lower
 * than that is furniture inside the room (a counter), so the fill goes on
 * over it. The fill fails as `open` when it leaves through a gap in the
 * floor or passes `maxTiles`.
 */
export function findRoom(draft: Draft, zone: ZoneDraft, bed: Cell): Room {
  const rules = draft.balance.rooms;
  const { z } = bed;
  const isWall = (x: number, y: number): "wall" | "door" | null => {
    if (wallCell(zone, x, y, z) === "door") return "door";
    for (let up = 0; up < rules.wallHeight; up++) {
      if (wallCell(zone, x, y, z + up) !== "wall") return null;
    }
    return "wall";
  };
  const floored = (x: number, y: number) =>
    zone.blockDef(x, y, z - 1)?.walkableTop === true ||
    zone.blockDef(x, y, z)?.walkableTop === true;

  const seen = new Set<string>([`${bed.x},${bed.y}`]);
  const queue: [number, number][] = [[bed.x, bed.y]];
  let open = !floored(bed.x, bed.y);
  let door = false;
  for (let at = 0; at < queue.length && !open; at++) {
    const [x, y] = queue[at] ?? [0, 0];
    for (const [dx, dy] of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      const wall = isWall(nx, ny);
      if (wall) {
        if (wall === "door") door = true;
        continue;
      }
      seen.add(key);
      if (!floored(nx, ny) || seen.size > rules.maxTiles) {
        open = true;
        break;
      }
      queue.push([nx, ny]);
    }
  }
  if (open) return { valid: false, tiles: seen.size, missing: ["open"] };

  const tiles = [...seen].map((key) => {
    const [x = 0, y = 0] = key.split(",").map(Number);
    return { x, y, z };
  });
  const roofed = (cell: Cell) => {
    for (let up = 1; up <= rules.roofWithin; up++) {
      if (zone.blockDef(cell.x, cell.y, cell.z + up)?.solid) return true;
    }
    return false;
  };
  const missing: RoomProblem[] = [];
  if (tiles.length < rules.minTiles) missing.push("too_small");
  if (!door) missing.push("no_door");
  if (!tiles.every(roofed)) missing.push("no_roof");
  if (!tiles.some((cell) => hasComponent(zone, cell, ["light"]))) missing.push("no_light");
  if (!tiles.some((cell) => hasComponent(zone, cell, ["seat", "comfort"]))) {
    missing.push("no_comfort");
  }
  return { valid: missing.length === 0, tiles: tiles.length, missing };
}
