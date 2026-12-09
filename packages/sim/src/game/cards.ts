import type { Facing } from "@azalea/content";
import type { TileEntityDef } from "@azalea/content";
import type { Cell, GameReject, Player, SideMode } from "./state";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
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
