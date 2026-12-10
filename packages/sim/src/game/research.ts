import {
  checkPuzzle,
  makePuzzle,
  solvePuzzle,
  type AspectDef,
  type Placement,
  type Puzzle,
  type ResearchDef,
} from "@azalea/content";
import type { Draft, ZoneDraft } from "./draft";
import { takeWhere } from "./inventory";
import type { GameLookups } from "./lookups";
import { addXp, conditionHolds, reaches, statOf } from "./skills";
import type { Cell, GameReject, Player, ResearchState } from "./state";

/**
 * Aspectry's research (docs/28-milestone-v0.7-spec.md, 5.6 and 6.5, D-236,
 * D-255). A lens scans a thing once per character for research points; a
 * Research Desk spends them on an entry's hex puzzle, the same puzzle every
 * time for that entry and character; a known entry is copied into a Shared
 * Note that teaches it to whoever reads it.
 */

type Outcome = GameReject | undefined;

const ARCANA = "skill.arcana";
const NONE: ResearchState = { points: {}, known: [], scanned: [] };

/** A character's research, or none begun. */
export function researchOf(player: Pick<Player, "research">): ResearchState {
  return player.research ?? NONE;
}

/** The twelve aspects by id, as the puzzle functions read them. */
export function aspectMap(lookups: Pick<GameLookups, "aspects">): ReadonlyMap<string, AspectDef> {
  return new Map(lookups.aspects.map((def) => [def.id, def]));
}

/** The puzzle of an entry for a character (pure, so the host makes it for the client). */
export function puzzleOf(draft: Draft, entry: ResearchDef, profileId: string): Puzzle {
  const rules = draft.balance.research;
  return makePuzzle(entry, profileId, aspectMap(draft.lookups), {
    radius: rules.radius,
    blocked: rules.blocked,
  });
}

/**
 * The points an entry costs with a layout: its cost by aspect, times the
 * `researchCost` stat (the Arcanist's study), plus one of its aspect for each
 * placed hex.
 */
export function researchCost(
  entry: ResearchDef,
  placements: readonly Placement[],
  mul: number,
): Record<string, number> {
  const cost: Record<string, number> = {};
  for (const one of entry.cost) {
    cost[one.aspect] = (cost[one.aspect] ?? 0) + Math.max(1, Math.round(one.amount * mul));
  }
  for (const one of placements) cost[one.aspect] = (cost[one.aspect] ?? 0) + 1;
  return cost;
}

function setResearch(draft: Draft, player: Player, research: ResearchState): Player {
  const next = { ...player, research };
  draft.setPlayer(next);
  draft.out.push({ type: "research", profileId: player.profileId });
  return next;
}

/** How far a lens reads: its own reach, two more with the Lens upgrades entry. */
function lensReach(draft: Draft, player: Player, reach: number): number {
  const upgraded = researchOf(player).known.includes("research.lens_upgrades");
  return reach + (upgraded ? draft.balance.research.upgradeReach : 0);
}

/**
 * What a scan aimed at a cell reads, nearest first: a creature standing on
 * it, a drop lying on it, a piece, then the block.
 */
function scanTarget(zone: ZoneDraft, cell: Cell): string | undefined {
  const inCell = (x: number, y: number) => Math.floor(x) === cell.x && Math.floor(y) === cell.y;
  const creature = zone.combat.creatures.find((one) => inCell(one.x, one.y));
  if (creature) return creature.def;
  const drop = zone.drops.find((one) => inCell(one.x, one.y));
  if (drop) return drop.stack.item;
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity) return entity.def;
  return zone.blockDef(cell.x, cell.y, cell.z)?.id;
}

/**
 * `scan` with a lens in hand (6.5): the first scan of a thing by a character
 * gives `pointsPerAspect` points for each aspect point it carries, Arcana XP
 * and a count of `scanned`; again, `already_known`. A lens reaches past the
 * hand, measured as the grappling hook is.
 */
export function scan(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  if (use?.kind !== "lens") return "not_allowed";
  const reach = lensReach(draft, player, use.reach);
  const { body } = player;
  const flat = Math.hypot(cell.x + 0.5 - body.x, cell.y + 0.5 - body.y);
  if (flat > reach + 0.5 || Math.abs(cell.z - Math.floor(body.h / 2)) > reach) return "too_far";
  const id = scanTarget(zone, cell);
  if (!id) return "wrong_target";
  const aspects = draft.lookups.aspectsOf(id);
  if (aspects.length === 0) return "wrong_target";
  const state = researchOf(player);
  if (state.scanned.includes(id)) return "already_known";
  const per = draft.balance.research.pointsPerAspect;
  const points = { ...state.points };
  for (const one of aspects) points[one.aspect] = (points[one.aspect] ?? 0) + one.amount * per;
  setResearch(draft, player, { ...state, points, scanned: [...state.scanned, id] });
  addXp(
    draft,
    player.profileId,
    { skill: ARCANA, amount: draft.balance.research.scanXp },
    1,
    "aspectry",
  );
  draft.count("scanned", id);
  return undefined;
}

/** The research desk at a cell, in reach. */
function deskAt(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !def?.tags.includes("research_desk")) return "wrong_target";
  if (!reaches(draft, player, entity)) return "too_far";
  return undefined;
}

/** An entry is open to a character once its needs are known and its condition holds. */
export function entryOpen(draft: Draft, player: Player, entry: ResearchDef): boolean {
  const known = researchOf(player).known;
  if (!entry.needs.every((need) => known.includes(need))) return false;
  return !entry.requires || conditionHolds(draft, entry.requires, player);
}

/**
 * `research` at a Research Desk (6.5). With nothing else it asks for the
 * entry's puzzle; with placements it solves the entry; with `note` it copies
 * a known entry into a Shared Note, for paper and ink.
 */
export function research(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  action: Cell & {
    readonly entry: string;
    readonly placements?: readonly Placement[] | undefined;
    readonly note?: boolean | undefined;
  },
): Outcome {
  const desk = deskAt(draft, player, zone, action);
  if (desk) return desk;
  const entry = draft.lookups.research(action.entry);
  if (!entry) return "wrong_target";
  const state = researchOf(player);
  const known = state.known.includes(entry.id);
  if (action.note) return known ? copyNote(draft, player, entry) : "locked";
  if (!action.placements) {
    draft.out.push({
      type: "researchPuzzle",
      profileId: player.profileId,
      puzzle: puzzleOf(draft, entry, player.profileId),
    });
    return undefined;
  }
  if (known) return "already_known";
  if (!entryOpen(draft, player, entry)) return "locked";
  const mul = statOf(draft, player, ["researchCost"]).mul;
  const cost = researchCost(entry, action.placements, mul);
  if (Object.entries(cost).some(([aspect, n]) => (state.points[aspect] ?? 0) < n)) {
    return "no_points";
  }
  const puzzle = puzzleOf(draft, entry, player.profileId);
  if (!checkPuzzle(puzzle, action.placements, aspectMap(draft.lookups))) return "wrong";
  const points = { ...state.points };
  for (const [aspect, n] of Object.entries(cost)) points[aspect] = (points[aspect] ?? 0) - n;
  learn(draft, player, { ...state, points }, entry.id);
  addXp(
    draft,
    player.profileId,
    { skill: ARCANA, amount: draft.balance.research.entryXp },
    1,
    "aspectry",
  );
  draft.count("researched", entry.id);
  return undefined;
}

function learn(draft: Draft, player: Player, state: ResearchState, entry: string): Player {
  return setResearch(draft, player, { ...state, known: [...state.known, entry] });
}

/** The Shared Note item: the one whose use is `note`. */
function noteItem(draft: Draft): string | undefined {
  return draft.lookups.items.find((item) => item.use?.kind === "note")?.id;
}

/**
 * Copies a known entry into a Shared Note for its paper and ink (6.5), or,
 * `bound` by Wick for Pels (5.1, D-267), for nothing from the bag.
 */
function copyNote(draft: Draft, player: Player, entry: ResearchDef, bound = false): Outcome {
  const item = noteItem(draft);
  if (!item) return "not_allowed";
  if (!bound) {
    const { paper, ink } = draft.balance.research.note;
    const afterPaper = takeWhere(player.inventory, (id) => id === "item.paper", paper);
    const afterInk = afterPaper && takeWhere(afterPaper, (id) => id === "item.ink", ink);
    if (!afterInk) return "missing_items";
    draft.setPlayer({ ...player, inventory: afterInk });
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  draft.give(player.profileId, [{ item, count: 1, inst: { note: entry.id } }]);
  draft.count("notes_copied", entry.id);
  return undefined;
}

/** Wick binds a Shared Note of an entry the character knows (5.1, D-267). */
export function bindNote(draft: Draft, player: Player, entryId: string | undefined): Outcome {
  const entry = entryId ? draft.lookups.research(entryId) : undefined;
  if (!entry) return "wrong_target";
  if (!(player.research?.known ?? []).includes(entry.id)) return "locked";
  return copyNote(draft, player, entry, true);
}

/**
 * A Shared Note read with `use` (6.5): its entry joins the reader's journal,
 * and the note is kept, so it can be passed on. A reader who knows it hears
 * `already_known`.
 */
export function readNote(draft: Draft, player: Player, slot: number): Outcome {
  const stack = player.inventory[slot];
  const inst = stack?.inst;
  const entry = inst && "note" in inst ? draft.lookups.research(inst.note) : undefined;
  if (!entry) return "wrong_target";
  const state = researchOf(player);
  if (state.known.includes(entry.id)) return "already_known";
  learn(draft, player, state, entry.id);
  draft.count("notes_read", entry.id);
  return undefined;
}

/**
 * Quill's hint (5.1): one right hex of an entry's puzzle, from a layout that
 * solves it, told to the character with the puzzle.
 */
export function researchHint(draft: Draft, player: Player, entryId: string | undefined): Outcome {
  const entry = entryId ? draft.lookups.research(entryId) : undefined;
  if (!entry) return "wrong_target";
  if (researchOf(player).known.includes(entry.id)) return "already_known";
  const puzzle = puzzleOf(draft, entry, player.profileId);
  const hint = solvePuzzle(puzzle, aspectMap(draft.lookups))?.[0];
  if (!hint) return "wrong_target";
  draft.out.push({ type: "researchPuzzle", profileId: player.profileId, puzzle, hint });
  return undefined;
}

/** Quill's trade (5.1): `tradeFrom` points of one aspect for one of another. */
export function tradePoints(
  draft: Draft,
  player: Player,
  trade: { readonly from: string; readonly to: string } | undefined,
): Outcome {
  if (!trade || trade.from === trade.to) return "wrong_target";
  if (!draft.lookups.aspect(trade.from) || !draft.lookups.aspect(trade.to)) return "wrong_target";
  const state = researchOf(player);
  const price = draft.balance.research.tradeFrom;
  if ((state.points[trade.from] ?? 0) < price) return "no_points";
  const points = {
    ...state.points,
    [trade.from]: (state.points[trade.from] ?? 0) - price,
    [trade.to]: (state.points[trade.to] ?? 0) + 1,
  };
  setResearch(draft, player, { ...state, points });
  return undefined;
}

/** Dev tools only (section 8): entries known at once, with what they need. */
export function devResearch(draft: Draft, player: Player, entries: readonly string[]): Outcome {
  if (entries.some((id) => !draft.lookups.research(id))) return "wrong_target";
  const state = researchOf(player);
  const known = [...state.known];
  const learn = (id: string) => {
    if (known.includes(id)) return;
    for (const need of draft.lookups.research(id)?.needs ?? []) learn(need);
    known.push(id);
  };
  for (const id of entries) learn(id);
  draft.setPlayer({ ...player, research: { ...state, known } });
  draft.out.push({ type: "research", profileId: player.profileId });
  return undefined;
}
