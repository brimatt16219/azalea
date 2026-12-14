import { livingEarn } from "./living";
import { dynamoEvent } from "./dynamo";
import { gatherTakes, ritesTick } from "./rites";
import { statOf } from "./skills";
import { charmsTick, phantomEvent } from "./charms";
import { aetherTick, runeEvent, turretEvent } from "./spells";
import { golemEvent } from "./golems";
import { isNight } from "./skills";
import { fontPour, heartsTick, vitalityHour } from "./heartcraft";
import { starlightHour } from "./starlight";
import { bugsTick } from "./bugs";
import { hiveEvent, scoopHive } from "./bees";
import { sticksEvent } from "./genetics";
import { signalsStep } from "./signals";
import { armStep } from "./arms";
import { backpackHas, compact, feedFromBackpack } from "./cards";
import { eat } from "./vitals";
import { jobEvent } from "./jobs";
import { combatTick } from "./combat";
import { dungeonTick } from "./dungeons";
import { fishingTick } from "./fishing";
import { huntFound } from "./festivals";
import { minigameTick } from "./minigames";
import { bodyOverlapsCell } from "../movement";
import { cellKey, forEachBlock } from "../world/grid";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import { inBounds } from "../world/zone";
import { breakTargetAt, closeContainer, deliverCraft, heldTool, useTool } from "./actions";
import { advanceClock, rainStep, sleepTick } from "./days";
import { cafeEvent } from "./cafe";
import { cartsTick } from "./carts";
import { dockContents, islandsTick, voyagesTick } from "./sky";
import { compassTick } from "./compass";
import { eddyTick } from "./eddy";
import { contraptionEvent, ridersTick } from "./contraptions";
import { seatTick } from "./hospitality";
import { animalsTick } from "./ranch";
import { petsTick } from "./pets";
import { LEAVES_TAG, componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { foundryContents, holdsMetal } from "./foundry";
import { brewDone } from "./brewing";
import { riteEvent } from "./rituals";
import { growCrop, growFlower, planterDone, reap, ripen, tendedOf } from "./growing";
import { nap } from "./helpers";
import { addStack, hasRoomFor } from "./inventory";
import { finishWork, generate, machineAt, processDone } from "./machines";
import { cutWires, sparkEvent } from "./spark";
import { mendBloomsteel, nectarEvent, tillerKeeps } from "./nectar";
import { beltContents, beltStep, funnelStep, torqueEvent } from "./torque";
import { ductStep, extractStep, transitContents } from "./logistics";
import { pumpStep } from "./fluids";
import { isLocker } from "./town";
import { cookDone } from "./cooking";
import { quirkMagnet } from "./gear";
import { hungryLooks, hungryTakes, wardEvent, wardTick } from "./magicPieces";
import { addXp, breakSpeedOf, chanceOf, reaches } from "./skills";
import type { Cell, Drop, Player, ScheduledEvent } from "./state";
import { VILLAGER_STEP_TICKS, finishBloom, villagerStep } from "./villagers";

/** Float sums of twenty 0.05s do not always reach exactly 1. */
const DONE = 1 - 1e-9;

const FLAT_SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The three rule events every zone keeps running (6.1). */
export function ruleEvents(
  tick: number,
  rules: { grassSpreadEverySec: number; tallGrassEverySec: number; giftEverySec: number },
): ScheduledEvent[] {
  // Each looks over the whole island, and their periods divide the hour, so started
  // together they would all run on the hour, in the same tick the villagers set out.
  // A few ticks apart, each has a tick of its own for good (a tick is 50 ms of game).
  return [
    {
      atTick: tick + ticks(rules.grassSpreadEverySec) + 1,
      key: "rule:grassSpread",
      kind: "grassSpread",
    },
    { atTick: tick + ticks(rules.giftEverySec) + 2, key: "rule:gift", kind: "gift" },
    { atTick: tick + ticks(rules.tallGrassEverySec) + 3, key: "rule:sprout", kind: "sprout" },
  ];
}

// Scheduled events

/** A sapling becomes a tree if there is room for all of it (6.8). */
function growTree(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  species: {
    id: string;
    retrySec: number;
    structure: string;
    tags?: readonly string[] | undefined;
  },
): void {
  const { x, y, z } = entity;
  const cells = (draft.lookups.structure(species.structure)?.cells ?? []).map((cell) => ({
    x: x + cell.dx,
    y: y + cell.dy,
    z: z + cell.dz,
    block: cell.block,
  }));
  const players = draft.sortedPlayers(zone.id);
  const fits = cells.every((cell) => {
    const own = cell.x === x && cell.y === y && cell.z === z;
    if (!inBounds(zone.bounds, cell.x, cell.y, cell.z)) return false;
    if (!own && !zone.isEmpty(cell.x, cell.y, cell.z)) return false;
    return !players.some((p) => bodyOverlapsCell(p.body, cell.x, cell.y, cell.z, draft.config));
  });
  if (!fits) {
    zone.schedule({
      atTick: zone.after(species.retrySec),
      key: `grow:${x},${y},${z}`,
      kind: "grow",
      x,
      y,
      z,
    });
    return;
  }
  zone.removeEntity(x, y, z);
  zone.setBlocks(cells);
  draft.count("grown", species.id);
  // A kind of tree counts too ("a resource tree"), without counting the tree twice.
  for (const tag of species.tags ?? []) draft.tally(`grown:${tag}`);
  if (draft.summary) draft.summary.trees += 1;
}

function grow(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const growable = entity ? componentOf(zone.entityDef(entity), "growable") : undefined;
  const species = growable ? draft.lookups.species(growable.species) : undefined;
  if (!entity || !species) return;
  if (species.kind === "tree") growTree(draft, zone, entity, species);
  else if (species.kind === "flower") growFlower(draft, zone, entity);
  else growCrop(draft, zone, entity);
}

/** A leaf with no log near fades and leaves its drops on the ground (6.8). */
function leafDecay(zone: ZoneDraft, cell: Cell): void {
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def?.tags.includes(LEAVES_TAG) || zone.logNear(cell.x, cell.y, cell.z)) return;
  zone.removeBlock(cell.x, cell.y, cell.z);
  zone.spawnDrops(zone.roll(def.drops, def.id), cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
}

/** A block left alone for long enough settles into something else (idle farmland). */
function idle(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const target = zone.blockDef(cell.x, cell.y, cell.z)?.becomes?.idle;
  if (!target || zone.entity(cell.x, cell.y, cell.z + 1)) return;
  // A Tiller Tulip at work keeps its farmland (v0.7, 6.3).
  if (tillerKeeps(draft, zone, cell)) {
    zone.refreshIdle(cell.x, cell.y, cell.z);
    return;
  }
  zone.setBlock(cell.x, cell.y, cell.z, target.block);
}

function accumulatorDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const component = entity ? componentOf(zone.entityDef(entity), "accumulator") : undefined;
  if (!entity || !component || entity.state.accumulator?.readyAtTick == null) return;
  const output = draft.stacksOf(component.output.item, component.output.count)[0] ?? null;
  draft.note("made", component.output.item, component.output.count);
  zone.putEntity({
    ...entity,
    state: { ...entity.state, accumulator: { units: 0, readyAtTick: null, output } },
  });
}

/** Ends a player's activity and hands over what it made. */
export function finishActivity(draft: Draft, profileId: string): void {
  const player = draft.player(profileId);
  const activity = player?.activity;
  if (!player || !activity) return;
  draft.setPlayer({ ...player, activity: null });
  draft.out.push({ type: "activity", profileId });

  if (activity.kind === "craft") {
    const recipe = draft.lookups.recipe(activity.recipe);
    if (recipe) {
      deliverCraft(draft, profileId, recipe, activity.count, undefined, activity.mutation);
    }
    return;
  }
  if (activity.kind === "work") {
    finishWork(draft, profileId, activity.recipe);
    return;
  }
  // The bucket fills only if it is still where it was when the player began.
  const stack = player.inventory[activity.slot];
  const use = stack ? draft.lookups.item(stack.item)?.use : undefined;
  const filled = use?.kind === "fill" ? draft.stacksOf(use.becomes, 1)[0] : undefined;
  if (!filled) return;
  const inventory = player.inventory.slice();
  inventory[activity.slot] = filled;
  draft.setPlayer({ ...player, activity: null, inventory });
  draft.out.push({ type: "inventory", profileId });
}

/** Dirt beside grass slowly turns to grass (6.8). */
function grassSpread(draft: Draft, zone: ZoneDraft): void {
  const { rules } = draft.balance;
  const table = draft.lookups.blockTable;
  const changes: { x: number; y: number; z: number; block: string }[] = [];
  forEachBlock(zone.grid, (x, y, z, block) => {
    const target = table.defOf(block)?.becomes?.spread;
    if (!target || !zone.isEmpty(x, y, z + 1)) return;
    const beside = FLAT_SIDES.some(([dx, dy]) => zone.blockDef(x + dx, y + dy, z)?.id === target);
    if (beside && draft.rng.chance(rules.grassSpreadChance))
      changes.push({ x, y, z, block: target });
  });
  // Applied together, so grass moves one block per pass at most.
  zone.setBlocks(changes);
}

/** Now and then something sprouts on bare ground, up to a cap (tall grass on grass, 6.8). */
function sprout(draft: Draft, zone: ZoneDraft): void {
  const { rules } = draft.balance;
  const table = draft.lookups.blockTable;
  const spots: { x: number; y: number; z: number; def: string }[] = [];
  const kinds = new Set<string>();
  forEachBlock(zone.grid, (x, y, z, block) => {
    const def = table.defOf(block)?.sprouts;
    if (!def) return;
    kinds.add(def);
    spots.push({ x, y, z: z + 1, def });
  });
  const cap = Math.floor(spots.length / rules.tallGrassPerGrass);
  let count = 0;
  for (const entity of zone.tileEntities.values()) if (kinds.has(entity.def)) count += 1;

  const players = draft.sortedPlayers(zone.id);
  for (const spot of spots) {
    if (count >= cap) return;
    if (!zone.isEmpty(spot.x, spot.y, spot.z)) continue;
    if (players.some((p) => bodyOverlapsCell(p.body, spot.x, spot.y, spot.z, draft.config)))
      continue;
    if (!draft.rng.chance(rules.tallGrassChance)) continue;
    const def = draft.lookups.tileEntityDef(spot.def);
    if (!def) continue;
    zone.putEntity(createTileEntity(def, spot.x, spot.y, spot.z));
    count += 1;
  }
}

/** True when an item exists anywhere a player could get it back from. */
function itemExists(draft: Draft, zone: ZoneDraft, items: readonly string[]): boolean {
  const wanted = new Set(items);
  if (zone.drops.some((drop) => wanted.has(drop.stack.item))) return true;
  for (const player of draft.players.values()) {
    if (player.inventory.some((stack) => stack && wanted.has(stack.item))) return true;
  }
  for (const entity of zone.tileEntities.values()) {
    if (entity.state.container?.slots.some((stack) => stack && wanted.has(stack.item))) return true;
    const output = entity.state.accumulator?.output;
    if (output && wanted.has(output.item)) return true;
  }
  return false;
}

/**
 * The safety nets (6.9, D-045): when a zone has none of something it cannot
 * do without, in any form, one appears beside the Azalea bud.
 */
function gift(draft: Draft, zone: ZoneDraft): void {
  const template = draft.lookups.zoneTemplate(zone.template);
  if (!template?.giftsBeside || template.gifts.length === 0) return;
  let beside: TileEntity | undefined;
  for (const entity of zone.tileEntities.values()) {
    if (entity.def !== template.giftsBeside) continue;
    const first =
      !beside ||
      entity.z < beside.z ||
      (entity.z === beside.z &&
        (entity.y < beside.y || (entity.y === beside.y && entity.x < beside.x)));
    if (first) beside = entity;
  }
  if (!beside) return;

  const table = draft.lookups.blockTable;
  for (const entry of template.gifts) {
    const none = entry.whenNone;
    if (itemExists(draft, zone, none.items)) continue;
    if (none.tileEntities?.length) {
      const defs = new Set(none.tileEntities);
      let found = false;
      for (const entity of zone.tileEntities.values()) found ||= defs.has(entity.def);
      if (found) continue;
    }
    if (none.blocks?.length || none.blockTags?.length) {
      let found = false;
      forEachBlock(zone.grid, (_x, _y, _z, block) => {
        const def = table.defOf(block);
        if (!def || found) return;
        found =
          none.blocks?.includes(def.id) === true ||
          none.blockTags?.some((tag) => def.tags.includes(tag)) === true;
      });
      if (found) continue;
    }

    // Beside the bud where there is ground to rest on, otherwise hovering just south of it.
    const h = 2 * beside.z;
    const origin = { x: beside.x + 0.5, y: beside.y + 0.5 };
    const side = [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ].find(([dx = 0, dy = 0]) => {
      const top = zone.surface(origin.x + dx, origin.y + dy, h, 2);
      return top !== null && top >= h - 2;
    }) ?? [0, 1];
    const [dx = 0, dy = 0] = side;
    for (const stack of draft.stacksOf(entry.item, 1)) {
      zone.spawnDrop(stack, origin.x + dx, origin.y + dy, h);
    }
    draft.out.push({
      type: "gift",
      zoneId: zone.id,
      item: entry.item,
      x: beside.x,
      y: beside.y,
      z: beside.z,
    });
  }
}

export function runEvent(draft: Draft, zone: ZoneDraft, event: ScheduledEvent): void {
  const { rules } = draft.balance;
  const cell: Cell = { x: event.x ?? 0, y: event.y ?? 0, z: event.z ?? 0 };
  switch (event.kind) {
    case "grow":
      return grow(draft, zone, cell);
    case "leafDecay":
      return leafDecay(zone, cell);
    case "idle":
      return idle(draft, zone, cell);
    case "accumulatorDone":
      return accumulatorDone(draft, zone, cell);
    case "processDone":
      return processDone(draft, zone, cell);
    case "generate":
      return generate(draft, zone, cell);
    case "ripen":
      return ripen(draft, zone, cell);
    case "planterDone":
      return planterDone(draft, zone, cell);
    case "cookDone":
      return cookDone(draft, zone, cell);
    case "cafe":
      return cafeEvent(draft, zone, cell);
    case "torque":
      return torqueEvent(draft, zone, cell, event.key);
    case "spark":
      return sparkEvent(draft, zone, cell, event.key);
    case "nectar":
      return nectarEvent(draft, zone, cell, event.key);
    case "brew":
      return brewDone(draft, zone, cell);
    case "rite":
      return riteEvent(draft, zone, cell);
    case "ward":
      return wardEvent(draft, zone, cell);
    case "hive":
      return hiveEvent(draft, zone, cell);
    case "sticks":
      return sticksEvent(draft, zone, cell);
    case "vitality":
      return vitalityHour(draft, zone, cell);
    case "starlight":
      return starlightHour(draft, zone, cell);
    case "rune":
      return runeEvent(draft, zone, cell);
    case "turret":
      return turretEvent(draft, zone, cell);
    case "golem":
      return event.golem ? golemEvent(draft, zone, event.golem) : undefined;
    case "dynamo":
      return dynamoEvent(draft, zone, cell);
    case "phantom":
      return phantomEvent(draft, zone, cell);
    case "font":
      return fontPour(draft, zone, cell);
    case "belt":
      return beltStep(draft, zone, cell);
    case "funnel":
      return funnelStep(draft, zone, cell);
    case "extract":
      return extractStep(draft, zone, cell);
    case "duct":
      return ductStep(draft, zone, cell, event.key);
    case "pump":
      return pumpStep(draft, zone, cell);
    case "arm":
      return armStep(draft, zone, cell);
    case "signals":
      return signalsStep(draft, zone);
    case "contraption":
      return contraptionEvent(draft, zone, cell);
    case "nap":
      return nap(draft, zone, cell);
    case "ritual":
      return finishBloom(draft);
    case "activityDone":
      if (event.profileId !== undefined) finishActivity(draft, event.profileId);
      return;
    case "grassSpread":
      grassSpread(draft, zone);
      zone.schedule({ ...event, atTick: zone.after(rules.grassSpreadEverySec) });
      return;
    case "sprout":
      sprout(draft, zone);
      zone.schedule({ ...event, atTick: zone.after(rules.tallGrassEverySec) });
      return;
    case "job":
      if (event.villager !== undefined) jobEvent(draft, zone, event.villager);
      return;
    case "gift":
      gift(draft, zone);
      zone.schedule({ ...event, atTick: zone.after(rules.giftEverySec) });
      return;
  }
}

// Breaking (6.4)

function completeBreak(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  breakers: readonly Player[],
  target: ReturnType<typeof breakTargetAt> & { ok: true },
): void {
  const { entity, tool: wanted, minTier, source, also } = target.target;
  // What Merit's milestones count (5.5).
  draft.count("broken", source);
  let bestTier = 0;
  // The first helper whose tool has drops of its own decides what falls (a hammer).
  let special: string | undefined;
  // A Silken tool that suits the block lifts it off whole (6.3).
  let silken = false;
  for (const breaker of breakers) {
    const tool = heldTool(draft, breaker);
    const matches = tool !== undefined && (tool.kind === wanted || also.includes(tool.kind));
    if (tool && also.includes(tool.kind)) special ??= tool.kind;
    if (tool && (matches || wanted === "any")) bestTier = Math.max(bestTier, tool.tier);
    if (tool?.silken && matches) silken = true;
    const current = draft.player(breaker.profileId) ?? breaker;
    const worn = matches ? useTool(draft, current, current.selected) : current;
    draft.setPlayer({ ...worn, breaking: null });
  }
  const earned = bestTier >= minTier;
  const x = cell.x + 0.5;
  const y = cell.y + 0.5;
  const h = 2 * cell.z;

  // Everyone who helped learns from it.
  const teach = (xp: { skill: string; amount: number } | undefined): void => {
    for (const breaker of breakers) addXp(draft, breaker.profileId, xp);
  };

  if (entity) {
    const loot = zone.entityLoot(entity);
    const xp = zone.entityDef(entity)?.breakable?.xp;
    // Whatever a Foundry held goes to the lost and found, earned or not (6.2).
    const held = holdsMetal(entity) ? foundryContents(draft, entity) : [];
    // What rode a belt comes off it, earned or not (6.2).
    held.push(...beltContents(entity));
    // What an extractor was sending comes out with it (v0.6, 6.4).
    held.push(...transitContents(entity));
    // A connector's wires are cut, each giving back its spool (v0.6, 6.2).
    held.push(...cutWires(draft, zone, entity));
    // A dock gives back the boats in it (5.5).
    held.push(...dockContents(draft, entity));
    // A wild hive gives its princess and drone to a scoop (v0.8, 5.3).
    for (const breaker of breakers) {
      if (scoopHive(draft, draft.player(breaker.profileId) ?? breaker, zone, entity)) break;
    }
    zone.removeEntity(cell.x, cell.y, cell.z);
    for (const stack of held) {
      const left = keepSafe(draft, zone, stack);
      if (left > 0) zone.spawnDrops([{ ...stack, count: left }], x, y, h);
    }
    if (!earned) return;
    const first = breakers[0];
    // A ripe crop goes straight into the hands of whoever picked it (6.7).
    if (loot.ripe && first) {
      reap(draft, zone, loot, first.profileId, {
        cell,
        tended: tendedOf(draft, entity.state.growable),
      });
    } else zone.spawnDrops(zone.entityDrops(entity, loot), x, y, h);
    teach(xp);
    return;
  }
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  zone.removeBlock(cell.x, cell.y, cell.z);
  if (!def || !earned) return;
  if (silken && def.silken) {
    zone.spawnDrops(draft.stacksOf(def.silken, 1), x, y, h);
    teach(def.xp);
    return;
  }
  const table = (special && def.dropsWith?.[special as keyof typeof def.dropsWith]) || def.drops;
  const drops = zone.roll(table, source);
  // The Plenty enchant: a chance of one more of what fell (v0.7, 5.7). Rolled
  // only for a breaker who holds it, so no other roll moves.
  const lucky = breakers[0] ? chanceOf(draft, breakers[0], "extraDrop") : 0;
  const first = drops[0];
  if (lucky > 0 && first && draft.rng.next() < lucky) drops.push(...draft.stacksOf(first.item, 1));
  zone.spawnDrops(drops, x, y, h);
  teach(def.xp);
}

function breaking(draft: Draft): void {
  const { tools, breaking: rules } = draft.balance;
  const groups = new Map<string, { zoneId: string; cell: Cell; breakers: Player[] }>();
  for (const player of draft.sortedPlayers()) {
    const cell = player.breaking;
    if (!cell) continue;
    const key = `${player.zoneId}|${cellKey(cell.x, cell.y, cell.z)}`;
    const group = groups.get(key) ?? { zoneId: player.zoneId, cell, breakers: [] };
    group.breakers.push(player);
    groups.set(key, group);
  }

  for (const { zoneId, cell, breakers } of groups.values()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const key = cellKey(cell.x, cell.y, cell.z);
    const found = breakTargetAt(zone, cell);
    if (!found.ok) {
      // It is gone, or it can no longer be broken (someone put something in the chest).
      for (const breaker of breakers) draft.setPlayer({ ...breaker, breaking: null });
      zone.clearBreaking(key);
      continue;
    }
    const { hardness, tool: wanted, also } = found.target;
    let gain = 0;
    for (const breaker of breakers) {
      const tool = heldTool(draft, breaker);
      const right = wanted === "any" || tool?.kind === wanted || also.includes(tool?.kind ?? "");
      const factor = right ? 1 : tools.wrongToolFactor;
      const power = (tool?.power ?? tools.handPower) * breakSpeedOf(draft, breaker, tool?.kind);
      gain += hardness <= 0 ? 1 : power / (hardness * factor) / ticks(1);
    }
    const progress = (zone.breaking.get(key)?.progress ?? 0) + gain;
    if (progress >= DONE) completeBreak(draft, zone, cell, breakers, found);
    else zone.setBreaking(key, { progress, lastTouchedTick: draft.tick });
  }

  // Anything nobody has touched for a while heals.
  const forgetTicks = ticks(rules.forgetSec);
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (const [key, entry] of zone.breaking) {
      if (draft.tick - entry.lastTouchedTick >= forgetTicks) zone.clearBreaking(key);
    }
  }
}

/** Stops what a player can no longer reach. */
function keepInReach(draft: Draft): void {
  for (const listed of draft.sortedPlayers()) {
    let player = listed;
    const zone = draft.zone(player.zoneId);
    if (!zone) continue;
    const target = player.breaking;
    if (target && !reaches(draft, player, target)) {
      player = { ...player, breaking: null };
      draft.setPlayer(player);
    }
    const open = player.open;
    if (!open) continue;
    // A locker block holds nothing itself: it shows the player's own slots (3.1).
    const stillThere =
      zone.entity(open.x, open.y, open.z)?.state.container !== undefined ||
      machineAt(zone, open) !== undefined ||
      isLocker(zone, open);
    if (!stillThere || !reaches(draft, player, open)) {
      closeContainer(draft, player);
    }
  }
}

// Drops (6.6)

/**
 * Puts a stack in the zone's lost and found basket (D-058): a drop nobody
 * took, or what a broken Foundry held. Returns how many did not fit.
 */
export function keepSafe(draft: Draft, zone: ZoneDraft, stack: ItemStack): number {
  let basket: TileEntity | undefined;
  for (const entity of zone.tileEntities.values()) {
    if (!componentOf(zone.entityDef(entity), "container")?.lostAndFound) continue;
    const first =
      !basket ||
      entity.z < basket.z ||
      (entity.z === basket.z &&
        (entity.y < basket.y || (entity.y === basket.y && entity.x < basket.x)));
    if (first) basket = entity;
  }
  const slots = basket?.state.container?.slots;
  if (!basket || !slots) return stack.count;
  const added = addStack(slots, stack, draft.lookups.item);
  const kept = stack.count - added.left;
  if (kept < 1) return added.left;
  zone.putEntity(
    { ...basket, state: { ...basket.state, container: { slots: added.slots } } },
    "container",
  );
  draft.out.push({ type: "lostAndFound", zoneId: zone.id, item: stack.item, count: kept });
  // What is in the basket counts as something the island still has.
  draft.almanacDirty = true;
  return added.left;
}

function drops(draft: Draft, zone: ZoneDraft): void {
  if (zone.drops.length === 0) return;
  const rules = draft.balance.drops;
  const step = rules.magnetSpeed / ticks(1);
  const heightWindow = draft.config.reach * 2;
  let changed = false;
  const next: Drop[] = [];
  const hungry = hungryLooks(draft);
  // How far each player pulls, worked out once a step (the stats walk every source).
  const pulls = new Map<string, number>();

  for (const original of zone.drops) {
    if (draft.tick >= original.despawnAtTick) {
      changed = true;
      keepSafe(draft, zone, original.stack);
      continue;
    }
    let drop = original;
    // Whatever was under it may be gone: it settles onto what is there now.
    const rest = zone.surface(drop.x, drop.y, drop.h, 0);
    if (rest !== null && rest !== drop.h) drop = { ...drop, h: rest };

    let nearest: Player | undefined;
    let nearestDistance = Infinity;
    for (const player of draft.sortedPlayers(zone.id)) {
      // A creature's drop is rolled for one player, and only they see it and take it (6.8).
      if (drop.for !== undefined && drop.for !== player.profileId) continue;
      const held = drop.heldFrom;
      if (held && held.profileId === player.profileId && draft.tick < held.untilTick) continue;
      if (player.body.fallMs > 0) continue;
      if (Math.abs(player.body.h - drop.h) > heightWindow) continue;
      const distance = Math.hypot(player.body.x - drop.x, player.body.y - drop.y);
      let radius = pulls.get(player.profileId);
      if (radius === undefined) {
        // A magnet card in the backpack pulls from farther (v0.6, call 45).
        const carded = backpackHas(draft, player, "magnet")
          ? Math.max(rules.magnetRadius, draft.balance.cards.magnetTiles)
          : rules.magnetRadius;
        // A Hoarder quirk on worn gear, and the magnet charm (v0.9, 5.2), pull from farther too.
        radius = Math.max(
          carded,
          quirkMagnet(draft, player),
          statOf(draft, player, ["magnetTiles"]).add,
        );
        pulls.set(player.profileId, radius);
      }
      if (distance > radius || distance >= nearestDistance) continue;
      if (!hasRoomFor(player.inventory, drop.stack, draft.lookups.item)) continue;
      nearest = player;
      nearestDistance = distance;
    }

    if (nearest && nearestDistance <= rules.pickupRadius) {
      const added = addStack(nearest.inventory, drop.stack, draft.lookups.item);
      // A compacting card packs what arrives, nine into one (v0.6, call 45).
      const inventory = backpackHas(draft, nearest, "compacting")
        ? compact(draft, added.slots)
        : added.slots;
      draft.setPlayer({ ...nearest, inventory });
      draft.out.push({ type: "inventory", profileId: nearest.profileId });
      // Living armor learns deep pockets from things picked up (v0.9, 5.2).
      livingEarn(draft, nearest.profileId, "deep", drop.stack.count);
      draft.out.push({
        type: "pickup",
        profileId: nearest.profileId,
        item: drop.stack.item,
        count: drop.stack.count - added.left,
      });
      // A pod of the seed hunt counts for whoever found it (6.12).
      huntFound(draft, nearest.profileId, drop.stack.item, drop.stack.count - added.left);
      changed = true;
      // What did not fit stays where it is.
      if (added.left > 0) next.push({ ...drop, stack: { ...drop.stack, count: added.left } });
      continue;
    }
    if (nearest) {
      const travel = Math.min(step, nearestDistance);
      const x = drop.x + ((nearest.body.x - drop.x) / nearestDistance) * travel;
      const y = drop.y + ((nearest.body.y - drop.y) / nearestDistance) * travel;
      const sameColumn =
        Math.floor(x) === Math.floor(drop.x) && Math.floor(y) === Math.floor(drop.y);
      // It never drifts out over an edge: a new column must have ground to rest on.
      const ground = sameColumn ? drop.h : zone.surface(x, y, drop.h, 2);
      if (ground !== null) drop = { ...drop, x, y, h: ground };
    }
    // A hungry chest takes in what no player is pulling (v0.7, 5.6, D-262).
    if (!nearest && hungry) {
      const left = hungryTakes(draft, zone, drop);
      if (left !== drop) changed = true;
      if (!left) continue;
      drop = left;
    }
    // The Rite of Gathering takes them into the chest on its stone (v0.9, 5.2).
    if (!nearest && hungry && draft.rites.length > 0) {
      const left = gatherTakes(draft, zone, drop);
      if (left !== drop) changed = true;
      if (!left) continue;
      drop = left;
    }
    if (drop !== original) changed = true;
    next.push(drop);
  }
  if (changed) zone.setDrops(next);
}

/** A modifier whose time is up falls away. */
function modifiers(draft: Draft): void {
  for (const player of draft.sortedPlayers()) {
    if (!player.modifiers.some((held) => held.untilTick <= draft.tick)) continue;
    const removed = player.modifiers.filter((held) => held.untilTick <= draft.tick);
    draft.setPlayer({
      ...player,
      modifiers: player.modifiers.filter((held) => held.untilTick > draft.tick),
    });
    draft.out.push({
      type: "modifiers",
      profileId: player.profileId,
      added: [],
      removed: removed.map((held) => held.id),
    });
  }
}

/** One tick of the world: the clock, due events, beds, then breaking, then drops (6.1). */
export function runTick(draft: Draft): void {
  advanceClock(draft);
  modifiers(draft);
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    for (let event = zone.takeDueEvent(); event; event = zone.takeDueEvent()) {
      runEvent(draft, zone, event);
    }
  }
  // Rain falls in small steps, not every tick (v0.2 spec, 6.1).
  if (draft.raining && draft.tick % ticks(draft.balance.machines.rainEverySec) === 0) {
    rainStep(draft);
  }
  sleepTick(draft);
  seatTick(draft);
  // A feeding card eats from the backpack below half health (v0.6, call 45).
  feedFromBackpack(draft, (player, slot) => eat(draft, player, slot));
  mendBloomsteel(draft);
  // Given hearts grow back (v0.9, 5.2).
  heartsTick(draft);
  // Charms drain while on (v0.9, 6.2).
  charmsTick(draft);
  // Aether comes back (v0.9, 5.4).
  aetherTick(draft, isNight(draft));
  // Lasting rites at work (v0.9, 5.2).
  ritesTick(draft);
  ridersTick(draft);
  cartsTick(draft);
  // Sky-boats sail on; islands note landmarks and relics (v0.5, 6.5).
  voyagesTick(draft);
  islandsTick(draft);
  compassTick(draft);
  animalsTick(draft);
  petsTick(draft);
  if (draft.tick % VILLAGER_STEP_TICKS === 0) villagerStep(draft);
  keepInReach(draft);
  breaking(draft);
  fishingTick(draft);
  minigameTick(draft);
  dungeonTick(draft);
  combatTick(draft);
  // An Eddy run's wave clock, after the fight so a wave cleared this tick ends now (5.10).
  eddyTick(draft);
  // Warded doors open for players walking up (v0.7, 5.6, D-262).
  wardTick(draft);
  // Bugs come out near players and go when their time is up (v0.8, 5.11).
  bugsTick(draft);
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (zone) drops(draft, zone);
  }
}
