import { afterEach, expect, test, vi } from "vitest";
import { createInputHub } from "./hub";
import { startGamepad } from "./gamepad";

/** A pad, frames run by hand and a clock moved 16 ms a frame. */
function rig(ready: boolean) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = {
    id: "p",
    index: 0,
    connected: true,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons,
  };
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("navigator", { getGamepads: () => [pad] });
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const hub = createInputHub("gamepad");
  hub.setEnabled(true);
  const seen: string[] = [];
  hub.onAction((action) => seen.push(action.type));
  startGamepad(hub, () => ready);
  const run = (count: number, msEach = 16) => {
    for (let i = 0; i < count; i++) {
      now += msEach;
      frames.shift()?.();
    }
  };
  const y = (down: boolean) => (buttons[3] = { pressed: down, value: down ? 1 : 0 });
  return { seen, run, y };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("with no capstone ready, Y opens the bag as it goes down, however slow the frames", () => {
  const { seen, run, y } = rig(false);
  run(2);
  y(true);
  run(3, 500);
  y(false);
  run(2);
  expect(seen).toEqual(["openBag"]);
});

test("with a capstone ready, a tap of Y opens the bag as it comes up and a hold uses the capstone", () => {
  const { seen, run, y } = rig(true);
  run(2);
  y(true);
  run(3);
  expect(seen).toEqual([]);
  y(false);
  run(2);
  expect(seen).toEqual(["openBag"]);
  y(true);
  run(30);
  y(false);
  run(2);
  expect(seen).toEqual(["openBag", "capstone"]);
});
