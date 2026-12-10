import { districtLevelAt } from "./districts";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { addStack, canMerge, takeFromSlot, withSlot, type Slots } from "./inventory";
import { itemMatcher, reaches } from "./skills";
import type { Cell, GameReject, Payout, PayoutLine, Player, WalletReason } from "./state";
import { addMerit } from "./town";
import { buyKey, buysLeft, villagerCell } from "./villagers";

/**
 * Pels (docs/24-milestone-v0.3-spec.md, 6.9, D-080): the wallet, the
 * shipping crate's payout at 6:00 with the day's dip, and selling to a
 * villager. Pels are never an item: they live only in a character's wallet.
 */

type Outcome = GameReject | undefined;

type Economy = Draft["balance"]["economy"];
type PriceLookups = Pick<Draft["lookups"], "item" | "mutation">;

/** What one of a stack sells for before the dip: its price, its stars and its mutation. Pure, so the client shows the same number. */
export function stackUnitPrice(
  lookups: PriceLookups,
  economy: Economy,
  stack: { readonly item: string; readonly inst?: object | undefined },
): number | undefined {
  const price = lookups.item(stack.item)?.sellPrice;
  if (price === undefined) return undefined;
  const inst = stack.inst;
  const stars = inst && "stars" in inst && typeof inst.stars === "number" ? inst.stars : 0;
  const mutation =
    inst && "mutation" in inst && typeof inst.mutation === "string" ? inst.mutation : undefined;
  const starMul = economy.starPrice[stars] ?? 1;
  const mutationMul = mutation ? (lookups.mutation(mutation)?.priceMul ?? 1) : 1;
  return price * starMul * mutationMul;
}

/** The dip after some stacks of an item sold today: lower by `dipPerStack` each, to the floor. */
export function dipAfter(economy: Economy, stacksSold: number): number {
  return Math.max(economy.dipFloor, 1 - economy.dipPerStack * stacksSold);
}

/** What a whole stack pays: never less than one Pel. */
export function stackPels(unit: number, count: number, dip = 1): number {
  return Math.max(1, Math.round(unit * count * dip));
}

export function unitPrice(draft: Draft, stack: ItemStack): number | undefined {
  return stackUnitPrice(draft.lookups, draft.balance.economy, stack);
}

/** The day's dip for an item. */
export function dipOf(draft: Draft, item: string): number {
  return dipAfter(draft.balance.economy, draft.sold[item] ?? 0);
}

/** Adds to a character in the world's wallet and tells them. Counts what the world earned. */
export function credit(draft: Draft, player: Player, gained: number, reason: WalletReason) {
  const pels = player.pels + gained;
  draft.setPlayer({ ...player, pels });
  draft.out.push({ type: "wallet", profileId: player.profileId, pels, gained, reason });
}

/** True when a container is a shipping crate. */
export function sells(zone: ZoneDraft, entity: TileEntity | undefined): boolean {
  return componentOf(entity ? zone.entityDef(entity) : undefined, "container")?.sells === true;
}

/** Who put each stack of a crate in. Slots nobody filled are null. */
export function ownersOf(entity: TileEntity): (string | null)[] {
  const slots = entity.state.container?.slots ?? [];
  const owners = entity.state.container?.owners ?? [];
  return slots.map((stack, i) => (stack ? (owners[i] ?? null) : null));
}

function mergeLine(lines: PayoutLine[], line: PayoutLine): PayoutLine[] {
  const same = lines.find((one) => one.item === line.item);
  if (!same) return [...lines, line];
  return lines.map((one) =>
    one === same ? { ...one, count: one.count + line.count, pels: one.pels + line.pels } : one,
  );
}

/** Adds one payout to another, line by line. */
function addPayout(a: Payout | undefined, b: Payout): Payout {
  if (!a) return b;
  return { pels: a.pels + b.pels, lines: b.lines.reduce(mergeLine, [...a.lines]) };
}

/**
 * The 6:00 pass (6.9): the dip starts again, then every crate sells. Each
 * stack pays whoever put it in its price times its stars and mutation and
 * the dip as it stands, and then counts toward the dip. A character in the
 * world is paid at once. One who is away is paid when they next come in.
 */
export function payoutMorning(draft: Draft): void {
  draft.sold = {};
  const paid = new Map<string, Payout>();
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    const crates = [...zone.tileEntities.entries()]
      .filter(([, entity]) => sells(zone, entity))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, entity]) => entity);
    for (const crate of crates) {
      const slots = crate.state.container?.slots ?? [];
      const owners = ownersOf(crate);
      let left: Slots = slots;
      for (let i = 0; i < slots.length; i++) {
        const stack = slots[i];
        const owner = owners[i];
        const unit = stack ? unitPrice(draft, stack) : undefined;
        if (!stack || !owner || unit === undefined) continue;
        // A market district round the crate pays 2, 4 or 6 percent more (v0.8, 5.8).
        const market =
          draft.balance.districts.crate[districtLevelAt(draft, zone, "market", crate)] ?? 0;
        const pels = stackPels(unit * (1 + market), stack.count, dipOf(draft, stack.item));
        draft.sold = { ...draft.sold, [stack.item]: (draft.sold[stack.item] ?? 0) + 1 };
        draft.count("sold", stack.item, stack.count);
        left = withSlot(left, i, null);
        const line = { item: stack.item, count: stack.count, pels };
        paid.set(owner, addPayout(paid.get(owner), { pels, lines: [line] }));
      }
      if (left !== slots) {
        const nextOwners = left.map((stack, i) => (stack ? (owners[i] ?? null) : null));
        zone.putEntity(
          { ...crate, state: { ...crate.state, container: { slots: left, owners: nextOwners } } },
          "container",
        );
      }
    }
  }
  for (const [profileId, payout] of [...paid].sort(([a], [b]) => (a < b ? -1 : 1))) {
    draft.count("earned", "crate", payout.pels);
    const player = draft.player(profileId);
    if (player) {
      credit(draft, player, payout.pels, "crate");
      draft.out.push({ type: "payout", profileId, payout, away: false });
    } else {
      draft.unpaid = {
        ...draft.unpaid,
        [profileId]: addPayout(draft.unpaid[profileId], payout),
      };
    }
  }
}

/** A character coming in is given what the crates paid while they were away (6.9). */
export function payUnpaid(draft: Draft, profileId: string): void {
  const payout = draft.unpaid[profileId];
  const player = draft.player(profileId);
  if (!payout || !player) return;
  draft.unpaid = Object.fromEntries(
    Object.entries(draft.unpaid).filter(([owner]) => owner !== profileId),
  );
  credit(draft, player, payout.pels, "crate");
  draft.out.push({ type: "payout", profileId, payout, away: true });
  // An order closed while they were away also owes them its Merit (5.4).
  if (payout.merit) addMerit(draft, profileId, payout.merit);
}

/**
 * Puts a stack into a crate's slots, as `owner`'s. It only joins stacks of
 * the same owner, or an empty slot. Returns the new slots and owners and how
 * many went in.
 */
export function shipInto(
  draft: Draft,
  crate: TileEntity,
  stack: ItemStack,
  owner: string,
): { slots: Slots; owners: (string | null)[]; moved: number } {
  const slots = crate.state.container?.slots.slice() ?? [];
  const owners = ownersOf(crate);
  const maxStack = draft.lookups.item(stack.item)?.maxStack ?? 1;
  let left = stack.count;
  // First onto this owner's own stacks of the same thing, then into empty slots.
  for (const empty of [false, true]) {
    for (let i = 0; i < slots.length && left > 0; i++) {
      const here = slots[i];
      if (empty ? here !== null : !here || owners[i] !== owner || !canMerge(here, stack)) continue;
      const room = maxStack - (here?.count ?? 0);
      const put = Math.min(room, left);
      if (put < 1) continue;
      slots[i] = { ...stack, count: (here?.count ?? 0) + put };
      owners[i] = owner;
      left -= put;
    }
  }
  return { slots, owners, moved: stack.count - left };
}

/** `interact ship`: the stack in hand goes into the crate, as yours (6.9). */
export function ship(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const crate = zone.entity(cell.x, cell.y, cell.z);
  if (!crate || !sells(zone, crate)) return "wrong_target";
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  if (unitPrice(draft, held) === undefined) return "cannot_sell";
  const put = shipInto(draft, crate, held, player.profileId);
  if (put.moved < 1) return "inventory_full";
  const taken = takeFromSlot(player.inventory, player.selected, put.moved);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  zone.putEntity(
    { ...crate, state: { ...crate.state, container: { slots: put.slots, owners: put.owners } } },
    "container",
  );
  // What Merit's milestones count (5.5).
  draft.count("shipped", held.item);
  return undefined;
}

/** Takes a trade's price from the wallet, or says there is too little (6.9). */
export function payPels(draft: Draft, player: Player, pels: number): Outcome {
  if (pels <= 0) return undefined;
  if (player.pels < pels) return "no_pels";
  draft.setPlayer({ ...player, pels: player.pels - pels });
  draft.out.push({
    type: "wallet",
    profileId: player.profileId,
    pels: player.pels - pels,
    gained: -pels,
    reason: "trade",
  });
  return undefined;
}

/**
 * Sells from a slot to a villager who buys that kind of thing (5.10): at its
 * price with its stars and mutation, never the dip, up to what they still
 * buy today.
 */
export function sellTo(
  draft: Draft,
  player: Player,
  villagerId: string,
  slot: number,
  count: number,
): Outcome {
  const def = draft.lookups.villager(villagerId);
  const villager = def ? draft.villagers[def.id] : undefined;
  if (!def || !villager || !def.buys) return "wrong_target";
  if (!reaches(draft, player, villagerCell(villager))) return "too_far";
  if (!Number.isInteger(slot) || slot < 0 || slot >= player.inventory.length) return "not_allowed";
  if (!Number.isInteger(count) || count < 1) return "not_allowed";
  const stack = player.inventory[slot];
  if (!stack || stack.count < count) return "missing_items";
  const wanted = def.buys.refs.some((ref) => itemMatcher(draft, ref)(stack.item));
  const unit = unitPrice(draft, stack);
  if (!wanted || unit === undefined) return "cannot_sell";
  const sold = Math.min(count, buysLeft(draft, def.id));
  if (sold < 1) return "sold_out";
  const taken = takeFromSlot(player.inventory, slot, sold);
  if (!taken) return "missing_items";
  const pels = stackPels(unit, sold);
  draft.daily = { ...draft.daily, [buyKey(def.id)]: (draft.daily[buyKey(def.id)] ?? 0) + sold };
  draft.count("earned", "sale", pels);
  const after = { ...player, inventory: taken.slots };
  draft.out.push({ type: "inventory", profileId: player.profileId });
  credit(draft, after, pels, "sale");
  return undefined;
}

/**
 * A move between the bag and an open crate (6.9). Only things with a price
 * go in, each stack stays its owner's, and only its owner takes it out
 * again. Stacks are not shuffled inside a crate.
 */
export function crateMove(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  crate: TileEntity,
  from: { c: "inv" | "container"; slot: number },
  to: { c: "inv" | "container"; slot: number },
  count: number,
): Outcome {
  if (from.c === to.c) return from.c === "inv" ? undefined : "not_allowed";
  const slots = crate.state.container?.slots ?? [];
  const owners = ownersOf(crate);
  const inventory = player.inventory;
  const valid = (list: Slots, slot: number) =>
    Number.isInteger(slot) && slot >= 0 && slot < list.length;
  if (!Number.isInteger(count) || count < 1) return "not_allowed";
  const save = (nextSlots: Slots, nextOwners: (string | null)[], nextInventory: Slots) => {
    draft.setPlayer({ ...player, inventory: nextInventory });
    draft.out.push({ type: "inventory", profileId: player.profileId });
    zone.putEntity(
      { ...crate, state: { ...crate.state, container: { slots: nextSlots, owners: nextOwners } } },
      "container",
    );
  };

  if (from.c === "inv") {
    if (!valid(inventory, from.slot) || (to.slot !== -1 && !valid(slots, to.slot))) {
      return "not_allowed";
    }
    const source = inventory[from.slot];
    if (!source || source.count < count) return "missing_items";
    if (unitPrice(draft, source) === undefined) return "cannot_sell";
    const moving = { ...source, count };
    let put: { slots: Slots; owners: (string | null)[]; moved: number };
    if (to.slot === -1) {
      put = shipInto(draft, crate, moving, player.profileId);
    } else {
      const target = slots[to.slot] ?? null;
      if (target && owners[to.slot] !== player.profileId) return "not_yours";
      if (target && !canMerge(target, source)) return "not_allowed";
      const maxStack = draft.lookups.item(source.item)?.maxStack ?? 1;
      const moved = Math.min(count, maxStack - (target?.count ?? 0));
      const nextOwners = owners.slice();
      nextOwners[to.slot] = player.profileId;
      put = {
        slots: withSlot(slots, to.slot, { ...source, count: (target?.count ?? 0) + moved }),
        owners: nextOwners,
        moved,
      };
    }
    if (put.moved < 1) return "inventory_full";
    const taken = takeFromSlot(inventory, from.slot, put.moved);
    if (!taken) return "missing_items";
    save(put.slots, put.owners, taken.slots);
    draft.count("shipped", source.item);
    return undefined;
  }

  if (!valid(slots, from.slot) || (to.slot !== -1 && !valid(inventory, to.slot))) {
    return "not_allowed";
  }
  const source = slots[from.slot];
  if (!source || source.count < count) return "missing_items";
  if (owners[from.slot] !== player.profileId) return "not_yours";
  const moving = { ...source, count };
  let nextInventory: Slots;
  let moved: number;
  if (to.slot === -1) {
    const added = addStack(inventory, moving, draft.lookups.item);
    moved = count - added.left;
    nextInventory = added.slots;
  } else {
    const target = inventory[to.slot] ?? null;
    if (target && !canMerge(target, source)) return "not_allowed";
    const maxStack = draft.lookups.item(source.item)?.maxStack ?? 1;
    moved = Math.min(count, maxStack - (target?.count ?? 0));
    nextInventory = withSlot(inventory, to.slot, {
      ...source,
      count: (target?.count ?? 0) + moved,
    });
  }
  if (moved < 1) return "inventory_full";
  const taken = takeFromSlot(slots, from.slot, moved);
  if (!taken) return "missing_items";
  const nextOwners = taken.slots.map((stack, i) => (stack ? (owners[i] ?? null) : null));
  save(taken.slots, nextOwners, nextInventory);
  return undefined;
}
