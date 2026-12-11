import {
  DISTRICTS,
  DISTRICT_KINDS,
  HOME_ZONE,
  districtLevel,
  type DistrictKind,
} from "@azalea/content";
import { ZONE_LAYERS, blockAt } from "../world/grid";
import type { TileEntity } from "../world/tileEntities";
import { Draft, type GameContext, type ZoneDraft } from "./draft";

import type { GameState } from "./state";
import { reaches } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Districts (docs/29-milestone-v0.8-spec.md, 5.8, call 37, D-278). A banner
 * of a kind counts the pieces of that kind within its radius; at 10, 25 and
 * 50 points the district forms and levels, and its bonus applies to what
 * lies inside the radius. Worked out from the banners, kept on the zone draft
 * until a piece, a block or a home changes (6.5).
 */

export interface District {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly kind: DistrictKind;
  readonly points: number;
  /** 0 while it has not formed, then 1 to 3. */
  readonly level: number;
}

const isKind = (kind: unknown): kind is DistrictKind =>
  typeof kind === "string" && (DISTRICT_KINDS as readonly string[]).includes(kind);

/** The banners of a zone that have a kind set. */
function banners(zone: ZoneDraft): (TileEntity & { kind: DistrictKind })[] {
  const out: (TileEntity & { kind: DistrictKind })[] = [];
  for (const entity of zone.tileEntities.values()) {
    const kind = entity.state.banner;
    if (isKind(kind)) out.push({ ...entity, kind });
  }
  return out;
}

const inside = (radius: number, from: Cell, x: number, y: number) =>
  Math.hypot(x + 0.5 - (from.x + 0.5), y + 0.5 - (from.y + 0.5)) <= radius;

/** The points a banner of a kind counts around its cell. */
function pointsAround(draft: Draft, zone: ZoneDraft, banner: Cell, kind: DistrictKind): number {
  const radius = draft.balance.districts.radius;
  const counts = DISTRICTS[kind].counts;
  let points = 0;
  for (const entity of zone.tileEntities.values()) {
    if (!inside(radius, banner, entity.x, entity.y)) continue;
    if (entity.x === banner.x && entity.y === banner.y && entity.z === banner.z) continue;
    const def = zone.entityDef(entity);
    if (!def) continue;
    for (const count of counts) {
      if ("id" in count && def.id === count.id) points += count.points;
      else if ("tag" in count && def.tags.includes(count.tag)) points += count.points;
      else if ("component" in count && def.components.some((one) => one.kind === count.component)) {
        points += count.points;
      }
    }
  }
  const blocks = counts.filter((count) => "block" in count);
  if (blocks.length > 0) {
    for (let y = banner.y - radius; y <= banner.y + radius; y++) {
      for (let x = banner.x - radius; x <= banner.x + radius; x++) {
        if (!inside(radius, banner, x, y)) continue;
        for (let z = 0; z < ZONE_LAYERS; z++) {
          const id = blockAt(zone.grid, x, y, z);
          if (id === 0) continue;
          const block = zone.blockDef(x, y, z);
          for (const count of blocks) {
            if ("block" in count && block?.tags.includes(count.block)) points += count.points;
          }
        }
      }
    }
  }
  const homes = counts.find((count) => "homes" in count);
  if (homes && zone.id === HOME_ZONE) {
    for (const villager of Object.values(draft.villagers)) {
      const home = villager.home;
      if (home && inside(radius, banner, home.x, home.y)) points += homes.points;
    }
  }
  return points;
}

/** Where every villager lives, as one string, kept per villagers record. */
const homesKept = new WeakMap<Draft["villagers"], string>();

/** Homes, not the villagers: a villager's steps at work must not cost a recount either. */
function homesOf(villagers: Draft["villagers"]): string {
  let homes = homesKept.get(villagers);
  if (homes === undefined) {
    homes = Object.values(villagers)
      .map((one) => (one.home ? `${one.home.x},${one.home.y}` : ""))
      .join(";");
    homesKept.set(villagers, homes);
  }
  return homes;
}

/** Every district of a zone, formed or not. */
export function districtsOf(draft: Draft, zone: ZoneDraft): readonly District[] {
  // What stands, never what a piece holds: a machine's work must not cost a recount (14).
  const homes = homesOf(draft.villagers);
  const key = [zone.districtPieces, zone.districtBlocks, homes];
  const kept = zone.districtsKept;
  if (kept && kept.key.every((one, i) => one === key[i])) return kept.list as District[];
  // A step that changed nothing a district counts reads the districts of the zone it began
  // from, so a banked hour of machines never recounts them (14).
  const unchanged = zone.districtPieces === 0 && zone.districtBlocks === 0;
  const across = unchanged ? acrossSteps.get(zone.source) : undefined;
  if (across && across.homes === homes) {
    zone.districtsKept = { key, list: across.list };
    return across.list;
  }
  const list = banners(zone).map((banner) => {
    const points = pointsAround(draft, zone, banner, banner.kind);
    return {
      x: banner.x,
      y: banner.y,
      z: banner.z,
      kind: banner.kind,
      points,
      level: districtLevel(points),
    };
  });
  zone.districtsKept = { key, list };
  if (unchanged) acrossSteps.set(zone.source, { homes, list });
  return list;
}

/** The districts of a zone as a step began, kept for the steps after it (14). */
const acrossSteps = new WeakMap<object, { homes: string; list: readonly District[] }>();

/** The highest level of a formed district of a kind whose radius takes in a cell. */
export function districtLevelAt(
  draft: Draft,
  zone: ZoneDraft,
  kind: DistrictKind,
  cell: { readonly x: number; readonly y: number },
): number {
  const radius = draft.balance.districts.radius;
  let best = 0;
  for (const one of districtsOf(draft, zone)) {
    if (one.kind === kind && one.level > best && inside(radius, one, cell.x, cell.y)) {
      best = one.level;
    }
  }
  return best;
}

/** A district's bonus at a cell, as a fraction: 0, 0.05, 0.1 or 0.15 (5.8). */
export function districtBonus(
  draft: Draft,
  zone: ZoneDraft,
  kind: DistrictKind,
  cell: { readonly x: number; readonly y: number },
): number {
  return draft.balance.districts.bonus[districtLevelAt(draft, zone, kind, cell)] ?? 0;
}

/**
 * `banner` (6.6): sets the kind a banner plants, or none with `kind` null.
 * Two banners of a kind stand at least `apart` tiles from each other.
 */
export function setBanner(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  kind: string | null,
): GameReject | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes("district_banner")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (kind !== null && !isKind(kind)) return "wrong_target";
  if (kind !== null) {
    const apart = draft.balance.districts.apart;
    for (const other of banners(zone)) {
      if (other.x === entity.x && other.y === entity.y && other.z === entity.z) continue;
      if (other.kind === kind && Math.hypot(other.x - entity.x, other.y - entity.y) < apart) {
        return "blocked";
      }
    }
  }
  const state = { ...entity.state };
  if (kind === null) delete state.banner;
  else state.banner = kind;
  zone.putEntity({ ...entity, state });
  if (kind !== null) draft.count("banners", kind);
  return undefined;
}

/**
 * After a step (6.5): a home zone where a piece, a block or a home changed
 * says so, and the host sends the districts again when they differ.
 */
export function settleDistricts(draft: Draft): void {
  for (const zone of draft.touchedZones()) {
    // Only what a district counts can change one: a piece, a block or a home (6.5).
    const changed =
      zone.districtPieces > 0 ||
      zone.districtBlocks > 0 ||
      homesOf(draft.villagers) !== homesOf(draft.villagersBefore);
    if (zone.id === HOME_ZONE && changed) {
      draft.out.push({ type: "districts" });
      // The highest level each kind of district has reached, for the Almanac (v0.8, 5.17).
      for (const district of districtsOf(draft, zone)) {
        const key = `district:${district.kind}`;
        const best = draft.counters[key] ?? 0;
        if (district.level > best) draft.tally(key, district.level - best);
      }
      return;
    }
  }
}

/** Home's districts as they stand, for the host to send. */
export function districtsView(state: GameState, ctx: GameContext): readonly District[] {
  const draft = new Draft(state, ctx, state.tick);
  const home = draft.zone(HOME_ZONE);
  return home ? districtsOf(draft, home) : [];
}
