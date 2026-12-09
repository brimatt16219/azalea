import { HOME_ZONE, type Facing } from "@azalea/content";
import { ZONE_LAYERS, blockAt, cellKey, type BlockTable } from "../world/grid";
import { tileEntityAt } from "../world/tileEntities";
import type { TileEntity } from "../world/tileEntities";
import type { Draft } from "./draft";
import type { Cell, GameReject, Player, ZoneState } from "./state";

/**
 * Blueprints (docs/27-milestone-v0.6-spec.md, 5.6, 6.7, D-220): a box of
 * cells read from the world, each a block or a tile entity kind and its
 * facing, never items, contents or a sign's words. Placed on home it is a
 * ghost: the sim says which of its cells hold what they should, and never
 * changes a cell itself. Filling a ghost is ordinary placing.
 */

type Outcome = GameReject | undefined;

/** One cell of a blueprint, from the box's low corner. */
export interface BlueprintCell {
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  /** A block's id, or a tile entity's kind. */
  readonly block?: string;
  readonly te?: string;
  readonly facing?: Facing;
}

/** A saved box: its size across, down and up, and its cells that are not empty. */
export interface BlueprintData {
  readonly size: readonly [number, number, number];
  readonly cells: readonly BlueprintCell[];
}

/** A blueprint placed on home as a ghost (6.7). */
export interface Ghost {
  readonly id: number;
  readonly name: string;
  readonly code: string;
  readonly by: string;
  readonly zone: string;
  readonly at: Cell;
  readonly turn: 0 | 1 | 2 | 3;
  readonly data: BlueprintData;
  /** Set once every cell has held what it should. */
  readonly filled?: true;
}

/** A blueprint a character keeps in their list (6.7). */
export interface OwnBlueprint {
  readonly code: string;
  readonly name: string;
  /** Its box across, down and up, so a screen can show its footprint. Missing on older saves. */
  readonly size?: readonly [number, number, number];
}

/** What a blueprint reads a zone through. */
export interface BlueprintSource {
  blockId(x: number, y: number, z: number): string | undefined;
  entity(x: number, y: number, z: number): TileEntity | undefined;
}

const RIGHT: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };

/**
 * Reads the box between two corners on a layer and `height` layers up.
 * Empty cells are left out; a tile entity counts at its own cell only.
 */
export function readBlueprint(
  source: BlueprintSource,
  a: Cell,
  b: { readonly x: number; readonly y: number },
  height: number,
  rules: { readonly size: readonly [number, number, number]; readonly cells: number },
): BlueprintData | "blueprint_too_big" {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const w = Math.abs(a.x - b.x) + 1;
  const d = Math.abs(a.y - b.y) + 1;
  if (w > rules.size[0] || d > rules.size[1] || height < 1 || height > rules.size[2]) {
    return "blueprint_too_big";
  }
  const cells: BlueprintCell[] = [];
  for (let dz = 0; dz < height; dz++) {
    for (let dy = 0; dy < d; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = x0 + dx;
        const y = y0 + dy;
        const z = a.z + dz;
        const entity = source.entity(x, y, z);
        const block = source.blockId(x, y, z);
        if (entity && entity.x === x && entity.y === y && entity.z === z) {
          const facing = entity.state.facing;
          cells.push({ dx, dy, dz, te: entity.def, ...(facing ? { facing } : {}) });
        } else if (block) {
          cells.push({ dx, dy, dz, block });
        }
        if (cells.length > rules.cells) return "blueprint_too_big";
      }
    }
  }
  return { size: [w, d, height], cells };
}

/** The footprint of a blueprint turned: a quarter turn swaps across and down. */
export function turnedSize(data: BlueprintData, turn: number): readonly [number, number] {
  return turn % 2 === 0 ? [data.size[0], data.size[1]] : [data.size[1], data.size[0]];
}

/** A ghost's cells where they lie in the world, turned clockwise by its turn. */
export function ghostCells(
  ghost: Pick<Ghost, "at" | "turn" | "data">,
): (BlueprintCell & { readonly x: number; readonly y: number; readonly z: number })[] {
  const [w, d] = ghost.data.size;
  return ghost.data.cells.map((cell) => {
    let dx = cell.dx;
    let dy = cell.dy;
    let facing = cell.facing;
    let across = w;
    let down = d;
    for (let i = 0; i < ghost.turn; i++) {
      [dx, dy] = [down - 1 - dy, dx];
      [across, down] = [down, across];
      if (facing) facing = RIGHT[facing];
    }
    return {
      ...cell,
      ...(facing ? { facing } : {}),
      x: ghost.at.x + dx,
      y: ghost.at.y + dy,
      z: ghost.at.z + cell.dz,
    };
  });
}

/** True when a cell holds what a ghost asks for there: the block, or the piece of that kind. */
function holds(source: BlueprintSource, cell: ReturnType<typeof ghostCells>[number]): boolean {
  if (cell.te) {
    const entity = source.entity(cell.x, cell.y, cell.z);
    return entity?.def === cell.te && entity.x === cell.x && entity.y === cell.y;
  }
  return source.blockId(cell.x, cell.y, cell.z) === cell.block;
}

/** The cells of a ghost that do not hold what they should yet. */
export function ghostMissing(
  source: BlueprintSource,
  ghost: Pick<Ghost, "at" | "turn" | "data">,
): ReturnType<typeof ghostCells> {
  return ghostCells(ghost).filter((cell) => !holds(source, cell));
}

/** How a saved zone reads for a blueprint, for the host outside a step. */
export function stateSource(
  zone: Pick<ZoneState, "grid" | "tileEntities">,
  blockTable: BlockTable,
): BlueprintSource {
  return {
    blockId: (x, y, z) => blockTable.idOf(blockAt(zone.grid, x, y, z)),
    entity: (x, y, z) => tileEntityAt(zone.tileEntities, x, y, z),
  };
}

/** How a draft's zone reads for a blueprint. */
export function draftSource(draft: Draft, zoneId: string): BlueprintSource | undefined {
  const zone = draft.zone(zoneId);
  if (!zone) return undefined;
  return {
    blockId: (x, y, z) => zone.blockId(x, y, z),
    entity: (x, y, z) => {
      const entity = zone.tileEntities.get(cellKey(x, y, z));
      return entity ?? zone.entity(x, y, z);
    },
  };
}

/** Adds a blueprint to a character's list, after it is saved (6.7). */
export function keepBlueprint(draft: Draft, player: Player, own: OwnBlueprint): Outcome {
  const list = player.blueprints ?? [];
  if (list.some((one) => one.code === own.code)) return undefined;
  if (list.length >= draft.balance.blueprints.perCharacter) return "blueprint_limit";
  draft.setPlayer({
    ...player,
    blueprints: [
      ...list,
      { code: own.code, name: own.name, ...(own.size ? { size: own.size } : {}) },
    ],
  });
  draft.tally("blueprints_saved");
  draft.out.push({ type: "blueprints", profileId: player.profileId });
  return undefined;
}

/** Takes a blueprint off a character's list. Its code still loads. */
export function forgetBlueprint(draft: Draft, player: Player, code: string): Outcome {
  const list = player.blueprints ?? [];
  if (!list.some((one) => one.code === code)) return "wrong_target";
  draft.setPlayer({ ...player, blueprints: list.filter((one) => one.code !== code) });
  draft.out.push({ type: "blueprints", profileId: player.profileId });
  return undefined;
}

/**
 * Places a ghost on home (6.7): refused only when its box crosses home's
 * bounds, or the world holds as many ghosts as it may. Nothing in the world
 * changes.
 */
export function placeGhost(
  draft: Draft,
  player: Player,
  ghost: Omit<Ghost, "id" | "by" | "zone" | "filled">,
): Outcome {
  const zoneId = HOME_ZONE;
  const zone = draft.zone(zoneId);
  if (!zone || player.zoneId !== zoneId) return "wrong_target";
  const [w, d] = turnedSize(ghost.data, ghost.turn);
  // `at` is the middle of the box's bottom: a turned view sees it lie the same way round its cell.
  const at = {
    x: ghost.at.x - Math.floor(w / 2),
    y: ghost.at.y - Math.floor(d / 2),
    z: ghost.at.z,
  };
  const { bounds } = zone;
  const top = at.z + ghost.data.size[2] - 1;
  if (
    at.x < bounds.minX ||
    at.y < bounds.minY ||
    at.x + w - 1 > bounds.maxX ||
    at.y + d - 1 > bounds.maxY ||
    at.z < 0 ||
    top >= ZONE_LAYERS
  ) {
    return "blocked";
  }
  if (draft.ghosts.length >= draft.balance.blueprints.ghosts) return "blueprint_limit";
  const id = draft.ghosts.reduce((most, one) => Math.max(most, one.id), 0) + 1;
  // Set over a build that already matches, it is filled from the start, but counts as nothing filled.
  const source = draftSource(draft, zoneId);
  const full = source !== undefined && ghostMissing(source, { ...ghost, at }).length === 0;
  draft.ghosts = [
    ...draft.ghosts,
    {
      ...ghost,
      at,
      id,
      by: player.profileId,
      zone: zoneId,
      ...(full ? { filled: true as const } : {}),
    },
  ];
  draft.out.push({ type: "ghosts" });
  return undefined;
}

/** Takes a ghost away. Nothing built in its cells is touched. */
export function removeGhost(draft: Draft, id: number): Outcome {
  if (!draft.ghosts.some((one) => one.id === id)) return "wrong_target";
  draft.ghosts = draft.ghosts.filter((one) => one.id !== id);
  draft.out.push({ type: "ghosts" });
  return undefined;
}

/**
 * Marks ghosts filled the first time every cell holds what it should, and
 * counts it for the Almanac (`blueprints_filled`). Called after blocks change.
 */
export function settleGhosts(draft: Draft): void {
  if (draft.ghosts.length === 0) return;
  let changed = false;
  let touched = false;
  const next = draft.ghosts.map((ghost) => {
    if (ghost.filled) return ghost;
    // Only a ghost with a changed cell inside its box is looked at again.
    const zone = draft.zone(ghost.zone);
    const [w, d] = turnedSize(ghost.data, ghost.turn);
    const inBox = (c: Cell) =>
      c.x >= ghost.at.x &&
      c.y >= ghost.at.y &&
      c.x < ghost.at.x + w &&
      c.y < ghost.at.y + d &&
      c.z >= ghost.at.z &&
      c.z < ghost.at.z + ghost.data.size[2];
    if (!zone?.reshaped.some(inBox)) return ghost;
    touched = true;
    const source = draftSource(draft, ghost.zone);
    if (!source || ghostMissing(source, ghost).length > 0) return ghost;
    changed = true;
    draft.tally("blueprints_filled");
    return { ...ghost, filled: true as const };
  });
  if (changed) draft.ghosts = next;
  // What a ghost still needs changed: clients are told again.
  if (touched) draft.out.push({ type: "ghosts" });
}
