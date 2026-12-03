import { PLACEABLE_SHAPES, type ItemDef, type LootTable, type RecipeDef } from "@azalea/content";
import { bodyOverlapsCell, inReach, stepMovement } from "../movement";
import { ZONE_LAYERS, blockAt } from "../world/grid";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { claimQuest, pinQuest, useItem } from "./almanac";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import {
  addStack,
  addStacks,
  canMerge,
  chargesOf,
  countWhere,
  durabilityOf,
  takeFromSlot,
  takeWhere,
  withSlot,
  type Slots,
} from "./inventory";
import { addXp, chanceOf, conditionHolds, itemMatcher } from "./skills";
import type { Cell, GameAction, GameReject, Player, SlotRef } from "./state";

type PlayerAction = Exclude<GameAction, { type: "tick" | "join" | "leave" }>;
type ActionOf<T extends PlayerAction["type"]> = Extract<PlayerAction, { type: T }>;
type Outcome = GameReject | undefined;

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

function isCell(cell: Cell): boolean {
  return Number.isInteger(cell.x) && Number.isInteger(cell.y) && Number.isInteger(cell.z);
}

function validSlot(slots: Slots, slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < slots.length;
}

function reaches(draft: Draft, player: Player, cell: Cell): boolean {
  return inReach(player.body, cell.x, cell.y, cell.z, draft.config);
}

function anyoneIn(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((other) => bodyOverlapsCell(other.body, cell.x, cell.y, cell.z, draft.config));
}

function setInventory(draft: Draft, player: Player, inventory: Slots): Player {
  const next = { ...player, inventory };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return next;
}

/** True when a tile entity holds something that breaking it would spill. */
export function holdsSomething(entity: TileEntity): boolean {
  return (
    entity.state.container?.slots.some((slot) => slot !== null) === true ||
    (entity.state.accumulator?.output ?? null) !== null
  );
}

export interface BreakTarget {
  readonly entity: TileEntity | null;
  /** The block or tile entity id, which names its loot for pity counts. */
  readonly source: string;
  readonly hardness: number;
  readonly tool: string;
  readonly minTier: number;
}

/** What breaking a cell would break, or why it cannot be broken (6.4). */
export function breakTargetAt(
  zone: ZoneDraft,
  cell: Cell,
): { ok: true; target: BreakTarget } | { ok: false; reject: GameReject } {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (entity) {
    const breakable = zone.entityDef(entity)?.breakable;
    if (!breakable) return { ok: false, reject: "not_allowed" };
    if (breakable.requiresEmpty && holdsSomething(entity))
      return { ok: false, reject: "not_empty" };
    const { hardness, tool, minTier } = breakable;
    return { ok: true, target: { entity, source: entity.def, hardness, tool, minTier } };
  }
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def) return { ok: false, reject: "wrong_target" };
  if (def.unbreakable) return { ok: false, reject: "not_allowed" };
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (above && zone.entityDef(above)?.blocksMovement) {
    return { ok: false, reject: "supports_something" };
  }
  const { hardness, tool, minTier } = def;
  return { ok: true, target: { entity: null, source: def.id, hardness, tool, minTier } };
}

/** The tool a player is breaking with, or undefined for a bare hand or a worn tool. */
export function heldTool(draft: Draft, player: Player): ItemDef["tool"] {
  const held = player.inventory[player.selected];
  return held && durabilityOf(held) > 0 ? draft.lookups.item(held.item)?.tool : undefined;
}

/**
 * Takes one use off the tool in a slot. A tool at 0 stays in the bag, worn
 * (6.4). A practiced hand sometimes spares the tool (the `toolWear` stat).
 */
export function wearTool(draft: Draft, player: Player, slot: number): Player {
  const stack = player.inventory[slot];
  const left = durabilityOf(stack);
  if (!stack || left < 1) return player;
  const spare = chanceOf(draft, player, "toolWear", -1);
  if (spare > 0 && draft.rng.chance(spare)) return player;
  return setInventory(
    draft,
    player,
    withSlot(player.inventory, slot, { ...stack, inst: { durability: left - 1 } }),
  );
}

/** Starts the growth timer of something that was just planted. */
function startGrowth(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const growable = componentOf(zone.entityDef(entity), "growable");
  const species = growable ? draft.lookups.species(growable.species) : undefined;
  if (!species) return;
  const { x, y, z } = entity;
  zone.schedule({
    atTick: zone.after(species.kind === "tree" ? species.growSec : species.stageSec),
    key: `grow:${x},${y},${z}`,
    kind: "grow",
    x,
    y,
    z,
  });
}

// Breaking (6.4). Progress is added by the tick, here a player only picks a target.

function breakStart(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"breakStart">) {
  if (!isCell(a)) return "wrong_target";
  if (!reaches(draft, player, a)) return "too_far";
  const found = breakTargetAt(zone, a);
  if (!found.ok) return found.reject;
  draft.setPlayer({ ...player, breaking: { x: a.x, y: a.y, z: a.z } });
  return undefined;
}

// Placing (6.5)

function place(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"place">): Outcome {
  if (!validSlot(player.inventory, a.slot)) return "not_allowed";
  const stack = player.inventory[a.slot];
  const places = stack ? draft.lookups.item(stack.item)?.places : undefined;
  if (!places) return "wrong_target";
  if (!isCell(a) || !inBounds(zone.bounds, a.x, a.y, a.z)) return "out_of_bounds";
  if (!reaches(draft, player, a)) return "too_far";
  if (!zone.isEmpty(a.x, a.y, a.z)) return "blocked";

  const taken = takeFromSlot(player.inventory, a.slot, 1);
  if (!taken) return "missing_items";

  const block = draft.lookups.blockDef(places);
  if (block) {
    // Stairs, ladders and fences wait for their rules.
    if (!PLACEABLE_SHAPES.includes(block.shape)) return "not_allowed";
    const touches = SIDES.some(
      ([dx, dy, dz]) => blockAt(zone.grid, a.x + dx, a.y + dy, a.z + dz) !== 0,
    );
    if (!touches) return "no_support";
    if (block.solid && anyoneIn(draft, zone, a)) return "blocked";
    setInventory(draft, player, taken.slots);
    zone.setBlock(a.x, a.y, a.z, block.id);
    return undefined;
  }

  const def = draft.lookups.tileEntityDef(places);
  if (!def) return "not_allowed";
  const below = zone.blockDef(a.x, a.y, a.z - 1);
  if (!below?.solid || below.shape !== "cube" || !below.walkableTop) return "no_support";
  if (def.placeOn && !def.placeOn.some((tag) => below.tags.includes(tag))) return "wrong_target";
  if (def.blocksMovement && anyoneIn(draft, zone, a)) return "blocked";
  setInventory(draft, player, taken.slots);
  const entity = createTileEntity(def, a.x, a.y, a.z);
  zone.putEntity(entity);
  startGrowth(draft, zone, entity);
  return undefined;
}

// Using things (6.6, 6.7)

export function closeContainer(draft: Draft, player: Player): Player {
  if (!player.open) return player;
  const next = { ...player, open: null };
  draft.setPlayer(next);
  draft.out.push({ type: "containerClosed", profileId: player.profileId, ...player.open });
  return next;
}

function open(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity?.state.container) return "wrong_target";
  const closed = closeContainer(draft, player);
  draft.setPlayer({ ...closed, open: cell });
  draft.out.push({ type: "containerOpened", profileId: player.profileId, ...cell });
  return undefined;
}

function till(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  if (item?.use?.kind !== "till" || durabilityOf(held) < 1) return "wrong_target";
  const target = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.hoe;
  if (!target) return "wrong_target";
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (
    zone.blockDef(cell.x, cell.y, cell.z + 1) ||
    (above && zone.entityDef(above)?.blocksMovement)
  ) {
    return "blocked";
  }
  if (above) zone.popEntity(above);
  zone.setBlock(cell.x, cell.y, cell.z, target);
  wearTool(draft, player, player.selected);
  return undefined;
}

function fill(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  if (item?.use?.kind !== "fill") return "wrong_target";
  if (player.activity) return "busy";
  // Water is scooped out of the open sky: the whole column must be empty.
  for (let z = 0; z < ZONE_LAYERS; z++) {
    if (blockAt(zone.grid, cell.x, cell.y, z) !== 0) return "wrong_target";
  }
  const endsAtTick = zone.after(draft.balance.bucket.fillSec);
  draft.setPlayer({ ...player, activity: { kind: "fill", slot: player.selected, endsAtTick } });
  draft.out.push({ type: "activity", profileId: player.profileId });
  zone.schedule({
    atTick: endsAtTick,
    key: `activity:${player.profileId}`,
    kind: "activityDone",
    profileId: player.profileId,
  });
  return undefined;
}

function water(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  const charges = chargesOf(held);
  if (!held || !item?.charges || item.use?.kind !== "water" || charges < 1) return "wrong_target";
  const target = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.water;
  if (!target) return "wrong_target";

  zone.setBlock(cell.x, cell.y, cell.z, target);
  const left: ItemStack | null =
    charges > 1
      ? { ...held, inst: { charges: charges - 1 } }
      : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
  setInventory(draft, player, withSlot(player.inventory, player.selected, left));

  // A crop that was waiting for water drinks at once.
  const above = zone.entity(cell.x, cell.y, cell.z + 1);
  if (above?.state.growable?.thirsty) growCrop(draft, zone, above);
  return undefined;
}

/**
 * One growth step of a crop (6.7). On wet ground it grows a stage and the
 * ground dries. On dry ground it waits, thirsty, until someone waters it.
 */
export function growCrop(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const growable = componentOf(zone.entityDef(entity), "growable");
  const species = growable ? draft.lookups.species(growable.species) : undefined;
  const state = entity.state.growable;
  if (species?.kind !== "crop" || !state || state.stage >= species.stages) return;
  const { x, y, z } = entity;

  const dry = zone.blockDef(x, y, z - 1)?.becomes?.dry;
  if (species.needsWater && !dry) {
    if (!state.thirsty) {
      zone.putEntity({
        ...entity,
        state: { ...entity.state, growable: { ...state, thirsty: true } },
      });
    }
    return;
  }

  const stage = state.stage + 1;
  zone.putEntity({ ...entity, state: { ...entity.state, growable: { stage, thirsty: false } } });
  if (species.needsWater && dry) zone.setBlock(x, y, z - 1, dry);
  if (stage < species.stages) {
    zone.schedule({
      atTick: zone.after(species.stageSec),
      key: `grow:${x},${y},${z}`,
      kind: "grow",
      x,
      y,
      z,
    });
  }
}

/**
 * Hands a ripe harvest to whoever picked it (6.7): the loot, now and then one
 * more of the main thing (the `cropYield` stat), the XP, and a count for the world.
 */
export function reap(
  draft: Draft,
  zone: ZoneDraft,
  loot: { table: LootTable; source: string },
  profileId: string,
): void {
  const stacks = zone.roll(loot.table, loot.source);
  const picker = draft.player(profileId);
  const main = loot.table.rolls[0]?.item;
  const bonus = picker ? chanceOf(draft, picker, "cropYield") : 0;
  if (main && bonus > 0 && draft.rng.chance(bonus)) stacks.push(...draft.stacksOf(main, 1));
  draft.give(profileId, stacks);
  draft.count("harvested", loot.source);
  draft.see("harvested", loot.source);
  const species = draft.lookups.species(loot.source);
  if (species?.kind === "crop") addXp(draft, profileId, species.xp);
}

function harvest(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return "wrong_target";
  const loot = zone.entityLoot(entity);
  if (!loot.ripe) return "wrong_target";
  zone.removeEntity(cell.x, cell.y, cell.z);
  reap(draft, zone, loot, player.profileId);
  return undefined;
}

function deposit(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const component = entity ? componentOf(zone.entityDef(entity), "accumulator") : undefined;
  const state = entity?.state.accumulator;
  if (!entity || !component || !state) return "wrong_target";
  const held = player.inventory[player.selected];
  const value = held ? component.values[held.item] : undefined;
  if (!held || !value) return "wrong_target";
  if (state.readyAtTick !== null || state.output !== null) return "not_empty";

  const count = Math.min(held.count, Math.floor((component.threshold - state.units) / value));
  const taken = count >= 1 ? takeFromSlot(player.inventory, player.selected, count) : null;
  if (!taken) return "not_empty";
  setInventory(draft, player, taken.slots);

  const units = state.units + count * value;
  const full = units >= component.threshold;
  const readyAtTick = full ? zone.after(component.timeSec) : null;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, accumulator: { units, readyAtTick, output: null } },
  });
  if (readyAtTick !== null) {
    zone.schedule({
      atTick: readyAtTick,
      key: `acc:${cell.x},${cell.y},${cell.z}`,
      kind: "accumulatorDone",
      ...cell,
    });
  }
  return undefined;
}

function collect(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.accumulator;
  if (!entity || !state?.output) return "wrong_target";
  const added = addStack(player.inventory, state.output, draft.lookups.item);
  if (added.left === state.output.count) return "inventory_full";
  setInventory(draft, player, added.slots);
  const output = added.left > 0 ? { ...state.output, count: added.left } : null;
  zone.putEntity({ ...entity, state: { ...entity.state, accumulator: { ...state, output } } });
  return undefined;
}

function interact(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"interact">): Outcome {
  if (!isCell(a)) return "wrong_target";
  const cell: Cell = { x: a.x, y: a.y, z: a.z };
  // A bucket is filled from a column of open sky, so only the distance on the ground counts.
  const aim = a.verb === "fill" ? { ...cell, z: Math.floor(player.body.h / 2) } : cell;
  if (!reaches(draft, player, aim)) return "too_far";
  switch (a.verb) {
    case "open":
      return open(draft, player, zone, cell);
    case "till":
      return till(draft, player, zone, cell);
    case "fill":
      return fill(draft, player, zone, cell);
    case "water":
      return water(draft, player, zone, cell);
    case "harvest":
      return harvest(draft, player, zone, cell);
    case "deposit":
      return deposit(draft, player, zone, cell);
    case "collect":
      return collect(draft, player, zone, cell);
    default:
      return "not_allowed";
  }
}

// Crafting and repair (6.7)

/** The station a tile entity offers to someone crafting at it, if any. A machine offers none. */
function stationAt(zone: ZoneDraft, cell: Cell): string | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const processor = entity ? componentOf(zone.entityDef(entity), "processor") : undefined;
  return processor?.auto ? undefined : processor?.station;
}

/**
 * Recipes a player cannot make from a list: a table is worked at its station
 * (a sieve), and fluids and buckets that come back empty belong to the
 * machines of stage B's rules.
 */
function madeFromList(recipe: RecipeDef): boolean {
  if (recipe.loot || recipe.fluidIn || recipe.fluidOut) return false;
  return !recipe.inputs.some((input) => input.emptied);
}

/** What `count` crafts give. Outputs with a chance are rolled once per craft. */
export function craftOutputs(draft: Draft, recipe: RecipeDef, count: number, roll: boolean) {
  const stacks: ItemStack[] = [];
  for (const output of recipe.outputs) {
    let total = 0;
    for (let i = 0; i < count; i++) {
      if (!roll || output.chance === undefined || draft.rng.chance(output.chance)) {
        total += output.count;
      }
    }
    stacks.push(...draft.stacksOf(output.item, total));
  }
  return stacks;
}

/** Hands over what a craft made, counts it for the world and gives its XP. */
export function deliverCraft(
  draft: Draft,
  profileId: string,
  recipe: RecipeDef,
  count: number,
): void {
  const stacks = craftOutputs(draft, recipe, count, true);
  draft.give(profileId, stacks);
  for (const stack of stacks) draft.count("crafted", stack.item, stack.count);
  addXp(draft, profileId, recipe.xp, count);
}

function craft(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"craft">): Outcome {
  const recipe = draft.lookups.recipe(a.recipeId);
  if (!recipe) return "wrong_target";
  if (recipe.requires && !conditionHolds(draft, recipe.requires, player)) return "locked";
  if (!madeFromList(recipe)) return "not_allowed";
  if (!Number.isInteger(a.count) || a.count < 1 || a.count > 99) return "not_allowed";
  if (player.activity) return "busy";
  if (recipe.station !== "hand") {
    if (!a.station || !isCell(a.station)) return "wrong_target";
    if (stationAt(zone, a.station) !== recipe.station) return "wrong_target";
    if (!reaches(draft, player, a.station)) return "too_far";
  }

  let inventory: Slots = player.inventory;
  for (const input of recipe.inputs) {
    const matches = itemMatcher(draft, input.ref);
    if (input.consumed === false) {
      if (countWhere(inventory, matches) < input.count) return "missing_items";
      continue;
    }
    const next = takeWhere(inventory, matches, input.count * a.count);
    if (!next) return "missing_items";
    inventory = next;
  }
  // Everything the craft could give must fit once the inputs are gone.
  if (
    addStacks(inventory, craftOutputs(draft, recipe, a.count, false), draft.lookups.item).left
      .length
  ) {
    return "inventory_full";
  }

  const spent = setInventory(draft, player, inventory);
  if (recipe.timeSec <= 0) {
    deliverCraft(draft, player.profileId, recipe, a.count);
    return undefined;
  }
  const endsAtTick = draft.tick + ticks(recipe.timeSec * a.count);
  draft.setPlayer({
    ...spent,
    activity: { kind: "craft", recipe: recipe.id, count: a.count, endsAtTick },
  });
  draft.out.push({ type: "activity", profileId: player.profileId });
  zone.schedule({
    atTick: endsAtTick,
    key: `activity:${player.profileId}`,
    kind: "activityDone",
    profileId: player.profileId,
  });
  return undefined;
}

function repair(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"repair">): Outcome {
  if (!validSlot(player.inventory, a.slot)) return "not_allowed";
  if (!isCell(a) || !stationAt(zone, a)) return "wrong_target";
  if (!reaches(draft, player, a)) return "too_far";
  const stack = player.inventory[a.slot];
  const tool = stack ? draft.lookups.item(stack.item)?.tool : undefined;
  if (!stack || !tool?.repair) return "wrong_target";
  if (durabilityOf(stack) >= tool.durability) return "not_allowed";
  const cost = tool.repair;
  const paid = takeWhere(player.inventory, (itemId) => itemId === cost.item, cost.count);
  if (!paid) return "missing_items";
  setInventory(
    draft,
    player,
    withSlot(paid, a.slot, { ...stack, inst: { durability: tool.durability } }),
  );
  const { repairSkill, repairXp } = draft.balance.skills;
  addXp(draft, player.profileId, { skill: repairSkill, amount: repairXp });
  return undefined;
}

// Moving items (6.6)

function moveItem(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"moveItem">): Outcome {
  const chest = player.open ? zone.entity(player.open.x, player.open.y, player.open.z) : undefined;
  const chestSlots = chest?.state.container?.slots;
  const usesChest = a.from.c === "container" || a.to.c === "container";
  if (usesChest && (!chest || !chestSlots)) return "not_allowed";

  const slotsOf = (ref: SlotRef): Slots =>
    ref.c === "inv" ? player.inventory : (chestSlots ?? []);
  const same = a.from.c === a.to.c;
  let from = slotsOf(a.from);
  let to = slotsOf(a.to);
  if (!validSlot(from, a.from.slot)) return "not_allowed";
  if (a.to.slot !== -1 && !validSlot(to, a.to.slot)) return "not_allowed";
  if (!Number.isInteger(a.count) || a.count < 1) return "not_allowed";
  if (same && (a.to.slot === -1 || a.to.slot === a.from.slot)) return "not_allowed";

  const source = from[a.from.slot];
  if (!source || source.count < a.count) return "missing_items";

  // A container that only takes some kinds of things refuses the rest.
  const filter = componentOf(chest ? zone.entityDef(chest) : undefined, "container")?.filter;
  const allowed = (stack: ItemStack, side: SlotRef): boolean =>
    side.c !== "container" ||
    !filter ||
    filter.some((tag) => draft.lookups.item(stack.item)?.tags.includes(tag));
  if (!allowed(source, a.to)) return "not_allowed";

  const maxStack = draft.lookups.item(source.item)?.maxStack ?? 1;
  let moved: number;
  if (a.to.slot === -1) {
    const added = addStack(to, { ...source, count: a.count }, draft.lookups.item);
    moved = a.count - added.left;
    if (moved < 1) return "inventory_full";
    to = added.slots;
    from = takeFromSlot(from, a.from.slot, moved)?.slots ?? from;
  } else {
    const target = same ? from[a.to.slot] : to[a.to.slot];
    if (target && !canMerge(target, source)) {
      // Only a whole stack can trade places with a different one.
      if (a.count !== source.count || !allowed(target, a.from)) return "not_allowed";
      if (same) {
        from = to = withSlot(withSlot(from, a.from.slot, target), a.to.slot, source);
      } else {
        from = withSlot(from, a.from.slot, target);
        to = withSlot(to, a.to.slot, source);
      }
    } else {
      moved = Math.min(a.count, maxStack - (target?.count ?? 0));
      if (moved < 1) return "inventory_full";
      const taken = takeFromSlot(from, a.from.slot, moved);
      if (!taken) return "missing_items";
      const placed = { ...source, count: (target?.count ?? 0) + moved };
      if (same) {
        from = to = withSlot(taken.slots, a.to.slot, placed);
      } else {
        from = taken.slots;
        to = withSlot(to, a.to.slot, placed);
      }
    }
  }

  const inventory = a.from.c === "inv" ? from : a.to.c === "inv" ? to : null;
  const container = a.from.c === "container" ? from : a.to.c === "container" ? to : null;
  if (inventory) setInventory(draft, player, inventory);
  if (container && chest) {
    zone.putEntity(
      { ...chest, state: { ...chest.state, container: { slots: container } } },
      "container",
    );
  }
  return undefined;
}

function dropItem(draft: Draft, player: Player, zone: ZoneDraft, a: ActionOf<"dropItem">): Outcome {
  if (!validSlot(player.inventory, a.slot) || !Number.isInteger(a.count)) return "not_allowed";
  const taken = takeFromSlot(player.inventory, a.slot, a.count);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  // The one who dropped it steps away before it can come back to them.
  zone.spawnDrop(taken.taken, player.body.x, player.body.y, player.body.h, {
    profileId: player.profileId,
    untilTick: zone.after(draft.balance.drops.ownDropDelaySec),
  });
  return undefined;
}

/** Applies one player intent to the draft. Returns why it was refused, if it was. */
export function applyPlayerAction(draft: Draft, action: PlayerAction): Outcome {
  const player = draft.player(action.profileId);
  const zone = player ? draft.zone(player.zoneId) : undefined;
  if (!player || !zone) return "not_allowed";

  switch (action.type) {
    case "move":
      draft.setPlayer({
        ...player,
        body: stepMovement(player.body, action.input, zone.view, draft.config),
      });
      return undefined;
    case "selectSlot":
      if (!Number.isInteger(action.slot) || action.slot < 0) return "not_allowed";
      if (action.slot >= draft.balance.inventory.hotbarSlots) return "not_allowed";
      // Changing what is held stops the breaking it was doing (6.4).
      draft.setPlayer({ ...player, selected: action.slot, breaking: null });
      return undefined;
    case "breakStart":
      return breakStart(draft, player, zone, action);
    case "breakCancel":
      if (player.breaking) draft.setPlayer({ ...player, breaking: null });
      return undefined;
    case "place":
      return place(draft, player, zone, action);
    case "interact":
      return interact(draft, player, zone, action);
    case "containerClose":
      closeContainer(draft, player);
      return undefined;
    case "craft":
      return craft(draft, player, zone, action);
    case "repair":
      return repair(draft, player, zone, action);
    case "moveItem":
      return moveItem(draft, player, zone, action);
    case "dropItem":
      return dropItem(draft, player, zone, action);
    case "useItem":
      return useItem(draft, player, action.slot);
    case "claimQuest":
      return claimQuest(draft, player, action.questId);
    case "pinQuest":
      return pinQuest(draft, player, action.questId, action.pinned);
  }
}
