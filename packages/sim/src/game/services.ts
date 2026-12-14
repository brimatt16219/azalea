import { glyphsOf, holderCapacity, skyTonight, spellProblem } from "@azalea/content";
import { spellOn } from "./spells";
import { forgetTraits } from "./living";
import { readFont } from "./heartcraft";
import { setFirstLine } from "./workshops";
import { activeAllele, beeTraits } from "@azalea/content";
import { beeOf, calmHive, readBee } from "./bees";
import { bindNote, researchHint, tradePoints } from "./research";
import { fillForecast } from "./days";
import { pressByHand, readBrew } from "./brewing";
import { HOME_ZONE, museum, type ServiceDef } from "@azalea/content";
import type { GearInstance, ItemStack, Stars, WeaponInstance } from "../world/tileEntities";
import { liftEnchant, unsetGems } from "./gear";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { credit, sells, unitPrice } from "./economy";
import { inSeason } from "./fields";
import { charm, genomeOf, statsOf } from "./genetics";
import { heartsOf } from "./friendship";
import { takeFromSlot, takeWhere, withSlot } from "./inventory";
import { plotRaiseWith } from "./plots";
import { moveProject } from "./projects";
import { addXp, itemMatcher, reaches, seasonOf } from "./skills";
import type { GameReject, Player, ServiceUse } from "./state";
import { villagerCell } from "./villagers";
import { buryAtHome } from "./treasure";
import { tuneCore, windGolemService } from "./golems";

/**
 * The villagers' services (docs/25-milestone-v0.4-spec.md, 5.17 and 6.4a):
 * something a villager does at their station for a character with enough
 * hearts, on what they bring or on them, for Pels, a few times a day. Tally
 * keeps each player's thanks (5.18).
 */

type Outcome = GameReject | undefined;

const TALLY = "villager.tally";

/** How many times a character used a service today: a daily count, gone each morning. */
const usesKey = (def: ServiceDef, profileId: string) => `service:${def.id}:${profileId}`;
/** Coral's fish of the day was asked about and its bonus not yet paid. */
const fishKey = (profileId: string) => `fish_of_day:${profileId}`;

/** A number from a text, the same each time: the day's picks use no random draw. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** The species a seed or sapling item plants, if it plants one. */
export function speciesOfItem(draft: Draft, item: string): string | undefined {
  const places = draft.lookups.item(item)?.places;
  const te = places ? draft.lookups.tileEntityDef(places) : undefined;
  return componentOf(te, "growable")?.species;
}

/** Seeds of crops in season, best first by what their harvest sells for. */
export function seedsInSeason(draft: Draft): string[] {
  const seeds: { item: string; price: number }[] = [];
  for (const item of draft.lookups.items) {
    if (!item.tags.includes("seed")) continue;
    const id = speciesOfItem(draft, item.id);
    const species = id ? draft.lookups.species(id) : undefined;
    if (!species || species.kind !== "crop" || !inSeason(draft, species)) continue;
    const produce = species.harvest.rolls[0]?.item;
    const price = produce ? (unitPrice(draft, { item: produce, count: 1 }) ?? 0) : 0;
    seeds.push({ item: item.id, price });
  }
  return seeds
    .sort((a, b) => b.price - a.price || (a.item < b.item ? -1 : 1))
    .map((one) => one.item);
}

/** The fish Coral names today: one of the season, the same for everyone. */
export function fishOfDay(draft: Draft): string | undefined {
  const season = seasonOf(draft);
  const fish = draft.lookups.fish.filter((one) => !season || one.seasons.includes(season.id));
  if (fish.length === 0) return undefined;
  return fish[hashOf(`fish:${draft.clock.day}`) % fish.length]?.id;
}

/** The named dish Hazel teaches today to a character: one they do not know yet. */
function dishOfDay(draft: Draft, player: Player): string | undefined {
  const dishes = draft.lookups.cookRecipes
    .map((recipe) => recipe.dish)
    .filter((dish, index, all) => all.indexOf(dish) === index && !player.cookbook.includes(dish))
    .sort();
  if (dishes.length === 0) return undefined;
  return dishes[hashOf(`dish:${draft.clock.day}:${player.profileId}`) % dishes.length];
}

/**
 * `service` (5.17): the common checks, then the service's own rule. The
 * villager lives on the island and is in reach; the character has the
 * hearts, the Pels and a use left today. Nothing is taken when the rule
 * refuses.
 */
export function useService(draft: Draft, player: Player, use: ServiceUse): Outcome {
  const def = draft.lookups.service(use.service);
  if (!def) return "not_allowed";
  const villager = draft.villagers[def.villager];
  if (!villager?.home) return "wrong_target";
  if (player.zoneId !== HOME_ZONE) return "not_allowed";
  if (!reaches(draft, player, villagerCell(villager))) return "too_far";
  if (heartsOf(draft, player, def.villager) < def.hearts) return "few_hearts";
  const key = usesKey(def, player.profileId);
  if ((draft.daily[key] ?? 0) >= def.perDay) return "sold_out";
  if (player.pels < def.pels) return "no_pels";
  const zone = draft.zone(HOME_ZONE);
  if (!zone) return "not_allowed";
  // Pip looks into a chest first, so the player can say what to bring (D-126).
  if (def.kind === "fetch" && use.slot === undefined && use.item === undefined) {
    return peekChest(draft, player, zone, def, use);
  }
  const outcome = runService(draft, player, zone, def, use);
  if (outcome) return outcome;
  draft.daily = { ...draft.daily, [key]: (draft.daily[key] ?? 0) + 1 };
  const after = draft.player(player.profileId);
  if (after && def.pels > 0) credit(draft, after, -def.pels, "service");
  draft.count("services", def.id);
  return undefined;
}

function runService(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  def: ServiceDef,
  use: ServiceUse,
): Outcome {
  const tell = (items: readonly string[]) =>
    draft.out.push({ type: "service", profileId: player.profileId, service: def.id, items });
  switch (def.kind) {
    case "soil_reading": {
      const cell = use.cell;
      if (!cell || !zone.blockDef(cell.x, cell.y, cell.z)?.tags.includes("farmland")) {
        return "wrong_target";
      }
      tell(seedsInSeason(draft).slice(0, 3));
      return undefined;
    }
    case "seed_swap":
      return seedSwap(draft, player, use);
    case "raise_plot": {
      if (!use.plot) return "not_allowed";
      return plotRaiseWith(draft, player, use.plot);
    }
    case "fetch":
      return fetch(draft, player, zone, use);
    case "graft": {
      const item = use.item;
      const species = item ? speciesOfItem(draft, item) : undefined;
      const tree = species ? draft.lookups.species(species) : undefined;
      if (!item || tree?.kind !== "tree" || !tree.tags?.includes("resource_tree"))
        return "wrong_target";
      // Wren grafts what the island has grown from a cutting before.
      if ((draft.counters[`crafted:${item}`] ?? 0) < 1) return "locked";
      draft.give(player.profileId, draft.stacksOf(item, 1));
      return undefined;
    }
    case "temper":
      return temper(draft, player, use, def);
    case "research_hint":
      return researchHint(draft, player, use.entry);
    case "trade_points":
      return tradePoints(draft, player, use.trade);
    case "spar":
      // Greta's practice bout (D-194): Combat XP, once a day.
      addXp(draft, player.profileId, {
        skill: "skill.combat",
        amount: draft.balance.services.sparXp,
      });
      tell([]);
      return undefined;
    case "rework":
      return rework(draft, player, use);
    case "unset":
      return unset(draft, player, use);
    case "copy_note":
      return bindNote(draft, player, use.entry);
    case "lift_enchant":
      return lift(draft, player, use);
    case "recipe_of_day": {
      const dish = dishOfDay(draft, player);
      if (!dish) return "wrong_target";
      draft.setPlayer({ ...player, cookbook: [...player.cookbook, dish] });
      draft.almanacDirty = true;
      tell([dish]);
      return undefined;
    }
    case "fish_of_day": {
      const fish = fishOfDay(draft);
      if (!fish) return "wrong_target";
      draft.daily = { ...draft.daily, [fishKey(player.profileId)]: 1 };
      const item = draft.lookups.fishDef(fish)?.item;
      tell(item ? [item] : []);
      return undefined;
    }
    case "move_site": {
      if (!use.project || !use.cell) return "not_allowed";
      return moveProject(draft, player, zone, use.project, use.cell, use.rotation ?? 0);
    }
    case "thanks":
      return payThanks(draft, player) > 0 ? undefined : "wrong_target";
    case "dye":
      return dyeForPels(draft, player, zone, use);
    case "appraise":
      return appraise(draft, player, use, tell);
    case "frame_window":
      return makeFromStack(draft, player, use, def, "framed");
    case "keepsake":
      return makeFromStack(draft, player, use, def, "keepsakes");
    case "read_wind":
      return readWind(draft, tell);
    case "sailing_song":
      // One song carries one voyage, and two do not stack (5.1).
      if (draft.sky.song) return "already_claimed";
      draft.sky = { ...draft.sky, song: true };
      tell([]);
      return undefined;
    case "read_brew": {
      // Juniper reads one reagent of a brew nobody has made (v0.7, 5.2).
      const read = use.item ? readBrew(draft, use.item) : undefined;
      if (!read) return "wrong_target";
      // Which slot and brew it is goes to everyone in the brew book.
      tell([read.item]);
      return undefined;
    }
    case "press":
      return pressByHand(draft, player, use.slot);
    case "read_crop":
      return readCrop(draft, zone, use, tell);
    case "cross_hint":
      return crossHint(draft, tell);
    case "read_stack":
      return readStack(draft, player, tell);
    case "keep_seed":
      return keepSeed(draft, player, zone, use);
    case "read_font":
      return readFont(draft, zone, use.cell, tell);
    case "tonights_sky": {
      // Astra names what is up tonight, and the day of the next star shower (v0.9, 5.7).
      const day = draft.clock.day;
      let shower = day;
      while (!skyTonight(shower).shower && shower < day + 120) shower++;
      tell([String(shower), ...skyTonight(day).up]);
      return undefined;
    }
    case "read_spell": {
      // Sable reads the spell on a holder from the bag: its cost, length and what each glyph does (v0.9, 5.7).
      const spell = spellOn(use.slot === undefined ? undefined : player.inventory[use.slot]);
      if (!spell) return "missing";
      tell(glyphsOf(spell));
      return undefined;
    }
    case "reinscribe": {
      // Sable moves a spell from one holder in the bag to another that holds its length (v0.9, 5.7).
      if (use.slot === undefined || use.to === undefined || use.slot === use.to) return "missing";
      const from = player.inventory[use.slot];
      const to = player.inventory[use.to];
      const spell = spellOn(from);
      const capacity = to ? holderCapacity(to.item) : undefined;
      if (!from || !to || !spell || capacity === undefined) return "wrong_target";
      if (spellProblem(spell, capacity)) return "too_long";
      const { inst: _gone, ...bare } = from;
      void _gone;
      draft.setPlayer({
        ...player,
        inventory: withSlot(withSlot(player.inventory, use.slot, bare), use.to, {
          ...to,
          inst: { spell },
        }),
      });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      return undefined;
    }
    case "copy_constellation": {
      // Astra copies a constellation the character traced onto a star chart (v0.9, 5.7).
      const constellation = use.line ?? player.stars?.attuned ?? player.stars?.traced[0];
      if (!constellation) return "missing";
      if (!player.stars?.traced.includes(constellation)) return "locked";
      draft.give(player.profileId, [
        { item: "item.star_chart", count: 1, inst: { chart: constellation } },
      ]);
      return undefined;
    }
    case "wind_golem":
      if (!use.cell) return "missing";
      return windGolemService(draft, zone, use.cell);
    case "tune_core":
      if (!use.cell) return "missing";
      return tuneCore(draft, player, zone, use.cell, use.slot);
    case "reset_living": {
      // Rowan coaxes a living piece to forget its traits (v0.9, 5.2).
      const found = heldThing(player, use);
      if (!found) return "wrong_target";
      const [stack, put] = found;
      const fresh = forgetTraits(stack);
      if (!fresh) return "missing_items";
      draft.setPlayer(put(fresh));
      draft.out.push({ type: "inventory", profileId: player.profileId });
      return undefined;
    }
    case "read_bee": {
      // Clover reads the bee in hand and tells its active genes (v0.8, 5.14).
      const bee = beeOf(player.inventory[player.selected]);
      if (!bee) return "missing";
      const traits = beeTraits(bee.genes);
      const read = readBee(draft, player);
      if (read && read !== "already_known") return read;
      tell([
        traits.species,
        activeAllele(bee.genes, "speed"),
        activeAllele(bee.genes, "lifespan"),
        traits.flower,
      ]);
      return undefined;
    }
    case "set_ledger": {
      // Brie sets the line a workshop works first (v0.8, 5.7).
      if (!use.cell || !use.line) return "missing";
      return setFirstLine(zone, use.cell, use.line);
    }
    case "taste": {
      // Brie tastes the good in hand and says how fine it can age (v0.8, 5.14).
      const held = player.inventory[player.selected];
      if (!held) return "missing";
      const aging = draft.lookups
        .recipesAt("station.aging_cask")
        .find(
          (one) => one.ages && one.inputs.some((i) => "item" in i.ref && i.ref.item === held.item),
        );
      const stars = held.inst && "stars" in held.inst ? held.inst.stars : 0;
      if (!aging?.ages) tell([held.item, "none"]);
      else if (stars >= aging.ages.upTo) tell([held.item, "top"]);
      else tell([held.item, String((aging.ages.upTo - stars) * aging.ages.everyDays)]);
      return undefined;
    }
    case "appraise_set": {
      // The Archivist names the museum set nearest whole and what it still lacks (v0.8, 5.14).
      const shown = new Set(draft.museum ?? []);
      const open = museum.sets
        .map((set) => ({ set, lacks: set.items.filter((one) => !shown.has(one)) }))
        .filter((one) => one.lacks.length > 0 && one.lacks.length < one.set.items.length)
        .sort((a, b) => a.lacks.length - b.lacks.length || (a.set.id < b.set.id ? -1 : 1))[0];
      if (!open) return "wrong_target";
      tell([open.set.id, ...open.lacks]);
      return undefined;
    }
    case "restore_relic": {
      // Three fragments from the void become a relic the museum does not show yet (5.12).
      const fragments = draft.balance.fishing.fragmentsPerRelic;
      const isFragment = (id: string) => id === "item.relic_fragment";
      const slots = takeWhere(player.inventory, isFragment, fragments);
      if (!slots) return "missing";
      const shown = new Set(draft.museum ?? []);
      const relics = museum.sets.filter((set) => set.wing === "relics").flatMap((set) => set.items);
      const unseen = relics.filter((one) => !shown.has(one));
      const pool = unseen.length > 0 ? unseen : relics;
      const relic = pool[draft.rng.int(0, pool.length - 1)];
      if (!relic) return "wrong_target";
      draft.setPlayer({ ...player, inventory: slots });
      draft.out.push({ type: "inventory", profileId: player.profileId });
      draft.give(player.profileId, [{ item: relic, count: 1 }]);
      draft.count("relics_restored", relic);
      tell([relic]);
      return undefined;
    }
    case "calm_hive": {
      const cell = use.cell;
      return cell ? calmHive(draft, player, zone, cell) : "wrong_target";
    }
    case "dig": {
      const spot = buryAtHome(draft, player);
      if (!spot) return "wrong_target";
      tell([`${spot[0]},${spot[1]}`]);
      return undefined;
    }
  }
}

/**
 * Marlow reads the wind (5.1): tomorrow's, and the region of every drifting
 * island in the sky. With no forecast kept, tomorrow is rolled now and kept
 * as the forecast's first day, so the morning makes it true (one roll a
 * morning still, 5.2). The client is told the wind first, then the regions.
 */
function readWind(draft: Draft, tell: (items: readonly string[]) => void): Outcome {
  if (!draft.weather.forecast?.length) fillForecast(draft);
  const wind = draft.weather.forecast?.[0]?.wind;
  if (!wind) return "wrong_target";
  tell([wind, ...new Set(draft.drifting.map((drift) => drift.region))]);
  return undefined;
}

/**
 * A service that makes something of a stack from the bag (Tansy's glass,
 * D-189): up to `most` of the stack in the slot named, which must match
 * `takes`, each making `each` of the item. Counted for the world by what went
 * in, under the service's kind.
 */
function makeFromStack(
  draft: Draft,
  player: Player,
  use: ServiceUse,
  def: ServiceDef,
  counter: "framed" | "keepsakes",
): Outcome {
  const makes = def.makes;
  const stack = use.slot === undefined ? undefined : player.inventory[use.slot];
  if (!makes || !stack || use.slot === undefined) return "wrong_target";
  if (!itemMatcher(draft, makes.takes)(stack.item)) return "wrong_target";
  const count = Math.min(makes.most ?? 1, stack.count);
  const taken = takeFromSlot(player.inventory, use.slot, count);
  if (!taken) return "wrong_target";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.give(player.profileId, draft.stacksOf(makes.item, count * (makes.each ?? 1)));
  draft.count(counter, stack.item, count);
  return undefined;
}

/**
 * Fennick appraises a relic (5.1): one from the slot named, bought for its
 * price times `appraiseMul`, and the client is told which so it can show
 * the relic's story. Counted for the world as `appraised`.
 */
function appraise(
  draft: Draft,
  player: Player,
  use: ServiceUse,
  tell: (items: readonly string[]) => void,
): Outcome {
  const stack = use.slot === undefined ? undefined : player.inventory[use.slot];
  if (!stack || use.slot === undefined) return "wrong_target";
  if (!draft.lookups.item(stack.item)?.tags.includes("relic")) return "wrong_target";
  const price = unitPrice(draft, { item: stack.item, count: 1 }) ?? 0;
  const pay = Math.round(price * draft.balance.services.appraiseMul);
  const taken = takeFromSlot(player.inventory, use.slot, 1);
  if (!taken) return "wrong_target";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const after = draft.player(player.profileId);
  if (after && pay > 0) credit(draft, after, pay, "service");
  draft.count("appraised", stack.item);
  tell([stack.item]);
  return undefined;
}

/**
 * Posy dyes with a dye of her own (5.17, D-135): the piece picked at `cell`,
 * at any distance, or with no cell the character's outfit. No dye leaves the bag.
 */
function dyeForPels(draft: Draft, player: Player, zone: ZoneDraft, use: ServiceUse): Outcome {
  const look = use.item ? draft.lookups.item(use.item)?.dye : undefined;
  if (!look) return "wrong_target";
  if (!use.cell) {
    draft.out.push({ type: "outfitDye", profileId: player.profileId, dye: look });
    // A dyed outfit is a costume for Hollow Eve (v0.9, 5.10).
    const dyed = draft.player(player.profileId);
    if (dyed) draft.setPlayer({ ...dyed, costume: true });
    draft.tally("dyed");
    return undefined;
  }
  const entity = zone.entity(use.cell.x, use.cell.y, use.cell.z);
  const takes = componentOf(entity ? zone.entityDef(entity) : undefined, "furniture")?.dye;
  // A piece already in that dye costs nothing to leave as it is.
  if (!entity || !takes || entity.state.dye === look) return "wrong_target";
  zone.putEntity({ ...entity, state: { ...entity.state, dye: look } });
  draft.tally("dyed");
  return undefined;
}

/** Fern takes three seeds of one crop for one of another that grows now. */
function seedSwap(draft: Draft, player: Player, use: ServiceUse): Outcome {
  const slot = use.slot;
  const held = slot === undefined ? undefined : player.inventory[slot];
  const want = use.item;
  if (slot === undefined || !held || !want || held.item === want) return "wrong_target";
  const give = draft.lookups.item(held.item);
  if (!give?.tags.includes("seed") || !seedsInSeason(draft).includes(want)) return "wrong_target";
  const taken = takeFromSlot(player.inventory, slot, draft.balance.services.seedSwap);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.give(player.profileId, draft.stacksOf(want, 1));
  return undefined;
}

/** A chest Pip may fetch from: any on the island but a crate or the lost and found. */
function fetchable(zone: ZoneDraft, use: ServiceUse) {
  const cell = use.cell;
  const entity = cell ? zone.entity(cell.x, cell.y, cell.z) : undefined;
  const container = componentOf(entity ? zone.entityDef(entity) : undefined, "container");
  if (!entity || !container || container.lostAndFound || sells(zone, entity)) return undefined;
  return entity;
}

/**
 * Pip looks into a chest (D-126): what is in it, each kind once, in slot
 * order. Looking is free and uses nothing of the day.
 */
function peekChest(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  def: ServiceDef,
  use: ServiceUse,
): Outcome {
  const entity = fetchable(zone, use);
  if (!entity) return "wrong_target";
  const items: string[] = [];
  for (const stack of entity.state.container?.slots ?? []) {
    if (stack && !items.includes(stack.item)) items.push(stack.item);
  }
  draft.out.push({ type: "service", profileId: player.profileId, service: def.id, items });
  return undefined;
}

/** Pip brings one stack from any chest on the island to the bag: a slot, or the first of an item. */
function fetch(draft: Draft, player: Player, zone: ZoneDraft, use: ServiceUse): Outcome {
  const entity = fetchable(zone, use);
  if (!entity) return "wrong_target";
  const slots = entity.state.container?.slots ?? [];
  const slot = use.slot ?? slots.findIndex((one) => one?.item === use.item);
  const stack = slot >= 0 ? slots[slot] : undefined;
  if (!stack) return "wrong_target";
  zone.putEntity({
    ...entity,
    state: { ...entity.state, container: { slots: withSlot(slots, slot, null) } },
  });
  draft.give(player.profileId, [stack]);
  return undefined;
}

/** Where a service finds the weapon or tool it works on: the bag or a weapon slot. */
function heldThing(
  player: Player,
  use: ServiceUse,
): [ItemStack, (next: ItemStack) => Player] | undefined {
  if (use.weaponSlot !== undefined) {
    const stack = player.weapons[use.weaponSlot];
    if (!stack) return undefined;
    const index = use.weaponSlot;
    return [stack, (next) => ({ ...player, weapons: withSlot(player.weapons, index, next) })];
  }
  if (use.armorSlot !== undefined) {
    const stack = player.armor[use.armorSlot];
    if (!stack) return undefined;
    const index = use.armorSlot;
    return [stack, (next) => ({ ...player, armor: withSlot(player.armor, index, next) })];
  }
  if (use.slot === undefined) return undefined;
  const stack = player.inventory[use.slot];
  if (!stack) return undefined;
  const index = use.slot;
  return [stack, (next) => ({ ...player, inventory: withSlot(player.inventory, index, next) })];
}

/** A weapon's own numbers, plain for one that never had any. */
function weaponOf(draft: Draft, stack: ItemStack): WeaponInstance | undefined {
  if (stack.inst && "weapon" in stack.inst) return stack.inst.weapon;
  return draft.lookups.item(stack.item)?.weapon ? { stars: 0, temper: 0 } : undefined;
}

/**
 * A weapon tempered one level for what that level asks, up to the fifth (203):
 * Odette's ingots, or the service's own levels for the weapons it names
 * (Greta's skysilver, D-194).
 */
function temper(draft: Draft, player: Player, use: ServiceUse, def: ServiceDef): Outcome {
  const found = heldThing(player, use);
  const weapon = found ? weaponOf(draft, found[0]) : undefined;
  if (!found || !weapon) return "wrong_target";
  const tags = draft.lookups.item(found[0].item)?.tags ?? [];
  const own = def.temper;
  if (own?.only && !tags.includes(own.only)) return "wrong_target";
  if (own?.skip && tags.includes(own.skip)) return "wrong_target";
  const rules = draft.balance.temper;
  const level = weapon.temper;
  const levels =
    own?.levels ?? rules.ingots.map(([item, count]) => [{ item: item as string, count }]);
  if (level >= Math.min(rules.maxLevel, levels.length)) return "not_allowed";
  const asks = levels[level];
  if (!asks) return "not_allowed";
  const [stack, put] = found;
  let next = put({
    ...stack,
    inst: { weapon: { ...weapon, temper: level + 1 }, ...gearOf(stack) },
  });
  let inventory = next.inventory;
  for (const { item, count } of asks) {
    let left = count;
    for (let i = 0; i < inventory.length && left > 0; i++) {
      const one = inventory[i];
      if (one?.item !== item || one.inst) continue;
      const take = Math.min(left, one.count);
      const taken = takeFromSlot(inventory, i, take);
      if (!taken) continue;
      left -= take;
      inventory = taken.slots;
    }
    if (left > 0) return "missing_items";
  }
  next = { ...next, inventory };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** What gear a stack carries, kept when a service changes its other numbers (v0.7, 5.7). */
function gearOf(stack: ItemStack): { gear?: GearInstance } {
  const gear = stack.inst?.gear;
  return gear ? { gear } : {};
}

/** Odette takes every gem out of a piece of gear and gives them back (v0.7, 5.11). */
function unset(draft: Draft, player: Player, use: ServiceUse): Outcome {
  const found = heldThing(player, use);
  if (!found) return "wrong_target";
  const [stack, put] = found;
  const out = unsetGems(stack);
  if (!out) return "missing_items";
  draft.setPlayer(put(out.stack));
  draft.give(player.profileId, out.gems);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Wick lifts an enchant of a piece brought onto a page (5.1, D-267). */
function lift(draft: Draft, player: Player, use: ServiceUse): Outcome {
  const found = heldThing(player, use);
  const page = draft.lookups.items.find((item) => item.tags.includes("enchanted_page"))?.id;
  if (!found || !page || !use.enchant) return "wrong_target";
  const [stack, put] = found;
  const out = liftEnchant(stack, use.enchant, page);
  if (!out) return "missing_items";
  draft.setPlayer(put(out.stack));
  draft.give(player.profileId, [out.page]);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Odette reworks a tool's head (or a weapon), one star more each time, up to three. */
function rework(draft: Draft, player: Player, use: ServiceUse): Outcome {
  const found = heldThing(player, use);
  if (!found) return "wrong_target";
  const most = draft.balance.services.reworkStars;
  const [stack, put] = found;
  const inst = stack.inst;
  const weapon = weaponOf(draft, stack);
  let next: Player;
  if (inst && "tool" in inst) {
    if (inst.tool.quality >= most) return "not_allowed";
    next = put({
      ...stack,
      inst: { tool: { ...inst.tool, quality: inst.tool.quality + 1 }, ...gearOf(stack) },
    });
  } else if (weapon) {
    if (weapon.stars >= most) return "not_allowed";
    const stars: Stars = weapon.stars >= 2 ? 3 : weapon.stars === 1 ? 2 : 1;
    next = put({ ...stack, inst: { weapon: { ...weapon, stars }, ...gearOf(stack) } });
  } else {
    return "wrong_target";
  }
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

/** Coral's bonus for the fish of the day, once, to a character who asked about it today. */
export function fishOfDayBonus(draft: Draft, player: Player, fish: string): void {
  const key = fishKey(player.profileId);
  if (draft.daily[key] !== 1 || fish !== fishOfDay(draft)) return;
  const item = draft.lookups.fishDef(fish)?.item;
  const price = item ? (unitPrice(draft, { item, count: 1 }) ?? 0) : 0;
  const bonus = Math.round(price * draft.balance.services.fishOfDayMul);
  draft.daily = { ...draft.daily, [key]: 2 };
  if (bonus > 0) credit(draft, player, bonus, "service");
}

// Tally's thanks (5.18)

/** How full Tally's happiness makes the rate and the cap: 0.67 at 0, 1.33 at 100. */
function tallyMul(draft: Draft): number {
  const [low, high] = draft.balance.treasurer.happiness;
  const happiness = draft.villagers[TALLY]?.happiness ?? draft.balance.happiness.base;
  return low + ((high - low) * happiness) / 100;
}

/**
 * `hours` game hours passed (play or the night skip, never banked time):
 * Tally's purse fills for each character here by the housed villagers,
 * Tally included, up to the cap.
 */
export function fillPurses(draft: Draft, hours: number): void {
  const tally = draft.villagers[TALLY];
  if (!tally?.home || hours <= 0) return;
  const rules = draft.balance.treasurer;
  const housed = Object.values(draft.villagers).filter((one) => one.home).length;
  const mul = tallyMul(draft);
  const cap = rules.cap * mul;
  const add = rules.perVillagerHour * housed * mul * hours;
  const purse: Record<string, number> = { ...tally.purse };
  for (const player of draft.sortedPlayers()) {
    purse[player.profileId] = Math.min(cap, (purse[player.profileId] ?? 0) + add);
  }
  draft.villagers = { ...draft.villagers, [TALLY]: { ...tally, purse } };
}

/** Hands a character all of their thanks that make a whole Pel. Returns what was paid. */
export function payThanks(draft: Draft, player: Player): number {
  const tally = draft.villagers[TALLY];
  const held = tally?.purse[player.profileId] ?? 0;
  const pels = Math.floor(held);
  if (!tally || pels <= 0) return 0;
  draft.villagers = {
    ...draft.villagers,
    [TALLY]: { ...tally, purse: { ...tally.purse, [player.profileId]: held - pels } },
  };
  credit(draft, player, pels, "thanks");
  return pels;
}

/**
 * Sorrel reads a planted crop (v0.8, 5.14): its species, then its growth,
 * yield and hardiness and its traits. A crop with no genome reads plain.
 */
function readCrop(
  draft: Draft,
  zone: ZoneDraft,
  use: ServiceUse,
  tell: (items: readonly string[]) => void,
): Outcome {
  const cell = use.cell;
  const entity = cell ? zone.entity(cell.x, cell.y, cell.z) : undefined;
  const species = entity ? componentOf(zone.entityDef(entity), "growable")?.species : undefined;
  const grown = species ? draft.lookups.species(species) : undefined;
  if (!entity?.state.growable || !species || !grown || grown.kind === "tree") {
    return "wrong_target";
  }
  const genome = statsOf(entity.state.growable.genome);
  tell([
    species,
    String(genome.growth),
    String(genome.yield),
    String(genome.hardiness),
    ...genome.traits,
  ]);
  return undefined;
}

/**
 * Hollis reads the seeds in hand (v0.8, 5.14): their genome, told as Sorrel
 * tells a crop's, and known from then on as the Analyzer leaves it. Plain
 * seeds read as plain.
 */
function readStack(
  draft: Draft,
  player: Player,
  tell: (items: readonly string[]) => void,
): Outcome {
  const held = player.inventory[player.selected];
  const def = held ? draft.lookups.item(held.item) : undefined;
  const te = def?.places ? draft.lookups.tileEntityDef(def.places) : undefined;
  const species = componentOf(te, "growable")?.species;
  if (!held || !def?.tags.includes("seed") || !species) return "missing";
  const genome = genomeOf(held);
  if (genome && !genome.known) {
    const inventory = player.inventory.slice();
    inventory[player.selected] = { ...held, inst: { genome: { ...genome, known: true } } };
    draft.setPlayer({ ...player, inventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }
  const stats = statsOf(genome);
  tell([
    species,
    String(stats.growth),
    String(stats.yield),
    String(stats.hardiness),
    ...stats.traits,
  ]);
  return undefined;
}

/**
 * Hollis keeps a crop's line (v0.8, 5.14): an Heirloom Charm from the bag on
 * the crop at the cell, as the player would put it on by hand.
 */
function keepSeed(draft: Draft, player: Player, zone: ZoneDraft, use: ServiceUse): Outcome {
  if (!use.cell) return "missing";
  const slot = player.inventory.findIndex(
    (stack) => stack !== null && draft.lookups.item(stack.item)?.use?.kind === "charm",
  );
  if (slot < 0) return "missing";
  return charm(draft, { ...player, selected: slot }, zone, use.cell);
}

/**
 * Sorrel names a cross the island has not grown yet (v0.8, 5.14): its two
 * parents and what they make, the first by content order. With none left she
 * says so and the use is not spent.
 */
function crossHint(draft: Draft, tell: (items: readonly string[]) => void): Outcome {
  for (const species of draft.lookups.allSpecies) {
    if (species.kind === "tree" || !species.crosses) continue;
    if ((draft.counters[`crossed:${species.id}`] ?? 0) > 0) continue;
    const cross = species.crosses[0];
    if (!cross) continue;
    tell([cross.a, cross.b, species.id]);
    return undefined;
  }
  return "already_known";
}
