import {
  HOME_ZONE,
  WORKSHOPS,
  WORKSHOP_KINDS,
  WORKSHOP_LINES,
  type WorkshopDef,
  type WorkshopKind,
  type WorkshopLine,
} from "@azalea/content";
import type { ItemStack, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { sells } from "./economy";
import { addStacks, type Slots } from "./inventory";
import { withStars } from "./machines";
import { fillRoom } from "./rooms";
import { itemMatcher, reaches } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Workshops (docs/29-milestone-v0.8-spec.md, 5.7, call 36, D-281). A closed
 * room with its stations and a workshop sign naming its kind. A villager whose
 * job's site is the sign, at job level 3 or more, works the first line they can
 * at each step: its inputs from the room's chests and every storehouse on home,
 * its output into the room's chests, keeping the stars of its first input.
 * What a day made and used is tallied on the sign, and at 6:00 the tally
 * becomes the sign's ledger.
 */

export const isWorkshopKind = (kind: unknown): kind is WorkshopKind =>
  typeof kind === "string" && (WORKSHOP_KINDS as readonly string[]).includes(kind);

const isSign = (zone: ZoneDraft, entity: TileEntity | undefined): entity is TileEntity =>
  entity !== undefined && zone.entityDef(entity)?.tags.includes("workshop_sign") === true;

/** What a workshop's room holds: whether it is closed, the stations it lacks and its chests. */
export interface WorkshopRoom {
  readonly def: WorkshopDef;
  readonly open: boolean;
  /** Each station group still short, by its first id. */
  readonly missing: readonly string[];
  readonly chests: readonly TileEntity[];
}

/** A chest a workshop may take from and give to: a container that is not a crate, the lost and found or a machine. */
function isChest(zone: ZoneDraft, entity: TileEntity): boolean {
  const def = zone.entityDef(entity);
  const container = componentOf(def, "container");
  if (!def || !container || container.lostAndFound || !entity.state.container) return false;
  if (sells(zone, entity)) return false;
  if (def.components.some((one) => one.kind === "processor")) return false;
  return !def.tags.includes("kitchen");
}

/** The room round a workshop sign, by its kind. */
/**
 * A sign's room fill, kept on the zone draft while no piece comes, goes or
 * changes kind and no block is written: a workshop steps often, and its walls
 * seldom move (v0.8, 14). Only cells are kept, so what pieces hold is read fresh.
 */
const fillsKept = new WeakMap<
  ZoneDraft,
  { shapes: number; grid: unknown; fills: Map<string, ReturnType<typeof fillRoom>> }
>();

function keptFill(draft: Draft, zone: ZoneDraft, sign: TileEntity): ReturnType<typeof fillRoom> {
  let kept = fillsKept.get(zone);
  if (!kept || kept.shapes !== zone.entityShapes || kept.grid !== zone.grid) {
    kept = { shapes: zone.entityShapes, grid: zone.grid, fills: new Map() };
    fillsKept.set(zone, kept);
  }
  const key = `${sign.x},${sign.y},${sign.z}`;
  let fill = kept.fills.get(key);
  if (!fill) {
    fill = fillRoom(draft, zone, sign);
    kept.fills.set(key, fill);
  }
  return fill;
}

export function workshopRoom(
  draft: Draft,
  zone: ZoneDraft,
  sign: TileEntity,
): WorkshopRoom | undefined {
  const kind = sign.state.workshop?.kind;
  if (!isWorkshopKind(kind)) return undefined;
  const def = WORKSHOPS[kind];
  const fill = keptFill(draft, zone, sign);
  const pieces: TileEntity[] = [];
  const seen = new Set<string>();
  for (const tile of fill.tiles) {
    const entity = zone.entity(tile.x, tile.y, tile.z);
    if (!entity) continue;
    const key = `${entity.x},${entity.y},${entity.z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pieces.push(entity);
  }
  const missing = def.stations
    .filter((need) => pieces.filter((one) => need.ids.includes(one.def)).length < need.count)
    .map((need) => need.ids[0] ?? "");
  const chests = pieces.filter((one) => isChest(zone, one));
  return { def, open: fill.open, missing, chests };
}

/** `workshopSign` (6.6): names the kind of workshop a sign stands for, or none. */
export function setWorkshopSign(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  kind: string | null,
): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!isSign(zone, entity)) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (kind !== null && !isWorkshopKind(kind)) return "wrong_target";
  const state = { ...entity.state };
  if (kind === null) delete state.workshop;
  else
    state.workshop = {
      ...(entity.state.workshop?.kind === kind ? entity.state.workshop : {}),
      kind,
    };
  zone.putEntity({ ...entity, state });
  return undefined;
}

/** Brie's set a ledger (5.1): the line a workshop tries first. */
export function setFirstLine(zone: ZoneDraft, cell: Cell, line: string): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const shop = entity?.state.workshop;
  if (!isSign(zone, entity) || !shop || !isWorkshopKind(shop.kind)) return "wrong_target";
  if (!WORKSHOPS[shop.kind].lines.some((one) => one.id === line)) return "wrong_target";
  zone.putEntity({ ...entity, state: { ...entity.state, workshop: { ...shop, first: line } } });
  return undefined;
}

/** Whether a sign's cell may be a workshop job's site. */
export function workshopSiteFits(draft: Draft, zone: ZoneDraft, site: Cell): boolean {
  const entity = zone.entity(site.x, site.y, site.z);
  return isSign(zone, entity) && isWorkshopKind(entity.state.workshop?.kind);
}

/** Every storehouse on home. */
function storehouses(draft: Draft): { zone: ZoneDraft; entity: TileEntity }[] {
  const home = draft.zone(HOME_ZONE);
  if (!home) return [];
  const out: { zone: ZoneDraft; entity: TileEntity }[] = [];
  for (const entity of home.tileEntities.values()) {
    if (home.entityDef(entity)?.tags.includes("storehouse")) out.push({ zone: home, entity });
  }
  return out;
}

type Take = { entity: TileEntity; zone: ZoneDraft; slot: number; count: number };

/** The takes that make up a line's inputs, or null when something is short. */
function plan(
  draft: Draft,
  sources: readonly { zone: ZoneDraft; entity: TileEntity }[],
  line: WorkshopLine,
): { takes: Take[]; first: ItemStack | undefined } | null {
  const left = new Map<string, number>();
  const keyOf = (entity: TileEntity, slot: number) => `${entity.x},${entity.y},${entity.z}:${slot}`;
  const takes: Take[] = [];
  let first: ItemStack | undefined;
  for (const input of line.inputs) {
    const matches = itemMatcher(draft, input.ref);
    let need = input.count;
    for (const { zone, entity } of sources) {
      const slots = entity.state.container?.slots ?? [];
      for (let slot = 0; slot < slots.length && need > 0; slot++) {
        const stack = slots[slot];
        if (!stack || !matches(stack.item)) continue;
        const key = keyOf(entity, slot);
        const have = left.get(key) ?? stack.count;
        if (have <= 0) continue;
        const count = Math.min(have, need);
        left.set(key, have - count);
        need -= count;
        takes.push({ entity, zone, slot, count });
        if (!first) first = stack;
      }
      if (need === 0) break;
    }
    if (need > 0) return null;
  }
  return { takes, first };
}

/** Adds counts into a record. */
const added = (into: Readonly<Record<string, number>>, item: string, count: number) => ({
  ...into,
  [item]: (into[item] ?? 0) + count,
});

/**
 * One step of a workshop job (5.7): the first line the villager's level allows
 * and the stocks hold, its inputs taken and its output put into the room's
 * chests. Returns what it waits on, or null when it worked.
 */
export function workshopStep(
  draft: Draft,
  zone: ZoneDraft,
  site: Cell,
  level: number,
): "full" | "empty" | null {
  const sign = zone.entity(site.x, site.y, site.z);
  if (!isSign(zone, sign) || !sign.state.workshop) return "empty";
  const room = workshopRoom(draft, zone, sign);
  if (!room || room.open || room.missing.length > 0) return "empty";
  const shop = sign.state.workshop;
  const lines = [...room.def.lines]
    .filter((one) => one.level <= level)
    .sort((a, b) => (a.id === shop.first ? -1 : b.id === shop.first ? 1 : 0));
  const local = room.chests.map((entity) => ({ zone, entity }));
  const keys = new Set(room.chests.map((one) => `${one.x},${one.y},${one.z}`));
  const sources = [
    ...local,
    ...storehouses(draft).filter(
      (one) => !keys.has(`${one.entity.x},${one.entity.y},${one.entity.z}`),
    ),
  ];
  let full = false;
  for (const line of lines) {
    const taken = plan(draft, sources, line);
    if (!taken) continue;
    const stars = taken.first?.inst && "stars" in taken.first.inst ? taken.first.inst.stars : 0;
    const made = withStars(
      draft,
      [{ item: line.output.item, count: line.output.count }],
      stars > 0 ? stars : undefined,
    );
    // Where it goes: the room's chests, all or nothing, after the inputs leave.
    const after = new Map<string, Slots>();
    const slotsOf = (entity: TileEntity) =>
      after.get(`${entity.x},${entity.y},${entity.z}`) ?? entity.state.container?.slots ?? [];
    for (const take of taken.takes) {
      const slots = [...slotsOf(take.entity)];
      const stack = slots[take.slot];
      if (!stack) continue;
      slots[take.slot] =
        stack.count === take.count ? null : { ...stack, count: stack.count - take.count };
      after.set(`${take.entity.x},${take.entity.y},${take.entity.z}`, slots);
    }
    let left: ItemStack[] = made;
    for (const chest of room.chests) {
      if (left.length === 0) break;
      const result = addStacks(slotsOf(chest), left, draft.lookups.item);
      after.set(`${chest.x},${chest.y},${chest.z}`, result.slots);
      left = result.left;
    }
    if (left.length > 0) {
      full = true;
      continue;
    }
    const all = [...room.chests, ...sources.map((one) => one.entity)];
    for (const [key, slots] of after) {
      const entity = all.find((one) => `${one.x},${one.y},${one.z}` === key);
      const where = sources.find((one) => one.entity === entity)?.zone ?? zone;
      if (!entity?.state.container) continue;
      where.putEntity({
        ...entity,
        state: { ...entity.state, container: { ...entity.state.container, slots } },
      });
    }
    // The tally on the sign, for tomorrow's ledger.
    const now = zone.entity(site.x, site.y, site.z);
    const current = now?.state.workshop;
    if (now && current) {
      let used = current.tally?.used ?? {};
      for (const take of taken.takes) {
        const item = take.entity.state.container?.slots[take.slot]?.item;
        if (item) used = added(used, item, take.count);
      }
      const tally = {
        made: added(current.tally?.made ?? {}, line.output.item, line.output.count),
        used,
      };
      zone.putEntity({ ...now, state: { ...now.state, workshop: { ...current, tally } } });
    }
    draft.count("workshop_made", line.output.item, line.output.count);
    return null;
  }
  return full ? "full" : "empty";
}

/** At 6:00 (5.7): every workshop sign's tally becomes its ledger. */
export function workshopsMorning(draft: Draft): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  for (const entity of [...home.tileEntities.values()]) {
    const shop = entity.state.workshop;
    if (!shop?.tally) continue;
    const { tally, ...rest } = shop;
    const ledger = { day: draft.clock.day - 1, made: tally.made, used: tally.used };
    home.putEntity({ ...entity, state: { ...entity.state, workshop: { ...rest, ledger } } });
    draft.count("ledgers", shop.kind);
  }
}

/** A line by id, for the client and Brie's service. */
export const workshopLine = (id: string): WorkshopLine | undefined => WORKSHOP_LINES.get(id);
