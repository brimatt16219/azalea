import type { Facing } from "@azalea/content";
import { isDynamo, turnDynamo } from "./dynamo";
import { facedBlockId } from "../world/grid";
import type { Draft, ZoneDraft } from "./draft";
import { addStack, takeFromSlot } from "./inventory";
import { masonPlaced } from "./callings";
import { factorOf, reaches, reachOf } from "./skills";
import { buildRefused } from "./sky";
import type { Cell, GameReject, Player } from "./state";

/**
 * The calling tools that act on the world (docs/28-milestone-v0.7-spec.md,
 * 5.1, D-245): the Engineer's wrench turns a piece, the Mason's trowel lays a
 * stroke from afar and swaps a block in place. The Rancher's bell is rung in
 * ranch.ts and the Chef's knife reaches in cooking.ts. Each follows the rules
 * of what it does by hand.
 */

type Outcome = GameReject | undefined;
type Tool = "wrench" | "bell" | "knife" | "trowel" | "compass" | "brush";

const CLOCKWISE: Readonly<Record<Facing, Facing>> = { n: "e", e: "s", s: "w", w: "n" };

/** True when a character carries a calling tool of a kind anywhere in the bag. */
export function carries(draft: Draft, player: Player, tool: Tool): boolean {
  return player.inventory.some((stack) => {
    const use = stack ? draft.lookups.item(stack.item)?.use : undefined;
    return use?.kind === "calling_tool" && use.tool === tool;
  });
}

/** True when the item in hand is a calling tool of a kind. */
export function holding(draft: Draft, player: Player, tool: Tool): boolean {
  const held = player.inventory[player.selected];
  const use = held ? draft.lookups.item(held.item)?.use : undefined;
  return use?.kind === "calling_tool" && use.tool === tool;
}

/**
 * The trowel: a build stroke of up to `trowelCells` whose first cell is in
 * reach lays all its cells, however far (each still a normal place).
 */
export function trowelReaches(draft: Draft, player: Player, cells: readonly Cell[]): boolean {
  const first = cells[0];
  // The Loom's keystone lays strokes half again as long (v0.9, 5.3).
  const most = Math.floor(
    draft.balance.callings.trowelCells * factorOf(draft, player, "strokeCells"),
  );
  if (!first || cells.length > most) return false;
  if (!carries(draft, player, "trowel")) return false;
  const reach = reachOf(draft, player, true);
  const dx = first.x + 0.5 - player.body.x;
  const dy = first.y + 0.5 - player.body.y;
  return Math.hypot(dx, dy) <= reach + 0.5;
}

/**
 * `turn` with the wrench in hand: a piece that takes a facing (a belt, a
 * gate, track, a machine's front) or a block that rotates turns a quarter
 * clockwise. Its networks are solved again as for any piece changed.
 */
export function turnPiece(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (!holding(draft, player, "wrench")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  // The Nectar Dynamo turns the other way (v0.9, 5.6).
  if (entity && isDynamo(zone, entity)) {
    turnDynamo(draft, zone, entity);
    return undefined;
  }
  if (entity) {
    const def = zone.entityDef(entity);
    if (!def?.faces) return "wrong_target";
    const facing = CLOCKWISE[entity.state.facing ?? "s"];
    zone.putEntity({ ...entity, state: { ...entity.state, facing } });
    // What it joins may change with its facing: its networks are found again.
    zone.reshaped.push({ x: entity.x, y: entity.y, z: entity.z });
    zone.entityShapes++;
    return undefined;
  }
  const block = zone.blockDef(cell.x, cell.y, cell.z);
  const id = zone.blockId(cell.x, cell.y, cell.z);
  if (!block?.rotates || !id) return "wrong_target";
  const now = (id.split("@")[1] ?? "s") as Facing;
  zone.setBlock(cell.x, cell.y, cell.z, facedBlockId(block.id, CLOCKWISE[now]));
  return undefined;
}

/** The item that places a block: the first in content order. */
function placerOf(draft: Draft, block: string): string | undefined {
  return draft.lookups.items.find((item) => item.places === block)?.id;
}

/**
 * `swap` with the trowel in the bag: the block in a cell in reach is taken
 * into the bag and the held block laid in its place. Refused when the old one
 * cannot be broken or has nowhere to go in the bag.
 */
export function swapBlock(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: Cell & { readonly slot: number; readonly facing?: Facing },
): Outcome {
  if (!carries(draft, player, "trowel")) return "not_allowed";
  const refused = buildRefused(draft, zone, a);
  if (refused) return refused;
  const held = player.inventory[a.slot];
  const next = held ? draft.lookups.item(held.item)?.places : undefined;
  const nextDef = next ? draft.lookups.blockDef(next) : undefined;
  if (!held || !nextDef) return "wrong_target";
  if (!reaches(draft, player, a)) return "too_far";
  if (zone.entity(a.x, a.y, a.z)) return "wrong_target";
  const old = zone.blockDef(a.x, a.y, a.z);
  if (!old || old.unbreakable) return "wrong_target";
  if (old.id === nextDef.id) return "same";
  const oldItem = placerOf(draft, old.id);
  if (!oldItem) return "wrong_target";
  const taken = takeFromSlot(player.inventory, a.slot, 1);
  if (!taken) return "missing_items";
  const added = addStack(taken.slots, { item: oldItem, count: 1 }, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const id = nextDef.rotates ? facedBlockId(nextDef.id, a.facing ?? "s") : nextDef.id;
  zone.setBlock(a.x, a.y, a.z, id);
  draft.count("placed", held.item);
  masonPlaced(draft, player.profileId, zone);
  return undefined;
}
