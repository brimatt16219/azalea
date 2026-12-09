import { balance, type CallingDef } from "@azalea/content";
import type { Callings } from "@azalea/protocol";
import { lookups } from "../net/WorldMirror";

/**
 * Callings on screen (docs/28-milestone-v0.7-spec.md, 11.1, D-246): the
 * rows of the Calling Stone, and the moments a change of our callings
 * brings (a calling taken up, a rank reached, a capstone used or ready).
 * Plain functions of what the host sent, so the screen, the HUD, the toasts
 * and the particles all read the same.
 */

export type CallingRank = Callings["ranks"][number];

/** One row of the Calling Stone: a calling and how far we have come in it. */
export interface CallingRow {
  readonly def: CallingDef;
  /** Its rank, or 0 for a calling never chosen. */
  readonly rank: number;
  readonly xp: number;
  /** XP to the next rank, 0 at the top. */
  readonly next: number;
  readonly active: boolean;
  readonly capstoneReady: boolean;
  /** The perks, each with whether its rank has been reached. */
  readonly perks: readonly { name: string; rank: number; open: boolean }[];
  /** The calling's weapons, each with whether its rank has been reached. */
  readonly weapons: readonly { item: string; rank: number; open: boolean }[];
  /** Whether the capstone's rank has been reached. */
  readonly capstoneOpen: boolean;
}

/** Every calling in content order, with our rank in it. */
export function callingRows(callings: Callings): CallingRow[] {
  const ranks = new Map(callings.ranks.map((one) => [one.calling as string, one]));
  return lookups.callings.map((def) => {
    const one = ranks.get(def.id);
    const rank = one?.rank ?? 0;
    return {
      def,
      rank,
      xp: one?.xp ?? 0,
      next: one?.next ?? 0,
      active: callings.active === def.id,
      capstoneReady: one?.capstoneReady ?? false,
      perks: def.perks.map((perk) => ({
        name: perk.name,
        rank: perk.rank,
        open: rank >= perk.rank,
      })),
      weapons: def.weapons.map((weapon) => ({ ...weapon, open: rank >= weapon.rank })),
      capstoneOpen: rank >= balance.callings.capstoneRank,
    };
  });
}

/** The active calling with its rank, or null before one is chosen. */
export function activeCalling(callings: Callings): { def: CallingDef; rank: CallingRank } | null {
  const def = callings.active ? lookups.calling(callings.active) : undefined;
  const rank = callings.ranks.find((one) => one.calling === callings.active);
  return def && rank ? { def, rank } : null;
}

/** Whether the capstone of the active calling can be used now. */
export function capstoneReady(callings: Callings): boolean {
  return activeCalling(callings)?.rank.capstoneReady ?? false;
}

/** Capstones that act on a cell: the one aimed at goes with them (6.1). */
export const CAPSTONES_AT = new Set(["overdrive", "raise"]);

/**
 * What a change of our callings brings, for the toasts and the particles:
 * a calling chosen for the first time (it awakens), a rank reached (rank 10
 * awakens too, with its title), the capstone of the active calling used, or
 * ready again (a new day, or rank 8 just reached).
 */
export type CallingMoment =
  | { kind: "awaken"; calling: string }
  | { kind: "rankUp"; calling: string; rank: number }
  | { kind: "capstone"; calling: string }
  | { kind: "ready"; calling: string };

export function callingMoments(
  before: Callings,
  after: Callings,
  rankUp: { calling: string; rank: number } | null,
): CallingMoment[] {
  const moments: CallingMoment[] = [];
  const old = new Map(before.ranks.map((one) => [one.calling as string, one]));
  for (const one of after.ranks) {
    if (!old.has(one.calling)) moments.push({ kind: "awaken", calling: one.calling });
  }
  if (rankUp && old.has(rankUp.calling)) moments.push({ kind: "rankUp", ...rankUp });
  const now = activeCalling(after);
  const was = old.get(now?.def.id ?? "");
  if (now && was && before.active === after.active) {
    if (was.capstoneReady && !now.rank.capstoneReady) {
      moments.push({ kind: "capstone", calling: now.def.id });
    } else if (!was.capstoneReady && now.rank.capstoneReady) {
      moments.push({ kind: "ready", calling: now.def.id });
    }
  }
  return moments;
}
