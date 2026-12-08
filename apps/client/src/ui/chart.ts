import { content, en, type IslandDef, type SkyRegionDef, type StringKey } from "@azalea/content";
import type { SkyView, VoyageView } from "@azalea/protocol";

/**
 * The sky chart (docs/26-milestone-v0.5-spec.md, 5.5 to 5.7, 11.1): where a
 * sky-boat can go from here, worked out from content and the synced sky the
 * same way the host decides (sim `cannotSail`). The host still refuses
 * anything wrong; this only shows the way.
 */

export type Destination = VoyageView["to"];

/** Why a place on the chart cannot be sailed to, or null when it can. */
export type ChartBlock = "here" | "too_far" | "storms" | "not_discovered";

export interface ChartEntry {
  readonly to: Destination;
  readonly name: string;
  readonly region: string;
  /** Where it sits on the chart, 0 to 1 across and down. */
  readonly x: number;
  readonly y: number;
  /** An island the world has found (drifts and home always are). */
  readonly found: boolean;
  readonly block: ChartBlock | null;
  /** What is done of what there is on a found island (5.6). */
  readonly completion: { readonly done: number; readonly of: number } | null;
  /** A drifting island leaves after this many more mornings. */
  readonly leavesIn: number | null;
}

const text = (key: string): string => en[key as StringKey] ?? key;

const islandDefs = (): readonly IslandDef[] => content.islands;

/** Where a zone lies on the chart: home, an island (its dungeon's zone) or a drift, if any. */
export function placeOfZone(zoneId: string | null): Destination | null {
  if (zoneId === null) return null;
  if (zoneId === "home") return { kind: "home" };
  if (zoneId.startsWith("drift:")) return { kind: "drift", id: zoneId.slice("drift:".length) };
  for (const island of islandDefs()) {
    const dungeon = content.dungeons.find((one) => one.id === island.dungeon);
    if (dungeon?.template === zoneId) return { kind: "island", id: island.id as never };
  }
  return null;
}

/** The region a place lies in, as the chart knows it. */
function regionOf(place: Destination, sky: SkyView): string | undefined {
  switch (place.kind) {
    case "home":
      return sky.region;
    case "island":
      return islandDefs().find((one) => one.id === place.id)?.region;
    case "drift":
      return sky.drifting.find((one) => one.id === place.id)?.region;
  }
}

/** The region of the zone we stand in, home's own for a zone that is no place on the chart. */
export function regionOfZone(zoneId: string | null, sky: SkyView): string {
  const place = placeOfZone(zoneId);
  return (place ? regionOf(place, sky) : undefined) ?? sky.region;
}

/** A place's name for a line or the chart. */
export function placeName(to: Destination, sky: SkyView): string {
  switch (to.kind) {
    case "home":
      return text("ui.chart.home");
    case "island": {
      const def = islandDefs().find((one) => one.id === to.id);
      return def ? text(def.name) : text("ui.chart.unknown");
    }
    case "drift": {
      const kind = sky.drifting.find((one) => one.id === to.id)?.kind;
      const def = content.driftKinds.find((one) => one.id === kind);
      return def ? text(def.name) : text("ui.chart.drift");
    }
  }
}

/** A landmark's name, from the island it is on. */
export function landmarkName(island: string | null, landmark: string | undefined): string {
  const def = islandDefs().find((one) => one.id === island);
  const mark = def?.landmarks.find((one) => one.id === landmark);
  return mark ? text(mark.name) : (landmark ?? "");
}

/** Everything counted on a found island, done of all. */
function totalOf(island: SkyView["islands"][number]): { done: number; of: number } {
  const parts = Object.values(island.completion);
  return {
    done: parts.reduce((sum, [done]) => sum + done, 0),
    of: parts.reduce((sum, [, of]) => sum + of, 0),
  };
}

/**
 * Every place on the chart as seen from `here`: home, the islands of charted
 * regions and found ones, and the drifting islands about, each with why a
 * boat cannot go there (call 11: never into the storms, only this region and
 * its neighbors, an island unseen until found or its region charted).
 */
export function chartEntries(
  sky: SkyView,
  flags: readonly string[],
  here: Destination | null,
  day: number,
): ChartEntry[] {
  const regions: readonly SkyRegionDef[] = content.regions;
  const hereRegion = here ? regionOf(here, sky) : sky.region;
  const reach = new Set([
    hereRegion,
    ...(regions.find((one) => one.id === hereRegion)?.neighbors ?? []),
  ]);
  const charted = (region: string) => region === sky.region || flags.includes(`charted.${region}`);
  const blockOf = (
    to: Destination,
    region: string | undefined,
    found: boolean,
  ): ChartBlock | null => {
    if (
      here &&
      here.kind === to.kind &&
      (to.kind === "home" || ("id" in here && "id" in to && here.id === to.id))
    ) {
      return "here";
    }
    if (to.kind === "home") return null;
    const def = regions.find((one) => one.id === region);
    if (def?.storms) return "storms";
    if (!region || !reach.has(region)) return "too_far";
    if (to.kind === "island" && !found && !charted(region)) return "not_discovered";
    return null;
  };

  const entries: ChartEntry[] = [];
  const homeAt = regions.find((one) => one.id === sky.region)?.chart ?? [0.5, 0.5];
  const home: Destination = { kind: "home" };
  entries.push({
    to: home,
    name: placeName(home, sky),
    region: sky.region,
    x: homeAt[0],
    y: homeAt[1],
    found: true,
    block: blockOf(home, sky.region, true),
    completion: null,
    leavesIn: null,
  });
  for (const island of islandDefs()) {
    const known = sky.islands.find((one) => one.id === island.id);
    // An island shows once found, or as a shape in the clouds once its region is charted.
    if (!known && !charted(island.region)) continue;
    const to: Destination = { kind: "island", id: island.id as never };
    entries.push({
      to,
      name: known ? text(island.name) : text("ui.chart.unknown"),
      region: island.region,
      x: island.chart[0],
      y: island.chart[1],
      found: known !== undefined,
      block: blockOf(to, island.region, known !== undefined),
      completion: known ? totalOf(known) : null,
      leavesIn: null,
    });
  }
  for (const drift of sky.drifting) {
    const middle = regions.find((one) => one.id === drift.region)?.chart ?? [0.5, 0.5];
    const to: Destination = { kind: "drift", id: drift.id };
    entries.push({
      to,
      name: placeName(to, sky),
      region: drift.region,
      x: middle[0],
      y: middle[1],
      found: true,
      block: blockOf(to, drift.region, true),
      completion: null,
      leavesIn: Math.max(0, drift.leavesDay - day),
    });
  }
  return entries;
}

/** The parts of a found island's completion, for its line on the chart. */
export const COMPLETION_PARTS = [
  "landmarks",
  "chests",
  "secrets",
  "camps",
  "relics",
  "boss",
] as const;
