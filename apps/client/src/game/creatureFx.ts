import { hookSprite } from "./effectPlayer";

/**
 * Which effect a creature's moment shows (row 2, D-338): its wind-up by the
 * kind of attack, its soothing (a boss's own set piece, or the soft burst
 * every creature has), its arrival and going, and a boss's change of phase.
 * Each is looked up by its hook in content, so a new boss's set piece is one
 * entry there.
 */

/** The loop a creature shows while it winds up an attack of this kind. */
export function windupSprite(kind: string): string | null {
  return hookSprite(`windup:${kind}`);
}

/** The burst when a creature is soothed: its own when it has one. */
export function sootheSprite(creature: string): string | null {
  return hookSprite(`soothe:${creature}`);
}

export function spawnSprite(creature: string): string | null {
  return hookSprite(`spawn:${creature}`);
}

export function leaveSprite(creature: string): string | null {
  return hookSprite(`leave:${creature}`);
}

export function phaseSprite(creature: string): string | null {
  return hookSprite(`phase:${creature}`);
}
