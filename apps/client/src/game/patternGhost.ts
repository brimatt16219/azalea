import type { PatternDef } from "@azalea/content";
import { turned } from "@azalea/sim";

/**
 * The cells a multiblock still needs, beside its controller (D-223): the turn
 * of the pattern that stands most nearly is picked, and each of its cells that
 * does not hold what it asks for is returned with what it asks for. A pattern
 * that stands needs nothing. Pure, so it is tested without a scene.
 */

export interface GhostCell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** What the cell asks for: a block, a tile entity or any block or piece with a tag. */
  readonly want: string;
}

type Want = PatternDef["cells"][number];

/** What a cell of the world holds, for the check: a block, a tile entity, their tags. */
export interface CellLook {
  block?: string | undefined;
  blockTags?: readonly string[] | undefined;
  entity?: string | undefined;
  entityTags?: readonly string[] | undefined;
}

function holds(look: CellLook, want: Want): boolean {
  if (want.empty) return look.block === undefined && look.entity === undefined;
  if (want.block !== undefined) return look.block === want.block;
  if (want.tileEntity !== undefined) return look.entity === want.tileEntity;
  if (want.tag === undefined) return false;
  return (
    look.blockTags?.includes(want.tag) === true || look.entityTags?.includes(want.tag) === true
  );
}

export function patternGhost(
  pattern: PatternDef,
  at: { x: number; y: number; z: number },
  lookAt: (x: number, y: number, z: number) => CellLook,
): GhostCell[] {
  let best: GhostCell[] | null = null;
  for (let rotation = 0; rotation < (pattern.rotates ? 4 : 1); rotation++) {
    const missing: GhostCell[] = [];
    for (const want of pattern.cells) {
      const [dx, dy] = turned(want.dx, want.dy, rotation);
      const x = at.x + dx;
      const y = at.y + dy;
      const z = at.z + want.dz;
      if (holds(lookAt(x, y, z), want)) continue;
      // An empty cell needs nothing put in it, only something taken away: not a ghost.
      if (want.empty) continue;
      missing.push({ x, y, z, want: want.block ?? want.tileEntity ?? want.tag ?? "" });
    }
    if (!best || missing.length < best.length) best = missing;
    if (best.length === 0) break;
  }
  return best ?? [];
}
