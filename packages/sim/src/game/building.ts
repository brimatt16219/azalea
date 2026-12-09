import { cellKey } from "../world/grid";
import { place } from "./actions";
import { trowelReaches } from "./callingTools";
import type { Draft, ZoneDraft } from "./draft";
import type { Cell, GameAction, GameReject, Placement, Player } from "./state";

/**
 * Build mode (docs/24-milestone-v0.3-spec.md, 6.12). A stroke places the held
 * block along a line or over a rectangle on one layer, each cell checked as a
 * normal place, in order, until the player runs out. Every placement, from a
 * stroke or a plain tap, goes on its player's undo list, and undo takes the
 * newest one back while its cell still holds what was placed.
 */

type Outcome = GameReject | undefined;
type BuildLine = Extract<GameAction, { type: "buildLine" }>;

/**
 * The cells of a stroke, in the order they are placed: a line from `from` to
 * `to` (in any direction, up and down included), or every cell of the
 * rectangle between them, row by row from the `from` corner. A rectangle
 * lies on one layer, so its corners must share a z: null otherwise.
 */
export function strokeCells(from: Cell, to: Cell, shape: "line" | "rect"): Cell[] | null {
  if (shape === "rect") {
    if (from.z !== to.z) return null;
    const stepX = Math.sign(to.x - from.x) || 1;
    const stepY = Math.sign(to.y - from.y) || 1;
    const cells: Cell[] = [];
    for (let y = from.y; y !== to.y + stepY; y += stepY) {
      for (let x = from.x; x !== to.x + stepX; x += stepX) cells.push({ x, y, z: from.z });
    }
    return cells;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const cell = {
      x: from.x + Math.round(dx * t),
      y: from.y + Math.round(dy * t),
      z: from.z + Math.round(dz * t),
    };
    const key = cellKey(cell.x, cell.y, cell.z);
    if (seen.has(key)) continue;
    seen.add(key);
    cells.push(cell);
  }
  return cells;
}

/** `buildLine`: as many of the stroke's cells as the player holds blocks for. */
export function buildLine(draft: Draft, player: Player, zone: ZoneDraft, a: BuildLine): Outcome {
  const cells = strokeCells(a.from, a.to, a.shape);
  if (!cells) return "wrong_target";
  if (cells.length > draft.balance.buildMode.maxPerStroke) return "not_allowed";
  const item = player.inventory[a.slot]?.item;
  if (!item || !draft.lookups.item(item)?.places) return "wrong_target";

  // The Mason's trowel (v0.7, 5.1, D-245): a stroke of up to 32 that starts in
  // reach lays every cell, however far, with the same rules as a place.
  const far = trowelReaches(draft, player, cells);

  let placed = 0;
  const skipped: (Cell & { reason: GameReject })[] = [];
  for (const cell of cells) {
    const now = draft.player(player.profileId) ?? player;
    // The stroke goes on from another stack of the same thing when the first runs out.
    const slot =
      now.inventory[a.slot]?.item === item
        ? a.slot
        : now.inventory.findIndex((stack) => stack?.item === item);
    if (slot < 0) {
      skipped.push({ ...cell, reason: "missing_items" });
      continue;
    }
    const reason = place(
      draft,
      now,
      zone,
      {
        type: "place",
        profileId: player.profileId,
        slot,
        ...cell,
        ...(a.facing ? { facing: a.facing } : {}),
        ...(a.reachFrom ? { reachFrom: a.reachFrom } : {}),
      },
      !far,
    );
    if (reason) skipped.push({ ...cell, reason });
    else placed += 1;
  }
  // Nothing placed is a refusal, with the reason of the first cell.
  if (placed === 0) return skipped[0]?.reason ?? "missing_items";
  draft.out.push({ type: "built", profileId: player.profileId, placed, skipped });
  return undefined;
}

/** Puts a placement on its player's undo list, dropping the oldest past `undoDepth`. */
export function remember(
  draft: Draft,
  profileId: string,
  zone: ZoneDraft,
  cell: Cell,
  item: string,
  block: string | null,
): void {
  const player = draft.player(profileId);
  if (!player) return;
  const entity = block === null ? zone.entity(cell.x, cell.y, cell.z) : undefined;
  const done: Placement = {
    zoneId: zone.id,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    item,
    block,
    entity: entity ? JSON.stringify(entity) : null,
    tick: draft.tick,
  };
  const depth = draft.balance.buildMode.undoDepth;
  draft.setPlayer({ ...player, placed: [...player.placed, done].slice(-depth) });
}

/**
 * `undoPlace`: takes back the newest placement in the player's zone, into
 * their bag (or at their feet when it is full). A placement whose cell no
 * longer holds what was placed is passed over: someone changed it. A block
 * with something standing on it, or a tile entity that is no longer as it
 * was placed (a chest with things in it, a sapling that grew), is refused and
 * stays on the list, so nothing is ever lost and the player can clear it and
 * try again.
 */
export function undoPlace(draft: Draft, player: Player): Outcome {
  const zone = draft.zone(player.zoneId);
  if (!zone) return "nothing_to_undo";
  let placed = player.placed;
  for (;;) {
    const index = placed.findLastIndex((done) => done.zoneId === player.zoneId);
    const done = placed[index];
    if (!done) return "nothing_to_undo";
    const rest = placed.filter((_, at) => at !== index);
    const { x, y, z } = done;
    if (done.block !== null) {
      if (zone.blockId(x, y, z) !== done.block) {
        placed = rest;
        continue;
      }
      if (zone.entity(x, y, z + 1)) return "supports_something";
      draft.setPlayer({ ...player, placed: rest });
      zone.removeBlock(x, y, z);
    } else {
      const there = zone.entity(x, y, z);
      if (!there) {
        placed = rest;
        continue;
      }
      if (JSON.stringify(there) !== done.entity) return "not_empty";
      draft.setPlayer({ ...player, placed: rest });
      zone.removeEntity(x, y, z);
    }
    draft.give(player.profileId, draft.stacksOf(done.item, 1));
    return undefined;
  }
}
