import paletteFile from "../palette.json";

/** Every palette color by name ("grass_3") as a #rrggbb string. */
export const PALETTE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(paletteFile.ramps).flatMap(([ramp, colors]) =>
    colors.map((color, i) => [`${ramp}_${i + 1}`, color]),
  ),
);

/** A palette color as "#rrggbb". Throws on a name that is not in the palette. */
export function hexColor(name: string): string {
  const color = PALETTE[name];
  if (color === undefined) throw new Error(`"${name}" is not a palette color`);
  return color;
}

/** A palette color as a 0xRRGGBB number, the form Phaser takes. */
export function numColor(name: string): number {
  return parseInt(hexColor(name).slice(1), 16);
}
