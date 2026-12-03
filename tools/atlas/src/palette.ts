import { createHash } from "node:crypto";
import { z } from "zod";

export type Rgb = readonly [number, number, number];
/** Color name (for example "grass_3") to RGB. */
export type Palette = ReadonlyMap<string, Rgb>;

const hex = z.string().regex(/^#[0-9a-f]{6}$/, "must be a lowercase #rrggbb color");

export const PaletteFileSchema = z.strictObject({
  note: z.string().optional(),
  ramps: z.record(z.string().regex(/^[a-z]+$/), z.array(hex).min(2).max(8)),
});
export type PaletteFile = z.infer<typeof PaletteFileSchema>;

export function parseHex(color: string): Rgb {
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
  ];
}

/** Perceived brightness, 0 to 255. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Flattens ramps into named colors: ramp "grass" becomes grass_1, grass_2, ... */
export function buildPalette(file: PaletteFile): Palette {
  const palette = new Map<string, Rgb>();
  for (const [ramp, colors] of Object.entries(file.ramps)) {
    colors.forEach((color, i) => palette.set(`${ramp}_${i + 1}`, parseHex(color)));
  }
  return palette;
}

/** Splits "grass_3" into its ramp and index. */
export function rampOf(colorName: string): { ramp: string; index: number } {
  const cut = colorName.lastIndexOf("_");
  return { ramp: colorName.slice(0, cut), index: Number(colorName.slice(cut + 1)) };
}

/** Rules from docs/12-art-direction.md that apply to the palette itself. */
export function lintPalette(file: PaletteFile): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const [ramp, colors] of Object.entries(file.ramps)) {
    colors.forEach((color, i) => {
      const name = `${ramp}_${i + 1}`;
      if (color === "#000000") problems.push(`${name} is pure black`);
      if (color === "#ffffff") problems.push(`${name} is pure white`);
      const other = seen.get(color);
      if (other) problems.push(`${name} is the same color as ${other}`);
      seen.set(color, name);
      const previous = colors[i - 1];
      if (previous && luminance(parseHex(color)) <= luminance(parseHex(previous))) {
        problems.push(`${name} must be lighter than ${ramp}_${i} (index 1 is the darkest)`);
      }
    });
  }
  return problems;
}

/**
 * Fingerprint of the colors. The approved value is stored in palette.lock, so
 * a color cannot be added or changed without deliberately updating the lock
 * (and logging a decision, see docs/12-art-direction.md).
 */
export function paletteHash(file: PaletteFile): string {
  return createHash("sha256").update(JSON.stringify(file.ramps)).digest("hex");
}
