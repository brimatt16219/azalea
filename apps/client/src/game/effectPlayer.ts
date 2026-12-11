import { SPRITES } from "@azalea/art";
import { balance, effectFor, effectSprite, type EffectElement } from "@azalea/content";
import { isSprite } from "./looks";
import type { EffectsLevel, LightingLevel } from "../settings";

/**
 * The effect player's choices (D-316, docs/30 4): how many effects may be
 * alive at once, how an effect plays for the setting and for less motion,
 * and which sprite a hook shows. The scene draws; this decides.
 */

/** At most this many effects alive: 48, or 24 on low lighting. */
export function effectCap(lighting: LightingLevel): number {
  return lighting === "low" ? balance.fx.maxLow : balance.fx.max;
}

/** How an effect plays: in full, as one still frame for a while, or not at all. */
export type EffectMode = "full" | "still" | "none";

export function effectMode(level: EffectsLevel, lessMotion: boolean): EffectMode {
  if (level === "off") return "none";
  return level === "reduced" || lessMotion ? "still" : "full";
}

/** How long a still one-shot shows, in ms. */
export const STILL_MS = balance.fx.stillSec * 1000;

/**
 * Which of the alive effects to let go so a new one fits under the cap:
 * the oldest that may go first (a weapon in hand or a shot in flight is
 * never cut short). Indexes into `alive`, oldest first.
 */
export function overCap(
  alive: readonly { startMs: number; keep: boolean }[],
  cap: number,
): number[] {
  const over = alive.length + 1 - cap;
  if (over <= 0) return [];
  return alive
    .map((effect, index) => ({ index, startMs: effect.startMs, keep: effect.keep }))
    .filter((effect) => !effect.keep)
    .sort((a, b) => a.startMs - b.startMs || a.index - b.index)
    .slice(0, over)
    .map((effect) => effect.index);
}

/** The sprite a hook plays in an element, or null when nothing is made for it. */
export function hookSprite(hook: string, element?: EffectElement): string | null {
  const effect = effectFor(hook);
  return effect ? effectSprite(effect, element) : null;
}

/** The look of a hit (row 0): a crit flashes storm gold, a hit on a player ember, the rest plain. */
export function hitElement(hit: { crit: boolean; target: { kind: string } }): EffectElement {
  if (hit.crit) return "storm";
  return hit.target.kind === "player" ? "ember" : "plain";
}

/**
 * The frame a still effect shows: a third of the way in, where most effects
 * are at their brightest (the hit spark's ring, a burst at its widest).
 */
export function stillFrame(sprite: string): string {
  if (!isSprite(sprite)) return sprite;
  const { frames } = SPRITES[sprite];
  return frames <= 1 ? sprite : `${sprite}#${Math.min(frames - 1, Math.floor(frames / 3))}`;
}
