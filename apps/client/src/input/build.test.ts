import { describe, expect, test } from "vitest";
import { VIEW_HOLD_MS, createViewButton, inBuild } from "./gamepad";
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

  test("the pad's shoulders take back and turn only in build mode, and the right stick picks there", () => {
    expect(inBuild({ type: "undo" }, false)).toBeNull();
    expect(inBuild({ type: "rotate" }, false)).toBeNull();
    expect(inBuild({ type: "undo" }, true)).toEqual({ type: "undo" });
    expect(inBuild({ type: "rotate" }, true)).toEqual({ type: "rotate" });
    expect(inBuild({ type: "lookUp" }, false)).toEqual({ type: "lookUp" });
    expect(inBuild({ type: "lookUp" }, true)).toEqual({ type: "pickBlock" });
    expect(inBuild({ type: "openBag" }, true)).toEqual({ type: "openBag" });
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
});
