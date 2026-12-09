import { describe, expect, test } from "vitest";
import { resolve } from "./bindings";
import { VIEW_HOLD_MS, createBagButton, createViewButton, padPress } from "./gamepad";
import { createInputHub, type BuildState } from "./hub";

/** Build mode in the action layer (docs/24-milestone-v0.3-spec.md, 11.2 and 12). */
describe("build mode in the action layer", () => {
  test("its state starts off and tells listeners only of real changes", () => {
    const hub = createInputHub();
    hub.setEnabled(true);
    const heard: BuildState[] = [];
    hub.onBuild((state) => heard.push(state));
    expect(hub.build()).toEqual({ on: false, tool: "single", facing: "s" });
    hub.setBuild({ on: true });
    hub.setBuild({ on: true });
    hub.setBuild({ tool: "line", facing: "e" });
    expect(heard).toEqual([
      { on: true, tool: "single", facing: "s" },
      { on: true, tool: "line", facing: "e" },
    ]);
  });

  test("leaping rests while build mode is on, so a drag cannot carry anyone off the edge", () => {
    const hub = createInputHub();
    hub.setEnabled(true);
    hub.hold("gamepad", { leap: true });
    expect(hub.held().leap).toBe(true);
    hub.setBuild({ on: true });
    expect(hub.held().leap).toBe(false);
  });

  test("the pad's shoulders take back and turn blocks in build mode, and the right stick picks there", () => {
    const pad = resolve("pad", {});
    // LB leaps outside build mode, which is held state and no press.
    expect(padPress(pad, 4, false)).toBeNull();
    // RB turns the view while playing (issue #233).
    expect(padPress(pad, 5, false)).toEqual({ type: "turnView", way: 1 });
    expect(padPress(pad, 4, true)).toEqual({ type: "undo" });
    expect(padPress(pad, 5, true)).toEqual({ type: "rotate" });
    expect(padPress(pad, 11, false)).toEqual({ type: "lookUp" });
    expect(padPress(pad, 11, true)).toEqual({ type: "pickBlock" });
    expect(padPress(pad, 3, true)).toEqual({ type: "openBag" });
  });

  test("a tap of View opens the Almanac, and a hold turns build mode on or off once", () => {
    const view = createViewButton();
    expect(view.step(true, 0)).toBeNull();
    expect(view.step(false, 100)).toEqual({ type: "openAlmanac" });
    expect(view.step(true, 1000)).toBeNull();
    expect(view.step(true, 1000 + VIEW_HOLD_MS)).toEqual({ type: "buildMode" });
    expect(view.step(true, 2000 + VIEW_HOLD_MS)).toBeNull();
    expect(view.step(false, 3000)).toBeNull();
    // A press still down from a menu comes up without counting.
    view.step(true, 4000);
    view.hush();
    expect(view.step(false, 4100)).toBeNull();
  });

  test("a tap of the bag's button opens the bag, and a hold uses the capstone (v0.7, 12)", () => {
    const bag = createBagButton();
    expect(bag.step(true, 0)).toBeNull();
    expect(bag.step(false, 100)).toEqual({ type: "openBag" });
    expect(bag.step(true, 1000)).toBeNull();
    expect(bag.step(true, 1000 + VIEW_HOLD_MS)).toEqual({ type: "capstone" });
    expect(bag.step(false, 2000)).toBeNull();
    // In the world the button is left to the tap or hold; over a menu it still closes the bag.
    const pad = resolve("pad", {});
    expect(padPress(pad, 3, false, true)).toBeNull();
    expect(padPress(pad, 3, false)).toEqual({ type: "openBag" });
  });
});
