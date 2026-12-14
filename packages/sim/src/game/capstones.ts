import { HOME_ZONE } from "@azalea/content";
import { wellspringCap } from "./heartcraft";
import { bodyOverlapsCell } from "../movement";
import { blockAt } from "../world/grid";
import type { ItemStack } from "../world/tileEntities";
import { ghostMissing, draftSource, turnedSize, type Ghost } from "./blueprints";
import { callingsOf } from "./callings";
import { maxHealthOf } from "./combat";
import { hold } from "./days";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { sells } from "./economy";
import { showerAt } from "./growing";
import { takeWhere } from "./inventory";
import { reaches } from "./skills";
import { sparkMembers, sparkNode, solveSparkAround } from "./spark";
import type { Cell, GameReject, Player } from "./state";
import { solveTorqueAround, torqueMembers, torqueNode } from "./torque";
import { moveToZone } from "./zones";

/**
 * Capstones (docs/28-milestone-v0.7-spec.md, 6.1, D-244): the active
 * calling's capstone works from rank 8, once a day while it is active. Each
 * one follows the rules its effect already has: nothing is replaced, a raise
 * fills empty cells only, a bloom shower grows what is not resting. A
 * capstone that finds nothing to work on is refused and is not used up.
 */

type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

const cellOf = (one: Cell): Cell => ({ x: one.x, y: one.y, z: one.z });

/** `capstone`: the active calling's, if its rank is high enough and it was not used today. */
export function useCapstone(draft: Draft, player: Player, at: Partial<Cell>): Outcome {
  const state = callingsOf(player);
  const def = state.active ? draft.lookups.calling(state.active) : undefined;
  const rank = def ? state.ranks[def.id] : undefined;
  if (!def || !rank || rank.rank < draft.balance.callings.capstoneRank) return "locked";
  if (rank.capstoneDay === draft.clock.day) return "capstone_used";
  const cell = at.x !== undefined && at.y !== undefined && at.z !== undefined ? (at as Cell) : null;
  const refused = runCapstone(draft, player, def.capstone.kind, cell);
  if (refused) return refused;
  // The effect may have moved or healed the character: work from them as they are now.
  const now = draft.player(player.profileId) ?? player;
  const callings = callingsOf(now);
  const ranks = { ...callings.ranks, [def.id]: { ...rank, capstoneDay: draft.clock.day } };
  draft.setPlayer({ ...now, callings: { ...callings, ranks } });
  draft.count("capstones", def.id);
  draft.out.push({ type: "callings", profileId: player.profileId });
  return undefined;
}

function runCapstone(draft: Draft, player: Player, kind: string, cell: Cell | null): Outcome {
  switch (kind) {
    case "overdrive":
      return cell ? overdrive(draft, player, cell) : "wrong_target";
    case "bloom_shower":
      return bloomShower(draft);
    case "steady_hands":
      return steadyHands(draft, player);
    case "shared_heart":
      return sharedHeart(draft, player);
    case "golden_morning":
      return goldenMorning(draft);
    case "island_feast":
      return islandFeast(draft, player);
    case "homeward":
      return homeward(draft, player);
    case "raise":
      return cell ? raise(draft, player, cell) : "wrong_target";
    default:
      return "not_allowed";
  }
}

/**
 * The Engineer: the machines of the Torque or Spark network a piece in reach
 * is on run half again as fast for a while, drawing nothing more. The
 * networks are solved again when it ends.
 */
function overdrive(draft: Draft, player: Player, cell: Cell): Outcome {
  const zone = draft.zone(player.zoneId);
  const entity = zone?.entity(cell.x, cell.y, cell.z);
  if (!zone || !entity) return "wrong_target";
  const torque = torqueNode(zone, entity) !== undefined;
  if (!torque && !sparkNode(zone, entity)) return "wrong_target";
  if (!reaches(draft, player, entity)) return "too_far";
  const rules = draft.balance.callings.capstone;
  const until = draft.tick + Math.round(rules.overdriveHours * draft.balance.time.ticksPerHour);
  const members = torque ? torqueMembers(zone, entity) : sparkMembers(zone, entity);
  let machines = 0;
  for (const member of members) {
    const one = zone.entity(member.x, member.y, member.z);
    if (!one?.state.processor) continue;
    zone.putEntity({ ...one, state: { ...one.state, overdrive: until } });
    machines++;
  }
  if (machines === 0) return "wrong_target";
  const at = cellOf(entity);
  zone.schedule({
    atTick: until,
    key: `overdrive:${at.x},${at.y},${at.z}`,
    kind: torque ? "torque" : "spark",
    ...at,
  });
  if (torque) solveTorqueAround(draft, zone, [at]);
  else solveSparkAround(draft, zone, [at]);
  return undefined;
}

/** The Florist: every crop and flower at home grows one stage, unless it rests out of season. */
function bloomShower(draft: Draft): Outcome {
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return "wrong_target";
  const cells: Cell[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (entity.state.growable) cells.push(cellOf(entity));
  }
  let grown = 0;
  for (const cell of cells) if (showerAt(draft, zone, cell)) grown++;
  return grown > 0 ? undefined : "wrong_target";
}

/** The Arcanist: the next infusion started has instability 0 (row 7 reads it). */
function steadyHands(draft: Draft, player: Player): Outcome {
  const state = callingsOf(player);
  if (state.steady) return "same";
  draft.setPlayer({ ...player, callings: { ...state, steady: true } });
  return undefined;
}

/** The characters in a zone who are up and walking. */
function upIn(draft: Draft, zoneId: string): Player[] {
  return draft.sortedPlayers(zoneId).filter((one) => !one.combat.down);
}

/** The Heartwright: everyone up in the zone gets one more heart for a while and heals to full. */
function sharedHeart(draft: Draft, player: Player): Outcome {
  const rules = draft.balance.callings.capstone;
  const until = draft.tick + Math.round(rules.heartHours * draft.balance.time.ticksPerHour);
  for (const one of upIn(draft, player.zoneId)) {
    hold(draft, one, "modifier.shared_heart", until);
    const held = draft.player(one.profileId) ?? one;
    // With v0.9 (5.12) it also fills everyone's Wellspring, up to their orb's cap.
    const was = held.vitality ?? { stored: 0, orb: 0 };
    const stored = Math.max(
      was.stored,
      Math.min(wellspringCap(draft, held), was.stored + rules.heartVitality),
    );
    draft.setPlayer({
      ...held,
      health: maxHealthOf(draft, held),
      ...(stored > was.stored ? { vitality: { ...was, stored } } : {}),
    });
    if (stored > was.stored) draft.out.push({ type: "vitality", profileId: one.profileId });
    draft.out.push({ type: "vitals", profileId: one.profileId });
  }
  return undefined;
}

/** The Rancher: every animal at home makes its product with three stars at the next 6:00. */
function goldenMorning(draft: Draft): Outcome {
  const home = Object.values(draft.animals).filter((one) => one.zoneId === HOME_ZONE);
  if (home.length === 0) return "wrong_target";
  const animals = { ...draft.animals };
  for (const one of home) animals[one.id] = { ...one, golden: true };
  draft.animals = animals;
  draft.out.push({ type: "animals", zoneId: HOME_ZONE });
  return undefined;
}

/** The longest dish buff in a bag, if any. */
function bestBuff(draft: Draft, slots: readonly (ItemStack | null)[]) {
  let best: { modifier: string; sec: number } | undefined;
  for (const stack of slots) {
    const inst = stack?.inst;
    if (!inst || !("dish" in inst)) continue;
    for (const buff of inst.dish.buffs) {
      if (!draft.lookups.modifier(buff.modifier)) continue;
      const better =
        !best || buff.sec > best.sec || (buff.sec === best.sec && buff.modifier < best.modifier);
      if (better) best = { modifier: buff.modifier, sec: buff.sec };
    }
  }
  return best;
}

/**
 * The Chef: everyone at home gets the feast's own buff and the best dish buff
 * in the Chef's bag, for `feastHours`. Nothing is eaten.
 */
function islandFeast(draft: Draft, player: Player): Outcome {
  const rules = draft.balance.callings.capstone;
  const until = draft.tick + Math.round(rules.feastHours * draft.balance.time.ticksPerHour);
  const buff = bestBuff(draft, player.inventory);
  for (const one of draft.sortedPlayers(HOME_ZONE)) {
    hold(draft, one, draft.balance.feast.modifier, until);
    if (buff) hold(draft, draft.player(one.profileId) ?? one, buff.modifier, until);
    draft.out.push({ type: "vitals", profileId: one.profileId });
  }
  draft.tally("feasts");
  return undefined;
}

/**
 * The Wayfarer: everyone up in the zone goes to the Azalea at once. Not from
 * a voyage, and not for anyone riding something (a cart, a lift, a boat).
 */
function homeward(draft: Draft, player: Player): Outcome {
  const zone = draft.zone(player.zoneId);
  const home = draft.zone(HOME_ZONE);
  if (!zone || !home || zone.voyage) return "not_allowed";
  const { x, y, h } = home.spawn;
  for (const one of upIn(draft, zone.id)) {
    const busy =
      one.riding !== undefined ||
      one.aboard !== undefined ||
      zone.carts.some((cart) => cart.riders.includes(one.profileId));
    if (busy) continue;
    moveToZone(draft, { ...one, sitting: null, lying: null }, { zoneId: HOME_ZONE, x, y, h });
  }
  return undefined;
}

/** The blueprint ghost at home whose box holds a cell. */
function ghostAt(draft: Draft, cell: Cell): Ghost | undefined {
  return draft.ghosts.find((ghost) => {
    if (ghost.filled || ghost.zone !== HOME_ZONE) return false;
    const [w, d] = turnedSize(ghost.data, ghost.turn);
    return (
      cell.x >= ghost.at.x &&
      cell.y >= ghost.at.y &&
      cell.x < ghost.at.x + w &&
      cell.y < ghost.at.y + d &&
      cell.z >= ghost.at.z &&
      cell.z < ghost.at.z + ghost.data.size[2]
    );
  });
}

function anyoneIn(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((other) => bodyOverlapsCell(other.body, cell.x, cell.y, cell.z, draft.config));
}

/** The item that places a block: the first in content order. */
function placerOf(draft: Draft, block: string): string | undefined {
  const base = block.split("@")[0];
  return draft.lookups.items.find((item) => item.places === base)?.id;
}

/** The chests within `raiseTiles` of a cell that a raise may take from (never a crate or the lost and found). */
function chestsNear(zone: ZoneDraft, cell: Cell, tiles: number): Cell[] {
  const found: Cell[] = [];
  for (const entity of zone.tileEntities.values()) {
    const container = componentOf(zone.entityDef(entity), "container");
    if (!container || container.lostAndFound || !entity.state.container) continue;
    if (sells(zone, entity)) continue;
    if (Math.max(Math.abs(entity.x - cell.x), Math.abs(entity.y - cell.y)) > tiles) continue;
    found.push(cellOf(entity));
  }
  return found.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
}

/** Takes one of an item from the first chest that has it. */
function takeFromChests(zone: ZoneDraft, chests: readonly Cell[], item: string): boolean {
  const matches = (id: string) => id === item;
  for (const at of chests) {
    const chest = zone.entity(at.x, at.y, at.z);
    const slots = chest?.state.container
      ? takeWhere(chest.state.container.slots, matches, 1)
      : null;
    if (!chest || !slots) continue;
    zone.putEntity({ ...chest, state: { ...chest.state, container: { slots } } }, "container");
    return true;
  }
  return false;
}

/**
 * The Mason: a ghost's missing blocks are filled, lowest first, from the bag
 * and then the chests near it, into empty cells only. A cell with something
 * in it, or with nothing beside it to hold it, is left as it is; pieces are
 * left for the player to set down.
 */
function raise(draft: Draft, player: Player, cell: Cell): Outcome {
  const zone = draft.zone(HOME_ZONE);
  const ghost = zone ? ghostAt(draft, cell) : undefined;
  const source = draftSource(draft, HOME_ZONE);
  if (!zone || !ghost || !source || player.zoneId !== HOME_ZONE) return "wrong_target";
  const missing = ghostMissing(source, ghost)
    .filter((one) => one.block !== undefined)
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  const chests = chestsNear(zone, ghost.at, draft.balance.callings.capstone.raiseTiles);
  let bag = player.inventory;
  let placed = 0;
  for (const one of missing) {
    const block = one.block as string;
    const item = placerOf(draft, block);
    if (!item || !zone.isEmpty(one.x, one.y, one.z)) continue;
    const held = SIDES.some(
      ([dx, dy, dz]) => blockAt(zone.grid, one.x + dx, one.y + dy, one.z + dz) !== 0,
    );
    if (!held) continue;
    const def = draft.lookups.blockDef(block.split("@")[0] as string);
    if (def?.solid && anyoneIn(draft, zone, one)) continue;
    const fromBag = takeWhere(bag, (id) => id === item, 1);
    if (fromBag) bag = fromBag;
    else if (!takeFromChests(zone, chests, item)) continue;
    zone.setBlock(one.x, one.y, one.z, block);
    draft.count("placed", item);
    placed++;
  }
  if (placed === 0) return "missing_items";
  if (bag !== player.inventory) {
    draft.setPlayer({ ...player, inventory: bag });
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  return undefined;
}
