import { HOME_ZONE, type ProjectDef } from "@azalea/content";
import { inBounds } from "../world/zone";
import { createTileEntity } from "../world/tileEntities";
import { objectivesHold } from "./almanac";
import type { Draft, ZoneDraft } from "./draft";
import { credit, unitPrice } from "./economy";
import { chargesOf, takeFromSlot, withSlot } from "./inventory";
import { reaches } from "./skills";
import type { Cell, GameReject, Order, Payout, Player, ProjectState } from "./state";
import { addMerit, raiseStructure, turned } from "./town";

/**
 * Community projects and orders (docs/25-milestone-v0.4-spec.md, 5.4, 5.6,
 * 6.4 and 6.6): a project's site is placed, given to by anyone and opened at
 * the next 6:00; orders on the notice board take things in parts and pay for
 * them when they close.
 */

type Outcome = GameReject | undefined;

/** The scaffolding a project's site stands as until it opens. */
export const PROJECT_SITE = "te.project_site";
/** The tile entity that holds orders and where projects are proposed. */
export const NOTICE_BOARD = "te.notice_board";

/** True when a notice board stands on the home island (5.4, 5.6). */
function hasNoticeBoard(draft: Draft): boolean {
  const home = draft.zone(HOME_ZONE);
  if (!home) return false;
  for (const entity of home.tileEntities.values()) if (entity.def === NOTICE_BOARD) return true;
  return false;
}

/** How many of something a project needs, times its multiplier (6.6). */
export function projectNeed(state: Pick<ProjectState, "mul">, count: number): number {
  return Math.ceil(count * state.mul);
}

/** The cell a project's site stands on: where its function piece will be. */
export function siteCell(def: ProjectDef, draft: Draft, state: ProjectState): Cell | undefined {
  const structure = draft.lookups.structure(def.structure);
  const piece = structure?.pieces?.find((one) => one.te === def.piece);
  if (!piece) return undefined;
  const [dx, dy] = turned(piece.dx, piece.dy, state.rotation);
  return { x: state.at.x + dx, y: state.at.y + dy, z: state.at.z + piece.dz };
}

/** The project whose site stands on a cell, if any. */
function projectAt(draft: Draft, cell: Cell): [ProjectDef, ProjectState] | undefined {
  for (const def of draft.lookups.projects) {
    const state = draft.projects[def.id];
    if (!state || state.done) continue;
    const site = siteCell(def, draft, state);
    if (site && site.x === cell.x && site.y === cell.y && site.z === cell.z) return [def, state];
  }
  return undefined;
}

/** True when everything a project needs has been given. */
function isFull(def: ProjectDef, state: ProjectState): boolean {
  const items = def.needs.every(
    (need) => (state.given[need.item] ?? 0) >= projectNeed(state, need.count),
  );
  const fluids = (def.fluids ?? []).every(
    (need) => (state.given[need.fluid] ?? 0) >= projectNeed(state, need.mb),
  );
  return items && fluids;
}

/**
 * `projectPlace` (6.6): with a notice board on the island and the project's
 * needs met, its site goes on the home island where its function piece will
 * stand. Amounts are fixed now: times 1, and `perMember` more for each
 * member here past the first, at most `maxMul` (acceptance 169).
 */
export function placeProject(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  a: Cell & { readonly project: string; readonly rotation: number },
): Outcome {
  const def = draft.lookups.project(a.project);
  if (!def) return "not_allowed";
  if (zone.id !== HOME_ZONE) return "not_allowed";
  if (draft.projects[def.id]) return "already_claimed";
  if (!Number.isInteger(a.rotation) || a.rotation < 0 || a.rotation > 3) return "not_allowed";
  if (!inBounds(zone.bounds, a.x, a.y, a.z)) return "out_of_bounds";
  if (!reaches(draft, player, a)) return "too_far";
  if (!hasNoticeBoard(draft) || !objectivesHold(draft, def.requires)) return "locked";
  const rules = draft.balance.projects;
  const mul = Math.min(rules.maxMul, 1 + rules.perMember * Math.max(0, draft.players.size - 1));
  const state: ProjectState = {
    at: { x: a.x, y: a.y, z: a.z },
    rotation: a.rotation,
    mul,
    given: {},
    full: false,
    done: false,
  };
  const site = siteCell(def, draft, state);
  const scaffold = draft.lookups.tileEntityDef(PROJECT_SITE);
  if (!site || !scaffold) return "not_allowed";
  if (!inBounds(zone.bounds, site.x, site.y, site.z) || !zone.isEmpty(site.x, site.y, site.z)) {
    return "project_blocked";
  }
  zone.putEntity(createTileEntity(scaffold, site.x, site.y, site.z));
  draft.projects = { ...draft.projects, [def.id]: state };
  draft.out.push({ type: "projects" });
  return undefined;
}

/**
 * Linden moves a project's site that has not opened yet (5.17): to a new
 * origin and turn, with all it was given. Nothing is lost, and the old site
 * stays when the new one cannot go up.
 */
export function moveProject(
  draft: Draft,
  _player: Player,
  zone: ZoneDraft,
  project: string,
  origin: Cell,
  rotation: number,
): Outcome {
  const def = draft.lookups.project(project);
  const state = def ? draft.projects[def.id] : undefined;
  if (!def || !state || state.done) return "wrong_target";
  if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3) return "not_allowed";
  if (!inBounds(zone.bounds, origin.x, origin.y, origin.z)) return "out_of_bounds";
  const moved: ProjectState = { ...state, at: { ...origin }, rotation };
  const from = siteCell(def, draft, state);
  const to = siteCell(def, draft, moved);
  const scaffold = draft.lookups.tileEntityDef(PROJECT_SITE);
  if (!from || !to || !scaffold) return "not_allowed";
  const same = from.x === to.x && from.y === to.y && from.z === to.z;
  if (!same && (!inBounds(zone.bounds, to.x, to.y, to.z) || !zone.isEmpty(to.x, to.y, to.z))) {
    return "project_blocked";
  }
  zone.removeEntity(from.x, from.y, from.z);
  zone.putEntity(createTileEntity(scaffold, to.x, to.y, to.z));
  draft.projects = { ...draft.projects, [def.id]: moved };
  draft.out.push({ type: "projects" });
  return undefined;
}

/**
 * `interact donate` (6.6): the stack in hand goes to the site, as much of it
 * as the project still needs. A bucket gives its fluid, a charge at a time,
 * and comes back empty when it has none left.
 */
export function donate(draft: Draft, player: Player, cell: Cell): Outcome {
  const found = projectAt(draft, cell);
  if (!found) return "wrong_target";
  const [def, state] = found;
  if (state.full) return "not_allowed";
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  const item = draft.lookups.item(held.item);
  const need = def.needs.find((one) => one.item === held.item);
  const fluid = item?.holds ? def.fluids?.find((one) => one.fluid === item.holds) : undefined;
  let given: Record<string, number> = { ...state.given };
  let inventory = player.inventory;
  let counted: number;
  if (need) {
    const left = projectNeed(state, need.count) - (given[need.item] ?? 0);
    const put = Math.min(left, held.count);
    if (put < 1) return "not_allowed";
    const taken = takeFromSlot(inventory, player.selected, put);
    if (!taken) return "missing_items";
    inventory = taken.slots;
    given = { ...given, [need.item]: (given[need.item] ?? 0) + put };
    counted = put;
  } else if (fluid && item?.charges) {
    const each = draft.balance.fluids.chargeMb;
    const left = projectNeed(state, fluid.mb) - (given[fluid.fluid] ?? 0);
    const charges = chargesOf(held);
    const poured = Math.min(charges, Math.ceil(left / each));
    if (poured < 1) return "not_allowed";
    const rest =
      charges > poured
        ? { ...held, inst: { charges: charges - poured } }
        : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
    inventory = withSlot(inventory, player.selected, rest);
    given = { ...given, [fluid.fluid]: (given[fluid.fluid] ?? 0) + poured * each };
    counted = 1;
  } else {
    return "wrong_target";
  }
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const next: ProjectState = { ...state, given };
  draft.projects = {
    ...draft.projects,
    [def.id]: { ...next, full: isFull(def, next) },
  };
  // What Merit's milestones count (5.5).
  draft.count("donated", def.id, counted);
  draft.out.push({ type: "projects" });
  return undefined;
}

/**
 * At 6:00 (6.6): every full project opens. Its scaffolding makes way, the
 * structure fills the cells that are still empty (nothing built is ever
 * replaced), and its perk becomes the world's.
 */
export function openProjects(draft: Draft): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  for (const def of draft.lookups.projects) {
    const state = draft.projects[def.id];
    if (!state?.full || state.done) continue;
    const site = siteCell(def, draft, state);
    const structure = draft.lookups.structure(def.structure);
    if (!site || !structure) continue;
    if (home.entity(site.x, site.y, site.z)?.def === PROJECT_SITE) {
      home.removeEntity(site.x, site.y, site.z);
    }
    raiseStructure(draft, home, structure, state.at, state.rotation);
    draft.projects = { ...draft.projects, [def.id]: { ...state, done: true } };
    if (!draft.flags[def.perk]) {
      draft.flags = { ...draft.flags, [def.perk]: true };
      draft.out.push({ type: "flags", set: [def.perk] });
    }
    draft.out.push({ type: "projectOpened", project: def.id });
    draft.out.push({ type: "projects" });
    draft.almanacDirty = true;
  }
}

// Orders (5.4, 6.4)

/** A number from a text, the same each time: an order's item, size and days. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A whole number from `low` to `high`, picked by a hash. */
function between(hash: number, low: number, high: number): number {
  return low + (hash % (high - low + 1));
}

/**
 * What an order may ask for: the things the villagers here ask for by name
 * in their requests, which are within reach of the island (5.4), and that
 * sell.
 */
function orderPool(draft: Draft): string[] {
  const pool = new Set<string>();
  for (const def of draft.lookups.villagers) {
    if (!draft.villagers[def.id]) continue;
    for (const kind of def.requests) {
      if (kind.kind !== "bring") continue;
      for (const ref of kind.refs) {
        if (!("item" in ref)) continue;
        if (unitPrice(draft, { item: ref.item, count: 1 }) !== undefined) pool.add(ref.item);
      }
    }
  }
  return [...pool].sort();
}

/**
 * Pays the givers of an order for what each gave, at `priceMul` its price,
 * and Merit to each (5.4). A character who is away gets it when they come in.
 */
function closeOrder(draft: Draft, order: Order): void {
  const rules = draft.balance.orders;
  const unit = unitPrice(draft, { item: order.item, count: 1 }) ?? 0;
  for (const [profileId, count] of Object.entries(order.given).sort()) {
    if (count < 1) continue;
    const pels = Math.round(unit * count * rules.priceMul);
    const player = draft.player(profileId);
    if (player) {
      if (pels > 0) credit(draft, player, pels, "order");
      addMerit(draft, profileId, rules.merit);
      continue;
    }
    const owed: Payout = draft.unpaid[profileId] ?? { pels: 0, lines: [] };
    draft.unpaid = {
      ...draft.unpaid,
      [profileId]: {
        pels: owed.pels + pels,
        lines: [...owed.lines, { item: order.item, count, pels }],
        merit: (owed.merit ?? 0) + rules.merit,
      },
    };
  }
}

/**
 * At 6:00 (5.4): orders past their last day close and pay for what was
 * given, and with a notice board standing a new one is posted while there
 * are fewer than `max`.
 */
export function ordersMorning(draft: Draft): void {
  const day = draft.clock.day;
  const open: Order[] = [];
  let changed = false;
  for (const order of draft.orders) {
    if (order.lastDay >= day) {
      open.push(order);
      continue;
    }
    closeOrder(draft, order);
    changed = true;
  }
  const rules = draft.balance.orders;
  if (open.length < rules.max && hasNoticeBoard(draft)) {
    const pool = orderPool(draft);
    if (pool.length > 0) {
      const id = draft.nextOrder;
      const seed = hashOf(`order:${id}:${day}`);
      const item = pool[seed % pool.length];
      if (item) {
        const count = between(hashOf(`${seed}:count`), rules.count[0], rules.count[1]);
        const days = between(hashOf(`${seed}:days`), rules.days[0], rules.days[1]);
        open.push({ id, item, count, lastDay: day + days - 1, given: {} });
        draft.nextOrder = id + 1;
        changed = true;
      }
    }
  }
  if (changed) {
    draft.orders = open;
    draft.out.push({ type: "orders" });
  }
}

/**
 * `interact fill_order` (5.4): at the notice board, the stack in hand goes to
 * the first open order for it, as much as it still needs. A full order
 * closes and pays at once.
 */
export function fillOrder(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (zone.entity(cell.x, cell.y, cell.z)?.def !== NOTICE_BOARD) return "wrong_target";
  const held = player.inventory[player.selected];
  if (!held) return "wrong_target";
  const given = (order: Order) => Object.values(order.given).reduce((sum, n) => sum + n, 0);
  const order = draft.orders.find((one) => one.item === held.item && given(one) < one.count);
  if (!order) return "wrong_target";
  const put = Math.min(order.count - given(order), held.count);
  const taken = takeFromSlot(player.inventory, player.selected, put);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const next: Order = {
    ...order,
    given: { ...order.given, [player.profileId]: (order.given[player.profileId] ?? 0) + put },
  };
  // What Merit's milestones count (5.5).
  draft.count("orders", order.item, put);
  if (given(next) >= next.count) {
    draft.orders = draft.orders.filter((one) => one.id !== order.id);
    closeOrder(draft, next);
  } else {
    draft.orders = draft.orders.map((one) => (one.id === order.id ? next : one));
  }
  draft.out.push({ type: "orders" });
  return undefined;
}
