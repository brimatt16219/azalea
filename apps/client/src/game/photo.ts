import { PALETTE, numColor } from "@azalea/art";

/**
 * Photo mode (docs/25-milestone-v0.4-spec.md, call 28, D-136). A photo is the
 * world canvas as it is drawn, with a filter and a frame. Filters are palette
 * maps: every pixel becomes a palette color on its own, so nothing is
 * blurred and the picture stays on the locked palette (D-040).
 */

export const PHOTO_FILTERS = ["none", "warm", "cool", "sepia"] as const;
export type PhotoFilter = (typeof PHOTO_FILTERS)[number];

export const PHOTO_FRAMES = ["none", "wood", "petal", "cloud"] as const;
export type PhotoFrame = (typeof PHOTO_FRAMES)[number];

type Rgb = readonly [number, number, number];

const rgbOf = (color: number): Rgb => [(color >> 16) & 255, (color >> 8) & 255, color & 255];
const ALL: readonly Rgb[] = Object.values(PALETTE).map((hex) => rgbOf(parseInt(hex.slice(1), 16)));
/** Sepia keeps to the browns, from darkest to lightest. */
const SEPIA: readonly Rgb[] = [
  "soil_1",
  "wood_1",
  "soil_2",
  "wood_2",
  "soil_3",
  "wood_3",
  "soil_4",
  "wood_4",
  "skin_5",
  "wood_5",
  "skin_6",
].map((name) => rgbOf(numColor(name)));

const luma = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;

function nearest(colors: readonly Rgb[], [r, g, b]: Rgb): Rgb {
  let best = colors[0] ?? ([0, 0, 0] as const);
  let far = Infinity;
  for (const one of colors) {
    // Weighted for the eye, as the palette was picked.
    const d = 2 * (one[0] - r) ** 2 + 4 * (one[1] - g) ** 2 + 3 * (one[2] - b) ** 2;
    if (d < far) {
      far = d;
      best = one;
    }
  }
  return best;
}

function nearestLuma(colors: readonly Rgb[], color: Rgb): Rgb {
  const want = luma(color);
  let best = colors[0] ?? ([0, 0, 0] as const);
  for (const one of colors)
    if (Math.abs(luma(one) - want) < Math.abs(luma(best) - want)) best = one;
  return best;
}

const clamp = (n: number) => Math.max(0, Math.min(255, n));

/** Where one color goes under a filter: always a palette color. */
export function filterColor(filter: PhotoFilter, color: Rgb): Rgb {
  const [r, g, b] = color;
  switch (filter) {
    case "none":
      return nearest(ALL, color);
    case "warm":
      return nearest(ALL, [clamp(r * 1.04 + 7), clamp(g + 2), clamp(b * 0.91)]);
    case "cool":
      return nearest(ALL, [clamp(r * 0.92), clamp(g), clamp(b * 1.05 + 7)]);
    case "sepia":
      return nearestLuma(SEPIA, color);
  }
}

/**
 * Maps every pixel of an RGBA image under a filter, in place. "none" leaves
 * the picture as drawn. Colors are worked out once each, so a photo of a
 * whole screen takes a moment, not a second.
 */
export function filterPixels(data: Uint8ClampedArray, filter: PhotoFilter): void {
  if (filter === "none") return;
  const seen = new Map<number, Rgb>();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = (r << 16) | (g << 8) | b;
    let to = seen.get(key);
    if (!to) {
      to = filterColor(filter, [r, g, b]);
      seen.set(key, to);
    }
    data[i] = to[0];
    data[i + 1] = to[1];
    data[i + 2] = to[2];
  }
}

/**
 * A frame's bands, outside in: how many pixels of the photo's scale, which
 * color, and how much deeper the band is at the bottom (the cloud frame's
 * print margin).
 */
export interface FrameBand {
  readonly width: number;
  readonly color: string;
  readonly extraBottom?: number;
}

/** The bands of each frame, outside in. */
export function frameBands(frame: PhotoFrame): readonly FrameBand[] {
  switch (frame) {
    case "none":
      return [];
    case "wood":
      return [
        { width: 2, color: "wood_1" },
        { width: 6, color: "wood_3" },
        { width: 2, color: "wood_4" },
        { width: 1, color: "wood_1" },
      ];
    case "petal":
      return [
        { width: 2, color: "petal_1" },
        { width: 5, color: "petal_4" },
        { width: 2, color: "petal_5" },
        { width: 1, color: "petal_2" },
      ];
    case "cloud":
      return [
        { width: 1, color: "stone_3" },
        { width: 8, color: "sky_4", extraBottom: 18 },
        { width: 1, color: "stone_4" },
      ];
  }
}

/** Where each band's rectangle goes, outside in, on a photo of `width` by `height` with its frame. */
export function frameRects(
  frame: PhotoFrame,
  scale: number,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number; color: string }[] {
  let side = 0;
  let bottom = 0;
  return frameBands(frame).map((band) => {
    const rect = {
      x: side,
      y: side,
      w: width - side * 2,
      h: height - side - bottom,
      color: band.color,
    };
    side += band.width * scale;
    bottom += (band.width + (band.extraBottom ?? 0)) * scale;
    return rect;
  });
}

/** How thick a frame is in whole pixels of the photo, at a given scale. */
export function frameInset(frame: PhotoFrame, scale: number): { side: number; bottom: number } {
  const bands = frameBands(frame);
  const side = bands.reduce((sum, band) => sum + band.width, 0) * scale;
  const bottom = bands.reduce((sum, band) => sum + band.width + (band.extraBottom ?? 0), 0) * scale;
  return { side, bottom };
}

/** The file a photo is saved as: the island's day, so photos sort by when they were taken. */
export function photoName(day: number, at: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
  return `azalea-day${day}-${stamp}.png`;
}
