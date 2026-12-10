import { frostHardyNow } from "./genetics";
import type { MutationDef, SpeciesDef } from "@azalea/content";
import type { Grid } from "../world/grid";
import type { ItemStack, Stars, TileEntities, TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { flowerOf, flowerRadius, lotusWaters, working } from "./flowers";
import { fillRoom } from "./rooms";
import { seasonOf, skillOf, statOf } from "./skills";
import type { Cell, Player } from "./state";

/**
 * Fields (docs/24-milestone-v0.3-spec.md, 3.2, 6.4 and 6.5): seasons per
 * crop, greenhouses, sprinklers, and the stars and mutation a harvest rolls.
 * The rules that move crops along are in `growing.ts`; this is what they ask.
 */

/** A block with this tag roofs a greenhouse. */
export const GLASS_TAG = "glass";
const FARMING = "skill.farming";

// Seasons and greenhouses (3.2, 6.4)

/** True when a species grows in the season the world is in (anything with no seasons always does). */
export function inSeason(draft: Draft, species: SpeciesDef): boolean {
  if (species.kind !== "crop") return true;
  const season = seasonOf(draft);
  return !season || species.seasons.includes(season.id);
}

/**
 * Greenhouses found, per grid and tile entities: a change to either makes a
 * new map, so the cache drops itself whenever a block or a door comes or goes.
 */
const greenhouses = new WeakMap<Grid, WeakMap<TileEntities, Map<string, boolean>>>();

const tileKey = ({ x, y, z }: Cell) => `${x},${y},${z}`;

/**
 * True when a cell stands in a greenhouse: a closed room (the v0.2 fill)
 * whose every tile has a ceiling within `roofWithin` layers, and that
 * ceiling is glass. A whole room is worked out at once and kept.
 */
export function inGreenhouse(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  let byEntities = greenhouses.get(zone.grid);
  if (!byEntities) {
    byEntities = new WeakMap();
    greenhouses.set(zone.grid, byEntities);
  }
  let found = byEntities.get(zone.tileEntities);
  if (!found) {
    found = new Map();
    byEntities.set(zone.tileEntities, found);
  }
  const known = found.get(tileKey(cell));
  if (known !== undefined) return known;

  const within = draft.balance.rooms.roofWithin;
  const glassRoof = (tile: Cell) => {
    for (let up = 1; up <= within; up++) {
      const def = zone.blockDef(tile.x, tile.y, tile.z + up);
      if (def) return def.tags.includes(GLASS_TAG);
    }
    return false;
  };
  // Open sky or another roof overhead settles it without walking the room: most crops stop here.
  if (!glassRoof(cell)) {
    found.set(tileKey(cell), false);
    return false;
  }
  const fill = fillRoom(draft, zone, cell);
  if (fill.open) {
    // Every tile the fill reached is part of the same open ground, so none of them is asked again.
    for (const tile of fill.tiles) found.set(tileKey(tile), false);
    found.set(tileKey(cell), false);
    return false;
  }
  const glass = fill.tiles.every(glassRoof);
  for (const tile of fill.tiles) found.set(tileKey(tile), glass);
  return glass;
}

/** True when what grows in a tile entity's cell may grow now: in season, or under glass. */
export function growsNow(
  draft: Draft,
  zone: ZoneDraft,
  entity: TileEntity,
  species: SpeciesDef,
): boolean {
  return (
    inSeason(draft, species) ||
    frostHardyNow(draft, species, entity.state.growable?.genome) ||
    inGreenhouse(draft, zone, entity)
  );
}

// Sprinklers (6.4)

const AROUND = [-1, 0, 1].flatMap((dy) =>
  [-1, 0, 1].filter((dx) => dx !== 0 || dy !== 0).map((dx) => ({ dx, dy })),
);

/** The cells a sprinkler waters, on its own layer: its 4 sides, or the 8 around it. */
export function sprinklerCells(zone: ZoneDraft, entity: TileEntity, draft?: Draft): Cell[] {
  const sprinkler = componentOf(zone.entityDef(entity), "sprinkler");
  // A Watering Lotus at work waters like a sprinkler, over its whole reach (v0.7, 6.3).
  const lotus = flowerOf(zone, entity);
  if (draft && lotus?.effect === "water" && working(entity)) {
    const radius = flowerRadius(draft, entity, lotus);
    const cells: Cell[] = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx !== 0 || dy !== 0) cells.push({ x: entity.x + dx, y: entity.y + dy, z: entity.z });
      }
    }
    return cells;
  }
  if (!sprinkler) return [];
  return AROUND.filter(({ dx, dy }) => sprinkler.area === "square" || dx === 0 || dy === 0).map(
    ({ dx, dy }) => ({ x: entity.x + dx, y: entity.y + dy, z: entity.z }),
  );
}

/** True when a sprinkler waters this cell: what grows there is never thirsty. */
export function sprinkled(zone: ZoneDraft, cell: Cell, draft?: Draft): boolean {
  if (draft && lotusWaters(draft, zone, cell)) return true;
  for (const { dx, dy } of AROUND) {
    const other = zone.entity(cell.x + dx, cell.y + dy, cell.z);
    if (!other || other.x !== cell.x + dx || other.y !== cell.y + dy) continue;
    if (sprinklerCells(zone, other).some((at) => at.x === cell.x && at.y === cell.y)) return true;
  }
  return false;
}

// Stars (6.5, 5.11)

/** How a harvest's tile was looked after, for its stars. */
export interface Tended {
  /** Speed feed was on the tile. */
  readonly fed: boolean;
  /** Rich loam was put down this season. */
  readonly loam: boolean;
  /** Watered every day of its growth: it never went thirsty. */
  readonly everyDay: boolean;
}

export const UNTENDED: Tended = { fed: false, loam: false, everyDay: false };

/** How points moved out of 0 stars are shared by 1, 2 and 3 stars. */
const SHARE = [2, 1, 0.5] as const;

/**
 * The odds of 0, 1, 2 and 3 stars, in percent. Loam swaps in its own table.
 * The species' bonus, each Farming level above the first and a tile watered
 * every day move points out of 0 stars into the others, 2 : 1 : 0.5.
 */
export function starOdds(
  draft: Draft,
  player: Player | undefined,
  qualityBonus: number,
  tended: Tended,
): [number, number, number, number] {
  const rules = draft.balance.farming.quality;
  const [none = 0, one = 0, two = 0, three = 0] = tended.loam ? rules.loam : rules.base;
  const level = player ? skillOf(player, FARMING).level : 1;
  const wanted =
    qualityBonus +
    rules.perFarmingLevel * (level - 1) +
    (tended.everyDay ? rules.everyDayWatered : 0);
  const moved = Math.min(none, Math.max(0, wanted));
  const total = SHARE[0] + SHARE[1] + SHARE[2];
  return [
    none - moved,
    one + (moved * SHARE[0]) / total,
    two + (moved * SHARE[1]) / total,
    three + (moved * SHARE[2]) / total,
  ];
}

/** One roll of the world's RNG against the odds. */
export function rollStars(draft: Draft, odds: readonly number[]): Stars {
  const sum = odds.reduce((a, b) => a + b, 0);
  let roll = draft.rng.next() * sum;
  for (let stars = 0; stars < odds.length; stars++) {
    roll -= odds[stars] ?? 0;
    if (roll < 0) return stars as Stars;
  }
  return 0;
}

// Mutations (5.4, 6.5)

/** The hour on the clock, 0 to 23. */
export function hourNow(draft: Draft): number {
  const { dayStartHour, ticksPerHour } = draft.balance.time;
  return (dayStartHour + Math.floor(draft.clock.tickOfDay / ticksPerHour)) % 24;
}

/** True within a span of hours that may pass midnight (20 to 2). */
export function inHours(hour: number, [from, to]: readonly [number, number]): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to % 24;
}

/** True when a lit furnace, kiln or campfire is within `range` tiles on the layer. */
export function heatNear(zone: ZoneDraft, cell: Cell, range: number): boolean {
  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const entity = zone.entity(cell.x + dx, cell.y + dy, cell.z);
      const def = entity ? zone.entityDef(entity) : undefined;
      if (!entity || !def) continue;
      if (componentOf(def, "heat")) return true;
      const light = componentOf(def, "light");
      if (light?.when === "working" && entity.state.processor?.recipe) return true;
    }
  }
  return false;
}

/** Where and how a harvest happens, for its mutation. */
export interface HarvestAt {
  readonly zone: ZoneDraft;
  readonly cell: Cell;
  readonly stars: Stars;
  readonly fed: boolean;
  /** The picker's luck, in percent points. */
  readonly luck: number;
  /** Points the mutation vials near the harvest add, by mutation (v0.8, 5.1). */
  readonly vials?: Readonly<Record<string, number>>;
}

/**
 * A mutation's chance for this harvest (5.4): 0 unless every condition holds,
 * times each boost that applies, and luck added to anything above 0.
 */
export function mutationChance(draft: Draft, def: MutationDef, at: HarvestAt): number {
  // A mutation vial nearby adds its points whatever the weather (v0.8, 5.1).
  const vial = (at.vials?.[def.id] ?? 0) / 100;
  return plainChance(draft, def, at) + vial;
}

function plainChance(draft: Draft, def: MutationDef, at: HarvestAt): number {
  if (def.weather !== undefined && draft.weather.today !== def.weather) return 0;
  const season = seasonOf(draft)?.id;
  if (def.seasons && (!season || !def.seasons.includes(season))) return 0;
  if (def.hours && !inHours(hourNow(draft), def.hours)) return 0;
  if (def.nearHeat !== undefined && !heatNear(at.zone, at.cell, def.nearHeat)) return 0;
  let chance = def.chance;
  for (const boost of def.boosts ?? []) {
    if (boost.when === "speedFeed" ? at.fed : at.stars === 3) chance *= boost.factor;
  }
  return chance > 0 ? chance + Math.max(0, at.luck) / 100 : 0;
}

/** One roll for at most one mutation, in the order they are defined. */
export function rollMutation(draft: Draft, at: HarvestAt): MutationDef | undefined {
  let roll = draft.rng.next();
  for (const def of draft.lookups.mutations) {
    const chance = mutationChance(draft, def, at);
    if (roll < chance) return def;
    roll -= chance;
  }
  return undefined;
}

/** A character's luck, in percent points. */
export function luckOf(draft: Draft, player: Player | undefined): number {
  return player ? statOf(draft, player, ["luck"]).add : 0;
}

/**
 * Marks a harvest's produce with its stars and mutation. Things without
 * quality (seeds) are left as they are. A mutation that multiplies the count
 * (Giant) does so for the produce only.
 */
export function markHarvest(
  draft: Draft,
  stacks: readonly ItemStack[],
  stars: Stars,
  mutation: MutationDef | undefined,
): ItemStack[] {
  const out: ItemStack[] = [];
  for (const stack of stacks) {
    if (!draft.lookups.item(stack.item)?.hasQuality) {
      out.push(stack);
      continue;
    }
    const count = stack.count * (mutation?.countMul ?? 1);
    for (const made of draft.stacksOf(stack.item, count)) {
      out.push(
        stars > 0 || mutation
          ? { ...made, inst: { stars, ...(mutation ? { mutation: mutation.id } : {}) } }
          : made,
      );
    }
  }
  return out;
}
