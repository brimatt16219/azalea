/**
 * The pure half of the bake: RGBA frames in, a Dotquill file on the locked
 * palette out. No file system and no pixelfx here, so CI can test it.
 */

export type Rgb = readonly [number, number, number];

export interface NamedColor {
  /** Palette name, like "grass_3". */
  name: string;
  hex: string;
  rgb: Rgb;
}

export interface RawFrames {
  width: number;
  height: number;
  /** RGBA, row-major, one array per frame. */
  frames: readonly Uint8ClampedArray[];
}

export interface Baked {
  width: number;
  height: number;
  /** frames[f][y * width + x] is an index into the palette, or -1 for nothing. */
  frames: number[][];
  /** Where the trimmed picture's top left corner was in the frames handed in. */
  left: number;
  top: number;
}

/** Dotquill writes palette index n as character n of this alphabet. */
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function parseHex(hex: string): Rgb {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/** Ramps of hex colors, as in packages/art/palette.json, flattened in file order. */
export function flattenPalette(ramps: Record<string, readonly string[]>): NamedColor[] {
  return Object.entries(ramps).flatMap(([ramp, colors]) =>
    colors.map((hex, i) => ({ name: `${ramp}_${i + 1}`, hex, rgb: parseHex(hex) })),
  );
}

/** The palette color closest to a color. Green counts most, as the eye has it. */
export function nearest(palette: readonly NamedColor[], r: number, g: number, b: number): number {
  let best = 0;
  let bestDistance = Infinity;
  palette.forEach((color, i) => {
    const dr = color.rgb[0] - r;
    const dg = color.rgb[1] - g;
    const db = color.rgb[2] - b;
    const distance = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  });
  return best;
}

/** How a bake treats what is not plain color. */
export interface BakeOptions {
  /**
   * Only these palette indexes may be picked (the ramps an effect is drawn
   * in), so a glow between two of its colors never lands in another ramp.
   * All of them when left out.
   */
  allowed?: readonly number[];
  /**
   * A pixel fainter than the cut but at least half as solid is kept on a
   * checkerboard: pixel art fades by dithering, never by half alpha (D-048).
   */
  dither?: boolean;
}

/**
 * Puts every pixel on the palette: one at least `alphaCut` solid becomes its
 * nearest palette color, anything fainter is dropped (or dithered). Then
 * trims the empty border that all frames share.
 */
export function bake(
  raw: RawFrames,
  palette: readonly NamedColor[],
  alphaCut: number,
  options: BakeOptions = {},
): Baked {
  const { width, height } = raw;
  const cut = Math.round(alphaCut * 255);
  const half = Math.round(alphaCut * 0.5 * 255);
  const cache = new Map<number, number>();
  const allowed = options.allowed?.length ? options.allowed : null;
  const pickFrom = allowed ? allowed.map((index) => palette[index] as NamedColor) : palette;
  const frames = raw.frames.map((rgba) => {
    const out = new Array<number>(width * height).fill(-1);
    for (let i = 0; i < width * height; i++) {
      const alpha = rgba[i * 4 + 3] ?? 0;
      if (alpha < cut) {
        const x = i % width;
        const y = Math.floor(i / width);
        if (!options.dither || alpha < half || (x + y) % 2 !== 0) continue;
      }
      const r = rgba[i * 4] ?? 0;
      const g = rgba[i * 4 + 1] ?? 0;
      const b = rgba[i * 4 + 2] ?? 0;
      const key = (r << 16) | (g << 8) | b;
      let index = cache.get(key);
      if (index === undefined) {
        const picked = nearest(pickFrom, r, g, b);
        index = allowed ? (allowed[picked] ?? picked) : picked;
        cache.set(key, index);
      }
      out[i] = index;
    }
    return out;
  });

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (const frame of frames) {
    frame.forEach((index, i) => {
      if (index < 0) return;
      const x = i % width;
      const y = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    });
  }
  if (right < 0) return { width: 1, height: 1, frames: frames.map(() => [-1]), left: 0, top: 0 };
  const trimmedWidth = right - left + 1;
  const trimmedHeight = bottom - top + 1;
  return {
    width: trimmedWidth,
    height: trimmedHeight,
    left,
    top,
    frames: frames.map((frame) => {
      const out: number[] = [];
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) out.push(frame[y * width + x] ?? -1);
      }
      return out;
    }),
  };
}

/**
 * Color over nothing plus light, into RGBA, as pixelfx's own `composite` with
 * no background, but with the light scaled by `lightK`: a small effect wants
 * less of the halo pixelfx draws for a large screen.
 */
export function composite(
  color: Uint32Array,
  light: Uint32Array,
  lightK: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(color.length * 4);
  for (let i = 0; i < color.length; i++) {
    const c = color[i] ?? 0;
    const l = (light[i] ?? 0) & 0xffffff;
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    let a = c >>> 24;
    if (l && lightK > 0) {
      const lr = (l & 255) * lightK;
      const lg = ((l >>> 8) & 255) * lightK;
      const lb = ((l >>> 16) & 255) * lightK;
      const pa = a / 255;
      const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
      if (na > 0) {
        r = Math.min(255, (r * pa + lr) / na);
        g = Math.min(255, (g * pa + lg) / na);
        b = Math.min(255, (b * pa + lb) / na);
        a = na * 255;
      }
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = a;
  }
  return out;
}

/** Frames at the end with nothing in them are dropped: the effect is over. */
export function dropEmptyTail(baked: Baked): Baked {
  let last = baked.frames.length - 1;
  while (last > 0 && baked.frames[last]?.every((index) => index < 0)) last--;
  return { ...baked, frames: baked.frames.slice(0, last + 1) };
}

/** The file Dotquill and the atlas tool read (packages/art/pixel). */
export function toDotquill(
  baked: Baked,
  palette: readonly NamedColor[],
  frameMs: number,
  notes: string,
): unknown {
  return {
    format: "dotquill",
    version: 1,
    width: baked.width,
    height: baked.height,
    palette: palette.map((color) => color.hex),
    layers: [{ name: "main", visible: true }],
    frames: baked.frames.map((frame) => ({
      duration: frameMs,
      cels: {
        main: Array.from({ length: baked.height }, (_, y) =>
          frame
            .slice(y * baked.width, (y + 1) * baked.width)
            .map((index) => (index < 0 ? "." : (ALPHABET[index] ?? ".")))
            .join(""),
        ),
      },
    })),
    tags: [],
    notes,
  };
}

/** Where the effect's own origin lands in the trimmed sprite, kept inside it. */
export function anchorOf(baked: Baked, origin: readonly [number, number]): [number, number] {
  const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
  return [clamp(origin[0] - baked.left, baked.width), clamp(origin[1] - baked.top, baked.height)];
}
