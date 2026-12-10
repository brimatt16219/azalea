import { balance, content, type BloomDef } from "@azalea/content";
import { plotCapFor, plotGridSize, plotKey } from "@azalea/sim";

/**
 * Plots on a side of the home grid with this many petals: 3, then 5 once
 * the second Blooming grows home to 72 by 72 (call 35).
 */
export function homeGrid(blooms: number): number {
  const list: readonly BloomDef[] = content.blooms;
  const grown = list.filter((one) => one.index <= blooms && one.home).at(-1)?.home;
  const start = content.zoneTemplates.find((one) => one.id === "zone.home_start")?.bounds;
  const bounds = grown ?? start;
  return bounds ? plotGridSize(balance.plots, bounds) : 1;
}

/**
 * How one plot of the picker looks (11.1): the starter island, a plot the
 * players raised, one that can be raised now, one with no raised neighbor
 * yet, or one that has to wait for the next petal.
 */
export type PlotLook = "home" | "raised" | "open" | "far" | "full";

export interface PlotCell {
  px: number;
  py: number;
  look: PlotLook;
  /** The feature a raised plot came with. */
  feature?: string;
}

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/**
 * The picker's grid, row by row, with the same rules the host checks
 * (6.9): a plot can be raised when it is not raised, shares a side with a
 * raised one, and the world is under its cap. The host still has the last
 * word.
 */
export function plotGrid(
  plots: Readonly<Record<string, { readonly feature?: string }>>,
  blooms: number,
  grid: number = homeGrid(blooms),
  buds = 0,
): { cells: PlotCell[]; count: number; cap: number } {
  const middle = Math.floor(grid / 2);
  const raised = (px: number, py: number) =>
    (px === middle && py === middle) || plots[plotKey(px, py)] !== undefined;
  // The starter island is one of the plots the cap counts.
  const count = 1 + Object.keys(plots).length;
  // Each Canopy bud lets the island reach a little further (v0.7, 6.10).
  const cap = plotCapFor(balance.plots.cap, blooms, buds * balance.buds.plotCap);
  const cells: PlotCell[] = [];
  for (let py = 0; py < grid; py++) {
    for (let px = 0; px < grid; px++) {
      const feature = plots[plotKey(px, py)]?.feature;
      const look: PlotLook =
        px === middle && py === middle
          ? "home"
          : raised(px, py)
            ? "raised"
            : !SIDES.some(([dx, dy]) => raised(px + dx, py + dy))
              ? "far"
              : count >= cap
                ? "full"
                : "open";
      cells.push({ px, py, look, ...(feature ? { feature } : {}) });
    }
  }
  return { cells, count, cap };
}
