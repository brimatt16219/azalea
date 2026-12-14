import { familiarDef, type FamiliarDef } from "@azalea/content";
import { charmEmber } from "./charms";
import { snowball } from "./combat";
import { fixtureRole } from "./dungeons";
import type { Draft, ZoneDraft } from "./draft";
import { addStack } from "./inventory";
import { reaches } from "./skills";
import { solveSparkAround, sparkNode, storedNow } from "./spark";
import type { Cell, FamiliarsState, GameReject, Player, TrickFound } from "./state";
import { markedSpot } from "./treasure";

/**
 * Familiars (docs/30-milestone-v0.9-spec.md 5.5, D-330, D-364): the echo of a
 * creature kind, bound by a ritual once the world has soothed 25 of it. One
 * is beside its character at a time; its passive counts in `statOf` and its
 * trick works once a day.
 */

type Outcome = GameReject | undefined;

const NONE: FamiliarsState = { bound: [], active: null };

export function familiarsOf(player: Player): FamiliarsState {
  return player.familiars ?? NONE;
}

/** The familiar beside a character, if any. */
export function activeFamiliar(player: Player): FamiliarDef | undefined {
  const id = player.familiars?.active;
  return id ? familiarDef(id) : undefined;
}

function setFamiliars(draft: Draft, player: Player, next: FamiliarsState, found?: TrickFound) {
  draft.setPlayer({ ...player, familiars: next });
  draft.out.push({ type: "familiars", profileId: player.profileId, found });
}

/** The binding ritual done: the familiar joins its starter, beside them if none is. */
export function bindFamiliar(draft: Draft, profileId: string, id: string): void {
  const player = draft.players.get(profileId);
  if (!player || !familiarDef(id)) return;
  const now = familiarsOf(player);
  if (now.bound.includes(id)) return;
  setFamiliars(draft, player, { bound: [...now.bound, id], active: now.active ?? id });
  draft.count("familiars", id);
}

/** Whether a binding ritual may begin for this character: not one already bound. */
export function canBind(draft: Draft, player: Player | undefined, id: string): boolean {
  return player === undefined || !familiarsOf(player).bound.includes(id);
}

/** Sets (or puts away) the familiar beside a character, at a Calling Stone in reach. */
export function setFamiliar(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  id: string | null,
): Outcome {
  const stone = zone.entity(cell.x, cell.y, cell.z);
  const def = stone ? zone.entityDef(stone) : undefined;
  if (!stone || !def?.components.some((one) => one.kind === "callingStone")) {
    return "wrong_target";
  }
  if (!reaches(draft, player, cell)) return "too_far";
  const now = familiarsOf(player);
  if (id !== null && !now.bound.includes(id)) return "locked";
  if (now.active === id) return undefined;
  setFamiliars(draft, player, { ...now, active: id });
  return undefined;
}

const trickKey = (player: Player) => `familiar_trick:${player.profileId}`;

/** Whether today's trick is still to come. */
export function trickReady(draft: Draft, player: Player): boolean {
  return (draft.daily[trickKey(player)] ?? 0) < 1;
}

function spendTrick(draft: Draft, player: Player): void {
  draft.daily = { ...draft.daily, [trickKey(player)]: 1 };
}

/**
 * The puffbun's bounce (5.5): the first fall of a day with a puffbun beside
 * its character puts them back where they stood before it. True when it did.
 */
export function bounces(draft: Draft, player: Player): boolean {
  if (activeFamiliar(player)?.trick !== "bounce" || !trickReady(draft, player)) return false;
  spendTrick(draft, player);
  draft.out.push({
    type: "familiars",
    profileId: player.profileId,
    found: { trick: "bounce" },
  });
  return true;
}

/** The familiar's trick, at the cell aimed at where it needs one, once a day. */
export function doTrick(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const familiar = activeFamiliar(player);
  if (!familiar) return "locked";
  if (familiar.trick === "bounce") return "not_allowed";
  if (!trickReady(draft, player)) return "not_ready";
  const found = trickOf(draft, player, zone, cell, familiar);
  if (typeof found === "string") return found;
  spendTrick(draft, player);
  setFamiliars(draft, draft.players.get(player.profileId) ?? player, familiarsOf(player), found);
  return undefined;
}

function trickOf(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  familiar: FamiliarDef,
): TrickFound | Exclude<Outcome, undefined> {
  const trick = familiar.trick;
  const rules = draft.balance.familiars;
  const { x, y } = player.body;
  switch (trick) {
    case "chest": {
      const at = nearestPiece(zone, x, y, (entity) => {
        if (fixtureRole(draft.lookups, entity.def) !== "chest") return false;
        const fixture = entity.state.fixture;
        const opened = fixture?.opened ?? (fixture?.look === "open" ? null : []);
        return opened !== null && !opened.includes(player.profileId);
      });
      return at ? { trick, at } : "missing";
    }
    case "secret": {
      const at = nearestPiece(
        zone,
        x,
        y,
        (entity) =>
          fixtureRole(draft.lookups, entity.def) === "secret" &&
          entity.state.fixture?.look !== "done",
        rules.secretTiles,
      );
      return at ? { trick, at } : "missing";
    }
    case "bloom": {
      const at = nearestPiece(zone, x, y, (entity) => entity.def === "te.pollen_bloom");
      return at ? { trick, at } : "missing";
    }
    case "treasure": {
      const id = zone.island;
      const def = id ? draft.lookups.island(id) : undefined;
      const entry = id ? draft.islands[id] : undefined;
      const spot = def && entry ? markedSpot(def, entry) : undefined;
      return spot ? { trick, at: { x: spot[0] + 0.5, y: spot[1] + 0.5 } } : "missing";
    }
    case "mushroom": {
      const added = addStack(
        player.inventory,
        { item: rules.mushroom, count: 1 },
        draft.lookups.item,
      );
      if (added.left > 0) return "inventory_full";
      draft.setPlayer({ ...player, inventory: added.slots });
      return { trick, item: rules.mushroom };
    }
    case "snowball":
      return snowball(draft, zone, x, y, rules.snowballTiles, rules.snowballSec)
        ? { trick }
        : "missing";
    case "campfire": {
      if (!reaches(draft, player, cell)) return "too_far";
      return charmEmber(draft, zone, cell) ?? { trick };
    }
    case "capacitor": {
      if (!reaches(draft, player, cell)) return "too_far";
      const entity = zone.entity(cell.x, cell.y, cell.z);
      const node = sparkNode(zone, entity);
      if (!entity || node?.role !== "storage") return "wrong_target";
      const capacity = node.capacity ?? 0;
      const stored = Math.min(
        capacity,
        storedNow(draft, zone, entity, capacity) + rules.capacitorSp,
      );
      zone.putEntity({ ...entity, state: { ...entity.state, store: { stored, rate: 0 } } });
      solveSparkAround(draft, zone, [cell]);
      return { trick };
    }
    case "aspect": {
      if (!reaches(draft, player, cell)) return "too_far";
      const entity = zone.entity(cell.x, cell.y, cell.z);
      const id = entity?.def ?? zone.blockDef(cell.x, cell.y, cell.z)?.id;
      const aspect = id ? draft.lookups.aspectsOf(id)[0]?.aspect : undefined;
      return aspect ? { trick, aspect } : "wrong_target";
    }
  }
  return "not_allowed";
}

/** The middle of the nearest piece that passes, within `range` tiles. */
function nearestPiece(
  zone: ZoneDraft,
  x: number,
  y: number,
  passes: (entity: Parameters<ZoneDraft["putEntity"]>[0]) => boolean,
  range = Infinity,
): { x: number; y: number } | undefined {
  let best: { x: number; y: number } | undefined;
  let bestD = range;
  for (const entity of zone.tileEntities.values()) {
    if (!passes(entity)) continue;
    const d = Math.hypot(entity.x + 0.5 - x, entity.y + 0.5 - y);
    if (d <= bestD) {
      bestD = d;
      best = { x: entity.x + 0.5, y: entity.y + 0.5 };
    }
  }
  return best;
}
