import type { LootTable, SpeciesDef } from "@azalea/content";
import { forEachBlock } from "../world/grid";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { takeFromSlot, type Slots } from "./inventory";
import { addXp, chanceOf, worldStat } from "./skills";
import type { Cell, GameReject, Player } from "./state";

type Outcome = GameReject | undefined;

/** A flower has two stages: a sprout, and in bloom. */
const BLOOM = 2;

const growKey = ({ x, y, z }: Cell) => `grow:${x},${y},${z}`;
const potKey = ({ x, y, z }: Cell) => `pot:${x},${y},${z}`;

function setInventory(draft: Draft, player: Player, inventory: Slots): void {
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
}

function speciesOf(draft: Draft, zone: ZoneDraft, entity: TileEntity): SpeciesDef | undefined {
  const growable = componentOf(zone.entityDef(entity), "growable");
  return growable ? draft.lookups.species(growable.species) : undefined;
}

/** Starts the growth timer of something that was just planted. */
export function startGrowth(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  if (!species) return;
  const { x, y, z } = entity;
  // The season decides how fast it goes, read when the timer starts (5.8).
  const sec =
    species.kind === "tree"
      ? species.growSec / Math.max(0.01, worldStat(draft, "treeGrowth"))
      : (species.kind === "flower" ? species.growSec : species.stageSec) /
        Math.max(0.01, worldStat(draft, "cropGrowth"));
  zone.schedule({ atTick: zone.after(sec), key: growKey(entity), kind: "grow", x, y, z });
}

/**
 * One growth step of a crop (6.7). On wet ground it grows a stage and the
 * ground dries. On dry ground it waits, thirsty, until someone waters it.
 * Under rain it is never thirsty and the ground stays wet (6.1).
 */
export function growCrop(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  const state = entity.state.growable;
  if (species?.kind !== "crop" || !state || state.stage >= species.stages) return;
  const { x, y, z } = entity;

  const rained = draft.raining && zone.openSky(x, y, z);
  const dry = zone.blockDef(x, y, z - 1)?.becomes?.dry;
  if (species.needsWater && !dry && !rained) {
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
  draft.note("grown", species.id);
  if (species.needsWater && dry && !rained) zone.setBlock(x, y, z - 1, dry);
  if (stage < species.stages) {
    zone.schedule({
      atTick: zone.after(species.stageSec / Math.max(0.01, worldStat(draft, "cropGrowth"))),
      key: growKey(entity),
      kind: "grow",
      x,
      y,
      z,
    });
  }
}

/** A flower comes into bloom in one step, and never asks for water (6.6). */
export function growFlower(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const species = speciesOf(draft, zone, entity);
  const state = entity.state.growable;
  if (species?.kind !== "flower" || !state || state.stage >= BLOOM) return;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, growable: { stage: BLOOM, thirsty: false } },
  });
  draft.note("grown", species.id);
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
  if (species?.kind === "crop" || species?.kind === "flower") addXp(draft, profileId, species.xp);
}

/** Ripe leaves are picked, not broken: they give their loot and are plain leaves again (6.6). */
function pick(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def?.harvest) return "wrong_target";
  // The plain block starts ripening again as it is set.
  zone.setBlock(cell.x, cell.y, cell.z, def.harvest.becomes);
  draft.give(player.profileId, zone.roll(def.harvest.loot, def.id));
  draft.count("picked", def.id);
  addXp(draft, player.profileId, def.harvest.xp);
  return undefined;
}

/**
 * The secondary action on something ready: a ripe crop is taken out, a flower
 * in bloom is picked and stays as a sprout, ripe leaves are picked, and a pot
 * gives its small harvest and starts again.
 */
export function harvest(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return pick(draft, player, zone, cell);
  if (entity.state.planter !== undefined) return harvestPlanter(draft, player, zone, entity);
  const species = speciesOf(draft, zone, entity);
  if (species?.kind === "flower") {
    if ((entity.state.growable?.stage ?? 1) < BLOOM) return "wrong_target";
    const sprout = {
      ...entity,
      state: { ...entity.state, growable: { stage: 1, thirsty: false } },
    };
    zone.putEntity(sprout);
    startGrowth(draft, zone, sprout);
    reap(draft, zone, { table: species.harvest, source: species.id }, player.profileId);
    return undefined;
  }
  const loot = zone.entityLoot(entity);
  if (!loot.ripe) return "wrong_target";
  zone.removeEntity(cell.x, cell.y, cell.z);
  reap(draft, zone, loot, player.profileId);
  return undefined;
}

/** A block that was ripening is ripe. */
export function ripen(zone: ZoneDraft, cell: Cell): void {
  const ripe = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.ripe;
  if (ripe) zone.setBlock(cell.x, cell.y, cell.z, ripe.block);
}

// Bone meal (6.6)

/**
 * Feeds whatever grows in a cell: a crop goes to its next stage whatever the
 * ground is like, a flower blooms, a sapling is a minute closer to a tree.
 * False when there is nothing there that it would help.
 */
export function fertilizeAt(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const species = entity ? speciesOf(draft, zone, entity) : undefined;
  const state = entity?.state.growable;
  if (!entity || !species || !state) return false;
  const { x, y, z } = entity;
  const key = growKey(entity);

  if (species.kind === "tree") {
    const at = zone.eventTick(key);
    if (at === undefined) return false;
    const sooner = Math.max(draft.tick + 1, at - ticks(draft.balance.growing.fertilizeTreeSec));
    if (sooner >= at) return false;
    zone.schedule({ atTick: sooner, key, kind: "grow", x, y, z });
    return true;
  }
  if (species.kind === "flower") {
    if (state.stage >= BLOOM) return false;
    zone.cancel(key);
    growFlower(draft, zone, entity);
    return true;
  }
  if (state.stage >= species.stages) return false;
  const stage = state.stage + 1;
  zone.putEntity({ ...entity, state: { ...entity.state, growable: { stage, thirsty: false } } });
  draft.note("grown", species.id);
  if (stage < species.stages) {
    zone.schedule({
      atTick: zone.after(species.stageSec / Math.max(0.01, worldStat(draft, "cropGrowth"))),
      key,
      kind: "grow",
      x,
      y,
      z,
    });
  } else {
    zone.cancel(key);
  }
  return true;
}

/** Uses one bone meal from the hand on a cell. */
export function fertilize(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const held = player.inventory[player.selected];
  if (!held || draft.lookups.item(held.item)?.use?.kind !== "fertilize") return "wrong_target";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  if (!fertilizeAt(draft, zone, cell)) return "wrong_target";
  setInventory(draft, player, taken.slots);
  return undefined;
}

// Planters (6.6)

/** How long a species takes from planted to grown, with no season and no thirst. */
function fullSec(species: SpeciesDef): number {
  return species.kind === "crop" ? species.stageSec * (species.stages - 1) : species.growSec;
}

function startPlanter(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  planted: { species: string; item: string },
): void {
  const planter = componentOf(zone.entityDef(entity), "planter");
  const species = draft.lookups.species(planted.species);
  if (!planter || !species) return;
  const { x, y, z } = entity;
  const readyAtTick = zone.after(fullSec(species) * planter.timeFactor);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, planter: { ...planted, readyAtTick, ready: false } },
  });
  zone.schedule({ atTick: readyAtTick, key: potKey(entity), kind: "planterDone", x, y, z });
}

/** Puts the sapling or seed in hand into an empty pot. It is used up. */
export function plant(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !componentOf(zone.entityDef(entity), "planter")) return "wrong_target";
  if (entity.state.planter) return "not_empty";
  const held = player.inventory[player.selected];
  const places = held ? draft.lookups.item(held.item)?.places : undefined;
  const growable = places
    ? componentOf(draft.lookups.tileEntityDef(places), "growable")
    : undefined;
  if (!held || !growable || !draft.lookups.species(growable.species)) return "wrong_target";
  const taken = takeFromSlot(player.inventory, player.selected, 1);
  if (!taken) return "missing_items";
  setInventory(draft, player, taken.slots);
  startPlanter(draft, zone, entity, { species: growable.species, item: held.item });
  return undefined;
}

/** What grows in a pot is ready, and waits to be picked. */
export function planterDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.planter;
  if (!entity || !state || state.ready) return;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, planter: { ...state, readyAtTick: null, ready: true } },
  });
  draft.note("grown", state.species);
}

/**
 * What a pot gives: the species' usual harvest times the pot's `yieldFactor`,
 * rounded up, at least one of each thing. A tree gives what its blocks would
 * drop, as items.
 */
function potHarvest(
  draft: Draft,
  zone: ZoneDraft,
  species: SpeciesDef,
  yieldFactor: number,
): ItemStack[] {
  const part = (count: number) => Math.max(1, Math.ceil(count * yieldFactor));
  if (species.kind !== "tree") {
    return zone
      .roll(species.harvest, species.id)
      .flatMap((stack) => draft.stacksOf(stack.item, part(stack.count)));
  }
  const counts = new Map<string, number>();
  for (const cell of draft.lookups.structure(species.structure)?.cells ?? []) {
    const item = draft.lookups.blockDef(cell.block)?.drops.rolls[0]?.item;
    if (item) counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  return [...counts].flatMap(([item, count]) => draft.stacksOf(item, part(count)));
}

function harvestPlanter(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  entity: TileEntity,
): Outcome {
  const state = entity.state.planter;
  const planter = componentOf(zone.entityDef(entity), "planter");
  const species = state ? draft.lookups.species(state.species) : undefined;
  if (!state || !planter || !species) return "wrong_target";
  if (!state.ready) return "not_done";
  draft.give(player.profileId, potHarvest(draft, zone, species, planter.yieldFactor));
  draft.count("potted", species.id);
  if (species.kind !== "tree") draft.see("harvested", species.id);
  // It starts again by itself.
  startPlanter(draft, zone, entity, { species: state.species, item: state.item });
  return undefined;
}

/**
 * The quick verb on a pot: a ready one is picked, and one still growing is
 * emptied, which hands back what was planted. A pot can be picked up when empty.
 */
export function emptyPlanter(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.planter;
  if (!entity || !state) return "wrong_target";
  if (state.ready) return harvestPlanter(draft, player, zone, entity);
  zone.cancel(potKey(entity));
  zone.putEntity({ ...entity, state: { ...entity.state, planter: null } });
  draft.give(player.profileId, draft.stacksOf(state.item, 1));
  return undefined;
}

/**
 * After a load: whatever should be growing finds its timer again. Flowers
 * planted before they could bloom start, leaves that ripen start ripening,
 * and a pot that was growing goes on.
 */
export function refreshGrowing(draft: Draft): void {
  const ripens = draft.lookups.blocks.some((block) => block.becomes?.ripe);
  for (const zoneId of draft.zoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const entity of [...zone.tileEntities.values()]) {
      const { x, y, z } = entity;
      const species = speciesOf(draft, zone, entity);
      const sprout = (entity.state.growable?.stage ?? 1) < BLOOM;
      if (species?.kind === "flower" && sprout && !zone.hasEvent(growKey(entity))) {
        startGrowth(draft, zone, entity);
      }
      const pot = entity.state.planter;
      if (pot && pot.readyAtTick !== null && !zone.hasEvent(potKey(entity))) {
        const atTick = Math.max(pot.readyAtTick, draft.tick + 1);
        zone.schedule({ atTick, key: potKey(entity), kind: "planterDone", x, y, z });
      }
    }
    if (!ripens) continue;
    const cells: Cell[] = [];
    forEachBlock(zone.grid, (x, y, z) => cells.push({ x, y, z }));
    for (const cell of cells) zone.refreshRipe(cell.x, cell.y, cell.z);
  }
}
