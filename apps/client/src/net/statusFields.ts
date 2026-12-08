import { unpackStatuses } from "@azalea/protocol";
import { SIM_TICK_RATE } from "@azalea/sim";

/** The ids and end ticks of a synced `statuses` field (issue #182). */
export function statusFields(packed: string): { statuses: string[]; statusEnds: number[] } {
  const all = unpackStatuses(packed);
  return { statuses: all.map((one) => one.id), statusEnds: all.map((one) => one.untilTick) };
}

/** Whole seconds until a status wears off, never below 1 while it is on. */
export function statusSecondsLeft(untilTick: number, tick: number): number {
  return Math.max(1, Math.ceil((untilTick - tick) / SIM_TICK_RATE));
}
