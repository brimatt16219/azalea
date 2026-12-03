import { z } from "zod";
import { findOutlineGaps } from "./lint";
import type { ResolvedSprite } from "./sprite";

/**
 * Characters are layers that share frame names (docs/12-art-direction.md):
 * body, then outfit, then hair. The guide says where the head and the hand
 * are on every frame, so hair is drawn once per direction and a held item
 * needs no art of its own.
 */

const int = z.number().int();
const name = z.string().regex(/^[a-z0-9_]+$/);

export const GuideFrameSchema = z.strictObject({
  /** How far the head has moved from where the hair was drawn. */
  head: z.tuple([int, int]),
  /** Where the grip pixel of the held item's icon goes. */
  hand: z.tuple([int, int]),
  /** The pixel of the 16x16 icon that sits there, before flip and turn: the handle end to swing, the middle to carry. */
  grip: z.tuple([int, int]),
  /** Mirror the icon left to right first. */
  flip: z.boolean(),
  /** Then turn it clockwise by this many quarter turns. */
  turn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  /** Draw the item under the body (the character faces away). */
  behind: z.boolean(),
});
export type GuideFrame = z.infer<typeof GuideFrameSchema>;

export const CharGuideSchema = z.strictObject({
  /** Layer id prefixes: frames are `<prefix>.<anim>`. */
  body: z.string(),
  outfit: z.string(),
  hair: z.string(),
  /** Outfit looks in order. The first is the outfit as drawn, the rest are its variants. */
  outfits: z.array(name).min(1),
  /** Hair styles in order. Each is drawn once per direction as `<hair>.<style>.<direction>`. */
  hairStyles: z.array(name).min(1),
  /** Animation name (`walk_down`) to its frames. The direction is the part after the last `_`. */
  anims: z.record(
    name,
    z.strictObject({ frameMs: int.min(0), frames: z.array(GuideFrameSchema).min(1) }),
  ),
});
export type CharGuide = z.infer<typeof CharGuideSchema>;

type Grid = (string | null)[][];

export const directionOf = (anim: string) => anim.slice(anim.lastIndexOf("_") + 1);

export function shiftGrid(grid: Grid, dx: number, dy: number): Grid {
  return grid.map((row, y) => row.map((_, x) => grid[y - dy]?.[x - dx] ?? null));
}

/** Later layers cover earlier ones. All layers must be the same size. */
export function stackGrids(layers: Grid[]): Grid {
  const [first, ...rest] = layers;
  if (!first) return [];
  return first.map((row, y) =>
    row.map((color, x) => rest.reduce((top, layer) => layer[y]?.[x] ?? top, color)),
  );
}

/** Mirrors a grid left to right, then turns it clockwise by quarter turns. */
export function flipAndTurn(grid: Grid, flip: boolean, turn: number): Grid {
  let out = flip ? grid.map((row) => [...row].reverse()) : grid;
  for (let i = 0; i < turn; i++) {
    const height = out.length;
    const width = out[0]?.length ?? 0;
    const src = out;
    out = Array.from({ length: width }, (_, y) =>
      Array.from({ length: height }, (_, x) => src[height - 1 - x]?.[y] ?? null),
    );
  }
  return out;
}

/** Where the top left corner of a flipped and turned square icon goes so its grip lands on the hand. */
export function heldOrigin(
  frame: Pick<GuideFrame, "hand" | "grip" | "flip" | "turn">,
  size: number,
): [number, number] {
  let [gx, gy] = frame.grip;
  if (frame.flip) gx = size - 1 - gx;
  for (let i = 0; i < frame.turn; i++) [gx, gy] = [size - 1 - gy, gx];
  return [frame.hand[0] - gx, frame.hand[1] - gy];
}

/**
 * Swaps each hair drawing (`<hair>.<style>.<direction>`, one frame) for one
 * sprite per animation of that direction, moved with the head on each frame.
 */
export function expandHair(
  sprites: ResolvedSprite[],
  guide: CharGuide,
): { sprites: ResolvedSprite[]; errors: string[] } {
  const errors: string[] = [];
  const out: ResolvedSprite[] = [];
  const prefix = `${guide.hair}.`;
  for (const sprite of sprites) {
    if (!sprite.id.startsWith(prefix)) {
      out.push(sprite);
      continue;
    }
    const [style, direction, ...extra] = sprite.id.slice(prefix.length).split(".");
    const drawing = sprite.frames[0];
    if (!style || !direction || extra.length > 0 || sprite.frames.length !== 1 || !drawing) {
      errors.push(`${sprite.id}: hair is one frame named ${prefix}<style>.<direction>`);
      continue;
    }
    if (!guide.hairStyles.includes(style)) {
      errors.push(`${sprite.id}: "${style}" is not a hair style in the character guide`);
      continue;
    }
    for (const [anim, { frames, frameMs }] of Object.entries(guide.anims)) {
      if (directionOf(anim) !== direction) continue;
      out.push({
        id: `${prefix}${style}.${anim}`,
        source: { ...sprite.source, frameMs },
        frames: frames.map((frame) => shiftGrid(drawing, frame.head[0], frame.head[1])),
      });
    }
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return { sprites: out, errors };
}

/** The sprite id of an outfit layer: the first outfit is the drawing itself, the others are variants. */
export function outfitSpriteId(guide: CharGuide, outfit: string, anim: string): string {
  const base = `${guide.outfit}.${anim}`;
  return outfit === guide.outfits[0] ? base : `${base}@${outfit}`;
}

/** The stacked frames of one look for one animation, or the reason it cannot be built. */
export function composeCharacter(
  sprites: readonly ResolvedSprite[],
  guide: CharGuide,
  look: { hair: string; outfit: string },
  anim: string,
): { frames: Grid[] } | { error: string } {
  const frames = guide.anims[anim]?.frames;
  const frameMs = guide.anims[anim]?.frameMs;
  if (!frames) return { error: `no animation "${anim}" in the character guide` };
  const ids = [
    `${guide.body}.${anim}`,
    outfitSpriteId(guide, look.outfit, anim),
    `${guide.hair}.${look.hair}.${anim}`,
  ];
  const layers: ResolvedSprite[] = [];
  for (const id of ids) {
    const layer = sprites.find((s) => s.id === id);
    if (!layer) return { error: `${id} is missing` };
    if (layer.frames.length !== frames.length) {
      return {
        error: `${id} has ${layer.frames.length} frame(s), the guide lists ${frames.length}`,
      };
    }
    if (layer.source.frameMs !== frameMs) {
      return { error: `${id} has frameMs ${layer.source.frameMs}, the guide says ${frameMs}` };
    }
    layers.push(layer);
  }
  return { frames: frames.map((_, f) => stackGrids(layers.map((layer) => layer.frames[f] ?? []))) };
}

/** Every look and animation must stack, and the stacked character needs a full outline. */
export function lintCharacters(sprites: readonly ResolvedSprite[], guide: CharGuide): string[] {
  const problems: string[] = [];
  for (const anim of Object.keys(guide.anims)) {
    for (const hair of guide.hairStyles) {
      for (const outfit of guide.outfits) {
        const label = `character (${hair}, ${outfit}) ${anim}`;
        const result = composeCharacter(sprites, guide, { hair, outfit }, anim);
        if ("error" in result) {
          problems.push(`${label}: ${result.error}`);
          continue;
        }
        result.frames.forEach((grid, f) => {
          const gaps = findOutlineGaps(grid);
          const first = gaps[0];
          if (first) {
            problems.push(
              `${label} frame ${f}: ${gaps.length} edge pixels are not outlined, ` +
                `first at ${first.x},${first.y} (${first.color})`,
            );
          }
        });
      }
    }
  }
  return [...new Set(problems)];
}
