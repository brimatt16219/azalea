import { HOME_ZONE, type MilestoneDef, type StructureDef } from "@azalea/content";
import { bodyOverlapsCell } from "../movement";
import { ZONE_LAYERS, blockAt } from "../world/grid";
import { createTileEntity } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { holdsFor } from "./almanac";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { takeFromSlot } from "./inventory";
import { reaches } from "./skills";
import type { Cell, GameReject, Milestones, Player } from "./state";

/**
 * The Town's rules for a character (docs/25-milestone-v0.4-spec.md, 5.5, 5.6
 * and 3.1): Merit from milestones, licenses bought with it, house kits that
 * go up at once, and the locker every character with a home has.
 */

type Outcome = GameReject | undefined;

/** The license that adds a helper to the whole world, not only to its buyer (5.5). */
const WORLD_LICENSES: ReadonlySet<string> = new Set(["license.helper_slot"]);

/** Adds Merit to a character's purse and to all they have ever earned (5.5). */
export function addMerit(draft: Draft, profileId: string, merit: number): void {
  const player = draft.player(profileId);
  if (!player || merit <= 0) return;
  draft.setPlayer({
    ...player,
    merit: player.merit + merit,
    meritEarned: player.meritEarned + merit,
  });
  draft.out.push({ type: "merit", profileId });
  draft.almanacDirty = true;
}

/** True when a character holds a license. */
export function licensed(player: Pick<Player, "licenses">, license: string): boolean {
  return player.licenses.includes(license);
}

/** A number from a day and a character, the same each time: which milestones are drawn. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** The world counter a daily milestone counts. Every daily one is a count (the validator says so). */
function counterOf(def: MilestoneDef): string | undefined {
  const { objective } = def;
  return "atLeast" in objective && "count" in objective ? objective.count : undefined;
}

/**
 * Draws today's daily milestones for a character (5.5): the same three for
 * the same day and character, wherever it happens (6:00 or their first join
 * that day). No random draw is used, so nothing else in the world shifts.
 */
function drawMilestones(draft: Draft, player: Player): Milestones {
  const day = draft.clock.day;
  const daily = draft.lookups.milestones.filter((def) => def.kind === "daily");
  const pool = daily.slice();
  const ids: string[] = [];
  let seed = hashOf(`${day}:${player.profileId}`);
  while (ids.length < draft.balance.merit.dailyCount && pool.length > 0) {
    const [picked] = pool.splice(seed % pool.length, 1);
    if (picked) ids.push(picked.id);
    seed = hashOf(`${seed}`);
  }
  const base = ids.map((id) => {
    const def = draft.lookups.milestone(id);
    const counter = def ? counterOf(def) : undefined;
    return counter ? (draft.counters[counter] ?? 0) : 0;
  });
  return { day, ids, base, done: [] };
}

/**
 * Checks every character here against their milestones (5.5): today's three
 * count what the world counted since they were drawn, each gives Merit once,
 * and all three give a bonus. A lifetime milestone is reached once, for good.
 */
export function settleMerit(draft: Draft): void {
  // Nothing a milestone counts changed, and no day began: nothing to look at.
  if (draft.lookups.milestones.length === 0 || !draft.almanacDirty) return;
  const rules = draft.balance.merit;
  for (const start of draft.sortedPlayers()) {
    let player = start;
    if (player.milestones.day !== draft.clock.day) {
      player = { ...player, milestones: drawMilestones(draft, player) };
      draft.setPlayer(player);
      draft.out.push({ type: "merit", profileId: player.profileId });
    }
    const gained: { milestone: string; merit: number }[] = [];
    const { milestones } = player;
    const done = milestones.done.slice();
    milestones.ids.forEach((id, index) => {
      if (done.includes(id)) return;
      const def = draft.lookups.milestone(id);
      const counter = def ? counterOf(def) : undefined;
      if (!def || !counter || !("atLeast" in def.objective)) return;
      const since = (draft.counters[counter] ?? 0) - (milestones.base[index] ?? 0);
      if (since < def.objective.atLeast) return;
      done.push(id);
      gained.push({ milestone: id, merit: def.merit });
    });
    const allThree =
      done.length === milestones.ids.length &&
      milestones.ids.length > 0 &&
      done.length > milestones.done.length;
    const lifetime = player.lifetime.slice();
    for (const def of draft.lookups.milestones) {
      if (def.kind !== "lifetime" || lifetime.includes(def.id)) continue;
      if (!holdsFor(draft, player, [def.objective])) continue;
      lifetime.push(def.id);
      gained.push({ milestone: def.id, merit: def.merit });
    }
    if (gained.length === 0) continue;
    draft.setPlayer({ ...player, milestones: { ...milestones, done }, lifetime });
    for (const one of gained) {
      draft.out.push({ type: "milestone", profileId: player.profileId, ...one });
      addMerit(draft, player.profileId, one.merit);
    }
    if (allThree) addMerit(draft, player.profileId, rules.allThree);
  }
}

/**
 * `licenseBuy` (5.5): bought with Merit while Pip lives on the island, once
 * each, when its needs hold for the character. Its grants are theirs for
 * good; the larger backpack adds its slots at once when a backpack is worn.
 */
export function buyLicense(draft: Draft, player: Player, license: string): Outcome {
  const def = draft.lookups.license(license);
  if (!def) return "not_allowed";
  if (!draft.villagers["villager.pip"]?.home) return "wrong_target";
  if (licensed(player, def.id)) return "licensed";
  if (!holdsFor(draft, player, def.requires)) return "locked";
  if (player.merit < def.merit) return "no_merit";
  const grants = def.grants.filter((grant) => !player.licenses.includes(grant));
  let next: Player = {
    ...player,
    merit: player.merit - def.merit,
    licenses: [...player.licenses, def.id, ...grants.filter((grant) => grant !== def.id)],
  };
  if (def.id === "license.backpack_plus" && player.backpack) next = withMoreBag(draft, next);
  draft.setPlayer(next);
  if (next.inventory !== player.inventory) {
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  for (const grant of def.grants) {
    if (WORLD_LICENSES.has(grant) && !draft.flags[grant]) {
      draft.flags = { ...draft.flags, [grant]: true };
      draft.out.push({ type: "flags", set: [grant] });
    }
  }
  draft.out.push({ type: "merit", profileId: player.profileId });
  draft.almanacDirty = true;
  return undefined;
}

/** The larger backpack's slots, after the backpack's own. */
export function withMoreBag(draft: Draft, player: Player): Player {
  const extra = Array<null>(draft.balance.licenses.backpackSlots).fill(null);
  return { ...player, inventory: [...player.inventory, ...extra] };
}

/** Tiny helpers the world's licenses add to the cap (5.5). */
export function licensedHelpers(draft: Draft): number {
  return draft.flags["license.helper_slot"] ? draft.balance.licenses.helperSlots : 0;
}

/** The hearts a trade needs for this character: Shop stock II opens every later shelf at once. */
export function tradeHearts(draft: Draft, player: Player, hearts: number): number {
  return licensed(player, "license.shop_stock")
    ? Math.min(hearts, draft.balance.licenses.stockHearts)
    : hearts;
}

// Structures that go up at once: house kits and, later, project sites (5.6, 6.6).

/** A structure cell turned a quarter `rotation` times, clockwise on the screen. */
export function turned(dx: number, dy: number, rotation: number): [number, number] {
  let x = dx;
  let y = dy;
  for (let i = 0; i < ((rotation % 4) + 4) % 4; i++) [x, y] = [-y, x];
  return [x, y];
}

/**
 * Puts a structure's blocks and pieces into the empty cells of a zone, with
 * its origin at `at` (6.6, D-059). Nothing that stands there is replaced: a
 * cell that is taken, or out of the zone, is skipped. Returns how many
 * cells were filled.
 */
export function raiseStructure(
  draft: Draft,
  zone: ZoneDraft,
  def: StructureDef,
  at: Cell,
  rotation: number,
): number {
  const changes: { x: number; y: number; z: number; block: string }[] = [];
  const taken = new Set<string>();
  const bodies = draft.sortedPlayers(zone.id).map((player) => player.body);
  const free = (x: number, y: number, z: number): boolean => {
    if (!inBounds(zone.bounds, x, y, z) || z < 0 || z >= ZONE_LAYERS) return false;
    const key = `${x},${y},${z}`;
    if (taken.has(key) || blockAt(zone.grid, x, y, z) !== 0 || zone.entity(x, y, z)) return false;
    // Nobody is ever built into (as for placing a block).
    if (bodies.some((body) => bodyOverlapsCell(body, x, y, z, draft.config))) return false;
    taken.add(key);
    return true;
  };
  for (const cell of def.cells) {
    const [dx, dy] = turned(cell.dx, cell.dy, rotation);
    const [x, y, z] = [at.x + dx, at.y + dy, at.z + cell.dz];
    if (free(x, y, z)) changes.push({ x, y, z, block: cell.block });
  }
  zone.setBlocks(changes);
  let pieces = 0;
  for (const piece of def.pieces ?? []) {
    const ted = draft.lookups.tileEntityDef(piece.te);
    const [dx, dy] = turned(piece.dx, piece.dy, rotation);
    const [x, y, z] = [at.x + dx, at.y + dy, at.z + piece.dz];
    if (!ted || !free(x, y, z)) continue;
    zone.putEntity(createTileEntity(ted, x, y, z));
    pieces += 1;
  }
  return changes.length + pieces;
}

/**
 * `kitPlace` (5.6): the kit in a slot is used up and its structure goes up at
 * once on the home island, with its origin on the ground cell aimed at. A
 * kit that would fill nothing is refused and kept.
 */
export function placeKit(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: Cell & { readonly slot: number; readonly rotation: number },
): Outcome {
  const stack = player.inventory[a.slot];
  const use = stack ? draft.lookups.item(stack.item)?.use : undefined;
  if (!stack || use?.kind !== "kit") return "wrong_target";
  if (zone.id !== HOME_ZONE) return "not_allowed";
  if (!Number.isInteger(a.rotation) || a.rotation < 0 || a.rotation > 3) return "not_allowed";
  if (!inBounds(zone.bounds, a.x, a.y, a.z)) return "out_of_bounds";
  if (!reaches(draft, player, a)) return "too_far";
  const def = draft.lookups.structure(use.structure);
  if (!def) return "not_allowed";
  const taken = takeFromSlot(player.inventory, a.slot, 1);
  if (!taken) return "missing_items";
  if (raiseStructure(draft, zone, def, a, a.rotation) === 0) return "blocked";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("kits", stack.item);
  return undefined;
}

// The locker (3.1)

/** True when a tile entity is a locker block. */
export function isLocker(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return componentOf(entity ? zone.entityDef(entity) : undefined, "locker") !== undefined;
}

/** A character with a home opens their own locker from any locker block. */
export function openLocker(draft: Draft, player: Player, cell: Cell): Outcome {
  if (!player.bed) return "no_home";
  draft.setPlayer({ ...player, open: cell });
  draft.out.push({ type: "containerOpened", profileId: player.profileId, ...cell });
  draft.out.push({ type: "locker", profileId: player.profileId });
  return undefined;
}
