import { carries } from "./callingTools";
import type { Draft, ZoneDraft } from "./draft";
import { fixtureRole, roomAt, roomsOf } from "./dungeons";
import type { Player } from "./state";
import { markedSpot } from "./treasure";

/**
 * The Wayfarer's compass (docs/28-milestone-v0.7-spec.md, 5.1, D-247):
 * carried, it points to the nearest thing on the island its character stands
 * on that they have not found. A landmark nobody has reached, a chest they
 * have not opened (chests are each character's own, D-203, and relics lie in
 * them), a camp never cleared and a marked treasure not yet dug. Only the
 * floor the character is on counts, since floors lie side by side (D-109).
 */

/** A spot the compass points to, the middle of its cell. */
export interface CompassTarget {
  readonly x: number;
  readonly y: number;
}

export function compassTarget(draft: Draft, player: Player): CompassTarget | null {
  if (!carries(draft, player, "compass")) return null;
  const zone = draft.zone(player.zoneId);
  return zone ? nearestUnfound(draft, zone, player) : null;
}

/**
 * Once a second: where each character's compass points, told to them when it
 * changes. Points are whole cells' middles, so walking about never resends one.
 */
export function compassTick(draft: Draft): void {
  if (draft.tick % 20 !== 0) return;
  for (const player of draft.sortedPlayers()) {
    const target = compassTarget(draft, player);
    const was = player.compass;
    if (was?.x === target?.x && was?.y === target?.y) continue;
    const rest = { ...player };
    delete (rest as { compass?: CompassTarget }).compass;
    draft.setPlayer(target ? { ...rest, compass: target } : rest);
    draft.out.push({ type: "compass", profileId: player.profileId, target });
  }
}

function nearestUnfound(draft: Draft, zone: ZoneDraft, player: Player): CompassTarget | null {
  const id = zone.island;
  const island = id ? draft.lookups.island(id) : undefined;
  const entry = id ? draft.islands[id] : undefined;
  const dungeon = island ? draft.lookups.dungeon(island.dungeon) : undefined;
  if (!island || !entry || !dungeon) return null;
  const rooms = roomsOf(dungeon, draft.lookups);
  const floorOf = (x: number, y: number) => roomAt(rooms, x, y)?.floor;
  const here = floorOf(player.body.x, player.body.y);
  const found = new Set(entry.found);
  const spots: [number, number][] = [];
  for (const mark of island.landmarks) {
    if (!found.has(`landmark:${mark.id}`)) spots.push(mark.at);
  }
  for (const entity of zone.tileEntities.values()) {
    if (fixtureRole(draft.lookups, entity.def) !== "chest") continue;
    const fixture = entity.state.fixture;
    const opened = fixture?.opened ?? (fixture?.look === "open" ? null : []);
    if (opened !== null && !opened.includes(player.profileId)) spots.push([entity.x, entity.y]);
  }
  for (const room of rooms) {
    if (!room.def.camp || (draft.counters[`camp:${room.def.id}`] ?? 0) > 0) continue;
    spots.push([room.x + Math.floor(room.w / 2), room.y + Math.floor(room.h / 2)]);
  }
  const treasure = markedSpot(island, entry);
  if (treasure) spots.push(treasure);
  let best: CompassTarget | null = null;
  let bestDistance = Infinity;
  for (const [x, y] of spots) {
    const there = floorOf(x, y);
    if (here !== undefined && there !== undefined && there !== here) continue;
    const distance = Math.hypot(x + 0.5 - player.body.x, y + 0.5 - player.body.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: x + 0.5, y: y + 0.5 };
    }
  }
  return best;
}
