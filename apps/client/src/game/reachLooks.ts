import { columnOf, layoutOf } from "@azalea/content";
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
        }
      }),
    );
  }
  return out;
}
