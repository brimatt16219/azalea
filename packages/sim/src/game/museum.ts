import { DISPLAYS, MUSEUM_WINGS, museum, type MuseumWing } from "@azalea/content";
import type { TileEntityDef } from "@azalea/content";
import { takeFromSlot } from "./inventory";
import type { Draft, ZoneDraft } from "./draft";
import type { Cell, GameReject, Player } from "./state";
import { keepSafe } from "./tick";

/**
 * The museum (docs/29-milestone-v0.8-spec.md, 5.10, call 40, D-280,
 * D-308). A display piece of an open wing takes one thing of that wing with
 * `donate`, and the world's museum list keeps it. A museum set shown whole
 * gives the world its reward for good: a modifier, or decor in the lost and
 * found basket. An empty hand takes the thing back out with `take`, and the
 * list lets it go, so nothing donated is ever lost (rule 5).
 */

type Outcome = GameReject | undefined;

/** The wing a display piece belongs to, by its `display_<wing>` tag. */
export function displayWing(def: TileEntityDef | undefined): MuseumWing | undefined {
  if (!def?.tags.includes("display")) return undefined;
  return MUSEUM_WINGS.find((wing) => def.tags.includes(`display_${wing}`));
}

/**
 * `donate` at a display piece: undefined when the cell holds no display, so
 * the action goes on to a project's site.
 */
export function museumDonate(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): Outcome | null {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const wing = displayWing(entity ? zone.entityDef(entity) : undefined);
  if (!entity || !wing) return null;
  if (draft.flags[DISPLAYS[wing].flag] !== true) return "locked";
  if (entity.state.display) return "not_allowed";
  const held = player.inventory[player.selected];
  if (!held || museum.wingOf.get(held.item) !== wing) return "wrong_target";
  if (draft.museum.includes(held.item)) return "museum_has";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const display = { item: held.item, ...(held.inst ? { inst: held.inst } : {}) };
  zone.putEntity({ ...entity, state: { ...entity.state, display } });
  draft.museum = [...draft.museum, held.item];
  draft.count("exhibited", wing);

  // A set shown whole gives the world its reward, once.
  const shown = new Set(draft.museum);
  const sets: string[] = [];
  for (const set of museum.sets) {
    if (!set.items.includes(held.item)) continue;
    if ((draft.counters[`museum_sets:${set.id}`] ?? 0) > 0) continue;
    if (!set.items.every((item) => shown.has(item))) continue;
    draft.count("museum_sets", set.id);
    sets.push(set.id);
    if (set.reward) {
      for (const stack of draft.stacksOf(set.reward.item, set.reward.count)) {
        const left = keepSafe(draft, zone, stack);
        if (left > 0)
          zone.spawnDrop({ ...stack, count: left }, player.body.x, player.body.y, player.body.h);
      }
    }
  }
  draft.out.push({
    type: "museum",
    profileId: player.profileId,
    item: held.item,
    donated: true,
    sets,
  });
  return undefined;
}

/** `take` at a display piece with an empty hand: the thing comes back out. Null for no display. */
export function museumTake(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): Outcome | null {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !displayWing(entity ? zone.entityDef(entity) : undefined)) return null;
  const shown = entity.state.display;
  if (!shown) return "wrong_target";
  if (player.inventory[player.selected]) return "not_allowed";
  const state = Object.fromEntries(
    Object.entries(entity.state).filter(([key]) => key !== "display"),
  ) as typeof entity.state;
  zone.putEntity({ ...entity, state });
  draft.museum = draft.museum.filter((item) => item !== shown.item);
  draft.give(player.profileId, [
    { item: shown.item, count: 1, ...(shown.inst ? { inst: shown.inst } : {}) },
  ]);
  draft.out.push({
    type: "museum",
    profileId: player.profileId,
    item: shown.item,
    donated: false,
    sets: [],
  });
  return undefined;
}
