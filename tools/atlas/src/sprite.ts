import { z } from "zod";
import type { Palette } from "./palette";

const ID = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
const positive = z.number().int().positive();

export const SpriteSourceSchema = z.strictObject({
  id: z.string().regex(ID, "must be a lowercase dotted id like block.grass.top"),
  size: z.tuple([positive, positive]),
  anchor: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
  /** One character per pixel. "." is always transparent. */
  legend: z.record(z.string().length(1), z.string().nullable()),
  frames: z.array(z.array(z.string())).min(1),
  frameMs: z.number().int().min(0),
  /** Named ramp swaps: variant name to { from color: to color }. */
  variants: z.record(z.string().regex(/^[a-z0-9_]+$/), z.record(z.string(), z.string())).optional(),
});
export type SpriteSource = z.infer<typeof SpriteSourceSchema>;

export interface Image {
  width: number;
  height: number;
  /** RGBA, row-major. */
  data: Uint8Array;
}

/** A sprite ready to draw: its name in the atlas and the color name of every pixel. */
export interface ResolvedSprite {
  /** Base id, or "id@variant". */
  id: string;
  source: SpriteSource;
  /** frames[frame][y][x] is a palette color name, or null for transparent. */
  frames: (string | null)[][][];
}

/** The category decides which atlas a sprite is packed into: "block.grass.top" is in "block". */
export function categoryOf(id: string): string {
  return id.slice(0, id.indexOf("."));
}

/** Checks one parsed sprite against the palette and its own declared size. */
export function validateSprite(source: SpriteSource, palette: Palette): string[] {
  const problems: string[] = [];
  const [width, height] = source.size;

  if (source.legend["."] !== undefined && source.legend["."] !== null) {
    problems.push(`"." must be transparent, it cannot map to a color`);
  }
  for (const [char, color] of Object.entries(source.legend)) {
    if (color === null && char !== ".") {
      problems.push(`legend "${char}" is transparent, but only "." may be transparent`);
    }
    if (color !== null && !palette.has(color)) {
      problems.push(`legend "${char}" uses "${color}", which is not in the palette`);
    }
  }
  if (source.anchor[0] > width || source.anchor[1] > height) {
    problems.push(`anchor ${source.anchor.join(",")} is outside the sprite`);
  }
  if (source.frames.length > 1 && source.frameMs === 0) {
    problems.push("an animated sprite needs frameMs greater than 0");
  }

  source.frames.forEach((rows, f) => {
    if (rows.length !== height) {
      problems.push(`frame ${f} has ${rows.length} rows, expected ${height}`);
    }
    rows.forEach((row, y) => {
      if (row.length !== width) {
        problems.push(`frame ${f} row ${y} has ${row.length} characters, expected ${width}`);
      }
      for (const char of new Set(row)) {
        if (char !== "." && !(char in source.legend)) {
          problems.push(`frame ${f} row ${y} uses "${char}", which is not in the legend`);
        }
      }
    });
  });

  const used = new Set(Object.values(source.legend).filter((c) => c !== null));
  for (const [variant, swaps] of Object.entries(source.variants ?? {})) {
    for (const [from, to] of Object.entries(swaps)) {
      if (!used.has(from)) {
        problems.push(`variant "${variant}" swaps "${from}", which this sprite does not use`);
      }
      if (!palette.has(to)) {
        problems.push(`variant "${variant}" swaps to "${to}", which is not in the palette`);
      }
    }
  }
  return problems;
}

function resolveFrames(source: SpriteSource, swaps: Record<string, string>) {
  return source.frames.map((rows) =>
    rows.map((row) =>
      [...row].map((char) => {
        const color = char === "." ? null : (source.legend[char] ?? null);
        return color === null ? null : (swaps[color] ?? color);
      }),
    ),
  );
}

/** The base sprite plus one extra sprite per variant, named "id@variant". */
export function expandVariants(source: SpriteSource): ResolvedSprite[] {
  const sprites: ResolvedSprite[] = [{ id: source.id, source, frames: resolveFrames(source, {}) }];
  for (const [variant, swaps] of Object.entries(source.variants ?? {})) {
    sprites.push({ id: `${source.id}@${variant}`, source, frames: resolveFrames(source, swaps) });
  }
  return sprites;
}

/** Atlas frame names for a sprite: the id itself, or "id#0", "id#1", ... when animated. */
export function frameNames(sprite: ResolvedSprite): string[] {
  if (sprite.frames.length === 1) return [sprite.id];
  return sprite.frames.map((_, i) => `${sprite.id}#${i}`);
}

export function renderFrame(sprite: ResolvedSprite, frame: number, palette: Palette): Image {
  const [width, height] = sprite.source.size;
  return renderGrid(sprite.frames[frame] ?? [], palette, width, height);
}

/** Draws a grid of palette color names. */
export function renderGrid(
  rows: (string | null)[][],
  palette: Palette,
  width = rows[0]?.length ?? 0,
  height = rows.length,
): Image {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const name = rows[y]?.[x] ?? null;
      const rgb = name === null ? undefined : palette.get(name);
      if (!rgb) continue;
      data.set([rgb[0], rgb[1], rgb[2], 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
