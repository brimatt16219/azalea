import { SPRITES } from "@azalea/art";
import {
  content,
  checkPuzzle,
  gridHexes,
  hexKey,
  hexNeighbors,
  insideGrid,
  linkedIn,
  type AspectAmount,
  type AspectDef,
  type Hex,
  type Placement,
  type ResearchDef,
  type StringKey,
} from "@azalea/content";
import type { Research } from "@azalea/protocol";
import { researchCost } from "@azalea/sim";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import type { ResearchPuzzle } from "../net/WorldMirror";

/**
 * Aspectry on screen (docs/28-milestone-v0.7-spec.md, 11.1, D-257). Pure, so
 * it is tested without a screen: the journal's rows, the puzzle board's hexes,
 * links and joins, and what a scan or a still would give. The host checks
 * every layout with the same `checkPuzzle` before it spends a point.
 */

/** The twelve aspects by id, as the puzzle functions read them. */
export const ASPECTS: ReadonlyMap<string, AspectDef> = new Map(
  content.aspects.map((def) => [def.id, def as AspectDef]),
);

/** The aspects in the order content lists them: six primals, then six compounds. */
export const ASPECT_ORDER: readonly string[] = content.aspects.map((def) => def.id);

/** The phial of an aspect: its sprite is the aspect's icon on every screen. */
export function phialOf(aspect: string): string | undefined {
  return lookups.items.find(
    (item) => item.tags.includes("phial") && item.aspects?.[0]?.aspect === aspect,
  )?.id;
}

/** The icon of an aspect: its own 10 by 10 drawing (v0.9 row 6d), else its phial's sprite (D-257). */
export function aspectSprite(aspect: string): string {
  const icon = `ui.aspect.${aspect.replace(/^aspect\./, "")}`;
  if (Object.hasOwn(SPRITES, icon)) return icon;
  const phial = phialOf(aspect);
  return (phial ? lookups.item(phial)?.sprite : undefined) ?? "item.phial";
}

/** The aspect's name. */
export function aspectName(aspect: string): string {
  const def = ASPECTS.get(aspect);
  return def ? t(def.name as StringKey) : aspect;
}

/** The ramp an aspect is colored in on the board. */
export function aspectRamp(aspect: string): string {
  return ASPECTS.get(aspect)?.ramp ?? "ink";
}

/** "Flame 2, Air 1": a list of aspects with their amounts. */
export function aspectsText(list: readonly AspectAmount[]): string {
  return list.map((one) => `${aspectName(one.aspect)} ${one.amount}`).join(", ");
}

/** The name of anything a lens can read: an item, a piece, a block or a creature. */
export function thingName(id: string): string {
  const def =
    lookups.item(id) ?? lookups.tileEntityDef(id) ?? lookups.blockDef(id) ?? lookups.creature(id);
  return def ? t(def.name as StringKey) : id;
}

/** The things scanned since the last look, in the order they were scanned. */
export function newlyScanned(before: Research, after: Research): string[] {
  const seen = new Set(before.scanned);
  return after.scanned.filter((id) => !seen.has(id));
}

/** The entries learned since the last look. */
export function newlyKnown(before: Research, after: Research): string[] {
  return after.known.filter((id) => !before.known.includes(id));
}

/** What a scan of a thing gives: its aspects, each worth `pointsPerAspect` a point. */
export function scanGives(id: string, perAspect: number): AspectAmount[] {
  return lookups
    .aspectsOf(id)
    .map((one) => ({ aspect: one.aspect, amount: one.amount * perAspect }));
}

export type JournalState = "known" | "open" | "locked";

export interface JournalRow {
  def: ResearchDef;
  state: JournalState;
  /** For a locked entry, the entries it still waits for. */
  waits: readonly string[];
}

/** The Field Journal: known entries first, then those open to study, then the rest. */
export function journalRows(research: Research): JournalRow[] {
  const known = new Set(research.known);
  const rows = content.research.map((entry): JournalRow => {
    const def = entry as ResearchDef;
    const waits = def.needs.filter((need) => !known.has(need));
    const state: JournalState = known.has(def.id)
      ? "known"
      : waits.length === 0
        ? "open"
        : "locked";
    return { def, state, waits };
  });
  const order: Record<JournalState, number> = { open: 0, known: 1, locked: 2 };
  return rows.sort((a, b) => order[a.state] - order[b.state]);
}

/** The points an entry costs with a layout, as the host counts them (D-255). */
export function entryCost(entry: ResearchDef, placements: readonly Placement[]): AspectAmount[] {
  const cost = researchCost(entry, placements, 1);
  return ASPECT_ORDER.filter((id) => (cost[id] ?? 0) > 0).map((aspect) => ({
    aspect,
    amount: cost[aspect] ?? 0,
  }));
}

/** The aspects an entry's layout costs more of than we hold. */
export function shortOf(cost: readonly AspectAmount[], points: Research["points"]): string[] {
  return cost.filter((one) => (points[one.aspect] ?? 0) < one.amount).map((one) => one.aspect);
}

// The puzzle board

/** What is on a hex of the board. */
export type HexLook =
  | { kind: "end"; aspect: string }
  | { kind: "placed"; aspect: string }
  | { kind: "blocked" }
  | { kind: "free" };

export interface BoardHex extends Hex {
  key: string;
  look: HexLook;
  /** Joined to the first end through linked neighbours. */
  joined: boolean;
  /** Quill's hint is for this hex, and it is not yet taken. */
  hint: string | null;
  /** The hex's middle, in board pixels, with its row for the pad's order. */
  cx: number;
  cy: number;
}

export interface BoardLink {
  from: { cx: number; cy: number };
  to: { cx: number; cy: number };
  joined: boolean;
}

export interface Board {
  hexes: BoardHex[];
  links: BoardLink[];
  width: number;
  height: number;
  solved: boolean;
}

/** A pointy-topped hex's middle, for axial q and r, with the grid's middle at 0, 0. */
export function hexCenter(hex: Hex, size: number): { x: number; y: number } {
  return { x: size * Math.sqrt(3) * (hex.q + hex.r / 2), y: size * 1.5 * hex.r };
}

/** The hexes joined to the first end through linked neighbours, by key. */
export function joinedHexes(
  puzzle: Pick<ResearchPuzzle, "ends">,
  placements: readonly Placement[],
): Set<string> {
  const linked = linkedIn(ASPECTS);
  const taken = new Map<string, string>();
  for (const end of puzzle.ends) taken.set(hexKey(end), end.aspect);
  for (const one of placements) taken.set(hexKey(one), one.aspect);
  const first = puzzle.ends[0];
  const seen = new Set<string>();
  if (!first) return seen;
  seen.add(hexKey(first));
  const queue: Hex[] = [first];
  while (queue.length > 0) {
    const hex = queue.shift() as Hex;
    const aspect = taken.get(hexKey(hex)) as string;
    for (const next of hexNeighbors(hex)) {
      const key = hexKey(next);
      const there = taken.get(key);
      if (there === undefined || seen.has(key) || !linked(aspect, there)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return seen;
}

/**
 * The board as it is drawn: every hex with what is on it and whether it is
 * joined, a line between each two neighbours whose aspects are linked, and
 * whether the layout solves the puzzle (the shared `checkPuzzle`).
 */
export function boardOf(
  puzzle: ResearchPuzzle,
  placements: readonly Placement[],
  size: number,
): Board {
  const ends = new Map(puzzle.ends.map((end) => [hexKey(end), end.aspect]));
  const placed = new Map(placements.map((one) => [hexKey(one), one.aspect]));
  const blocked = new Set(puzzle.blocked.map(hexKey));
  const joined = joinedHexes(puzzle, placements);
  const hint = puzzle.hint;
  const reach = size * Math.sqrt(3) * puzzle.radius + size;
  const width = Math.ceil(2 * reach);
  const height = Math.ceil(2 * (size * 1.5 * puzzle.radius + size));
  const hexes = gridHexes(puzzle.radius).map((hex): BoardHex => {
    const key = hexKey(hex);
    const end = ends.get(key);
    const mine = placed.get(key);
    const look: HexLook =
      end !== undefined
        ? { kind: "end", aspect: end }
        : mine !== undefined
          ? { kind: "placed", aspect: mine }
          : blocked.has(key)
            ? { kind: "blocked" }
            : { kind: "free" };
    const center = hexCenter(hex, size);
    const hinted = hint && hexKey(hint) === key && look.kind === "free" ? hint.aspect : null;
    return {
      ...hex,
      key,
      look,
      joined: joined.has(key),
      hint: hinted,
      cx: center.x + width / 2,
      cy: center.y + height / 2,
    };
  });
  const byKey = new Map(hexes.map((hex) => [hex.key, hex]));
  const aspectAt = (hex: BoardHex) =>
    hex.look.kind === "end" || hex.look.kind === "placed" ? hex.look.aspect : null;
  const linked = linkedIn(ASPECTS);
  const links: BoardLink[] = [];
  for (const hex of hexes) {
    const aspect = aspectAt(hex);
    if (!aspect) continue;
    for (const next of hexNeighbors(hex)) {
      const other = byKey.get(hexKey(next));
      // Each pair once: from the hex that comes first in the grid's order.
      if (!other || other.key <= hex.key || !insideGrid(next, puzzle.radius)) continue;
      const there = aspectAt(other);
      if (!there || !linked(aspect, there)) continue;
      links.push({
        from: { cx: hex.cx, cy: hex.cy },
        to: { cx: other.cx, cy: other.cy },
        joined: hex.joined && other.joined,
      });
    }
  }
  return { hexes, links, width, height, solved: checkPuzzle(puzzle, placements, ASPECTS) };
}

/**
 * A press on a hex with an aspect picked: a free hex takes it, a hex we
 * placed on is taken back (or given the new aspect), an end or a blocked hex
 * stays as it is.
 */
export function pressHex(
  puzzle: ResearchPuzzle,
  placements: readonly Placement[],
  hex: Hex,
  aspect: string | null,
): Placement[] {
  const key = hexKey(hex);
  if (puzzle.ends.some((end) => hexKey(end) === key)) return [...placements];
  if (puzzle.blocked.some((one) => hexKey(one) === key)) return [...placements];
  if (!insideGrid(hex, puzzle.radius)) return [...placements];
  const there = placements.find((one) => hexKey(one) === key);
  const rest = placements.filter((one) => hexKey(one) !== key);
  if (there && (aspect === null || there.aspect === aspect)) return rest;
  if (!aspect) return rest;
  return [...rest, { q: hex.q, r: hex.r, aspect }];
}

/** The aspects linked to one: its parents and what it is a parent of. */
export function linksOf(aspect: string): string[] {
  const linked = linkedIn(ASPECTS);
  return ASPECT_ORDER.filter((other) => other !== aspect && linked(aspect, other));
}

/** How many segments the instability dial has: one a point, 0 to 10 (11.1). */
export const DIAL_SEGMENTS = 10;

export type DialMood = "calm" | "restless" | "wild";

/**
 * An infusion's instability as the altar's dial shows it (11.1, D-258): the
 * segments lit (a part of a point lights its segment), the value to one
 * place, and a word for the mood, so the dial reads without its colors.
 */
export function dialOf(instability: number): {
  lit: number;
  value: string;
  mood: DialMood;
} {
  const clamped = Math.min(DIAL_SEGMENTS, Math.max(0, instability));
  const lit = Math.max(0, Math.min(DIAL_SEGMENTS, Math.ceil(clamped - 1e-9)));
  const value = (Math.round(clamped * 10) / 10).toString();
  const mood: DialMood = clamped <= 0 ? "calm" : clamped <= 3 ? "restless" : "wild";
  return { lit, value, mood };
}
