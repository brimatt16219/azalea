import type { PublicTileEntity } from "@azalea/protocol";

/**
 * The moments of a cauldron and a ritual altar on screen
 * (docs/28-milestone-v0.7-spec.md, 10.3 and 10.4, D-254), told apart by
 * comparing a piece's synced state with the one before. Drawing only: the
 * rules never read any of it.
 */

type State = PublicTileEntity["state"];

export type PieceMoment =
  /** A stir: a swirl in the brew. */
  | { readonly kind: "stir"; readonly stirs: number }
  /** A brew settled into a recipe (the stand-in for `fx.brew_done`). */
  | { readonly kind: "brewed" }
  /** A brew settled cloudy: a grey puff with its marks. */
  | { readonly kind: "cloudy" }
  /** A ritual began (the stand-in for `fx.ritual_rise`). */
  | { readonly kind: "ritualBegun"; readonly recipe: string }
  /** A ritual came to its end. */
  | { readonly kind: "ritualDone"; readonly recipe: string };

/**
 * What changed between two synced states of one piece. A piece seen for
 * the first time (a chunk arriving, a join) tells nothing, so nothing old
 * replays.
 */
export function pieceMoments(before: State | undefined, after: State): PieceMoment[] {
  if (!before) return [];
  const moments: PieceMoment[] = [];
  const was = before.brew?.stirs ?? 0;
  const now = after.brew?.stirs ?? 0;
  if (now > was) moments.push({ kind: "stir", stirs: now });
  const last = after.brew?.last;
  // A try that settled leaves its last try; one emptied mid-stir leaves none (D-252).
  if (was > 0 && now === 0 && last) {
    moments.push({ kind: last.made ? "brewed" : "cloudy" });
  }
  const ritual = after.ritual;
  const old = before.ritual;
  if (ritual && !old) moments.push({ kind: "ritualBegun", recipe: ritual.recipe });
  if (old && !ritual) moments.push({ kind: "ritualDone", recipe: old.recipe });
  return moments;
}

/** How often a bubble rises from a brew being stirred: faster with each stir (10.4). */
export function bubbleEveryMs(stirs: number): number {
  return stirs <= 0 ? Infinity : Math.max(120, 600 / stirs);
}

/** True when something that happens every `every` ms is due between two times, out of step by its seed. */
export function dueEvery(seed: number, every: number, fromMs: number, toMs: number): boolean {
  if (!Number.isFinite(every) || every <= 0) return false;
  const shift = ((((seed * 2654435761) >>> 0) % 1000) / 1000) * every;
  return Math.floor((toMs + shift) / every) > Math.floor((fromMs + shift) / every);
}

/** True when a bubble is due between two times for a cauldron stirred `stirs` times. */
export function bubbleDue(seed: number, stirs: number, fromMs: number, toMs: number): boolean {
  return dueEvery(seed, bubbleEveryMs(stirs), fromMs, toMs);
}

/** Every so often a mote leaves each pedestal of a running ritual for the altar (10.4). */
export const RITUAL_MOTE_MS = 700;
/** How long a mote takes from a pedestal to the altar. */
export const RITUAL_MOTE_FLIGHT_MS = 900;

/** Where a mote is along its way, from 0 to 1, rising in a soft arc as it goes. */
export function moteArc(t: number): { along: number; lift: number } {
  const along = Math.min(1, Math.max(0, t));
  return { along, lift: Math.sin(along * Math.PI) * 6 };
}

export type WobbleKind = "sparks" | "swap" | "hat" | "flower" | "longer";

/**
 * How a wobble of an infusion is drawn (5.6, 10.4, D-258), the stand-in for
 * `fx.wobble`: a ring of small particles at the altar, motes round the
 * circle's pedestals for a swap (which two swapped is not synced), a wisp
 * over our head for a hat, and a short line for what changed (none for
 * sparks, which are only sparks).
 */
export function wobbleLook(kind: WobbleKind): {
  readonly ring: "glint" | "nectar" | "ash";
  readonly speed: number;
  readonly toast: `ui.toast.wobble.${Exclude<WobbleKind, "sparks">}` | null;
} {
  switch (kind) {
    case "sparks":
      return { ring: "glint", speed: 30, toast: null };
    case "swap":
      return { ring: "nectar", speed: 20, toast: "ui.toast.wobble.swap" };
    case "hat":
      return { ring: "nectar", speed: 14, toast: "ui.toast.wobble.hat" };
    case "flower":
      return { ring: "glint", speed: 24, toast: "ui.toast.wobble.flower" };
    case "longer":
      return { ring: "ash", speed: 18, toast: "ui.toast.wobble.longer" };
  }
}
