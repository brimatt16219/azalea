import { columnOf, layoutOf } from "@azalea/content";
import type { DungeonView } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * Starwatch as the client reads it (docs/30-milestone-v0.9-spec.md, 5.8, D-370,
 * D-371): the constellation a shifting boss stands in and the one it has opened,
 * and the constellation painted over a trace plate. Pure, so it is tested
 * without a scene. The host still judges every trace.
 */

/** A shifting boss's sky: the constellation it stands in, and the one open to a trace until a tick. */
export interface BossSky {
  readonly constellation: string;
  readonly open: string | null;
  readonly untilTick: number;
}

/** The synced `constellation|open@untilTick` (D-370), or null for a boss that does not shift. */
export function parseBossSky(text: string | undefined): BossSky | null {
  if (!text) return null;
  const [constellation = "", open = ""] = text.split("|");
  if (!constellation) return null;
  const [id = "", until = ""] = open.split("@");
  const untilTick = Number(until);
  return id && Number.isFinite(untilTick)
    ? { constellation, open: id, untilTick }
    : { constellation, open: null, untilTick: 0 };
}

/** Whole seconds left of an opening at a tick, 0 once it has closed. */
export function openSecondsLeft(sky: BossSky, tick: number, tickMs: number): number {
  if (!sky.open) return 0;
  return Math.max(0, Math.ceil(((sky.untilTick - tick) * tickMs) / 1000));
}

/** The constellation painted over the trace plate at a cell of the dungeon we are in (5.8). */
export function plateConstellation(
  view: DungeonView | null,
  cell: { readonly x: number; readonly y: number },
): string | undefined {
  const def = view ? lookups.dungeon(view.dungeon) : undefined;
  if (!def) return undefined;
  for (const placed of layoutOf(def, lookups.room)) {
    const ry = cell.y - placed.y;
    const rx = cell.x - placed.x;
    const row = placed.def.rows[ry];
    const char = row?.[rx];
    if (char === undefined) continue;
    const column = columnOf(placed.def, char);
    if (typeof column === "object" && column.constellation) return column.constellation;
  }
  return undefined;
}

/** What our own character has, counted for the moments of v0.9 (10.4, D-371). */
export interface SelfCounts {
  readonly traced: number;
  readonly attuned: string | null;
  readonly glyphs: number;
  readonly bound: number;
  readonly golems: number;
}

/**
 * The set pieces our own moments play at our feet, from our counts before and
 * after a change: a constellation traced, an attunement, a glyph learned, a
 * familiar bound, a golem built. Nothing the first time the counts are seen,
 * so a join never replays an old moment.
 */
export function selfSetPieces(before: SelfCounts | undefined, after: SelfCounts): string[] {
  if (!before) return [];
  const out: string[] = [];
  if (after.attuned && after.attuned !== before.attuned) out.push("fx.attune");
  else if (after.traced > before.traced) out.push("fx.trace_done");
  if (after.glyphs > before.glyphs) out.push("fx.glyph_learn");
  if (after.bound > before.bound) out.push("fx.familiar_bind");
  if (after.golems > before.golems) out.push("fx.golem_wake");
  return out;
}
