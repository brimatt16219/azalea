import { balance, type Light, type TileEntityDef } from "@azalea/content";
import type { PublicTileEntity } from "@azalea/protocol";
import {
  CHUNK_SIZE,
  ZONE_LAYERS,
  blockAt,
  chunkKey,
  type BlockTable,
  type Grid,
} from "@azalea/sim";
import { TILE, faceAt, worldToPixel } from "./strips";
import { nectarWorking } from "./nectar";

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

/**
 * The color of the air at an hour of the day, on the 24 hour clock from 6:00 to 28:00
 * (4:00). Dusk falls toward 18:00 and the night runs to 4:00 (v0.9, 6.1).
 */
const HOURS: readonly (readonly [number, Rgb])[] = [
  [6, { r: 1, g: 0.84, b: 0.78 }],
  [8, WHITE],
  [15.5, WHITE],
  [17, { r: 1, g: 0.76, b: 0.6 }],
  [19, { r: 0.4, g: 0.46, b: 0.8 }],
  [28, { r: 0.36, g: 0.42, b: 0.78 }],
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

/**
 * The colors a light can have (D-049). Magic may also light in the petal, sky
 * and water ramps (D-242), each its ramp's light tone made a little brighter.
 */
export const LIGHT_COLORS: Record<Light["color"], Rgb> = {
  warm: { r: 1, g: 0.74, b: 0.42 },
  glow: { r: 0.6, g: 0.92, b: 1 },
  petal: { r: 1, g: 0.62, b: 0.86 },
  sky: { r: 0.68, g: 0.85, b: 1 },
  water: { r: 0.45, g: 0.78, b: 1 },
};

/** A glowing block's light at its cell (glow moss, a geode, v0.7 10.1). */
export interface BlockLight extends Light {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Every glowing block of one chunk (10.1, test 334): drawing only, worked out
 * again when the chunk changes. A glowing block under another block gives no
 * light, since nothing would see it.
 */
export function blockLightsIn(grid: Grid, table: BlockTable, cx: number, cy: number): BlockLight[] {
  const chunk = grid.chunks.get(chunkKey(cx, cy));
  if (!chunk) return [];
  const out: BlockLight[] = [];
  const glows = new Map<number, Light | null>();
  chunk.cells.forEach((number, index) => {
    if (number === 0) return;
    let light = glows.get(number);
    if (light === undefined) {
      light = table.defOf(number)?.light ?? null;
      glows.set(number, light);
    }
    if (!light) return;
    const x = cx * CHUNK_SIZE + (index % CHUNK_SIZE);
    const y = cy * CHUNK_SIZE + (Math.floor(index / CHUNK_SIZE) % CHUNK_SIZE);
    const z = Math.floor(index / (CHUNK_SIZE * CHUNK_SIZE));
    if (z + 1 < ZONE_LAYERS && blockAt(grid, x, y, z + 1) !== 0) return;
    out.push({ x, y, z, value: light.value, color: light.color });
  });
  return out;
}

/** The light a tile entity gives right now, if any. */
export function lightOf(
  def: Pick<TileEntityDef, "components">,
  state: PublicTileEntity["state"],
): Light | null {
  for (const component of def.components) {
    if (component.kind !== "light") continue;
    const working = state.processor?.working === true || state.foundry?.working === true;
    if (component.when === "working" && !working) continue;
    // A lamp lights while its signal is on (v0.6, 5.5).
    if (component.when === "signal" && !(state.signal && state.signal > 0)) continue;
    // A magic piece lights while it is at work (v0.7, 10.1): a flower giving, a pool with Nectar in it.
    if (!nectarWorking(def, state)) continue;
    // A cauldron glows while a brew is stirred, an altar while its ritual runs (10.4, D-254).
    if (hasComponent(def, "cauldron") && !((state.brew?.stirs ?? 0) > 0)) continue;
    if (hasComponent(def, "altar") && !state.ritual) continue;
    return { value: component.value, color: component.color };
  }
  return null;
}

function hasComponent(def: Pick<TileEntityDef, "components">, kind: string): boolean {
  return def.components.some((component) => component.kind === kind);
}

/** Each layer below the feet is this much dimmer and cooler, down to `DEPTH_STEPS` layers. */
const DEPTH: Rgb = { r: 0.87, g: 0.9, b: 0.96 };
export const DEPTH_STEPS = 6;
/** Fog of depth: past this many layers down, each one also drifts toward the blue of the sky. */
const FOG_FROM = 3;
const FOG: Rgb = { r: 0.9, g: 0.95, b: 1 };

/**
 * Height light (D-067): the ground underfoot is a little shaded, and each
 * layer above it is lighter, up to full color `RISE.length - 1` layers up.
 * A tint can only darken, so the ground gives up a little so that what
 * rises above it can stand out.
 */
const RISE = [0.92, 0.96, 1] as const;

/**
 * The shade of a block by how far below or above the ground underfoot it
 * lies, so a drop reads as a drop and a wall as a wall (11.2). `ground` is
 * the layer of the block stood on.
 */
export function depthTint(z: number, ground: number): number {
  return hexOf(depthRgb(z, ground));
}

/**
 * Light comes from above, so a front is a step darker than a top: the two
 * faces of a block read apart even where they are drawn alike, as leaves
 * and logs are (issue 167).
 */
export const FRONT_SHADE = 0.84;

/** The tint of one drawn face: its height light when lighting is full, and a front's shade always. */
export function faceTint(
  face: { kind: string; z: number },
  ground: number,
  shaded: boolean,
): number {
  const light = shaded ? depthRgb(face.z, ground) : { r: 1, g: 1, b: 1 };
  const shade = face.kind === "front" ? FRONT_SHADE : 1;
  return hexOf({ r: light.r * shade, g: light.g * shade, b: light.b * shade });
}

function depthRgb(z: number, ground: number): Rgb {
  const steps = Math.min(DEPTH_STEPS, Math.max(0, ground - z));
  const fog = Math.max(0, steps - FOG_FROM);
  const rise = RISE[Math.min(RISE.length - 1, Math.max(0, z - ground))] ?? 1;
  return {
    r: rise * DEPTH.r ** steps * FOG.r ** fog,
    g: rise * DEPTH.g ** steps * FOG.g ** fog,
    b: rise * DEPTH.b ** steps * FOG.b ** fog,
  };
}

/** How dark the shadow under a thing is at noon. */
export const SHADOW_ALPHA = 0.32;

/**
 * The shadow under a thing at an hour (11.2): longer while the sun is low, at
 * dawn and at dusk, and fainter at night, when only the moon throws it.
 * `stretch` is a share of its width, 1 at noon.
 */
export function shadowAt(minute: number): { stretch: number; alpha: number } {
  const hour = balance.time.dayStartHour + minute / 60;
  const low = Math.max(0, 1 - (hour - 6) / 2, Math.min(1, (hour - 17) / 2));
  const night = Math.min(1, Math.max(0, (hour - 19) / 2));
  return {
    stretch: 1 + 0.5 * Math.min(1, low) * (1 - night),
    alpha: SHADOW_ALPHA * (1 - 0.45 * night),
  };
}

/** A light and the cell it shines from. */
export interface LightCell {
  x: number;
  y: number;
  z: number;
  /** Reach in tiles. */
  value: number;
}

export interface Rect {
  px: number;
  py: number;
  width: number;
  height: number;
}

const key3 = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** The height of an unlit strip, in world pixels. Tops (16) and fronts (12) both start on a multiple of it. */
export const SLICE = 4;

/** The steps light takes: to a neighbor, or across an edge when both cells beside the way are open. */
const STEPS: readonly (readonly [number, number, number])[] = [-1, 0, 1]
  .flatMap((dx) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dz) => [dx, dy, dz] as const)))
  .filter(([dx, dy, dz]) => {
    const axes = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
    return axes === 1 || axes === 2;
  });

/**
 * The cells a light reaches (11.2): it flows from its own cell through
 * everything that is not a full block, and the way it takes counts against
 * its reach. So a wall leaves its far side dark, a gap lets light through,
 * and light bends around a post or the end of a wall but does not get far.
 */
export function floodLight(
  stops: (x: number, y: number, z: number) => boolean,
  from: LightCell,
): Set<string> {
  const reach = from.value + 1.5;
  const far = new Map([[key3(from.x, from.y, from.z), 0]]);
  const queue: [number, number, number][] = [[from.x, from.y, from.z]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y, z] = queue[i] ?? [0, 0, 0];
    const soFar = far.get(key3(x, y, z)) ?? 0;
    for (const [dx, dy, dz] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (nz < 0 || nz > ZONE_LAYERS) continue;
      const across = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) === 2;
      const next = soFar + (across ? Math.SQRT2 : 1);
      const key = key3(nx, ny, nz);
      if (next > reach || next >= (far.get(key) ?? Infinity) || stops(nx, ny, nz)) continue;
      // No squeezing between two blocks that touch at an edge.
      if (
        across &&
        ((dx !== 0 && stops(x + dx, y, z)) ||
          (dy !== 0 && stops(x, y + dy, z)) ||
          (dz !== 0 && stops(x, y, z + dz)))
      ) {
        continue;
      }
      far.set(key, next);
      queue.push([nx, ny, nz]);
    }
  }
  return new Set(far.keys());
}

/** Light is stopped by a full block and by nothing else, and glass lets it through. */
export function stopsLight(
  grid: Grid,
  table: BlockTable,
  x: number,
  y: number,
  z: number,
): boolean {
  const def = table.defOf(blockAt(grid, x, y, z));
  return def?.shape === "cube" && !def.clear;
}

/**
 * The parts of the picture that lie inside a pool of light but that no light
 * reaches: the far side of a wall, the ground behind it, the inside of a
 * closed room. Each is `SLICE` pixels high, a step every top and front edge
 * lands on, and runs along a row are joined. The scene paints them back to the color of the hour.
 *
 * `seen` remembers which cells show at each spot of the picture. Hand the
 * same map in again until a block changes.
 */
export function unlitRects(
  grid: Grid,
  table: BlockTable,
  lights: readonly LightCell[],
  seen = new Map<string, readonly string[] | null>(),
): Rect[] {
  const reached = new Set<string>();
  for (const light of lights) {
    for (const key of floodLight((x, y, z) => stopsLight(grid, table, x, y, z), light)) {
      reached.add(key);
    }
  }
  const rows = new Map<number, Set<number>>();
  for (const light of lights) {
    const { px: cx, py: cy } = worldToPixel(light.x + 0.5, light.y + 0.5, 2 * light.z);
    const radius = (light.value + 0.5) * TILE;
    for (let hy = Math.floor((cy - radius) / SLICE); hy * SLICE < cy + radius; hy++) {
      for (let gx = Math.floor((cx - radius) / TILE); gx * TILE < cx + radius; gx++) {
        const px = gx * TILE + TILE / 2;
        const py = hy * SLICE + SLICE / 2;
        if (Math.hypot(px - cx, py - cy) > radius) continue;
        const spot = `${gx},${hy}`;
        let cells = seen.get(spot);
        if (cells === undefined) {
          const face = faceAt(grid, table, px, py);
          // What a face is lit by: the air it looks into, and its own cell when light passes it.
          cells = face
            ? [
                face.kind === "top"
                  ? key3(face.x, face.y, face.z + 1)
                  : key3(face.x, face.y + 1, face.z),
                ...(stopsLight(grid, table, face.x, face.y, face.z)
                  ? []
                  : [key3(face.x, face.y, face.z)]),
              ]
            : null;
          seen.set(spot, cells);
        }
        // Open sky is another scene: nothing to shade.
        if (!cells || cells.some((cell) => reached.has(cell))) continue;
        const row = rows.get(hy) ?? new Set<number>();
        row.add(gx);
        rows.set(hy, row);
      }
    }
  }
  const rects: Rect[] = [];
  for (const [hy, row] of rows) {
    let run: Rect | null = null;
    for (const gx of [...row].sort((a, b) => a - b)) {
      if (run && run.px + run.width === gx * TILE) run.width += TILE;
      else {
        run = { px: gx * TILE, py: hy * SLICE, width: TILE, height: SLICE };
        rects.push(run);
      }
    }
  }
  return rects;
}
