import { columnOf, layoutOf, type RoomAir, type RoomDef } from "@azalea/content";
import type { DungeonView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";
import { aspectSprite } from "../ui/research";

/**
 * Wisteria Reach as the client draws it (docs/28-milestone-v0.7-spec.md, 5.10
 * and 10, D-268): the aspect over each lock and well, the reagent over each
 * shelf, and the Unraveled's strands turning round it. Pure, so it is tested
 * without a scene. Drawing only: the host decides everything.
 */

/** A strand of the Unraveled or a thread wisp: its aspect, and whether a shot has undone it. */
export interface Strand {
  readonly aspect: string;
  readonly undone: boolean;
}

/** The synced strands (`~` before one undone, D-266), in order. */
export function parseStrands(text: string | undefined): Strand[] {
  if (!text) return [];
  return text
    .split(",")
    .filter((one) => one.length > 0)
    .map((one) =>
      one.startsWith("~") ? { aspect: one.slice(1), undone: true } : { aspect: one, undone: false },
    );
}

/** How far the strands turn from the middle of their creature, in pixels, and how long a turn takes. */
export const STRAND_ORBIT = { radius: 14, periodMs: 4800 } as const;

/**
 * Where strand `i` of `count` is drawn, in whole pixels from the middle of its
 * creature: evenly round a slow circle, flattened as the view is, and still
 * at its place on the circle when less motion is asked for.
 */
export function strandSpot(
  i: number,
  count: number,
  timeMs: number,
  moving: boolean,
): { dx: number; dy: number } {
  const turn = moving ? (timeMs % STRAND_ORBIT.periodMs) / STRAND_ORBIT.periodMs : 0;
  const angle = 2 * Math.PI * (turn + i / Math.max(1, count)) - Math.PI / 2;
  return {
    dx: Math.round(Math.cos(angle) * STRAND_ORBIT.radius),
    dy: Math.round(Math.sin(angle) * STRAND_ORBIT.radius * 0.6),
  };
}

/** A mark over a piece of the map: what it asks for or gives, as an item's sprite. */
export interface PieceMark {
  readonly kind: "lock" | "well" | "shelf";
  /** The piece's cell. */
  readonly x: number;
  readonly y: number;
  readonly sprite: string;
}

/** The sprite of what a species gives when picked: its crop or flower item. */
function cropSprite(species: string): string | undefined {
  const name = species.slice("species.".length);
  return (lookups.item(`item.${name}`) ?? lookups.item(`item.${name}_seeds`))?.sprite;
}

/**
 * The marks of the dungeon we are in (5.10): over each aspect lock and well its
 * aspect's phial, over each reagent shelf what it gives, read from the map's
 * legend as the host reads them.
 */
export function pieceMarks(view: DungeonView | null): PieceMark[] {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!def) return [];
  const out: PieceMark[] = [];
  for (const placed of layoutOf(def, lookups.room)) {
    placed.def.rows.forEach((row, ry) =>
      [...row].forEach((char, rx) => {
        const column = columnOf(placed.def, char);
        if (typeof column !== "object" || !column.te) return;
        const role = lookups
          .tileEntityDef(column.te)
          ?.components.find((one) => one.kind === "fixture");
        if (role?.kind !== "fixture") return;
        const at = { x: placed.x + rx, y: placed.y + ry };
        if ((role.role === "aspect_lock" || role.role === "jar_source") && column.aspect) {
          const kind = role.role === "aspect_lock" ? "lock" : "well";
          out.push({ kind, ...at, sprite: aspectSprite(column.aspect) });
        } else if (role.role === "reagent" && column.gives) {
          const sprite = lookups.item(column.gives)?.sprite;
          if (sprite) out.push({ kind: "shelf", ...at, sprite });
        } else if (
          (role.role === "cross_lock" || role.role === "pollen_source") &&
          column.species
        ) {
          // The Ark's seed locks and pollen blooms show their crop (v0.8, 5.15).
          const sprite = cropSprite(column.species);
          const kind = role.role === "cross_lock" ? "lock" : "well";
          if (sprite) out.push({ kind, ...at, sprite });
        }
      }),
    );
  }
  return out;
}

type RoomLook = NonNullable<RoomDef["look"]>;
type Placed = ReturnType<typeof layoutOf>[number];

const placedOf = new Map<string, Placed[]>();

/** A dungeon's rooms where they lie, worked out once. */
function roomsOf(dungeonId: string): Placed[] {
  const cached = placedOf.get(dungeonId);
  if (cached) return cached;
  const def = lookups.dungeon(dungeonId);
  const placed = def ? layoutOf(def, lookups.room) : [];
  placedOf.set(dungeonId, placed);
  return placed;
}

/** How the room under a world point looks (10.2, 10.5, D-269), if it says. */
export function roomLookAt(dungeonId: string | null, x: number, y: number): RoomLook | undefined {
  if (!dungeonId) return undefined;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  return roomsOf(dungeonId).find(
    (one) => cx >= one.x && cy >= one.y && cx < one.x + one.w && cy < one.y + one.h,
  )?.def.look;
}

/** A light darkened by a room's `dim` (10.5): the dark is part of the look there, by day too. */
export function dimmed<T extends { r: number; g: number; b: number }>(color: T, dim: number): T {
  const keep = 1 - Math.min(0.7, Math.max(0, dim));
  return { ...color, r: color.r * keep, g: color.g * keep, b: color.b * keep };
}

/** A whole number from a cell, the same on every client. */
function hashCell(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A small sprite scattered on a room's open ground (10.2): drawing only, it never blocks. */
export interface Decor {
  readonly x: number;
  readonly y: number;
  readonly sprite: string;
  /** Up to 3 pixels off the middle of its cell, so a scatter never reads as a grid. */
  readonly dx: number;
  readonly dy: number;
}

/**
 * Every decor of a dungeon's map (10.2): on a room's plain ground (`.`), by a
 * hash of the cell against the room's density, its look picked by another
 * hash, never on a cell that holds a chest, a link or a captive. The scene
 * still leaves out a cell something stands on.
 */
export function decorOf(dungeonId: string | null): Decor[] {
  if (!dungeonId) return [];
  const out: Decor[] = [];
  for (const placed of roomsOf(dungeonId)) {
    const decor = placed.def.look?.decor;
    if (!decor) continue;
    const taken = new Set<string>([
      ...(placed.def.chests ?? []).map((one) => `${one.at[0]},${one.at[1]}`),
      ...(placed.def.links ?? []).map((one) => `${one.at[0]},${one.at[1]}`),
      ...(placed.def.captive?.at
        ? [`${placed.def.captive.at[0]},${placed.def.captive.at[1]}`]
        : []),
    ]);
    placed.def.rows.forEach((row, ry) =>
      [...row].forEach((char, rx) => {
        if (char !== "." || taken.has(`${rx},${ry}`)) return;
        const x = placed.x + rx;
        const y = placed.y + ry;
        const roll = hashCell(x, y, 1);
        if ((roll % 10000) / 10000 >= decor.density) return;
        const pick = hashCell(x, y, 2);
        const sprite = decor.sprites[pick % decor.sprites.length];
        if (!sprite) return;
        out.push({ x, y, sprite, dx: ((pick >>> 8) % 7) - 3, dy: ((pick >>> 12) % 5) - 2 });
      }),
    );
  }
  return out;
}

/** The sprite each air drifts as (10.2), engine particles until Dotquill draws its motes. */
export const AIR_SPRITES: Readonly<Record<RoomAir, readonly string[]>> = {
  petals: ["fx.glint@nectar"],
  fireflies: ["fx.glint@sun", "fx.glint"],
  glints: ["fx.glint", "fx.glint@chime"],
  pages: ["fx.glint@ash"],
  threads: ["fx.glint@nectar", "fx.glint@dew", "fx.glint@sun"],
};

/** How many motes of air are in view at once: fewer on a low lighting setting. */
export const AIR_MOTES = { full: 18, low: 8 } as const;

/** One mote of a room's air at a moment, in view pixels over the rect, with its alpha. */
export interface AirMote {
  readonly px: number;
  readonly py: number;
  readonly alpha: number;
  readonly sprite: string;
}

/**
 * Mote `i` of an air at a time (10.2), worked out from the time alone so
 * nothing is kept: each lives a cycle of a few seconds at a place picked by a
 * hash of its cycle, fades in and out, and moves by its kind. Petals and pages
 * drift down and sideways, fireflies wander and blink, glints wink in place and
 * threads rise.
 */
export function airMote(
  air: RoomAir,
  i: number,
  timeMs: number,
  rect: { left: number; top: number; width: number; height: number },
): AirMote {
  const lifeMs = air === "glints" ? 1800 : 5200;
  const shifted = timeMs + i * 977;
  const cycle = Math.floor(shifted / lifeMs);
  const t = (shifted % lifeMs) / lifeMs;
  const seed = hashCell(i, cycle, 3);
  const x0 = rect.left + ((seed % 1000) / 1000) * rect.width;
  const y0 = rect.top + (((seed >>> 10) % 1000) / 1000) * rect.height;
  const sprites = AIR_SPRITES[air];
  const sprite = sprites[(seed >>> 20) % sprites.length] ?? "fx.glint";
  const fade = Math.min(1, t * 4, (1 - t) * 4);
  const wave = Math.sin(t * Math.PI * 2 + (seed % 7));
  switch (air) {
    case "petals":
    case "pages":
      return { px: x0 + t * 28 + wave * 6, py: y0 + t * 40, alpha: fade * 0.9, sprite };
    case "fireflies": {
      const blink = 0.4 + 0.6 * Math.abs(Math.sin(t * Math.PI * 3));
      return {
        px: x0 + wave * 10,
        py: y0 + Math.cos(t * Math.PI * 2) * 6,
        alpha: fade * blink,
        sprite,
      };
    }
    case "glints":
      return { px: x0, py: y0, alpha: Math.sin(t * Math.PI), sprite };
    case "threads":
      return { px: x0 + wave * 4, py: y0 - t * 30, alpha: fade * 0.7, sprite };
  }
}
