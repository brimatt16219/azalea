import { HOME_ZONE, type IslandDef } from "@azalea/content";
import type { Draft, ZoneDraft } from "./draft";
import { huntCells } from "./festivals";
import { takeFromSlot } from "./inventory";
import type { Cell, GameReject, IslandState, Player } from "./state";

/**
 * Buried treasure (docs/26-milestone-v0.5-spec.md, 5.1 and 5.6, D-186). Each
 * biome island buries one chest at a cell its seed picks; its treasure map,
 * read on the island, marks it, and a shovel digs it up, once a world.
 * Fennick's dig buries a smaller chest on the home island for one character
 * for the day, kept in the day's counts so it is gone at 6:00.
 */

type Outcome = GameReject | undefined;

const FENNICK_DIG = "service.fennick.dig";

/** The island's state words (D-186): read its map, dug its chest. */
export const MAP_READ = "treasure:map";
export const DUG_UP = "treasure:dug";

/** Where an island's chest is buried, picked by its seed. */
export function treasureSpot(def: IslandDef, state: IslandState): [number, number] | undefined {
  const cells = def.treasure?.cells ?? [];
  if (cells.length === 0) return undefined;
  return cells[state.seed % cells.length];
}

/** The spot an island's map has marked and nobody has dug yet. */
export function markedSpot(def: IslandDef, state: IslandState): [number, number] | undefined {
  if (!state.found.includes(MAP_READ) || state.found.includes(DUG_UP)) return undefined;
  return treasureSpot(def, state);
}

/** Fennick's mark for a character today, as a cell number in the day's counts. */
const homeKey = (profileId: string) => `dig:${profileId}`;
const SPAN = 100_000;
const encode = (x: number, y: number) => (x + SPAN / 2) * SPAN + (y + SPAN / 2);
const decode = (n: number): [number, number] => [
  Math.floor(n / SPAN) - SPAN / 2,
  (n % SPAN) - SPAN / 2,
];

/** Where Fennick marked something buried at home for a character today. */
export function homeSpot(draft: Draft, profileId: string): [number, number] | undefined {
  const n = draft.daily[homeKey(profileId)];
  return n === undefined || n < 0 ? undefined : decode(n);
}

/** A number from a text, the same each time. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Reads a treasure map in a slot: on its own island, it marks the chest's spot. */
export function readMap(draft: Draft, player: Player, slot: number, island: string): Outcome {
  const zone = draft.zone(player.zoneId);
  const def = draft.lookups.islands.find((one) => one.id === island);
  const state = draft.islands[island];
  if (!zone || !def?.treasure || !state || zone.island !== island) return "wrong_target";
  if (state.found.includes(MAP_READ)) return "already_claimed";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.islands = { ...draft.islands, [island]: { ...state, found: [...state.found, MAP_READ] } };
  draft.out.push({
    type: "treasure",
    zoneId: zone.id,
    profileId: player.profileId,
    kind: "marked",
  });
  return undefined;
}

/** Fennick buries something on the home island for a character, today (6 hearts). */
export function buryAtHome(draft: Draft, player: Player): [number, number] | undefined {
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return undefined;
  const cells = huntCells(draft, zone);
  const cell =
    cells[hashOf(`dig:${draft.clock.day}:${player.profileId}`) % Math.max(1, cells.length)];
  if (!cell) return undefined;
  draft.daily = { ...draft.daily, [homeKey(player.profileId)]: encode(cell.x, cell.y) };
  return [cell.x, cell.y];
}

/**
 * `dig` with a shovel in hand, at the ground over a marked spot: the chest
 * comes up, its things go to the digger (what does not fit drops for them).
 */
export function dig(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const island = zone.island;
  const def = island ? draft.lookups.islands.find((one) => one.id === island) : undefined;
  const state = island ? draft.islands[island] : undefined;
  const at = (spot: [number, number] | undefined) =>
    spot !== undefined && spot[0] === cell.x && spot[1] === cell.y;
  if (island && def?.treasure && state && at(markedSpot(def, state))) {
    draft.islands = { ...draft.islands, [island]: { ...state, found: [...state.found, DUG_UP] } };
    dugUp(draft, player, zone.roll(def.treasure.loot, `${island}:treasure`), island);
    return undefined;
  }
  if (zone.id === HOME_ZONE && at(homeSpot(draft, player.profileId))) {
    const loot = draft.lookups.service(FENNICK_DIG)?.loot;
    draft.daily = { ...draft.daily, [homeKey(player.profileId)]: -1 };
    dugUp(draft, player, loot ? zone.roll(loot, "home:treasure") : [], "home");
    return undefined;
  }
  return "wrong_target";
}

function dugUp(
  draft: Draft,
  player: Player,
  items: ReturnType<ZoneDraft["roll"]>,
  where: string,
): void {
  draft.give(player.profileId, items);
  draft.count("buried", where);
  draft.out.push({
    type: "treasure",
    zoneId: player.zoneId,
    profileId: player.profileId,
    kind: "dug",
  });
}
