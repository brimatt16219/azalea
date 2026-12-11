import { CONSTELLATIONS, balance } from "@azalea/content";
import { hashCell } from "./worldFx";

/**
 * The drawn sky behind the world (v0.9 row 5, 5.3, D-341): how much of the
 * night, the dawn and the dusk is showing at an hour, where the stars of
 * each parallax layer sit, where tonight's constellations hang and when a
 * shooting star falls. Pure functions of the hour, the day and the time,
 * so every client draws the same sky and the backdrop keeps nothing.
 */

/** What the world tells the backdrop each frame. */
export interface SkyNow {
  /** The hour, 6 at dawn, past 24 after midnight. */
  hour: number;
  day: number;
  /** The sky ramp of the region or island, for its bands and the clouds' tones. */
  ramp: string;
  /** Blooms done: each from the second lays a band of the sky (D-144). */
  blooms: number;
  raining: boolean;
  winter: boolean;
  /** Tonight's sky: the constellations up, the moon's phase and a shower. */
  up: readonly string[];
  phase: number;
  shower: boolean;
  /** The world camera's scroll, for parallax. */
  scrollX: number;
  scrollY: number;
}

const ramp = (hour: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (hour - from) / (to - from)));

/** The hour the day ends, when the small hours pass in a blink. */
export function endHour(): number {
  return balance.time.dayStartHour + balance.time.hoursPerDay;
}

/** How much of the night sky shows: in from 18:00 to full by 19:30, out over the last hour. */
export function nightShare(hour: number): number {
  const end = endHour();
  return Math.min(ramp(hour, 18, 19.5), 1 - ramp(hour, end - 1, end));
}

/** The sunrise band: brightest at 6:00, gone by 7:30. */
export function dawnShare(hour: number): number {
  return 1 - ramp(hour, 6, 7.5);
}

/** The dusk band: up from 16:30, brightest at 18:00, gone by 19:30. */
export function duskShare(hour: number): number {
  return Math.min(ramp(hour, 16.5, 18), 1 - ramp(hour, 18, 19.5));
}

/** One star of a layer, placed on a field of `width` by `height` backdrop pixels. */
export interface Star {
  x: number;
  y: number;
  /** 0 faint, 1 plain, 2 bright. */
  tone: number;
  /** Its own offset in the twinkle, in ms. */
  phaseMs: number;
}

/** The stars of a layer (0 far, 1 near), the same every night. Fewer on low lighting. */
export function starField(layer: number, width: number, height: number, count: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const h = hashCell(i, layer, 4242);
    stars.push({
      x: h % Math.max(1, width),
      y: Math.floor(h / 7919) % Math.max(1, height),
      tone: layer === 0 ? (h % 5 === 0 ? 1 : 0) : h % 4 === 0 ? 2 : 1,
      phaseMs: h % 3000,
    });
  }
  return stars;
}

/** How many stars a layer has for a field of this many backdrop pixels. */
export function starCount(layer: number, width: number, height: number, low: boolean): number {
  const per = layer === 0 ? 1 / 120 : 1 / 300;
  return Math.round(width * height * per * (low ? 0.5 : 1));
}

/** A star's place after the camera moved: the layers drift at their own share, and wrap. */
export function parallax(
  star: Star,
  layer: number,
  scrollX: number,
  scrollY: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const share = layer === 0 ? 0.01 : 0.025;
  const wrap = (value: number, size: number) => ((value % size) + size) % size;
  return {
    x: wrap(star.x - Math.round(scrollX * share), width),
    y: wrap(star.y - Math.round(scrollY * share * 0.5), height),
  };
}

/** Whether a star shows this moment: most hold, one in five twinkles off now and then. */
export function twinkling(star: Star, timeMs: number): boolean {
  if (star.phaseMs % 5 !== 0) return true;
  return (timeMs + star.phaseMs) % 3000 > 300;
}

/** Tonight's constellations, each star placed on the dome of `width` by `height`. */
export function constellationStars(
  up: readonly string[],
  width: number,
  height: number,
): { id: string; points: { x: number; y: number }[] }[] {
  const dome = Math.round(height * 0.6);
  return CONSTELLATIONS.filter((one) => up.includes(one.id)).map((one) => ({
    id: one.id,
    points: one.stars.map(([sx, sy]) => ({
      x: Math.round(one.at[0] * width + sx * dome),
      y: Math.round(one.at[1] * dome + sy * dome),
    })),
  }));
}

/** How often a shooting star falls: every few seconds, many times as often in a shower. */
export const METEOR_SLOT_MS = 700;

/** The shooting star of a slot of time, if one falls, as a share of the field across and down. */
export function meteorOf(slot: number, shower: boolean): { x: number; y: number } | null {
  const h = hashCell(slot, 77, 1301);
  const every = shower ? 2 : 11;
  if (h % every !== 0) return null;
  return { x: 0.2 + ((h >>> 8) % 700) / 1000, y: 0.04 + ((h >>> 18) % 300) / 1000 };
}
