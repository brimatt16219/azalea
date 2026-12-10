import type { TileEntityDef } from "@azalea/content";
import type { GameLookups } from "@azalea/sim";

/** How far the world's Blooms have come: what the Azalea shows (6.12). */
export interface BloomProgress {
  /** Petals the Azalea has opened. */
  readonly blooms?: number;
  /** Canopy buds opened (v0.7, 6.10). */
  readonly buds?: number;
  /** Quests the world has completed. */
  readonly quests?: { readonly done: readonly string[] };
}

/** The Azalea is the tile entity that holds the lost and found (D-058). */
export function isAzalea(def: Pick<TileEntityDef, "components">): boolean {
  return def.components.some(
    (component) => component.kind === "container" && component.lostAndFound === true,
  );
}

/** True when the next Bloom's capstone is done: the ritual can begin. */
export function bloomReady(world: BloomProgress, lookups: Pick<GameLookups, "bloom">): boolean {
  const next = lookups.bloom((world.blooms ?? 0) + 1);
  return next !== undefined && (world.quests?.done.includes(next.capstone) ?? false);
}

/**
 * The look of the Azalea, worked out from the world and not stored (PR 14):
 * one petal more for each Bloom, `ready` while the next can open, the closed
 * bud before that. Null is the bud, the look at rest. While the world works
 * toward its fourth petal, Canopy's first bud shows beside the third
 * (v0.7, 6.10); the fourth petal takes its place.
 */
export function azaleaLook(
  world: BloomProgress,
  lookups: Pick<GameLookups, "bloom">,
): string | null {
  const blooms = Math.min(5, Math.max(0, world.blooms ?? 0));
  if (blooms === 3 && (world.buds ?? 0) > 0 && !bloomReady(world, lookups)) return "bud1";
  if (blooms > 0) return `petal${blooms}`;
  return bloomReady(world, lookups) ? "ready" : null;
}
