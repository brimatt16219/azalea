import type { Facing } from "@azalea/content";
import type { TileEntityDef } from "@azalea/content";
import type { Cell, GameReject, Player, SideMode } from "./state";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { conditionHolds } from "./skills";
import { addStack, addStacks, takeFromSlot, type Slots } from "./inventory";

type Outcome = GameReject | undefined;

/**
 * Upgrade cards and sides (v0.6, 6.3, calls 20 and 21). A card is a modifier
 * of the machine it sits in, read when a job starts (speed) or when its Spark
 * network is solved (speed and efficiency). Capacity grows its input and
 * output slots at once. Sides say what a funnel or duct may do on each side.
 */

type CardKind = "speed" | "efficiency" | "capacity";
type Lookups = Draft["lookups"];

interface Carded {
  readonly state: {
    readonly cards?: readonly ({ readonly item: string; readonly count: number } | null)[];
  };
}

/** How many cards of a kind a piece holds. */
export function cardCount(lookups: Lookups, entity: Carded, kind: CardKind): number {
  return (entity.state.cards ?? []).reduce(
    (sum, stack) =>
      sum + (stack && lookups.item(stack.item)?.card?.kind === kind ? stack.count : 0),
    0,
  );
}

/** How much faster a machine works for its speed cards. */
export function cardSpeed(draft: Draft, entity: Carded): number {
  return draft.balance.cards.speed ** cardCount(draft.lookups, entity, "speed");
}

/** How much of its Spark a machine draws for its cards: speed asks more, efficiency less. */
export function cardSpark(draft: Draft, entity: Carded): number {
  const { speedSpark, efficiency } = draft.balance.cards;
  return (
    speedSpark ** cardCount(draft.lookups, entity, "speed") *
    efficiency ** cardCount(draft.lookups, entity, "efficiency")
  );
}

/** How many times its plain slots a machine has, for its capacity cards: one more each. */
function capacityOf(lookups: Lookups, entity: Carded): number {
  return 1 + cardCount(lookups, entity, "capacity");
}

const FACINGS: readonly Facing[] = ["n", "e", "s", "w"];
const OPPOSITE: Record<Facing, Facing> = { n: "s", e: "w", s: "n", w: "e" };

/**
 * What each side of a machine does, north, east, south and west: as set, or
 * by default output in front (the way it was placed) and input elsewhere.
 */
export function sidesOf(state: {
  readonly sides?: readonly SideMode[];
  readonly facing?: Facing;
}): readonly SideMode[] {
  if (state.sides?.length === 4) return state.sides;
  const front = state.facing ?? "s";
  return FACINGS.map((side) => (side === front ? "out" : "in"));
}

/**
 * True when a funnel or duct on the `side` of a machine (the side it touches)
 * may do `what` there. A machine without sides takes and gives on every side.
 */
export function sideAllows(
  machine: { readonly state: { readonly sides?: readonly SideMode[]; readonly facing?: Facing } },
  def: TileEntityDef | undefined,
  side: Facing,
  what: "in" | "out",
): boolean {
  const processor = componentOf(def, "processor");
  if (!processor?.sides) return true;
  const mode = sidesOf(machine.state)[FACINGS.indexOf(side)];
  return mode === "both" || mode === what;
}

/** The side of a cell that faces a neighbor lying `toward` it. */
export const sideToward = (toward: Facing): Facing => OPPOSITE[toward];

/** Sets a machine's sides (call 21). */
export function setSides(zone: ZoneDraft, cell: Cell, sides: readonly SideMode[]): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !componentOf(zone.entityDef(entity), "processor")?.sides) return "wrong_target";
  if (sides.length !== 4) return "not_allowed";
  zone.putEntity({ ...entity, state: { ...entity.state, sides: [...sides] } });
  return undefined;
}

/** Grows or shrinks slots to a size: what no longer fits goes to the slots kept, then `spill`. */
function resize(
  lookups: Lookups,
  slots: Slots,
  size: number,
): { slots: Slots; spill: { item: string; count: number }[] } {
  if (slots.length <= size)
    return { slots: [...slots, ...Array<null>(size - slots.length).fill(null)], spill: [] };
  const kept = slots.slice(0, size);
  const cut = slots.slice(size).filter((one): one is NonNullable<typeof one> => one !== null);
  const added = addStacks(kept, cut, lookups.item);
  return { slots: added.slots, spill: added.left };
}

/**
 * Moves a card between the bag and a machine's card slots (6.3): a card that
 * goes in a machine, up to the cards a machine holds in all. A capacity card
 * grows the input and output at once; taken out, what no longer fits goes to
 * the bag, and the move is refused if the bag cannot take it.
 */
export function cardMove(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  move: { from: { c: string; slot: number }; to: { c: string; slot: number }; count: number },
  setInventory: (inventory: Slots) => void,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  const slotsDef = componentOf(def, "cardSlots");
  const processor = entity?.state.processor;
  const cards = entity?.state.cards;
  const auto = componentOf(def, "processor")?.auto;
  if (!entity || !slotsDef || !cards || !processor || !auto) return "wrong_target";
  const { from, to, count } = move;
  const putting = from.c === "inv" && to.c === "cards";
  if (!putting && !(from.c === "cards" && to.c === "inv")) return "not_allowed";
  const fromSlots: Slots = putting ? player.inventory : cards;
  const source = fromSlots[from.slot];
  if (!source || source.count < count || !Number.isInteger(count) || count < 1) {
    return "missing_items";
  }

  let bag: Slots = player.inventory;
  let nextCards: Slots;
  if (putting) {
    const card = draft.lookups.item(source.item)?.card;
    if (!card?.fits.includes(slotsDef.fits)) return "wrong_card";
    const held = cards.reduce((sum, one) => sum + (one?.count ?? 0), 0);
    if (held + count > draft.balance.cards.perMachine) return "card_full";
    const added = addStack(cards, { ...source, count }, draft.lookups.item);
    if (added.left > 0) return "card_full";
    nextCards = added.slots;
    bag = takeFromSlot(bag, from.slot, count)?.slots ?? bag;
  } else {
    nextCards = takeFromSlot(cards, from.slot, count)?.slots ?? cards;
    const back = addStack(bag, { ...source, count }, draft.lookups.item);
    if (back.left > 0) return "inventory_full";
    bag = back.slots;
  }

  // Capacity cards size the input and output (call 20).
  const times = capacityOf(draft.lookups, { state: { cards: nextCards } });
  const inside = resize(draft.lookups, processor.in, auto.inSlots * times);
  const outside = resize(draft.lookups, processor.out, auto.outSlots * times);
  const spilled = [...inside.spill, ...outside.spill];
  if (spilled.length > 0) {
    const kept = addStacks(bag, spilled, draft.lookups.item);
    if (kept.left.length > 0) return "inventory_full";
    bag = kept.slots;
  }
  setInventory(bag);
  zone.putEntity({
    ...entity,
    state: {
      ...entity.state,
      cards: nextCards,
      processor: { ...processor, in: inside.slots, out: outside.slots },
    },
  });
  return undefined;
}

// Backpack and chest cards (call 45)

type ContainerCard = "magnet" | "restock" | "feeding" | "compacting" | "sorting" | "filter";

/** True when some slots hold a card of a kind. */
export function hasCard(
  lookups: Lookups,
  slots: readonly ({ readonly item: string } | null)[] | undefined,
  kind: ContainerCard,
): boolean {
  return (slots ?? []).some((stack) => stack && lookups.item(stack.item)?.card?.kind === kind);
}

/** True when a character's worn backpack holds a card of a kind. */
export const backpackHas = (draft: Draft, player: Player, kind: ContainerCard): boolean =>
  player.backpack && hasCard(draft.lookups, player.backpackCards, kind);

/** Where the backpack's own slots start in the bag. */
const backpackStart = (draft: Draft) =>
  draft.balance.inventory.hotbarSlots + draft.balance.inventory.bagSlots;

/** The 3x3 packing recipes a compacting card follows: nine of one thing into one. */
const packs = new WeakMap<Lookups, readonly { from: string; to: string; condition?: unknown }[]>();
function packingOf(draft: Draft) {
  let list = packs.get(draft.lookups);
  if (!list) {
    list = draft.lookups.recipesAt("station.workbench").flatMap((recipe) => {
      const [input, ...more] = recipe.inputs;
      const [output, ...others] = recipe.outputs;
      if (!input || more.length > 0 || !output || others.length > 0) return [];
      if (!("item" in input.ref) || input.count !== 9 || output.count !== 1) return [];
      return [{ from: input.ref.item, to: output.item, condition: recipe.requires }];
    });
    packs.set(draft.lookups, list);
  }
  return list.filter(
    (pack) =>
      pack.condition === undefined ||
      conditionHolds(draft, pack.condition as Parameters<typeof conditionHolds>[1]),
  );
}

/**
 * Packs nine of a thing into one wherever the slots hold nine, over and over
 * (nuggets to an ingot, then ingots to a block). Stacks with instance data
 * (stars, charges) are left alone.
 */
export function compact(draft: Draft, slots: Slots, from = 0): Slots {
  let next = slots;
  for (let round = 0; round < 4; round++) {
    let changed = false;
    for (const pack of packingOf(draft)) {
      const count = next
        .slice(from)
        .reduce(
          (sum, stack) => sum + (stack?.item === pack.from && !stack.inst ? stack.count : 0),
          0,
        );
      const times = Math.floor(count / 9);
      if (times < 1) continue;
      let taken = 9 * times;
      const without = next.map((stack, at) => {
        if (at < from || taken === 0 || stack?.item !== pack.from || stack.inst) return stack;
        const use = Math.min(taken, stack.count);
        taken -= use;
        return stack.count === use ? null : { ...stack, count: stack.count - use };
      });
      const added = addStack(
        without.slice(from),
        { item: pack.to, count: times },
        draft.lookups.item,
      );
      // With no room for what it makes, it waits as it is.
      if (added.left > 0) continue;
      next = [...without.slice(0, from), ...added.slots];
      changed = true;
    }
    if (!changed) break;
  }
  return next;
}

/** Tidies slots: like stacks merged, then in order of their item. */
export function sorted(draft: Draft, slots: Slots): Slots {
  const stacks = slots.filter((stack): stack is NonNullable<typeof stack> => stack !== null);
  const order = [...stacks].sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
  return addStacks(
    slots.map(() => null),
    order,
    draft.lookups.item,
  ).slots;
}

/** True when a chest's filter lets a funnel or duct bring an item. */
export function filterAllows(
  draft: Draft,
  entity: { readonly state: { readonly cards?: Slots; readonly filter?: Filter } },
  item: string,
): boolean {
  if (!hasCard(draft.lookups, entity.state.cards, "filter")) return true;
  const filter = entity.state.filter ?? { items: [], allow: true };
  return filter.items.includes(item) === filter.allow;
}

interface Filter {
  readonly items: readonly string[];
  readonly allow: boolean;
}

/** Sets a chest's filter list (call 45): what it allows, or what it refuses. */
export function setChestFilter(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  items: readonly string[],
  allow: boolean,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  // A chest with card slots, a filter duct or an extractor takes a list (call 45, 5.4).
  const takesList =
    componentOf(def, "cardSlots")?.fits === "chest" ||
    componentOf(def, "duct")?.filter === true ||
    componentOf(def, "extractor") !== undefined;
  if (!entity || !takesList) return "wrong_target";
  if (items.length > draft.balance.cards.filterItems) return "not_allowed";
  if (items.some((item) => !draft.lookups.item(item))) return "not_allowed";
  zone.putEntity({ ...entity, state: { ...entity.state, filter: { items: [...items], allow } } });
  return undefined;
}

/**
 * Puts a card from the bag into a chest in reach or the worn backpack, or
 * takes one out (call 45). `slot` is the bag slot going in, the card slot coming out.
 */
export function containerCard(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  put: boolean,
  slot: number,
  cell: Cell | undefined,
): Outcome {
  const entity = cell ? zone.entity(cell.x, cell.y, cell.z) : undefined;
  const chestDef = entity ? componentOf(zone.entityDef(entity), "cardSlots") : undefined;
  let cards: Slots;
  let fits: "chest" | "backpack";
  if (cell) {
    if (!entity?.state.cards || chestDef?.fits !== "chest") return "wrong_target";
    cards = entity.state.cards;
    fits = "chest";
  } else {
    if (!player.backpack) return "wrong_target";
    cards = player.backpackCards ?? Array<null>(draft.balance.cards.backpack).fill(null);
    fits = "backpack";
  }
  let bag: Slots = player.inventory;
  if (put) {
    const stack = bag[slot];
    if (!stack) return "missing_items";
    if (!draft.lookups.item(stack.item)?.card?.fits.includes(fits)) return "wrong_card";
    // One card a slot, so each slot is one card's worth.
    const free = cards.findIndex((one) => one === null);
    if (free < 0) return "card_full";
    cards = cards.map((one, at) => (at === free ? { item: stack.item, count: 1 } : one));
    bag = takeFromSlot(bag, slot, 1)?.slots ?? bag;
  } else {
    const stack = cards[slot];
    if (!stack) return "missing_items";
    const back = addStack(bag, stack, draft.lookups.item);
    if (back.left > 0) return "inventory_full";
    bag = back.slots;
    cards = cards.map((one, at) => (at === slot ? null : one));
  }
  draft.setPlayer({ ...player, inventory: bag, ...(cell ? {} : { backpackCards: cards }) });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  if (entity) zone.putEntity({ ...entity, state: { ...entity.state, cards } });
  return undefined;
}

/**
 * A restock card refills a hotbar slot that ran out during an action from
 * the same item in the backpack (call 45).
 */
export function restock(draft: Draft, before: Player | undefined, profileId: string): void {
  const player = draft.player(profileId);
  if (!before || !player || !backpackHas(draft, player, "restock")) return;
  const start = backpackStart(draft);
  let bag: Slots = player.inventory;
  for (let at = 0; at < draft.balance.inventory.hotbarSlots; at++) {
    const was = before.inventory[at];
    if (!was || bag[at]) continue;
    const from = bag.findIndex(
      (stack, index) => index >= start && stack?.item === was.item && !stack.inst,
    );
    const stack = bag[from];
    if (from < 0 || !stack) continue;
    bag = bag.map((one, index) => (index === at ? stack : index === from ? null : one));
  }
  if (bag === player.inventory) return;
  draft.setPlayer({ ...player, inventory: bag });
  draft.out.push({ type: "inventory", profileId });
}

/** What a stack heals when eaten, or 0 for something that is not food. */
function healOf(draft: Draft, stack: { item: string; inst?: unknown }): number {
  const inst = stack.inst as { dish?: { heal: number } } | undefined;
  if (inst?.dish) return inst.dish.heal;
  return draft.lookups.item(stack.item)?.food?.heal ?? 0;
}

/**
 * A feeding card eats the best food in the backpack while a character is
 * below half health (call 45), a bite every few seconds.
 */
export function feedFromBackpack(
  draft: Draft,
  eat: (player: Player, slot: number) => unknown,
): void {
  const every = Math.max(1, Math.round(draft.balance.cards.feedEverySec * 20));
  if (draft.tick % every !== 0) return;
  for (const player of draft.sortedPlayers()) {
    if (!backpackHas(draft, player, "feeding")) continue;
    const max = player.maxHearts * draft.balance.character.hpPerHeart;
    if (player.health >= max * draft.balance.cards.feedBelow || player.health <= 0) continue;
    const start = backpackStart(draft);
    let best = -1;
    let bestHeal = 0;
    player.inventory.forEach((stack, at) => {
      if (at < start || !stack) return;
      const heal = healOf(draft, stack);
      if (heal > bestHeal) {
        best = at;
        bestHeal = heal;
      }
    });
    if (best >= 0) eat(player, best);
  }
}
