import type { CookNeed, CookRecipeDef, Flavor, Food, TileEntityDef } from "@azalea/content";
import { cellKey } from "../world/grid";
import { filterText } from "./home";
import type {
  ItemInstance,
  ItemStack,
  Stars,
  TileEntities,
  TileEntity,
} from "../world/tileEntities";
import { carries } from "./callingTools";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import type { GameLookups } from "./lookups";
import { addStack, addStacks, type Slots } from "./inventory";
import { addXp, chanceOf, factorOf, reaches, skillOf } from "./skills";
import { fillRoom } from "./rooms";
import type { Cell, GameReject, Player } from "./state";

/**
 * Cooking (docs/24-milestone-v0.3-spec.md, 6.7). A cooking station takes one
 * of each stack in its slots, matches them against its named recipes, and
 * makes the best one, or its plain dish when none fits. The dish's numbers are
 * worked out when it begins and wait on the station until it is done.
 * Kitchen pieces that touch form a kitchen, which can cook a known recipe
 * from its pantries and counters.
 */

/** What the matching rules read: the content lookups. A draft fits, and so does the client. */
export interface CookLookups {
  readonly lookups: GameLookups;
}

/** The tag every kitchen piece carries. */
export const KITCHEN_TAG = "kitchen";
export const COOKING_SKILL = "skill.cooking";

/** Ties between flavors go to the one first in this list. */
const FLAVOR_ORDER: readonly Flavor[] = ["sweet", "savory", "spicy", "fresh", "earthy"];

type CookingDef = Extract<TileEntityDef["components"][number], { kind: "cooking" }>;

/** One ingredient: a single item, its food and its stars. */
export interface Ingredient {
  readonly stack: ItemStack;
  readonly food: Food;
  readonly stars: Stars;
}

/** What a mix will make, worked out from its ingredients and the cook. */
export interface CookPlan {
  readonly dish: ItemStack;
  /** The named recipe it matched, or none for the plain dish. */
  readonly recipe: CookRecipeDef | undefined;
}

/** Any stack shape, so the client's wire stacks fit as well as the host's. */
type StackLike = { readonly item: string; readonly inst?: object | undefined };

const starsOf = (stack: StackLike): Stars =>
  stack.inst !== undefined && "stars" in stack.inst ? (stack.inst.stars as Stars) : 0;

/** How a stack was made ready at the cutting board, if it was (v0.8, call 33). */
export const prepOf = (stack: StackLike): string | undefined =>
  stack.inst !== undefined && "prep" in stack.inst ? (stack.inst.prep as string) : undefined;

/** An item as an ingredient, if it is food. A cooked dish is not. */
export function ingredientOf(draft: CookLookups, stack: StackLike): Ingredient | undefined {
  const food = draft.lookups.item(stack.item)?.food;
  const { item, inst } = stack;
  if (!food || (inst !== undefined && "dish" in inst)) return undefined;
  const one: ItemStack = inst ? { item, count: 1, inst: inst as ItemInstance } : { item, count: 1 };
  return { stack: one, food, stars: starsOf(stack) };
}

/** True when an item fills a need: the item itself, any food of a group, or anything tagged. */
export function fillsNeed(
  draft: CookLookups,
  need: CookNeed,
  item: string,
  prep?: string,
): boolean {
  const def = draft.lookups.item(item);
  if (!def?.food) return false;
  // A need for a prepped ingredient takes only one prepped that way (v0.8, call 33).
  if (need.prep !== undefined && need.prep !== prep) return false;
  if ("item" in need) return item === need.item;
  if ("group" in need) return def.food.group === need.group;
  return def.tags.includes(need.tag);
}

/**
 * Gives each need its own ingredient, if that can be done: the ingredient
 * index for each need, or null. A search over at most five of each, so a
 * broad need never takes the one ingredient a narrow need had to have.
 */
export function matchNeeds(
  draft: CookLookups,
  needs: readonly CookNeed[],
  items: readonly string[],
  preps: readonly (string | undefined)[] = [],
): number[] | null {
  const used = new Array<boolean>(items.length).fill(false);
  const picked: number[] = [];
  const place = (at: number): boolean => {
    const need = needs[at];
    if (!need) return true;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (used[i] || item === undefined || !fillsNeed(draft, need, item, preps[i])) continue;
      used[i] = true;
      picked[at] = i;
      if (place(at + 1)) return true;
      used[i] = false;
    }
    return false;
  };
  return place(0) ? picked : null;
}

/** `min(3, floor(mean stars + per level x (level - 1)))`. */
export function dishStars(meanStars: number, cookingLevel: number, perLevel: number): Stars {
  // A small allowance so 0.1 x 9 is never just under 0.9.
  const raw = Math.floor(meanStars + perLevel * (cookingLevel - 1) + 1e-9);
  return Math.max(0, Math.min(3, raw)) as Stars;
}

/** The flavor the mix tastes most of, or none for water alone. */
function strongestFlavor(ingredients: readonly Ingredient[]): Flavor | undefined {
  let best: Flavor | undefined;
  let bestSum = 0;
  for (const flavor of FLAVOR_ORDER) {
    const sum = ingredients.reduce((total, one) => total + (one.food.flavors[flavor] ?? 0), 0);
    if (sum > bestSum) {
      best = flavor;
      bestSum = sum;
    }
  }
  return best;
}

/** The two different items that heal the most, strongest first, earlier slots winning a tie. */
export function namesOf(ingredients: readonly Ingredient[]): string[] {
  const best = new Map<string, number>();
  for (const one of ingredients) {
    best.set(one.stack.item, Math.max(best.get(one.stack.item) ?? 0, one.food.heal));
  }
  return [...best.entries()]
    .map(([item, heal], order) => ({ item, heal, order }))
    .sort((a, b) => b.heal - a.heal || a.order - b.order)
    .slice(0, 2)
    .map((one) => one.item);
}

/** The best named recipe of a station for some ingredients: most needs, then content order. */
export function bestRecipe(
  draft: CookLookups,
  station: string,
  ingredients: readonly Ingredient[],
): { recipe: CookRecipeDef; picked: number[] } | undefined {
  const items = ingredients.map((one) => one.stack.item);
  const preps = ingredients.map((one) => prepOf(one.stack));
  let best: { recipe: CookRecipeDef; picked: number[] } | undefined;
  for (const recipe of draft.lookups.cookRecipesAt(station)) {
    if (best && recipe.needs.length <= best.recipe.needs.length) continue;
    const picked = matchNeeds(draft, recipe.needs, items, preps);
    if (picked) best = { recipe, picked };
  }
  return best;
}

/**
 * What some ingredients become at a station in a cook's hands (6.7): the
 * named recipe with the most needs that fits, or the station's plain dish.
 */
export function planDish(
  draft: Draft,
  player: Player,
  cooking: CookingDef,
  ingredients: readonly Ingredient[],
): CookPlan {
  const rules = draft.balance.cooking;
  const mean = ingredients.reduce((sum, one) => sum + one.stars, 0) / ingredients.length;
  const plain = dishStars(mean, skillOf(player, COOKING_SKILL).level, rules.starsPerCookingLevel);
  // The Chef's plating gives a star now and then, rolled only with the perk (v0.7, 5.1).
  const plating = chanceOf(draft, player, "dishStar");
  const stars = (
    plain < 3 && plating > 0 && draft.rng.chance(plating) ? plain + 1 : plain
  ) as Stars;
  const healScale = (1 + rules.healPerStar * stars) * factorOf(draft, player, "dishHeal");
  // And the Chef's slow simmer makes buffs last longer.
  const secScale = (1 + rules.buffSecPerStar * stars) * factorOf(draft, player, "buffTime");
  const healOf = (list: readonly Ingredient[]) => list.reduce((sum, one) => sum + one.food.heal, 0);

  const found = bestRecipe(draft, cooking.station, ingredients);
  if (found) {
    const { recipe, picked } = found;
    const filled = ingredients.filter((_, i) => picked.includes(i));
    const extras = ingredients.filter((_, i) => !picked.includes(i));
    const base = healOf(filled) * recipe.healMul + healOf(extras) * rules.extraIngredientHeal;
    const signature = player.signatures?.[recipe.id];
    const dish = {
      stars,
      heal: Math.round(base * healScale),
      buffs: recipe.buffs.map((buff) => ({ modifier: buff.modifier, sec: buff.sec * secScale })),
      // The cook's own name for a mastered recipe, shown on the cafe's menu (v0.8, 5.6).
      ...(signature ? { signature } : {}),
    };
    return { dish: { item: recipe.dish, count: 1, inst: { dish } }, recipe };
  }

  const flavor = strongestFlavor(ingredients);
  const modifier = flavor ? `modifier.flavor.${flavor}` : undefined;
  const dish = {
    stars,
    heal: Math.round(healOf(ingredients) * rules.plainHeal * healScale),
    buffs:
      modifier && draft.lookups.modifier(modifier)
        ? [{ modifier, sec: rules.buffSec * secScale }]
        : [],
    from: namesOf(ingredients),
  };
  return { dish: { item: cooking.plain, count: 1, inst: { dish } }, recipe: undefined };
}

// Stations and heat

interface Station {
  readonly entity: TileEntity;
  readonly cooking: CookingDef;
  readonly slots: Slots;
  readonly state: { readonly dish: ItemStack | null; readonly doneAtTick: number | null };
}

/** The cooking station in a cell, if one stands there. */
export function stationAt(zone: ZoneDraft, cell: Cell): Station | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const cooking = componentOf(entity ? zone.entityDef(entity) : undefined, "cooking");
  const slots = entity?.state.container?.slots;
  const state = entity?.state.cooking ?? { dish: null, doneAtTick: null };
  return entity && cooking && slots ? { entity, cooking, slots, state } : undefined;
}

/** True for a fire that warms a pot: a campfire, or a furnace while it burns. */
function burning(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !def) return false;
  if (componentOf(def, "heat")) return true;
  return componentOf(def, "light")?.when === "working" && entity.state.processor?.recipe != null;
}

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** True when a fire burns below a cell or beside it on its layer. */
function fireBy(zone: ZoneDraft, cell: Cell): boolean {
  if (burning(zone, zone.entity(cell.x, cell.y, cell.z - 1))) return true;
  return SIDES.some(([dx, dy]) => burning(zone, zone.entity(cell.x + dx, cell.y + dy, cell.z)));
}

/** True when a station that needs heat has it: a fire by it, or by any piece of its kitchen. */
export function warm(zone: ZoneDraft, cell: Cell): boolean {
  if (fireBy(zone, cell)) return true;
  return kitchenAt(zone, cell).some((piece) => fireBy(zone, piece));
}

// Kitchens

function isPiece(zone: ZoneDraft, entity: TileEntity | undefined): entity is TileEntity {
  return entity !== undefined && zone.entityDef(entity)?.tags.includes(KITCHEN_TAG) === true;
}

/**
 * Kitchens found, per tile entities, by the cell of each of their pieces. Any
 * change to a tile entity makes a new map, so the cache drops itself (spec 8).
 */
const kitchens = new WeakMap<TileEntities, Map<string, readonly TileEntity[]>>();

/**
 * The kitchen a piece belongs to: every kitchen piece reached from it side to
 * side, a layer up or down at most. Empty when the cell holds no piece. In
 * the order they were found from the first piece looked at. Worked out once
 * for the whole kitchen and kept.
 */
export function kitchenAt(zone: ZoneDraft, cell: Cell): readonly TileEntity[] {
  let found = kitchens.get(zone.tileEntities);
  if (!found) {
    found = new Map();
    kitchens.set(zone.tileEntities, found);
  }
  const key = cellKey(cell.x, cell.y, cell.z);
  const known = found.get(key);
  if (known) return known;
  const kitchen = findKitchen(zone, cell);
  for (const piece of kitchen) found.set(cellKey(piece.x, piece.y, piece.z), kitchen);
  if (kitchen.length === 0) found.set(key, kitchen);
  return kitchen;
}

function findKitchen(zone: ZoneDraft, cell: Cell): readonly TileEntity[] {
  const start = zone.entity(cell.x, cell.y, cell.z);
  if (!isPiece(zone, start)) return [];
  const seen = new Set([cellKey(start.x, start.y, start.z)]);
  const found = [start];
  for (let at = 0; at < found.length; at++) {
    const piece = found[at];
    if (!piece) break;
    for (const [dx, dy] of SIDES) {
      for (const dz of [0, -1, 1]) {
        const x = piece.x + dx;
        const y = piece.y + dy;
        const z = piece.z + dz;
        const key = cellKey(x, y, z);
        if (seen.has(key)) continue;
        const next = zone.entity(x, y, z);
        if (!isPiece(zone, next)) continue;
        seen.add(key);
        found.push(next);
      }
    }
  }
  return found;
}

/** The pantries and counters of a kitchen: pieces that are plain containers, in a fixed order. */
export function larders(zone: ZoneDraft, kitchen: readonly TileEntity[]): TileEntity[] {
  return kitchen
    .filter((piece) => {
      const def = zone.entityDef(piece);
      return componentOf(def, "container") !== undefined && !componentOf(def, "cooking");
    })
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

/** Notes how big a kitchen has grown for the Almanac: the most pieces any kitchen has had. */
export function recordKitchens(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    for (const cell of zone.reshaped) {
      const size = kitchenAt(zone, cell).length;
      const best = draft.counters["kitchen"] ?? 0;
      if (size > best) draft.tally("kitchen", size - best);
    }
  }
}

// Cooking

/** One of each stack in the slots, as ingredients. Null when anything there is not food. */
function fromSlots(draft: Draft, slots: Slots): Ingredient[] | null {
  const ingredients: Ingredient[] = [];
  for (const stack of slots) {
    if (!stack) continue;
    const one = ingredientOf(draft, stack);
    if (!one) return null;
    ingredients.push(one);
  }
  return ingredients;
}

/** The slots with one taken from each stack. */
function takeOneEach(slots: Slots): Slots {
  return slots.map((stack) =>
    !stack || stack.count <= 1 ? null : { ...stack, count: stack.count - 1 },
  );
}

const cookKey = (cell: Cell) => `cook:${cellKey(cell.x, cell.y, cell.z)}`;

/**
 * Starts a dish (6.7): it is counted, a new one joins the cook's cookbook and
 * the cook learns from it now. The bowl's dish is ready at once, the others
 * wait on the event queue. `slots` are the station's slots without the
 * ingredients.
 */
function begin(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  station: Station,
  ingredients: readonly Ingredient[],
  slots: Slots,
): GameReject | undefined {
  const planned = planDish(draft, player, station.cooking, ingredients);
  // Mastery (v0.8, 5.6): each star takes a tenth off the time and gives a
  // chance of a second portion, rolled only for a cook with a star.
  const recipeId = planned.recipe?.id;
  const stars = recipeId ? masteryStars(draft, player, recipeId) : 0;
  const second = stars > 0 && draft.rng.chance(stars * draft.balance.cooking.masterySecond) ? 2 : 1;
  const plan = { ...planned, dish: { ...planned.dish, count: second } };
  // The dish lands in the station's slots: there must be room beside what is left.
  if (addStack(slots, plan.dish, draft.lookups.item).left > 0) return "inventory_full";

  const dish = plan.dish.item;
  draft.count("cooked", dish);
  const discovered = !player.cookbook.includes(dish);
  const mastery = recipeId
    ? { ...player.mastery, [recipeId]: (player.mastery?.[recipeId] ?? 0) + 1 }
    : player.mastery;
  if (recipeId) {
    const before = stars;
    const after = starsFor(draft, mastery?.[recipeId] ?? 0);
    if (after > before) {
      draft.out.push({ type: "mastery", profileId: player.profileId, recipe: recipeId });
      draft.count("mastery_stars", String(after));
    }
  }
  if (discovered || recipeId) {
    draft.setPlayer({
      ...player,
      cookbook: discovered ? [...player.cookbook, dish] : player.cookbook,
      ...(mastery ? { mastery } : {}),
    });
  }
  if (discovered) {
    // The world's count is the union of every cookbook.
    if ((draft.counters[`discovered:${dish}`] ?? 0) === 0) draft.count("discovered", dish);
  }
  const rules = draft.balance.cooking;
  const xp =
    rules.xpPerDish +
    rules.xpPerIngredient * ingredients.length +
    (discovered && plan.recipe ? rules.xpDiscovery : 0);
  addXp(draft, player.profileId, { skill: COOKING_SKILL, amount: xp });
  draft.out.push({ type: "dish", profileId: player.profileId, dish, discovered });

  const { entity } = station;
  if (station.cooking.sec <= 0) {
    put(zone, entity, addStack(slots, plan.dish, draft.lookups.item).slots, null, null);
    return undefined;
  }
  const doneAtTick = zone.after(
    station.cooking.sec * Math.max(0, 1 - stars * draft.balance.cooking.masteryTime),
  );
  put(zone, entity, slots, plan.dish, doneAtTick);
  zone.schedule({ atTick: doneAtTick, key: cookKey(entity), kind: "cookDone", ...cellOf(entity) });
  return undefined;
}

const cellOf = (entity: TileEntity): Cell => ({ x: entity.x, y: entity.y, z: entity.z });

/** Writes a station's slots and dish, telling those who have it open and everyone who sees it. */
function put(
  zone: ZoneDraft,
  entity: TileEntity,
  slots: Slots,
  dish: ItemStack | null,
  doneAtTick: number | null,
): void {
  const next: TileEntity = {
    ...entity,
    state: { ...entity.state, container: { slots }, cooking: { dish, doneAtTick } },
  };
  zone.putEntity(next, "container");
  zone.putEntity(next);
}

/**
 * The Chef's knife (v0.7, 5.1, D-245): carried, it works any station in the
 * closed room its character stands in, however far across it.
 */
function knifeReaches(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): boolean {
  if (!carries(draft, player, "knife")) return false;
  const feet = {
    x: Math.floor(player.body.x),
    y: Math.floor(player.body.y),
    z: Math.floor(player.body.h / 2),
  };
  if (feet.z !== cell.z) return false;
  const room = fillRoom(draft, zone, feet);
  return !room.open && room.tiles.some((tile) => tile.x === cell.x && tile.y === cell.y);
}

/** Checks that a station is in reach, free and, if it needs it, warm. */
function ready(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Station | GameReject {
  const station = stationAt(zone, cell);
  if (!station) return "wrong_target";
  if (!reaches(draft, player, cell) && !knifeReaches(draft, player, zone, cell)) return "too_far";
  if (station.state.doneAtTick !== null) return "busy";
  if (station.cooking.needsHeat && !warm(zone, cell)) return "needs_heat";
  return station;
}

/** `cook`: whatever lies in the station's slots, one of each stack. */
export function cook(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): GameReject | undefined {
  const station = ready(draft, player, zone, cell);
  if (typeof station === "string") return station;
  const ingredients = fromSlots(draft, station.slots);
  if (!ingredients) return "wrong_target";
  if (ingredients.length === 0) return "missing_items";
  return begin(draft, player, zone, station, ingredients, takeOneEach(station.slots));
}

/** A dish is done: it goes into the station's slots, or beside it should they have filled. */
export function cookDone(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const station = stationAt(zone, cell);
  if (!station?.state.dish) return;
  const added = addStack(station.slots, station.state.dish, draft.lookups.item);
  const { entity } = station;
  if (added.left > 0) {
    zone.spawnDrops(
      [{ ...station.state.dish, count: added.left }],
      entity.x + 0.5,
      entity.y + 0.5,
      2 * entity.z,
    );
  }
  put(zone, entity, added.slots, null, null);
}

/** Where one ingredient for a kitchen recipe comes from. */
interface Source {
  readonly piece: number;
  readonly slot: number;
}

/** Needs that name an item come first, then tags, then whole food groups. */
const narrowFirst = (need: CookNeed): number => ("item" in need ? 0 : "tag" in need ? 1 : 2);

/**
 * Finds a recipe's ingredients in a kitchen's larders, the fewest stars first
 * so the good ones wait for a hand-made mix. Returns where each comes from,
 * and the needs nothing was found for.
 */
function gather(
  draft: Draft,
  zone: ZoneDraft,
  kitchen: readonly TileEntity[],
  recipe: CookRecipeDef,
): { sources: Source[]; missing: CookNeed[]; pieces: TileEntity[] } {
  const pieces = larders(zone, kitchen);
  const left = pieces.map((piece) =>
    (piece.state.container?.slots ?? []).map((stack) => stack?.count ?? 0),
  );
  const sources: Source[] = [];
  const missing: CookNeed[] = [];
  for (const need of [...recipe.needs].sort((a, b) => narrowFirst(a) - narrowFirst(b))) {
    let best: (Source & { stars: number }) | undefined;
    pieces.forEach((piece, p) => {
      (piece.state.container?.slots ?? []).forEach((stack, slot) => {
        if (!stack || (left[p]?.[slot] ?? 0) < 1 || !ingredientOf(draft, stack)) return;
        if (!fillsNeed(draft, need, stack.item, prepOf(stack))) return;
        const stars = starsOf(stack);
        if (!best || stars < best.stars) best = { piece: p, slot, stars };
      });
    });
    if (!best) {
      missing.push(need);
      continue;
    }
    const { piece, slot } = best;
    const counts = left[piece];
    if (counts) counts[slot] = (counts[slot] ?? 0) - 1;
    sources.push({ piece, slot });
  }
  return { sources, missing, pieces };
}

/** True when a character has cooked a named recipe's dish before. */
const knows = (player: Player, recipe: CookRecipeDef) => player.cookbook.includes(recipe.dish);

/**
 * `kitchenCook`: a discovered named recipe, made at a station from its
 * kitchen's pantries and counters, or refused with what is missing.
 */
export function kitchenCook(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  recipeId: string,
): GameReject | undefined {
  const recipe = draft.lookups.cookRecipe(recipeId);
  if (!recipe) return "wrong_target";
  const station = ready(draft, player, zone, cell);
  if (typeof station === "string") return station;
  if (station.cooking.station !== recipe.station) return "wrong_target";
  if (!knows(player, recipe)) return "locked";
  const kitchen = kitchenAt(zone, cell);
  const { sources, missing, pieces } = gather(draft, zone, kitchen, recipe);
  if (missing.length > 0) {
    draft.missing = missing;
    return "missing";
  }

  const ingredients: Ingredient[] = [];
  const taken = new Map<number, (ItemStack | null)[]>();
  for (const { piece, slot } of sources) {
    const slots = taken.get(piece) ?? [...(pieces[piece]?.state.container?.slots ?? [])];
    const stack = slots[slot];
    const one = stack ? ingredientOf(draft, stack) : undefined;
    if (!stack || !one) return "missing_items";
    ingredients.push(one);
    slots[slot] = stack.count <= 1 ? null : { ...stack, count: stack.count - 1 };
    taken.set(piece, slots);
  }
  const refused = begin(draft, player, zone, station, ingredients, station.slots);
  if (refused) return refused;
  for (const [index, slots] of taken) {
    const piece = pieces[index];
    if (piece) {
      zone.putEntity({ ...piece, state: { ...piece.state, container: { slots } } }, "container");
    }
  }
  // What the kitchen can make next has changed.
  const cook = draft.player(player.profileId);
  if (cook) tellKitchen(draft, cook, zone, cell);
  return undefined;
}

/** What a kitchen can make at one of its stations: each recipe the cook knows, and what it lacks. */
export function kitchenOffer(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
): { recipeId: string; missing: CookNeed[] }[] | undefined {
  const station = stationAt(zone, cell);
  const kitchen = kitchenAt(zone, cell);
  if (!station || kitchen.length < 2) return undefined;
  return draft.lookups
    .cookRecipesAt(station.cooking.station)
    .filter((recipe) => knows(player, recipe))
    .map((recipe) => ({
      recipeId: recipe.id,
      missing: gather(draft, zone, kitchen, recipe).missing,
    }));
}

/** Sends a cook who opened a station in a kitchen what it can make there. */
export function tellKitchen(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): void {
  const can = kitchenOffer(draft, player, zone, cell);
  if (can) draft.out.push({ type: "kitchen", profileId: player.profileId, ...cell, can });
}

// Mastery and signatures (v0.8, 5.6)

/** Mastery stars for a count of cooks: one for each of 10, 30 and 60. */
export function starsFor(draft: { readonly balance: Draft["balance"] }, cooks: number): number {
  return draft.balance.cooking.masteryCooks.filter((at) => cooks >= at).length;
}

/** A character's mastery stars for a named recipe. */
export function masteryStars(draft: Draft, player: Player, recipe: string): number {
  return starsFor(draft, player.mastery?.[recipe] ?? 0);
}

/**
 * `signature`: names a recipe the cook has mastered to three stars, cut to
 * 24 letters and filtered while the world's filter is on. An empty name clears it.
 */
export function setSignature(
  draft: Draft,
  player: Player,
  recipe: string,
  name: string,
): GameReject | undefined {
  if (!draft.lookups.cookRecipe(recipe)) return "wrong_target";
  const rules = draft.balance.cooking;
  if (masteryStars(draft, player, recipe) < rules.masteryCooks.length) return "locked";
  const cut = name.trim().slice(0, rules.signatureChars);
  const named = draft.filter ? filterText(cut) : cut;
  const signatures = Object.fromEntries([
    ...Object.entries(player.signatures ?? {}).filter(([id]) => id !== recipe),
    ...(named.length > 0 ? [[recipe, named]] : []),
  ]);
  draft.setPlayer({ ...player, signatures });
  if (named.length > 0) draft.count("signatures", recipe);
  draft.out.push({ type: "mastery", profileId: player.profileId, recipe });
  return undefined;
}

// Prep (v0.8, call 33)

/** True when a character carries a knife: a kitchen knife, or the Chef's. */
function hasKnife(draft: Draft, player: Player): boolean {
  return (
    carries(draft, player, "knife") ||
    player.inventory.some(
      (stack) => stack && draft.lookups.item(stack.item)?.tags.includes("knife"),
    )
  );
}

/**
 * `work` at a cutting board with a knife in the bag: one of the ingredient in
 * hand is sliced, gaining a star (up to 3); a sliced one is minced, keeping
 * its stars. Only food with stars can be prepped, never a dish.
 */
export function prepIngredient(draft: Draft, player: Player, cell: Cell): GameReject | undefined {
  if (!reaches(draft, player, cell)) return "too_far";
  if (!hasKnife(draft, player)) return "missing";
  const slot = player.selected;
  const stack = player.inventory[slot];
  const def = stack ? draft.lookups.item(stack.item) : undefined;
  if (!stack || !def?.food || !def.hasQuality || (stack.inst && "dish" in stack.inst)) {
    return "wrong_target";
  }
  const was = prepOf(stack);
  if (was === "minced") return "already_known";
  const inst = stack.inst && "stars" in stack.inst ? stack.inst : { stars: 0 as Stars };
  const stars = (was === "sliced" ? inst.stars : Math.min(3, inst.stars + 1)) as Stars;
  const prepped: ItemStack = {
    item: stack.item,
    count: 1,
    inst: { ...inst, stars, prep: was === "sliced" ? "minced" : "sliced" },
  };
  const slots = [...player.inventory];
  slots[slot] = stack.count <= 1 ? null : { ...stack, count: stack.count - 1 };
  const added = addStack(slots, prepped, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("prepped", stack.item);
  return undefined;
}

/**
 * A villager staffed as a cafe's cook (v0.8, call 38): a named recipe made at
 * once from the kitchen's larders, plain (stars from the ingredients, no
 * cook's skill), into a larder. False when something is missing or no larder
 * has room.
 */
export function staffCook(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  recipe: CookRecipeDef,
): boolean {
  const kitchen = kitchenAt(zone, cell);
  const { sources, missing, pieces } = gather(draft, zone, kitchen, recipe);
  if (missing.length > 0) return false;
  const ingredients: Ingredient[] = [];
  const taken = new Map<number, (ItemStack | null)[]>();
  for (const { piece, slot } of sources) {
    const slots = taken.get(piece) ?? [...(pieces[piece]?.state.container?.slots ?? [])];
    const stack = slots[slot];
    const one = stack ? ingredientOf(draft, stack) : undefined;
    if (!stack || !one) return false;
    ingredients.push(one);
    slots[slot] = stack.count <= 1 ? null : { ...stack, count: stack.count - 1 };
    taken.set(piece, slots);
  }
  const mean =
    ingredients.reduce((sum, one) => sum + one.stars, 0) / Math.max(1, ingredients.length);
  const stars = Math.min(3, Math.floor(mean)) as Stars;
  const heal = Math.round(
    ingredients.reduce((sum, one) => sum + one.food.heal, 0) * recipe.healMul,
  );
  const dish: ItemStack = {
    item: recipe.dish,
    count: 1,
    inst: { dish: { stars, heal, buffs: recipe.buffs.map((buff) => ({ ...buff })) } },
  };
  // Into the first larder with room, after the ingredients leave.
  let placed = false;
  for (let index = 0; index < pieces.length && !placed; index++) {
    const slots = taken.get(index) ?? [...(pieces[index]?.state.container?.slots ?? [])];
    const result = addStacks(slots, [dish], draft.lookups.item);
    if (result.left.length === 0) {
      taken.set(index, [...result.slots]);
      placed = true;
    }
  }
  if (!placed) return false;
  for (const [index, slots] of taken) {
    const piece = pieces[index];
    if (piece)
      zone.putEntity({ ...piece, state: { ...piece.state, container: { slots } } }, "container");
  }
  draft.count("cooked", recipe.dish);
  return true;
}
