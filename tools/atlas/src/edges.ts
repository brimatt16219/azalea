import { rampOf, type PaletteFile } from "./palette";
import type { ResolvedSprite, SpriteSource } from "./sprite";

/**
 * Edge sets, made at build time (D-068). Every block top `block.<name>.top`
 * gets `block.<name>.edge.top`: the edge mask (`mask.edge.top`, drawn in
 * Dotquill in the blob template layout) laid over the block's own top, tiled.
 * Every block front gets `block.<name>.edge.front` the same way. The mask only
 * says what each pixel is for; the colors come from the block's own pixel
 * there, so every block's edge is in its own ramp and nothing is drawn twice.
 */

/** How a block's edge looks. Set per top sprite in `sprites.meta.json`, straight when not. */
export type EdgeStyle = "straight" | "rough" | "foam" | "none";

export const MASK_TOP = "mask.edge.top";
export const MASK_FRONT = "mask.edge.front";

/** What the mask's colors mean. Any other pixel, or none, keeps the block's own. */
const ROLES: Record<string, "cut" | "outline" | "lip" | "shade"> = {
  petal_3: "cut",
  ink_1: "outline",
  glow_2: "lip",
  ink_2: "shade",
};

/** Mask frames: 0 is a straight edge, 1 and 2 the rough looks of natural ground. */
const STRAIGHT = [0];
const ROUGH = [1, 2];

type Grid = (string | null)[][];

/** The edge colors of one pixel, stepped along its own ramp. */
function stepper(paletteFile: PaletteFile, foam: boolean) {
  const at = (color: string, step: (index: number, length: number) => number) => {
    const { ramp, index } = rampOf(color);
    const length = paletteFile.ramps[ramp]?.length ?? index;
    return `${ramp}_${Math.min(length, Math.max(1, step(index, length)))}`;
  };
  return {
    // The darkest tone, but never more than three steps below the pixel, so a
    // light material keeps a soft outline. Foam is the lightest tone instead.
    outline: (color: string) => at(color, (i, length) => (foam ? length : Math.max(1, i - 3))),
    lip: (color: string) => at(color, (i) => i + 1),
    // Foam is light all round: it has no shaded side.
    shade: (color: string) => at(color, (i) => (foam ? i + 1 : i <= 2 ? i : i - 1)),
  };
}

/** Lays a mask over a block's face, repeated across the mask, and colors the edge from it. */
export function compose(face: Grid, mask: Grid, paletteFile: PaletteFile, foam = false): Grid {
  const tint = stepper(paletteFile, foam);
  const height = face.length;
  const width = face[0]?.length ?? 0;
  // A face with holes (leaves) still gets a closed outline: over a hole it
  // takes the face's most used color.
  const common = mostUsed(face);
  return mask.map((row, y) =>
    row.map((role, x) => {
      const what = role === null ? undefined : ROLES[role];
      const own = face[y % height]?.[x % width] ?? (what === "outline" ? common : null);
      if (what === "cut" || own === null) return null;
      if (what === undefined) return own;
      return tint[what](own);
    }),
  );
}

/** The color a face uses most, or null for an empty face. */
function mostUsed(face: Grid): string | null {
  const counts = new Map<string, number>();
  for (const color of face.flat())
    if (color !== null) counts.set(color, (counts.get(color) ?? 0) + 1);
  let best: string | null = null;
  for (const [color, count] of counts)
    if (best === null || count > (counts.get(best) ?? 0)) best = color;
  return best;
}

/** A finished grid as a sprite source. */
function toSource(id: string, frames: Grid[], frameMs: number, like: SpriteSource): SpriteSource {
  const legend: Record<string, string | null> = { ".": null };
  const charOf = new Map<string, string>();
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const rows = frames.map((grid) =>
    grid.map((row) =>
      row
        .map((color) => {
          if (color === null) return ".";
          let char = charOf.get(color);
          if (char === undefined) {
            char = chars[charOf.size] ?? "?";
            charOf.set(color, char);
            legend[char] = color;
          }
          return char;
        })
        .join(""),
    ),
  );
  const width = frames[0]?.[0]?.length ?? 0;
  const height = frames[0]?.length ?? 0;
  return {
    id,
    size: [width, height],
    anchor: [Math.floor(width / 2), height],
    legend,
    frames: rows,
    frameMs: frames.length > 1 ? Math.max(1, frameMs) : 0,
    ...(like.variants ? { variants: like.variants } : {}),
  };
}

/**
 * The edge sets of every block top and front. `sprites` are the base sprites
 * (no variants), `styles` the edge style of each top sprite.
 */
export function edgeSets(
  sprites: readonly ResolvedSprite[],
  paletteFile: PaletteFile,
  styles: Readonly<Record<string, EdgeStyle | undefined>>,
): { sources: SpriteSource[]; errors: string[] } {
  const byId = new Map(sprites.map((sprite) => [sprite.id, sprite]));
  const maskTop = byId.get(MASK_TOP);
  const maskFront = byId.get(MASK_FRONT);
  if (!maskTop || !maskFront) {
    return { sources: [], errors: [`the edge masks ${MASK_TOP} and ${MASK_FRONT} are missing`] };
  }
  const sources: SpriteSource[] = [];
  const errors: string[] = [];
  const made = new Set<string>();
  for (const top of sprites) {
    const match = /^(block\.[a-z0-9_]+)\.top$/.exec(top.id);
    const base = match?.[1];
    if (!base) continue;
    const style = styles[top.id] ?? "straight";
    if (style === "none") continue;
    const looks = style === "rough" ? ROUGH : STRAIGHT;
    const maskOf = (frame: number) => maskTop.frames[frame] ?? [];
    if (maskTop.frames.length < 3) {
      errors.push(`${MASK_TOP} needs 3 frames: straight, and two rough looks`);
      break;
    }
    // Water's foam moves with the water: one frame of its edge for each frame of its top.
    const frames =
      style === "foam"
        ? top.frames.map((face) => compose(face, maskOf(ROUGH[0] ?? 1), paletteFile, true))
        : looks.map((look) => compose(top.frames[0] ?? [], maskOf(look), paletteFile));
    sources.push(toSource(`${base}.edge.top`, frames, top.source.frameMs, top.source));

    const front = byId.get(`${base}.front`);
    if (!front || style === "foam") continue;
    made.add(front.id);
    const frontFrame = compose(front.frames[0] ?? [], maskFront.frames[0] ?? [], paletteFile);
    sources.push(toSource(`${base}.edge.front`, [frontFrame], 0, front.source));
  }
  // A front whose block borrows another block's top (a slab) still gets its own edge (issue 167).
  for (const front of sprites) {
    const match = /^(block\.[a-z0-9_]+)\.front$/.exec(front.id);
    const base = match?.[1];
    if (!base || made.has(front.id) || byId.has(`${base}.top`)) continue;
    const frontFrame = compose(front.frames[0] ?? [], maskFront.frames[0] ?? [], paletteFile);
    sources.push(toSource(`${base}.edge.front`, [frontFrame], 0, front.source));
  }
  return { sources, errors };
}
