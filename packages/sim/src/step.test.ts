import { balance, content } from "@azalea/content";
import { expect, test } from "vitest";
import { SIM_TICK_MS, type SimContext } from "./context";
import { createRng } from "./rng";
import { SAVE_VERSION, createWorldState, type WorldState } from "./state";
import { applyAction } from "./step";

function run(seed: number, ticks: number): WorldState {
  let state = createWorldState(seed);
  const rng = createRng(state.rngState);
  for (let i = 0; i < ticks; i++) {
    const ctx: SimContext = {
      clock: { tick: state.time.tick + 1, dtMs: SIM_TICK_MS },
      rng,
      content,
      balance,
    };
    rng.next();
    state = applyAction(state, { type: "tick" }, ctx).state;
  }
  return state;
}

test("a new world starts at tick 0 with the current save version", () => {
  expect(createWorldState(7)).toEqual({
    saveVersion: SAVE_VERSION,
    seed: 7,
    rngState: 7,
    time: { tick: 0 },
  });
});

test("a tick advances time by one and reports no events", () => {
  const state = createWorldState(1);
  const ctx: SimContext = {
    clock: { tick: 1, dtMs: SIM_TICK_MS },
    rng: createRng(state.rngState),
    content,
    balance,
  };
  const result = applyAction(state, { type: "tick" }, ctx);
  expect(result.state.time.tick).toBe(1);
  expect(result.events).toEqual([]);
});

test("applyAction does not mutate its input", () => {
  const state = Object.freeze({ ...createWorldState(1), time: Object.freeze({ tick: 0 }) });
  const ctx: SimContext = {
    clock: { tick: 1, dtMs: SIM_TICK_MS },
    rng: createRng(1),
    content,
    balance,
  };
  expect(() => applyAction(state, { type: "tick" }, ctx)).not.toThrow();
  expect(state.time.tick).toBe(0);
});

test("the same seed and the same actions give the same world", () => {
  expect(run(555, 200)).toEqual(run(555, 200));
  expect(run(555, 200).rngState).not.toBe(run(556, 200).rngState);
});
