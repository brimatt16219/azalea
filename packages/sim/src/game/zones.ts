import { releaseBugs } from "./bugs";
import { releaseCompanion, restCreatures } from "./combat";
import { throughShortcut } from "./dungeons";
import { HOME_ZONE } from "@azalea/content";
import { bodyAt } from "../movement";
import type { LinkEnd } from "../world/tileEntities";
import { closeContainer } from "./actions";
import { catchUpZone } from "./days";
import { landEmpty } from "./sky";
import { endRun, withoutBoons } from "./eddy";
import { solveNectar } from "./nectar";
import type { Draft, ZoneDraft } from "./draft";
import type { Cell, GameReject, Player } from "./state";

/**
 * Second zones (docs/25-milestone-v0.4-spec.md, 3.2, D-110). A zone other
 * than home freezes when its last player leaves it: nothing in it runs, and
 * when someone comes back every timer in it waits out the gap. Home always
 * runs while the world does, since the calendar, the villagers and the crates
 * live there.
 */

/** Freezes a zone that nobody is in any more. Home never freezes. */
export function freezeIfEmpty(draft: Draft, zoneId: string): void {
  if (zoneId === HOME_ZONE) return;
  const zone = draft.zone(zoneId);
  if (!zone || zone.pausedAt !== undefined) return;
  if (draft.sortedPlayers(zoneId).length > 0) return;
  // A boat in the sky with nobody aboard lands (v0.5, 3.3).
  if (zone.voyage) {
    landEmpty(draft, zone);
    return;
  }
  // An Eddy run with nobody left in it ends (5.10).
  if (zone.eddy) {
    endRun(draft, zone);
    return;
  }
  zone.pausedAt = draft.tick;
  zone.dirty = true;
  // Creatures of rooms not cleared heal and go home (D-095).
  restCreatures(zone);
  // Bugs are never kept (v0.8, 5.11).
  releaseBugs(zone);
}

/** Wakes a frozen zone for someone who walks in: its timers wait out the time it was frozen. */
export function thaw(draft: Draft, zoneId: string): void {
  const zone = draft.zone(zoneId);
  if (!zone || zone.pausedAt === undefined) return;
  const gap = draft.tick - zone.pausedAt;
  // A biome island's crops and machines catch up, as banked time (v0.5, 6.5).
  if (zone.island) catchUpZone(draft, zone, gap);
  else if (gap > 0) zone.pushLater(gap, true);
  zone.pausedAt = undefined;
  zone.dirty = true;
  // Its Nectar is read again from the events the gap pushed later (v0.7, 6.2).
  solveNectar(draft, zone);
}

/** Where a link in this cell leads, if it leads anywhere. */
export function linkAt(zone: ZoneDraft, cell: Cell): LinkEnd | null {
  return zone.entity(cell.x, cell.y, cell.z)?.state.link?.to ?? null;
}

/**
 * `travel`: the player uses a gangplank (or any link) in reach and comes out
 * at its far end. Something under way in their hands has to finish first.
 * An open chest closes behind them.
 */
export function travel(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity?.state.fixture?.shortcut) {
    const shut = throughShortcut(draft, zone, entity);
    if (shut) return shut;
  }
  const to = linkAt(zone, cell);
  if (!to) return "not_allowed";
  const there = draft.zone(to.zoneId);
  if (!there || !inside(there, to)) return "not_allowed";
  if (player.activity || player.fishing || player.craftGame || player.lying) return "busy";
  moveToZone(draft, closeContainer(draft, player), to);
  return undefined;
}

/** Puts a player at a spot in another zone (or the same one), freezing and waking zones on the way. */
export function moveToZone(draft: Draft, player: Player, to: LinkEnd): void {
  const from = player.zoneId;
  thaw(draft, to.zoneId);
  // Out of an Eddy run, its boons stay behind (5.10).
  const leaving =
    from !== to.zoneId && draft.zone(from)?.eddy ? withoutBoons(draft, player) : player;
  draft.setPlayer({
    ...leaving,
    zoneId: to.zoneId,
    body: bodyAt(to.x, to.y, to.h),
    breaking: null,
  });
  if (from !== to.zoneId) {
    // A companion leaves the dungeon with their player (call 40).
    if (from !== HOME_ZONE) releaseCompanion(draft, player.profileId);
    freezeIfEmpty(draft, from);
    draft.out.push({ type: "zoneChanged", profileId: player.profileId, from, to: to.zoneId });
  }
}

/** True when a link (a gangplank) is within the player's reach. */
export function linkNear(draft: Draft, zone: ZoneDraft, player: Player): boolean {
  const reach = draft.balance.player.reach;
  for (const entity of zone.tileEntities.values()) {
    if (!entity.state.link) continue;
    const dx = entity.x + 0.5 - player.body.x;
    const dy = entity.y + 0.5 - player.body.y;
    if (Math.hypot(dx, dy) <= reach) return true;
  }
  return false;
}

function inside(zone: ZoneDraft, at: LinkEnd): boolean {
  const { minX, minY, maxX, maxY } = zone.bounds;
  return at.x >= minX && at.x < maxX + 1 && at.y >= minY && at.y < maxY + 1;
}
