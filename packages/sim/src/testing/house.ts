import type { Box } from "./zones";

/** Test helpers: a lawn with small houses a villager would move into. */

type Entity = { def: string; at: readonly [number, number, number] };

/** A wide lawn at layer 8 (feet at h = 18) around the zone spawn at (0, 0). */
export const BIG_LAWN: Box = { block: "block.grass", from: [-6, -6, 8], to: [20, 16, 8] };

const PLANKS = "block.heartwood_planks";

export type HousePart = "door" | "roof" | "torch" | "stool" | "wall";

export interface HouseOptions {
  /** The corner of the house's walls. */
  at?: readonly [number, number];
  /** Floor tiles across, inside the walls. There are always 3 rows. */
  width?: number;
  /** One layer up: a plank floor on the lawn and a slab step outside the door. */
  raised?: boolean;
  /** Parts to leave out. A wall left out is a gap in the right wall; a door left out is a plank wall. */
  without?: readonly HousePart[];
}

export interface House {
  boxes: Box[];
  entities: Entity[];
  bed: readonly [number, number, number];
  door: readonly [number, number, number];
}

/**
 * A home of 12 floor tiles by default: plank walls 2 high, a door in the
 * bottom wall, a plank roof, a bed, a stool and a torch inside.
 */
export function house(options: HouseOptions = {}): House {
  const [ox, oy] = options.at ?? [6, 0];
  const width = options.width ?? 4;
  const without = new Set(options.without ?? []);
  const floor = options.raised ? 9 : 8;
  const z = floor + 1;
  const right = ox + width + 1;
  const bottom = oy + 4;
  const doorX = ox + 2;
  const wall = (from: [number, number], to: [number, number]): Box => ({
    block: PLANKS,
    from: [from[0], from[1], z],
    to: [to[0], to[1], z + 1],
  });

  const boxes: Box[] = [];
  if (options.raised) {
    boxes.push({ block: PLANKS, from: [ox, oy, floor], to: [right, bottom, floor] });
    boxes.push({ block: "block.plank_slab", from: [doorX, bottom + 1, floor] });
  }
  boxes.push(wall([ox, oy], [right, oy]));
  boxes.push(wall([ox, oy + 1], [ox, bottom - 1]));
  if (!without.has("wall")) boxes.push(wall([right, oy + 1], [right, bottom - 1]));
  boxes.push(wall([ox, bottom], [doorX - 1, bottom]));
  boxes.push(wall([doorX + 1, bottom], [right, bottom]));
  if (without.has("door")) boxes.push(wall([doorX, bottom], [doorX, bottom]));
  if (!without.has("roof")) {
    boxes.push({ block: PLANKS, from: [ox, oy, z + 2], to: [right, bottom, z + 2] });
  }

  const bed = [ox + 1, oy + 1, z] as const;
  const door = [doorX, bottom, z] as const;
  const entities: Entity[] = [{ def: "te.bed", at: bed }];
  if (!without.has("door")) entities.push({ def: "te.door", at: door });
  if (!without.has("stool")) entities.push({ def: "te.stool", at: [ox + 2, oy + 1, z] });
  if (!without.has("torch")) entities.push({ def: "te.torch", at: [ox + width, oy + 2, z] });
  return { boxes, entities, bed, door };
}
