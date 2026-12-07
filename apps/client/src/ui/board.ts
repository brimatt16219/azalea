import type { Objective, ProjectDef } from "@azalea/content";
import type { Order, ProjectState } from "@azalea/protocol";
import { projectNeed } from "@azalea/sim";

/**
 * Whether a project looks proposed from what the client knows (5.6): flags
 * and projects the world has, and villagers we have met. Anything else is
 * left to the host, which refuses a placing whose needs do not hold.
 */
export function looksProposed(
  def: ProjectDef,
  flags: readonly string[],
  met: readonly string[],
): boolean {
  return def.requires.every((objective: Objective) => {
    if ("flag" in objective) return flags.includes(objective.flag);
    if ("project" in objective) return flags.includes(objective.project);
    if ("atLeast" in objective && "count" in objective && objective.count.startsWith("met:")) {
      return met.includes(objective.count.slice("met:".length));
    }
    return true;
  });
}

/** One line of what a project asks: given so far and how much, items and fluids alike. */
export interface NeedLine {
  readonly id: string;
  readonly given: number;
  readonly need: number;
  readonly fluid: boolean;
}

/** What a placed project asks, scaled by the members counted at placing (6.6). */
export function projectNeeds(def: ProjectDef, state: ProjectState | undefined): NeedLine[] {
  const scale = (count: number) => (state ? projectNeed(state, count) : count);
  return [
    ...def.needs.map((one) => ({
      id: one.item,
      given: state?.given[one.item] ?? 0,
      need: scale(one.count),
      fluid: false,
    })),
    ...(def.fluids ?? []).map((one) => ({
      id: one.fluid,
      given: state?.given[one.fluid] ?? 0,
      need: scale(one.mb),
      fluid: true,
    })),
  ];
}

/** How many of an order are in, from everyone. */
export function orderGiven(order: Order): number {
  return Object.values(order.given).reduce((sum, count) => sum + count, 0);
}
