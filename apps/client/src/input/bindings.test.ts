import { describe, expect, test } from "vitest";
import { actionAt, keyInput, rebind, resetDevice, resolve } from "./bindings";
import { onStickSide } from "./touch";

/** Remapping (docs/24-milestone-v0.3-spec.md, 12). */
describe("bindings", () => {
  test("with nothing remapped, every action has its defaults", () => {
    const keys = resolve("key", {});
    expect(keys.get("moveUp")).toEqual(["KeyW", "ArrowUp"]);
    expect(actionAt("key", keys, "KeyR", false)).toBe("lookUp");
    expect(actionAt("key", keys, "KeyR", true)).toBe("rotate");
    expect(actionAt("key", keys, "Ctrl+KeyZ", false)).toBe("undo");
    expect(actionAt("key", keys, "KeyZ", false)).toBe("layerDown");
    expect(actionAt("key", keys, "KeyP", false)).toBeNull();
    // v0.7: C uses the capstone while playing, and is free in build mode (12).
    expect(actionAt("key", keys, "KeyC", false)).toBe("capstone");
    expect(actionAt("key", keys, "KeyC", true)).toBeNull();
  });

  test("a key given to another action is no longer its default's", () => {
    const keys = resolve("key", { "key.openBag": "KeyW" });
    expect(keys.get("openBag")).toEqual(["KeyW"]);
    expect(keys.get("moveUp")).toEqual(["ArrowUp"]);
    expect(actionAt("key", keys, "KeyW", false)).toBe("openBag");
    // Tab and I are no longer the bag's.
    expect(actionAt("key", keys, "Tab", false)).toBeNull();
  });

  test("rebinding swaps with an action that would be left with nothing", () => {
    // J opens the Almanac and nothing else does. Giving J to the bag hands the bag's Tab to the Almanac.
    const next = rebind({}, "key", "openBag", "KeyJ");
    const keys = resolve("key", next);
    expect(keys.get("openBag")).toEqual(["KeyJ"]);
    expect(keys.get("openAlmanac")).toEqual(["Tab"]);
    // And back again: the Almanac had J explicitly, so it takes the old key.
    const back = rebind(next, "key", "openAlmanac", "KeyJ");
    expect(resolve("key", back).get("openBag")).toEqual(["Tab"]);
  });

  test("actions of different modes may share a button, others may not", () => {
    // RB turns in build mode only, so giving RB to leap (play only) leaves the turn alone.
    const pad = resolve("pad", rebind({}, "pad", "leap", "b5"));
    expect(pad.get("rotate")).toEqual(["b5"]);
    expect(actionAt("pad", pad, "b5", false)).toBe("leap");
    expect(actionAt("pad", pad, "b5", true)).toBe("rotate");
    // A is used everywhere, so giving A to leap moves the use button to LB.
    const swapped = resolve("pad", rebind({}, "pad", "leap", "b0"));
    expect(swapped.get("secondary")).toEqual(["b4"]);
    // LB still takes back in build mode: the mode's own action comes first.
    expect(actionAt("pad", swapped, "b4", true)).toBe("undo");
    expect(actionAt("pad", swapped, "b4", false)).toBe("secondary");
  });

  test("an action can be left unbound, and a reset puts one device back", () => {
    const keys = resolve("key", { "key.buildMode": "none" });
    expect(keys.get("buildMode")).toEqual([]);
    expect(actionAt("key", keys, "KeyB", false)).toBeNull();
    const both = { "key.buildMode": "none", "pad.leap": "b1" };
    expect(resetDevice(both, "key")).toEqual({ "pad.leap": "b1" });
  });

  test("a key with Ctrl or Cmd is a chord", () => {
    expect(keyInput({ code: "KeyZ", ctrlKey: true, metaKey: false })).toBe("Ctrl+KeyZ");
    expect(keyInput({ code: "KeyZ", ctrlKey: false, metaKey: true })).toBe("Ctrl+KeyZ");
    expect(keyInput({ code: "KeyZ", ctrlKey: false, metaKey: false })).toBe("KeyZ");
  });
});

describe("one-handed touch (12)", () => {
  test("the stick takes the left half, or the right one with the right-handed layout", () => {
    expect(onStickSide(100, 360, "both")).toBe(true);
    expect(onStickSide(300, 360, "both")).toBe(false);
    expect(onStickSide(100, 360, "left")).toBe(true);
    expect(onStickSide(300, 360, "right")).toBe(true);
    expect(onStickSide(100, 360, "right")).toBe(false);
  });

  test("the dodge roll is Space and B by default, in play only (v0.4, 6.8)", () => {
    expect(actionAt("key", resolve("key", {}), "Space", false)).toBe("dodge");
    expect(actionAt("pad", resolve("pad", {}), "b1", false)).toBe("dodge");
    // Build mode has no roll: Space does nothing there.
    expect(actionAt("key", resolve("key", {}), "Space", true)).toBeNull();
  });
});
