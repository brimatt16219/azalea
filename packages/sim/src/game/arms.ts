import type { Facing } from "@azalea/content";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { fertilizeAt, harvestCropInto, startGrowth } from "./growing";
import { addStacks, countWhere, takeFromSlot, takeWhere, type Slots } from "./inventory";
import { craftOutputs } from "./machines";
import { speciesOfItem } from "./services";
import { conditionHolds, itemMatcher } from "./skills";
import { chestAt } from "./torque";
import type { Cell, GameReject, Player } from "./state";

/**
 * The Torque arms of v0.6 (docs/27-milestone-v0.6-spec.md, 5.3, D-217): the
 * deployer, the harvester arm and the mechanical crafter. Each draws its TU
 * whenever its network turns and works once every `armSec` at a full share
 * (a crafter no faster than its recipe), on one live `arm` event, so arms
 * work through banked time like every other machine.
 */

type Outcome = GameReject | undefined;

const STEP: Readonly<Record<Facing, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};
const BACK: Readonly<Record<Facing, Facing>> = { n: "s", s: "n", e: "w", w: "e" };
const FACINGS: readonly Facing[] = ["n", "e", "s", "w"];

const ahead = (cell: Cell, facing: Facing, by = 1): Cell => {
  const [dx, dy] = STEP[facing];
  return { x: cell.x + dx * by, y: cell.y + dy * by, z: cell.z };
};
const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });
export const armKey = (cell: Cell) => `arm:${cell.x},${cell.y},${cell.z}`;

const armOf = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  componentOf(entity ? zone.entityDef(entity) : undefined, "arm");
export const isArm = (zone: ZoneDraft, entity: TileEntity | undefined) =>
  armOf(zone, entity) !== undefined;

function putSlots(zone: ZoneDraft, entity: TileEntity, slots: Slots): void {
  zone.putEntity(
    { ...entity, state: { ...entity.state, container: { ...entity.state.container, slots } } },
    "container",
  );
}

/** A deployer uses its slot on the cell it faces: fertilizes a crop, or plants a seed. */
function deploy(draft: Draft, zone: ZoneDraft, deployer: TileEntity): boolean {
  const slots = deployer.state.container?.slots ?? [];
  const held = slots[0];
  if (!held) return false;
  const item = draft.lookups.item(held.item);
  const at = ahead(cellOf(deployer), deployer.state.facing ?? "s");
  let used = false;
  if (item?.use?.kind === "fertilize") {
    used = fertilizeAt(draft, zone, at);
  } else if (item?.tags.includes("seed") && speciesOfItem(draft, item.id) && item.places) {
    const te = draft.lookups.tileEntityDef(item.places);
    const ground = zone.blockDef(at.x, at.y, at.z - 1);
    if (te && ground?.tags.includes("farmland") && zone.isEmpty(at.x, at.y, at.z)) {
      const planted = createTileEntity(te, at.x, at.y, at.z);
      zone.putEntity(planted);
      startGrowth(draft, zone, planted);
      draft.count("planted", held.item);
      used = true;
    }
  }
  if (!used) return false;
  const taken = takeFromSlot(slots, 0, 1);
  if (taken)
    putSlots(zone, zone.entity(deployer.x, deployer.y, deployer.z) ?? deployer, taken.slots);
  return true;
}

/** A harvester arm takes every ripe crop in its line into the chest behind it. */
function harvestLine(draft: Draft, zone: ZoneDraft, arm: TileEntity, reach: number): boolean {
  const facing = arm.state.facing ?? "s";
  const behind = ahead(cellOf(arm), BACK[facing]);
  let any = false;
  for (let by = 1; by <= reach; by++) {
    const at = ahead(cellOf(arm), facing, by);
    const store = (stacks: ItemStack[]): boolean => {
      const chest = chestAt(zone, behind);
      const slots = chest?.state.container?.slots;
      if (!chest || !slots) return false;
      const added = addStacks(slots, stacks, draft.lookups.item);
      if (added.left.length > 0) return false;
      putSlots(zone, chest, added.slots);
      return true;
    };
    if (harvestCropInto(draft, zone, at, store)) any = true;
  }
  if (any) draft.count("arm_harvests", arm.def);
  return any;
}

/** The chests beside a crafter that it takes from. */
function chestsBeside(zone: ZoneDraft, cell: Cell): TileEntity[] {
  return FACINGS.flatMap((facing) => {
    const chest = chestAt(zone, ahead(cell, facing));
    return chest ? [chest] : [];
  });
}

/** A crafter makes its recipe once if the chests beside it hold the inputs and it has room. */
function craftOnce(draft: Draft, zone: ZoneDraft, crafter: TileEntity): boolean {
  const recipe = crafter.state.craftRecipe
    ? draft.lookups.recipe(crafter.state.craftRecipe)
    : undefined;
  if (!recipe) return false;
  const cell = cellOf(crafter);
  const chests = chestsBeside(zone, cell);
  // Every input is in the chests, all told.
  for (const input of recipe.inputs) {
    const matches = itemMatcher(draft, input.ref);
    const have = chests.reduce(
      (sum, chest) => sum + countWhere(chest.state.container?.slots ?? [], matches),
      0,
    );
    if (have < input.count) return false;
  }
  const made = craftOutputs(draft, recipe, 1, true);
  const added = addStacks(crafter.state.container?.slots ?? [], made, draft.lookups.item);
  if (added.left.length > 0) return false;
  for (const input of recipe.inputs) {
    const matches = itemMatcher(draft, input.ref);
    let need = input.count;
    for (const listed of chests) {
      if (need <= 0) break;
      const chest = zone.entity(listed.x, listed.y, listed.z) ?? listed;
      const slots = chest.state.container?.slots ?? [];
      const take = Math.min(need, countWhere(slots, matches));
      if (take <= 0) continue;
      const next = takeWhere(slots, matches, take);
      if (!next) continue;
      putSlots(zone, chest, next);
      need -= take;
    }
  }
  putSlots(zone, zone.entity(cell.x, cell.y, cell.z) ?? crafter, added.slots);
  for (const stack of made) draft.count("crafted", stack.item, stack.count);
  return true;
}

/** Seconds between an arm's goes at a full share. */
function armSec(draft: Draft, arm: TileEntity): number {
  const recipe = arm.state.craftRecipe ? draft.lookups.recipe(arm.state.craftRecipe) : undefined;
  return Math.max(draft.balance.torque.armSec, recipe?.timeSec ?? 0);
}

/** An `arm` event: the arm works if its network turns, then waits its time again. */
export function armStep(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const arm = zone.entity(cell.x, cell.y, cell.z);
  const def = armOf(zone, arm);
  if (!arm || !def) return;
  const share = arm.state.torque?.share ?? 0;
  if (share > 0) {
    if (def.does === "deploy") deploy(draft, zone, arm);
    else if (def.does === "harvest") harvestLine(draft, zone, arm, def.reach ?? 1);
    else craftOnce(draft, zone, arm);
  }
  const now = zone.entity(cell.x, cell.y, cell.z) ?? arm;
  const wait = share > 0 ? armSec(draft, now) / share : draft.balance.torque.armSec;
  zone.schedule({ atTick: zone.after(wait), key: armKey(cell), kind: "arm", ...cell });
}

/** Starts an arm's event if it has none (placed, or loaded). */
export function startArm(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const cell = cellOf(entity);
  if (!isArm(zone, entity) || zone.hasEvent(armKey(cell))) return;
  zone.schedule({
    atTick: zone.after(draft.balance.torque.armSec),
    key: armKey(cell),
    kind: "arm",
    ...cell,
  });
}

/**
 * Sets a mechanical crafter's recipe (5.3): a workbench or hand recipe the
 * player could make, of plain inputs (no emptied buckets, no tools kept, no
 * Pels). Null clears it.
 */
/**
 * Why a recipe cannot be set on a crafter or a craft golem (D-217, D-363): a
 * workbench or hand recipe with plain inputs whose condition holds for whoever
 * sets it. Undefined when it can.
 */
export function crafterRefusal(draft: Draft, player: Player, recipeId: string): Outcome {
  const recipe = draft.lookups.recipe(recipeId);
  if (!recipe || (recipe.station !== "station.workbench" && recipe.station !== "hand")) {
    return "wrong_target";
  }
  if (recipe.requires && !conditionHolds(draft, recipe.requires, player)) return "locked";
  const plain = recipe.inputs.every((one) => !one.emptied && one.consumed !== false);
  if (!plain || recipe.pels || recipe.loot) return "not_allowed";
  return undefined;
}

export function setCrafterRecipe(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  recipeId: string | null,
): Outcome {
  const crafter = zone.entity(cell.x, cell.y, cell.z);
  if (!crafter || armOf(zone, crafter)?.does !== "craft") return "wrong_target";
  if (recipeId === null) {
    const state = { ...crafter.state };
    delete state.craftRecipe;
    zone.putEntity({ ...crafter, state });
    return undefined;
  }
  const refused = crafterRefusal(draft, player, recipeId);
  if (refused) return refused;
  zone.putEntity({ ...crafter, state: { ...crafter.state, craftRecipe: recipeId } });
  return undefined;
}
