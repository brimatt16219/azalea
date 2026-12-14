import type { ComponentDef } from "@azalea/content";
import { perkInZone } from "./callingHooks";
import { isNight } from "./skills";
import { cellKey } from "../world/grid";
import type { TileEntity } from "../world/tileEntities";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import type { Cell } from "./state";

/**
 * What a magic flower does where it stands (docs/28-milestone-v0.7-spec.md,
 * 5.3, 6.3, D-250): the functional flowers at work in a zone, their reach,
 * and the mutation a flower kept from its petals. Kept apart from the
 * Nectar solve so that the farming rules can read it without the network.
 */

export type FlowerDef = Extract<ComponentDef, { kind: "magicFlower" }>;
export type FlowerEffect = NonNullable<FlowerDef["effect"]>;

/** The magic flower part of a tile entity, if it has one. */
export const flowerOf = (zone: ZoneDraft, entity: TileEntity | undefined): FlowerDef | undefined =>
  entity ? componentOf(zone.entityDef(entity), "magicFlower") : undefined;

/** The mutation a magic flower kept from the petals it was made of (5.3). */
export function keptMutation(entity: TileEntity): string | undefined {
  const kept = entity.state.kept;
  return kept && "mutation" in kept ? kept.mutation : undefined;
}

/** How far a functional flower reaches: its radius, twice that when giant. */
export function flowerRadius(draft: Draft, entity: TileEntity, flower: FlowerDef): number {
  const giant = keptMutation(entity) === "mutation.giant";
  return (flower.radius ?? 0) * (giant ? draft.balance.nectar.mutation.giantRadiusMul : 1);
}

/** True while a flower's network gives it a share above 0. */
export const working = (entity: TileEntity): boolean => (entity.state.nectar?.share ?? 0) > 0;

const found = new WeakMap<ZoneDraft, { shapes: number; byEffect: Map<string, string[]> }>();

/** The cells of a zone's functional flowers of one effect, kept while no Nectar piece comes or goes. */
function flowerKeys(zone: ZoneDraft, effect: FlowerEffect): readonly string[] {
  let known = found.get(zone);
  if (!known || known.shapes !== zone.nectarShapes) {
    const byEffect = new Map<string, string[]>();
    for (const entity of zone.tileEntities.values()) {
      const key = cellKey(entity.x, entity.y, entity.z);
      const flower = flowerOf(zone, entity);
      if (!flower?.effect) continue;
      const list = byEffect.get(flower.effect) ?? [];
      list.push(key);
      byEffect.set(flower.effect, list);
    }
    known = { shapes: zone.nectarShapes, byEffect };
    found.set(zone, known);
  }
  return known.byEffect.get(effect) ?? [];
}

export interface Working {
  readonly entity: TileEntity;
  readonly radius: number;
}

/** The flowers of one effect in a zone that are at work now, with their reach. */
export function workingFlowers(draft: Draft, zone: ZoneDraft, effect: FlowerEffect): Working[] {
  const out: Working[] = [];
  for (const key of flowerKeys(zone, effect)) {
    const entity = zone.entityAt(key);
    const flower = flowerOf(zone, entity);
    if (!entity || !flower || !working(entity)) continue;
    out.push({ entity, radius: flowerRadius(draft, entity, flower) });
  }
  return out;
}

/** True when a cell lies within a flower's reach on its layer (a square, as a sprinkler's). */
export const withinFlower = (one: Working, cell: Cell): boolean =>
  one.entity.z === cell.z &&
  Math.abs(one.entity.x - cell.x) <= one.radius &&
  Math.abs(one.entity.y - cell.y) <= one.radius;

/** True when a Watering Lotus at work waters this cell (6.3). */
export const lotusWaters = (draft: Draft, zone: ZoneDraft, cell: Cell): boolean =>
  workingFlowers(draft, zone, "water").some((one) => withinFlower(one, cell));

/** What a stage's time is divided by where a Growth Hyacinth works (6.3). */
export function hyacinthMul(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  const near = workingFlowers(draft, zone, "grow").some((one) => withinFlower(one, cell));
  return near || starlitField(draft, zone, cell) ? draft.balance.nectar.hyacinth.growthMul : 1;
}

/**
 * The Florist's starlit fields (v0.9, 5.12): at night, a flower within a
 * Growth Hyacinth's reach of a collector crystal grows as if one worked there,
 * while a Florist with the perk is in the zone.
 */
function starlitField(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  if (!isNight(draft)) return false;
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const growable = componentOf(entity ? zone.entityDef(entity) : undefined, "growable");
  const species = growable ? draft.lookups.species(growable.species) : undefined;
  if (species?.kind !== "flower") return false;
  if (perkInZone(draft, zone.id, "starHyacinth") <= 1) return false;
  const reach = draft.balance.nectar.hyacinth.radius;
  for (const entity of zone.tileEntities.values()) {
    if (entity.def !== "te.collector_crystal") continue;
    if (Math.max(Math.abs(entity.x - cell.x), Math.abs(entity.y - cell.y)) <= reach) return true;
  }
  return false;
}
