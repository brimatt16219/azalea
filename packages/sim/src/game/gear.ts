import { livingArmorEffects } from "./living";
import {
  HOME_ZONE,
  enchantFits,
  gearKindsOf,
  lecternOffers,
  lecternSeed,
  levelCap,
  type ModifierDef,
  type Offer,
  type Shelves,
} from "@azalea/content";
import type { GearInstance, HeldEnchant, ItemInstance, ItemStack } from "../world/tileEntities";
import { createRng, hashText } from "../rng";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { countWhere, takeFromSlot, takeWhere } from "./inventory";
import { drawNectar, nectarHeld } from "./nectar";
import { poolsOf } from "./rituals";
import { addXp, reaches, statOf } from "./skills";
import type { Cell, EquipSlot, GameReject, Player } from "./state";

/**
 * Gear (docs/28-milestone-v0.7-spec.md, 5.7, 5.8 and 6.7, D-238, D-240,
 * D-259): armor worn in three slots, and the Enchanting Lectern, whose
 * shelves shape a roll it cannot be made to reroll. Enchants are effects held
 * while their item is worn (a weapon, armor, an accessory) or held (a tool).
 */

type Outcome = GameReject | undefined;
type Effect = ModifierDef["effects"][number];

const ARCANA = "skill.arcana";
/** The armor slots, in order (5.8). */
export const ARMOR_SLOTS = ["hat", "top", "boots"] as const;

/** The enchants on a stack, none for a plain one. */
export function enchantsOf(stack: ItemStack | null | undefined): readonly HeldEnchant[] {
  return stack?.inst?.gear?.enchants ?? [];
}

/** A stack with its enchants replaced, keeping everything else it carries. */
export function withEnchants(stack: ItemStack, enchants: readonly HeldEnchant[]): ItemStack {
  return withGear(stack, { enchants });
}

/** A stack with some of what its gear carries replaced, keeping the rest. */
export function withGear(stack: ItemStack, change: Partial<GearInstance>): ItemStack {
  const inst = stack.inst;
  const gear = { ...(inst?.gear ?? {}), ...change };
  const next: ItemInstance = inst ? { ...inst, gear } : { gear };
  return { ...stack, inst: next };
}

/** What one enchant does at a level. */
function enchantEffects(draft: Draft, held: HeldEnchant): readonly Effect[] {
  const def = draft.lookups.enchant(held.id);
  const levels = def?.levels ?? [];
  return levels[Math.min(levels.length, Math.max(1, held.level)) - 1] ?? [];
}

/**
 * What a character's gear does (5.7, 5.8): each piece of armor's defense and
 * effects, and the enchants of everything worn and of what is in hand.
 */
export function gearEffects(draft: Draft, player: Player): Effect[] {
  const effects: Effect[] = [];
  for (const stack of player.armor ?? []) {
    const armor = stack ? draft.lookups.item(stack.item)?.armor : undefined;
    if (!armor) continue;
    if (armor.defense > 0) effects.push({ stat: "defense", op: "add", value: armor.defense });
    effects.push(...(armor.effects ?? []));
  }
  // What a living piece has learned (v0.9, 5.2).
  effects.push(...livingArmorEffects(player));
  const worn = [...player.weapons, ...player.accessories, ...(player.armor ?? [])];
  const inHand = player.inventory[player.selected];
  const home = player.zoneId === HOME_ZONE;
  for (const stack of [...worn, inHand]) {
    const gear = stack?.inst?.gear;
    if (!gear) continue;
    for (const held of gear.enchants ?? []) effects.push(...enchantEffects(draft, held));
    // Quirks and gems (5.11): a homebody's quirk counts only at home.
    for (const id of gear.quirks ?? []) {
      const quirk = draft.lookups.quirk(id);
      if (quirk && (!quirk.home || home)) effects.push(...(quirk.effects ?? []));
    }
    for (const gem of gear.sockets ?? []) {
      if (gem) effects.push(...(draft.lookups.item(gem)?.gem?.effects ?? []));
    }
  }
  return effects;
}

/**
 * How much faster a crop at a cell grows from a ring of the garden worn by a
 * character in its zone within `gear.gardenTiles` (5.11, D-261), read when a
 * stage is scheduled. The wearer who gives the most counts, never a sum of wearers.
 */
export function gardenMul(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  let most = 0;
  const reach = draft.balance.gear.gardenTiles + 0.5;
  for (const player of draft.sortedPlayers(zone.id)) {
    const distance = Math.hypot(player.body.x - (cell.x + 0.5), player.body.y - (cell.y + 0.5));
    if (distance > reach) continue;
    most = Math.max(most, statOf(draft, player, ["gardenGrowth"]).add);
  }
  return 1 + most;
}

/** How far drops fly to a character from their quirks (Hoarder, 5.11), 0 for none. */
export function quirkMagnet(draft: Draft, player: Player): number {
  let most = 0;
  for (const stack of [...player.weapons, ...player.accessories]) {
    for (const id of stack?.inst?.gear?.quirks ?? []) {
      most = Math.max(most, draft.lookups.quirk(id)?.magnet ?? 0);
    }
  }
  return most;
}

/**
 * Found gear (5.11, D-239): a weapon or an accessory a loot roll gives rolls
 * its rarity, quirks and sockets from its own seed, so a chest gives a
 * character the same every time and no other roll moves. Each point of luck
 * moves one from common to wondrous. Anything else, and anything already
 * rolled, is left as it is.
 */
export function foundGear(
  draft: Draft,
  player: Player | undefined,
  stacks: readonly ItemStack[],
  seed: string,
): ItemStack[] {
  const rules = draft.balance.rarity;
  const luck = player ? Math.max(0, Math.round(statOf(draft, player, ["luck"]).add)) : 0;
  return stacks.map((stack, index) => {
    const def = draft.lookups.item(stack.item);
    const kind = def?.weapon ? "weapon" : def?.accessory ? "accessory" : undefined;
    if (!kind || stack.inst?.gear?.rarity) return stack;
    const random = createRng(hashText(`${seed}:rarity:${index}:${stack.item}`));
    const shift = Math.min(luck, rules.weights[0] ?? 0);
    const weights = rules.weights.map((weight, at) =>
      at === 0 ? weight - shift : at === rules.weights.length - 1 ? weight + shift : weight,
    );
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let roll = random.next() * total;
    let step = 0;
    for (; step < weights.length - 1; step++) {
      roll -= weights[step] ?? 0;
      if (roll < 0) break;
    }
    const pool = draft.lookups.quirks.filter((quirk) => quirk.fits.includes(kind));
    const quirks: string[] = [];
    for (let n = 0; n < (rules.quirks[step] ?? 0) && pool.length > 0; n++) {
      const [picked] = pool.splice(Math.floor(random.next() * pool.length), 1);
      if (picked) quirks.push(picked.id);
    }
    const sockets = Array.from({ length: rules.sockets[step] ?? 0 }, () => null);
    const rarity = (["common", "fine", "rare", "wondrous"] as const)[step];
    return withGear(stack, {
      ...(rarity ? { rarity } : {}),
      ...(quirks.length > 0 ? { quirks } : {}),
      ...(sockets.length > 0 ? { sockets } : {}),
    });
  });
}

/**
 * `socket` (6.7): a gem from the bag into the first free socket of a piece of
 * gear the character wears or carries. Refused `no_socket` with none free.
 */
export function setGem(draft: Draft, player: Player, gemSlot: number, at: EquipSlot): Outcome {
  const gem = player.inventory[gemSlot];
  if (!gem || !draft.lookups.item(gem.item)?.gem) return "wrong_target";
  const list = slotList(player, at.c);
  const stack = list?.[at.slot];
  if (!list || !stack || (at.c === "inv" && at.slot === gemSlot)) return "wrong_target";
  const sockets = stack.inst?.gear?.sockets ?? [];
  const free = sockets.indexOf(null);
  if (free < 0) return "no_socket";
  const next = withGear(stack, { sockets: sockets.map((one, i) => (i === free ? gem.item : one)) });
  const taken = takeFromSlot(player.inventory, gemSlot, 1);
  if (!taken) return "missing_items";
  let after: Player = { ...player, inventory: taken.slots };
  after = withListSlot(after, at.c, at.slot, next);
  draft.setPlayer(after);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.out.push({
    type: "socketed",
    profileId: player.profileId,
    item: stack.item,
    gem: gem.item,
  });
  return undefined;
}

/** Odette's unset (5.11): every gem out of a piece of gear, back to the bag. */
export function unsetGems(stack: ItemStack): { stack: ItemStack; gems: ItemStack[] } | undefined {
  const sockets = stack.inst?.gear?.sockets ?? [];
  const gems = sockets.filter((one): one is string => one !== null);
  if (gems.length === 0) return undefined;
  return {
    stack: withGear(stack, { sockets: sockets.map(() => null) }),
    gems: gems.map((item) => ({ item, count: 1 })),
  };
}

type ListName = EquipSlot["c"];

function slotList(player: Player, c: ListName): readonly (ItemStack | null)[] | undefined {
  if (c === "inv") return player.inventory;
  if (c === "weapon") return player.weapons;
  if (c === "accessory") return player.accessories;
  if (c === "armor") return player.armor;
  return undefined;
}

function withListSlot(player: Player, c: ListName, slot: number, stack: ItemStack): Player {
  const put = (list: readonly (ItemStack | null)[]) =>
    list.map((one, i) => (i === slot ? stack : one));
  if (c === "inv") return { ...player, inventory: put(player.inventory) };
  if (c === "weapon") return { ...player, weapons: put(player.weapons) };
  if (c === "accessory") return { ...player, accessories: put(player.accessories) };
  return { ...player, armor: put(player.armor) };
}

/** The lectern standing in a cell. */
function lecternAt(zone: ZoneDraft, cell: Cell) {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity && componentOf(zone.entityDef(entity), "lectern") ? entity : undefined;
}

/**
 * The shelves round a lectern (5.7): every shelf within `lectern.shelfTiles`
 * on its layer, nearest first, up to `shelvesMost`. A shelf adds power; an
 * essence shelf holding an essence also adds weight to that essence's family.
 */
export function shelvesOf(draft: Draft, zone: ZoneDraft, cell: Cell): Shelves {
  const rules = draft.balance.lectern;
  const reach = rules.shelfTiles;
  const found: { cell: Cell; essence: string | undefined }[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (dx === 0 && dy === 0) continue;
      const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z);
      const shelf = componentOf(entity ? zone.entityDef(entity) : undefined, "shelf");
      if (!entity || !shelf || entity.x !== cell.x + dx || entity.y !== cell.y + dy) continue;
      const held = shelf.essence ? entity.state.container?.slots[0] : undefined;
      found.push({ cell: { x: entity.x, y: entity.y, z: entity.z }, essence: held?.item });
    }
  }
  const away = (at: Cell) => Math.hypot(at.x - cell.x, at.y - cell.y);
  const counted = found
    .sort((a, b) => away(a.cell) - away(b.cell) || a.cell.y - b.cell.y || a.cell.x - b.cell.x)
    .slice(0, rules.shelvesMost);
  const weights: Record<string, number> = {};
  for (const one of counted) {
    const family = one.essence?.startsWith("item.essence_")
      ? one.essence.slice("item.essence_".length)
      : undefined;
    if (family) weights[family] = (weights[family] ?? 0) + rules.familyWeight;
  }
  return { power: counted.length * rules.shelfPower, weights };
}

/** The offers of a lectern for a character, for the item resting on it (5.7). */
export function offersAt(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): { shelves: Shelves; offers: Offer[] } {
  const shelves = shelvesOf(draft, zone, cell);
  const stack = lecternAt(zone, cell)?.state.container?.slots[0];
  const item = stack ? draft.lookups.item(stack.item) : undefined;
  const held = enchantsOf(stack);
  if (!stack || gearKindsOf(item).length === 0 || held.length >= draft.balance.lectern.most) {
    return { shelves, offers: [] };
  }
  const rules = draft.balance.lectern;
  // The Arcanist is offered one more (5.1).
  const count =
    rules.offers + Math.max(0, Math.round(statOf(draft, player, ["lecternOffers"]).add));
  const seed = lecternSeed(player.profileId, stack.item, player.enchantSeed ?? 0, shelves);
  const offers = lecternOffers(
    seed,
    item,
    held.map((one) => one.id),
    shelves,
    draft.lookups.enchants,
    rules,
    count,
  );
  return { shelves, offers };
}

/** Tells a character a lectern's offers (on opening it, or when asked). */
export function tellLectern(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): void {
  if (!lecternAt(zone, cell)) return;
  const { shelves, offers } = offersAt(draft, player, zone, cell);
  draft.out.push({
    type: "lectern",
    profileId: player.profileId,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    power: shelves.power,
    cap: levelCap(shelves.power, draft.balance.lectern),
    offers,
  });
}

/**
 * `enchant` (6.7): with no offer named, a lectern in reach says its offers.
 * With one, the offer is worked out again from the seed (a client never
 * chooses its own), its essences and rune are taken from the bag and its
 * Nectar from the pools near the lectern, the enchant goes on the item
 * resting there, and the character's seed moves on.
 */
export function enchant(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  offer: number | undefined,
  page?: number,
): Outcome {
  const lectern = lecternAt(zone, cell);
  if (!lectern) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (page !== undefined) return putPage(draft, player, zone, cell, page);
  if (offer === undefined) {
    tellLectern(draft, player, zone, cell);
    return undefined;
  }
  const stack = lectern.state.container?.slots[0];
  if (!stack) return "missing_items";
  const rules = draft.balance.lectern;
  if (enchantsOf(stack).length >= rules.most) return "enchant_full";
  const picked = offersAt(draft, player, zone, cell).offers[offer];
  if (!picked) return "wrong_target";
  // What it costs, all checked before anything is taken.
  const isEssence = (id: string) => id === picked.essence;
  const isRune = (id: string) => id === picked.rune;
  if (countWhere(player.inventory, isEssence) < picked.essences) return "missing";
  if (picked.rune && countWhere(player.inventory, isRune) < 1) return "missing";
  const pools = poolsOf(draft, zone, cell, rules.poolTiles);
  const held = pools.reduce((sum, pool) => sum + nectarHeld(draft, zone, pool), 0);
  if (held + 1e-9 < picked.nectar) return "no_nectar";
  let inventory = takeWhere(player.inventory, isEssence, picked.essences) ?? player.inventory;
  if (picked.rune) inventory = takeWhere(inventory, isRune, 1) ?? inventory;
  let owed = picked.nectar;
  for (const pool of pools) {
    if (owed <= 0) break;
    const part = Math.min(owed, nectarHeld(draft, zone, pool));
    if (part > 0 && drawNectar(draft, zone, pool, part)) owed -= part;
  }
  const enchants = [...enchantsOf(stack), { id: picked.enchant, level: picked.level }];
  const now = lecternAt(zone, cell) ?? lectern;
  zone.putEntity(
    {
      ...now,
      state: {
        ...now.state,
        container: { slots: [withEnchants(stack, enchants)] },
      },
    },
    "container",
  );
  const next = { ...player, inventory, enchantSeed: (player.enchantSeed ?? 0) + 1 };
  draft.setPlayer(next);
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.out.push({
    type: "enchanted",
    profileId: player.profileId,
    item: stack.item,
    enchant: picked.enchant,
    level: picked.level,
  });
  draft.count("enchants", picked.enchant);
  addXp(
    draft,
    player.profileId,
    { skill: ARCANA, amount: rules.xpPerLevel * picked.level },
    1,
    "enchanting",
  );
  tellLectern(draft, next, zone, cell);
  return undefined;
}

/** The enchant an enchanted page carries (D-267). */
export function pageOf(stack: ItemStack | null | undefined): HeldEnchant | undefined {
  const inst = stack?.inst;
  return inst && "page" in inst ? inst.page : undefined;
}

/**
 * An enchanted page put on the item resting on a lectern (5.7, D-267): its
 * enchant goes on as it was, for nothing but the page, if the item takes it,
 * has room and does not already hold it. The character's seed stays where it
 * was, since nothing was drawn.
 */
function putPage(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell, slot: number): Outcome {
  const lectern = lecternAt(zone, cell);
  const stack = lectern?.state.container?.slots[0];
  if (!lectern || !stack) return "missing_items";
  const held = pageOf(player.inventory[slot]);
  const def = held ? draft.lookups.enchant(held.id) : undefined;
  if (!held || !def) return "wrong_target";
  const enchants = enchantsOf(stack);
  if (enchants.length >= draft.balance.lectern.most) return "enchant_full";
  if (!enchantFits(def, draft.lookups.item(stack.item))) return "wrong_target";
  if (enchants.some((one) => one.id === held.id)) return "already_known";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  zone.putEntity(
    {
      ...lectern,
      state: { ...lectern.state, container: { slots: [withEnchants(stack, [...enchants, held])] } },
    },
    "container",
  );
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.out.push({
    type: "enchanted",
    profileId: player.profileId,
    item: stack.item,
    enchant: held.id,
    level: held.level,
  });
  draft.count("pages_used", held.id);
  tellLectern(draft, draft.player(player.profileId) ?? player, zone, cell);
  return undefined;
}

/**
 * Wick lifts one enchant off a piece onto a page (5.1, D-267): the piece
 * keeps the rest, and the page carries the enchant at its level.
 */
export function liftEnchant(
  stack: ItemStack,
  enchant: string,
  pageItem: string,
): { stack: ItemStack; page: ItemStack } | undefined {
  const enchants = enchantsOf(stack);
  const held = enchants.find((one) => one.id === enchant);
  if (!held) return undefined;
  return {
    stack: withEnchants(
      stack,
      enchants.filter((one) => one !== held),
    ),
    page: { item: pageItem, count: 1, inst: { page: held } },
  };
}

/**
 * The Thrifty enchant (5.7): a shot or a throw at home spends nothing, with
 * the chance it gives. Rolled only for a character who holds it, so no other
 * roll moves.
 */
export function thriftySpares(draft: Draft, player: Player): boolean {
  if (player.zoneId !== HOME_ZONE) return false;
  const chance = Math.min(1, Math.max(0, statOf(draft, player, ["thrifty"]).add));
  return chance > 0 && draft.rng.next() < chance;
}
