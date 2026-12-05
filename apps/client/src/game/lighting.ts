import { balance, type Light, type TileEntityDef } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";

/**
 * Light and depth (docs/23-milestone-v0.2-spec.md, 11.2). Drawing only: none
 * of this is seen by the rules. Colors are shares of full light, 0 to 1.
 */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const WHITE: Rgb = { r: 1, g: 1, b: 1 };

/** The color of the air at an hour of the day, on the 24 hour clock from 6:00 to 26:00 (2:00). */
const HOURS: readonly (readonly [number, Rgb])[] = [
  [6, { r: 1, g: 0.84, b: 0.78 }],
  [8, WHITE],
  [17, WHITE],
  [19, { r: 1, g: 0.76, b: 0.6 }],
  [21, { r: 0.4, g: 0.46, b: 0.8 }],
  [26, { r: 0.36, g: 0.42, b: 0.78 }],
];
/** A rainy day is a little cooler and dimmer. */
const RAIN: Rgb = { r: 0.84, g: 0.88, b: 0.96 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const times = (a: Rgb, b: Rgb): Rgb => ({ r: a.r * b.r, g: a.g * b.g, b: a.b * b.b });

/** The tint of the whole world at a moment: dawn, day, dusk and night, flowing into each other. */
export function ambientAt(minute: number, raining: boolean): Rgb {
  const hour = balance.time.dayStartHour + minute / 60;
  let color = HOURS[HOURS.length - 1]?.[1] ?? WHITE;
  for (let i = 0; i + 1 < HOURS.length; i++) {
    const [fromHour, from] = HOURS[i] ?? [0, WHITE];
    const [toHour, to] = HOURS[i + 1] ?? [0, WHITE];
    if (hour < fromHour || hour > toHour) continue;
    const t = (hour - fromHour) / Math.max(1e-6, toHour - fromHour);
    color = { r: mix(from.r, to.r, t), g: mix(from.g, to.g, t), b: mix(from.b, to.b, t) };
    break;
  }
  return raining ? times(color, RAIN) : color;
}

/** How much light is missing, 0 at noon to about 0.5 at night. Lights show by this much. */
export function darkness(ambient: Rgb): number {
  return 1 - (ambient.r * 0.3 + ambient.g * 0.5 + ambient.b * 0.2);
}

export function hexOf({ r, g, b }: Rgb): number {
  const part = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 255);
  return (part(r) << 16) | (part(g) << 8) | part(b);
}

/** The two colors a light can have (D-049). */
export const LIGHT_COLORS: Record<Light["color"], Rgb> = {
  warm: { r: 1, g: 0.74, b: 0.42 },
  glow: { r: 0.6, g: 0.92, b: 1 },
};

/** The light a tile entity gives right now, if any. */
export function lightOf(
  def: Pick<TileEntityDef, "components">,
  state: PublicTileEntity["state"],
): Light | null {
  for (const component of def.components) {
    if (component.kind !== "light") continue;
    if (component.when === "working" && !state.processor?.working) continue;
    return { value: component.value, color: component.color };
  }
  return null;
}

/** Each layer below the feet is this much dimmer and cooler, down to `DEPTH_STEPS` layers. */
const DEPTH: Rgb = { r: 0.87, g: 0.9, b: 0.96 };
export const DEPTH_STEPS = 6;

/**
 * The shade of a block by how far below the ground underfoot it lies, so a
 * drop reads as a drop (11.2). `ground` is the layer of the block stood on.
 * Whatever is level with it or higher keeps its own colors.
 */
export function depthTint(z: number, ground: number): number {
  const steps = Math.min(DEPTH_STEPS, Math.max(0, ground - z));
  return hexOf({ r: DEPTH.r ** steps, g: DEPTH.g ** steps, b: DEPTH.b ** steps });
}
