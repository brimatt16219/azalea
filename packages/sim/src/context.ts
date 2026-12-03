import type { balance, content } from "@azalea/content";
import type { Rng } from "./rng";

/** Simulation steps per second, and the length of one step. */
export const SIM_TICK_RATE = 20;
export const SIM_TICK_MS = 1000 / SIM_TICK_RATE;

/**
 * Everything the simulation is allowed to know about the outside world.
 * Time, randomness and content are injected so that sim stays pure.
 */
export interface SimContext {
  /** World time of the step being simulated. */
  readonly clock: { readonly tick: number; readonly dtMs: number };
  readonly rng: Rng;
  readonly content: typeof content;
  readonly balance: typeof balance;
}
