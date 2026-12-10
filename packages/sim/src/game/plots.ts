import { HOME_ZONE, type PlotFeatureDef } from "@azalea/content";
import { ZONE_LAYERS, blockAt } from "../world/grid";
import { createTileEntity } from "../world/tileEntities";
import type { Draft, ZoneDraft } from "./draft";
import { startGrowth } from "./growing";
import { takeFromSlot } from "./inventory";
import type { GameReject, Player, PlotState } from "./state";

type Outcome = GameReject | undefined;

/** North, east, south, west. */
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export const plotKey = (px: number, py: number) => `${px},${py}`;

type Bounds = {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
};

/**
 * Plots on a side of the grid: as many as fit inside the zone's margin (3 in
 * a 48 wide home, 5 once the second Blooming makes it 72).
 */
export function plotGridSize(
  plots: { readonly size: number; readonly margin: number },
  bounds: Bounds,
): number {
  const across = Math.min(bounds.maxX - bounds.minX + 1, bounds.maxY - bounds.minY + 1);
  return Math.max(1, Math.floor((across - 2 * plots.margin) / plots.size));
}

/** The home zone's grid of plots, on a side. */
function gridOf(draft: Draft): number {
  const home = draft.zone(HOME_ZONE);
  return home ? plotGridSize(draft.balance.plots, home.bounds) : 1;
}

function inGrid(draft: Draft, px: number, py: number): boolean {
  const grid = gridOf(draft);
  return (
    Number.isInteger(px) && Number.isInteger(py) && px >= 0 && py >= 0 && px < grid && py < grid
  );
}

/** The plot in the middle holds the starter island and counts as raised from the start (3.3). */
export function isRaised(draft: Draft, px: number, py: number): boolean {
  const middle = Math.floor(gridOf(draft) / 2);
  return (px === middle && py === middle) || draft.plots[plotKey(px, py)]?.raised === true;
}

/** Plots the players have raised themselves: the starter island is not one of them. */
export function plotsRaised(draft: Draft): number {
  return Object.values(draft.plots).filter((plot) => plot.raised).length;
}

/**
 * How many plots a world with this many petals may have, the starter island
 * among them, and `extra` more for its Canopy buds (v0.7, 6.10).
 */
export function plotCapFor(cap: readonly number[], blooms: number, extra = 0): number {
  return (cap[Math.min(blooms, cap.length - 1)] ?? 0) + extra;
}

/** How many plots the world may have, the starter island among them, by its petals and buds. */
export function plotCap(draft: Draft): number {
  return plotCapFor(draft.balance.plots.cap, draft.blooms, draft.buds * draft.balance.buds.plotCap);
}

/**
 * The column where a plot starts. The grid sits in the middle of the zone
 * (D-059). The client draws the plot picker and a rising plot with it too.
 */
export function plotOrigin(
  plots: { readonly size: number; readonly margin: number },
  bounds: Bounds,
  px: number,
  py: number,
): { x: number; y: number } {
  const { size } = plots;
  const grid = plotGridSize(plots, bounds);
  const { minX, maxX, minY, maxY } = bounds;
  return {
    x: minX + Math.floor((maxX - minX + 1 - grid * size) / 2) + px * size,
    y: minY + Math.floor((maxY - minY + 1 - grid * size) / 2) + py * size,
  };
}

function origin(draft: Draft, zone: ZoneDraft, px: number, py: number): { x: number; y: number } {
  return plotOrigin(draft.balance.plots, zone.bounds, px, py);
}

/**
 * The home zone grows to new bounds (the second Blooming, call 35). The grid
 * of plots grows round the one it had, so every plot raised or offered keeps
 * its place on the ground and moves in the grid by the plots added before it.
 * Nothing in the zone moves: the new columns are empty sky.
 */
export function growHome(draft: Draft, bounds: Bounds): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  const was = plotOrigin(draft.balance.plots, home.bounds, 0, 0);
  home.setBounds({ ...bounds });
  const now = plotOrigin(draft.balance.plots, home.bounds, 0, 0);
  const { size } = draft.balance.plots;
  const dx = Math.round((was.x - now.x) / size);
  const dy = Math.round((was.y - now.y) / size);
  if (dx !== 0 || dy !== 0) {
    const plots: Record<string, PlotState> = {};
    for (const [key, plot] of Object.entries(draft.plots)) {
      const [px = 0, py = 0] = key.split(",").map(Number);
      plots[plotKey(px + dx, py + dy)] = plot;
    }
    draft.plots = plots;
  }
  draft.out.push({ type: "zoneGrew", zoneId: HOME_ZONE, bounds: home.bounds, shift: [dx, dy] });
}

/** Different features for a plot, by weight, among those the world's petals allow. */
function drawOffer(draft: Draft): string[] {
  const left = draft.lookups.plotFeatures.filter((def) => def.minBloom <= draft.blooms);
  const offer: string[] = [];
  while (offer.length < draft.balance.plots.offers && left.length > 0) {
    const total = left.reduce((sum, def) => sum + def.weight, 0);
    let at = draft.rng.next() * total;
    const found = left.findIndex((def) => (at -= def.weight) < 0);
    const [picked] = left.splice(found < 0 ? left.length - 1 : found, 1);
    if (picked) offer.push(picked.id);
  }
  return offer;
}

/**
 * Looks at a plot that has not risen yet (6.9). The first look draws its
 * features, and they stay the same until it is raised.
 */
export function plotLook(draft: Draft, player: Player, px: number, py: number): Outcome {
  if (!inGrid(draft, px, py)) return "not_allowed";
  if (isRaised(draft, px, py)) return "wrong_target";
  const key = plotKey(px, py);
  const features = draft.plots[key]?.offer ?? drawOffer(draft);
  if (!draft.plots[key]?.offer) {
    draft.plots = { ...draft.plots, [key]: { raised: false, offer: features } };
  }
  draft.out.push({ type: "plotOffer", profileId: player.profileId, px, py, features });
  return undefined;
}

/** Raises a plot with one of its offered features, for one Land Seed (6.9). */
export function plotRaise(
  draft: Draft,
  player: Player,
  slot: number,
  plot: { px: number; py: number; feature: string },
): Outcome {
  const held = Number.isInteger(slot) ? player.inventory[slot] : undefined;
  if (!held || draft.lookups.item(held.item)?.use?.kind !== "plot") return "wrong_target";
  return raiseOne(draft, player, plot, slot);
}

/** Bram raises a plot for Pels instead of a Land Seed (5.17): the same rules, no seed. */
export function plotRaiseWith(
  draft: Draft,
  player: Player,
  plot: { px: number; py: number; feature: string },
): Outcome {
  return raiseOne(draft, player, plot, undefined);
}

function raiseOne(
  draft: Draft,
  player: Player,
  plot: { px: number; py: number; feature: string },
  slot: number | undefined,
): Outcome {
  const { px, py } = plot;
  if (!inGrid(draft, px, py)) return "not_allowed";
  if (isRaised(draft, px, py)) return "wrong_target";
  if (!SIDES.some(([dx, dy]) => isRaised(draft, px + dx, py + dy))) return "not_adjacent";
  // The starter island is one of the plots the cap counts.
  if (plotsRaised(draft) + 1 >= plotCap(draft)) return "plot_cap";
  const feature = draft.lookups.plotFeature(plot.feature);
  const zone = draft.zone(HOME_ZONE);
  if (!feature || !zone || !draft.plots[plotKey(px, py)]?.offer?.includes(feature.id)) {
    return "not_allowed";
  }
  if (slot !== undefined) {
    const taken = takeFromSlot(player.inventory, slot, 1);
    if (!taken) return "missing_items";
    draft.setPlayer({ ...player, inventory: taken.slots });
    draft.out.push({ type: "inventory", profileId: player.profileId });
  }

  rise(draft, zone, px, py, feature);
  draft.plots = { ...draft.plots, [plotKey(px, py)]: { raised: true, feature: feature.id } };
  draft.out.push({ type: "plotRaised", px, py, feature: feature.id });
  draft.almanacDirty = true;
  return undefined;
}

/**
 * The columns of a plot's grass, as plot cells: the middle the features stand
 * on, a few more at the rim so it is not a square, and a path two wide to each
 * raised neighbor, reaching into that plot's own middle.
 */
function patch(draft: Draft, px: number, py: number): [number, number][] {
  const { size } = draft.balance.plots;
  const from = Math.floor(size / 4);
  const to = size - 1 - from;
  const cells: [number, number][] = [];
  for (let y = from; y <= to; y++) for (let x = from; x <= to; x++) cells.push([x, y]);
  for (const [dx, dy] of SIDES) {
    const start = draft.rng.int(from, to - 2);
    const length = draft.rng.int(2, 3);
    for (let i = start; i < start + length; i++) {
      cells.push(dx === 0 ? [i, dy < 0 ? from - 1 : to + 1] : [dx < 0 ? from - 1 : to + 1, i]);
    }
  }
  const lane = [Math.floor(size / 2) - 1, Math.floor(size / 2)];
  for (const [dx, dy] of SIDES) {
    if (!isRaised(draft, px + dx, py + dy)) continue;
    // One step into that plot's middle, so the path always meets its ground.
    for (let step = 1; step <= 2 * from + 1; step++) {
      const out = dx + dy < 0 ? from - step : to + step;
      for (const across of lane) cells.push(dx === 0 ? [across, out] : [out, across]);
    }
  }
  return cells;
}

/**
 * Writes a plot's ground and its feature into empty cells only (D-059):
 * whatever a player built or planted there stays exactly as it is. Anyone
 * standing in the way is lifted onto the new ground when the step settles.
 */
function rise(
  draft: Draft,
  zone: ZoneDraft,
  px: number,
  py: number,
  feature: PlotFeatureDef,
): void {
  const at = origin(draft, zone, px, py);
  const { layer, top, under } = draft.balance.plots.ground;
  const changes: { x: number; y: number; z: number; block: string }[] = [];
  const written = new Set<string>();
  const put = (x: number, y: number, z: number, block: string) => {
    const { minX, maxX, minY, maxY } = zone.bounds;
    if (x < minX || x > maxX || y < minY || y > maxY || z < 0 || z >= ZONE_LAYERS) return;
    const key = `${x},${y},${z}`;
    if (written.has(key) || blockAt(zone.grid, x, y, z) !== 0 || zone.entity(x, y, z)) return;
    written.add(key);
    changes.push({ x, y, z, block });
  };

  for (const fill of feature.fills) {
    for (let z = fill.from[2]; z <= fill.to[2]; z++) {
      for (let y = fill.from[1]; y <= fill.to[1]; y++) {
        for (let x = fill.from[0]; x <= fill.to[0]; x++) put(at.x + x, at.y + y, z, fill.block);
      }
    }
  }
  const open = (x: number, y: number) =>
    (feature.open ?? []).some(
      (box) => x >= box.from[0] && x <= box.to[0] && y >= box.from[1] && y <= box.to[1],
    );
  for (const [x, y] of patch(draft, px, py)) {
    if (open(x, y)) continue;
    put(at.x + x, at.y + y, layer, top);
    put(at.x + x, at.y + y, layer - 1, under);
  }
  for (const placed of feature.structures) {
    const [x, y, z] = placed.at;
    for (const cell of draft.lookups.structure(placed.structure)?.cells ?? []) {
      put(at.x + x + cell.dx, at.y + y + cell.dy, z + cell.dz, cell.block);
    }
  }
  zone.setBlocks(changes);

  for (const placed of feature.tileEntities) {
    const def = draft.lookups.tileEntityDef(placed.def);
    const [x, y, z] = [at.x + placed.at[0], at.y + placed.at[1], placed.at[2]];
    if (!def || blockAt(zone.grid, x, y, z) !== 0 || zone.entity(x, y, z)) continue;
    const entity = createTileEntity(def, x, y, z);
    zone.putEntity(entity);
    startGrowth(draft, zone, entity);
  }
}
