import { z } from "zod";
import type { PaletteFile } from "./palette";
import type { SpriteSource } from "./sprite";

/**
 * Art is drawn in Dotquill (D-050). Its files are the sources: one
 * `<name>.pixel.json` per sprite under packages/art/pixel, where the name
 * with "/" turned into "." is the sprite id (`block/grass/top` is
 * `block.grass.top`). This turns one into the sprite the rest of the tool
 * already understands, and refuses any color that is not in the locked palette.
 */

/** Dotquill writes palette index n as character n of this alphabet. */
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Characters our own sprite legends use, in the order colors are first met. */
const LEGEND = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const DotquillFileSchema = z.object({
  format: z.literal("dotquill"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  palette: z.array(z.string()),
  layers: z.array(z.object({ name: z.string(), visible: z.boolean() })).min(1),
  frames: z
    .array(
      z.object({ duration: z.number().int(), cels: z.record(z.string(), z.array(z.string())) }),
    )
    .min(1),
});
export type DotquillFile = z.infer<typeof DotquillFileSchema>;

/** What a Dotquill file cannot say. Kept in packages/art/pixel/sprites.meta.json, by sprite id. */
export const SpriteMetaFileSchema = z.record(
  z.string(),
  z.strictObject({
    anchor: z.tuple([z.number().int().min(0), z.number().int().min(0)]).optional(),
    variants: z
      .record(z.string().regex(/^[a-z0-9_]+$/), z.record(z.string(), z.string()))
      .optional(),
    /** On a block top: how the edge set made from it looks (D-068). Straight when left out. */
    edges: z.enum(["straight", "rough", "foam", "none"]).optional(),
    /** On a block face: it has holes on purpose, as leaves do (D-068), so the tile rules allow them. */
    holes: z.boolean().optional(),
    /** Look sets from looks.json made for it at build time, such as the mutation recolors. */
    looks: z.array(z.string().regex(/^[a-z0-9_]+$/)).optional(),
  }),
);
export type SpriteMetaFile = z.infer<typeof SpriteMetaFileSchema>;

/** `block/grass/top.pixel.json` (relative to the pixel folder) is `block.grass.top`. */
export function spriteIdOfPixelFile(relativePath: string): string {
  return relativePath
    .replaceAll("\\", "/")
    .replace(/\.pixel\.json$/, "")
    .replaceAll("/", ".");
}

/** Things stand on their bottom center. Icons and UI pieces are placed by their middle. */
export function defaultAnchor(id: string, width: number, height: number): [number, number] {
  const category = id.slice(0, id.indexOf("."));
  const centered = category === "item" || category === "ui";
  return [Math.floor(width / 2), centered ? Math.floor(height / 2) : height];
}

export function spriteFromDotquill(
  id: string,
  file: DotquillFile,
  paletteFile: PaletteFile,
  meta: SpriteMetaFile[string] = {},
): { source: SpriteSource } | { errors: string[] } {
  const errors: string[] = [];
  const nameOfHex = new Map<string, string>();
  for (const [ramp, colors] of Object.entries(paletteFile.ramps)) {
    colors.forEach((hex, i) => nameOfHex.set(hex.toLowerCase(), `${ramp}_${i + 1}`));
  }

  const legend: Record<string, string | null> = { ".": null };
  const charOfColor = new Map<string, string>();
  const frames = file.frames.map((frame, f) => {
    const rows = Array.from({ length: file.height }, () => Array<string>(file.width).fill("."));
    // Layers are listed bottom to top. A hidden layer is a sketch, not art.
    for (const layer of file.layers) {
      if (!layer.visible) continue;
      const cel = frame.cels[layer.name];
      if (!cel) continue;
      if (cel.length !== file.height || cel.some((row) => row.length !== file.width)) {
        errors.push(`frame ${f} layer "${layer.name}" is not ${file.width}x${file.height}`);
        continue;
      }
      cel.forEach((row, y) =>
        [...row].forEach((char, x) => {
          if (char === ".") return;
          const hex = file.palette[ALPHABET.indexOf(char)]?.toLowerCase();
          const color = hex === undefined ? undefined : nameOfHex.get(hex);
          if (color === undefined) {
            errors.push(
              `frame ${f} at ${x},${y} uses ${hex ?? `"${char}"`}, which is not in the locked palette`,
            );
            return;
          }
          let own = charOfColor.get(color);
          if (own === undefined) {
            own = LEGEND[charOfColor.size] ?? "?";
            charOfColor.set(color, own);
            legend[own] = color;
          }
          const target = rows[y];
          if (target) target[x] = own;
        }),
      );
    }
    return rows.map((row) => row.join(""));
  });
  if (errors.length > 0) return { errors: [...new Set(errors)] };

  const source: SpriteSource = {
    id,
    size: [file.width, file.height],
    anchor: meta.anchor ?? defaultAnchor(id, file.width, file.height),
    legend,
    frames,
    frameMs: file.frames.length > 1 ? (file.frames[0]?.duration ?? 0) : 0,
    ...(meta.variants ? { variants: meta.variants } : {}),
  };
  return { source };
}
