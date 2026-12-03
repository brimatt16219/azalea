import type { SimContext } from "./context";
import type { WorldState } from "./state";

/** Things that can happen to a world. Player intents are added per milestone. */
export type Action = { readonly type: "tick" };

/** Things the simulation reports back (toasts, sounds, quest progress). None exist yet. */
export type SimEvent = never;

export interface StepResult {
  readonly state: WorldState;
  readonly events: readonly SimEvent[];
}

/**
 * The single entry point for changing a world: (state, action, ctx) => { state, events }.
 * Pure. Never mutates its input.
 */
export function applyAction(state: WorldState, action: Action, ctx: SimContext): StepResult {
  switch (action.type) {
    case "tick":
      return {
        state: { ...state, rngState: ctx.rng.state, time: { tick: state.time.tick + 1 } },
        events: [],
      };
  }
}
