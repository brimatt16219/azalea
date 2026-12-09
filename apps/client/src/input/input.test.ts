import { describe, expect, test, vi } from "vitest";
import { resolve } from "./bindings";
import { padPress, readWorldPad } from "./gamepad";
import { createInputHub, type InputAction } from "./hub";

const on = () => {
  const hub = createInputHub();
  hub.setEnabled(true);
  return hub;
};

describe("the action layer (12)", () => {
  test("devices add up, and opposite pushes cancel", () => {
    const hub = on();
    hub.hold("keyboard", { dx: -1 });
    hub.hold("gamepad", { dx: -0.8, dy: 0.9 });
    expect(hub.held()).toEqual({ dx: -1, dy: 1, leap: false });
    hub.hold("touch", { dx: 40 });
    expect(hub.held().dx).toBe(1);
  });

  test("everything rests while a screen covers the world", () => {
    const hub = on();
    const heard = vi.fn<(action: InputAction) => void>();
    hub.onAction(heard);
    hub.hold("keyboard", { dx: 1, primary: true });
    hub.setEnabled(false);
    expect(hub.held()).toEqual({ dx: 0, dy: 0, leap: false });
    expect(hub.primary()).toBe(false);
    hub.press("keyboard", { type: "secondary" });
    expect(heard).not.toHaveBeenCalled();
    // A key held from before the screen does not come back by itself.
    hub.setEnabled(true);
    expect(hub.held().dx).toBe(0);
  });

  test("the device last used is told once per change", () => {
    const hub = on();
    const devices: string[] = [];
    hub.onDevice((device) => devices.push(device));
    hub.hold("gamepad", { dx: 1 });
    hub.hold("gamepad", { dx: 1 });
    hub.point("keyboard", { kind: "point", x: 1, y: 2 });
    // Falling back to "what is in front" is not using a device.
    hub.point("touch", { kind: "front" });
    hub.press("touch", { type: "openBag" });
    expect(devices).toEqual(["gamepad", "keyboard", "touch"]);
    expect(hub.aim()).toEqual({ kind: "front" });
  });

  test("a stopped listener hears nothing more", () => {
    const hub = on();
    const heard = vi.fn<(action: InputAction) => void>();
    const stop = hub.onAction(heard);
    hub.press("keyboard", { type: "hotbar", slot: 3 });
    stop();
    hub.press("keyboard", { type: "hotbar", slot: 4 });
    expect(heard).toHaveBeenCalledExactlyOnceWith({ type: "hotbar", slot: 3 });
  });
});

describe("reading a gamepad in the world (12)", () => {
  const pad = (axes: number[], down: number[] = [], values: Record<number, number> = {}) => ({
    axes,
    buttons: Array.from({ length: 17 }, (_, index) => ({
      pressed: down.includes(index),
      value: values[index] ?? 0,
    })),
  });
  const defaults = resolve("pad", {});

  test("sticks have a dead zone, the aim stick a smaller one", () => {
    expect(readWorldPad(pad([0.4, -0.9, 0.4, 0.2]), defaults)).toMatchObject({
      dx: 0,
      dy: -0.9,
      aimX: 0.4,
      aimY: 0,
    });
  });

  test("RT breaks when pulled part of the way, LB leaps, every button down is listed", () => {
    const now = readWorldPad(pad([0, 0, 0, 0], [0, 4, 15], { 7: 0.6 }), defaults);
    expect(now.primary).toBe(true);
    expect(now.leap).toBe(true);
    expect(now.down).toEqual([0, 4, 7, 15]);
    expect(readWorldPad(pad([0, 0, 0, 0], [], { 7: 0.2 }), defaults).primary).toBe(false);
  });

  test("X is chat, RB turns blocks in build mode and the view outside it, Start is the menu, and View is left to its tap or hold", () => {
    expect(padPress(defaults, 2, false)).toEqual({ type: "openChat" });
    expect(padPress(defaults, 5, false)).toEqual({ type: "turnView", way: 1 });
    expect(padPress(defaults, 5, true)).toEqual({ type: "rotate" });
    expect(padPress(defaults, 9, false)).toEqual({ type: "menu" });
    expect(padPress(defaults, 8, false)).toBeNull();
    // Held actions are read as state, never pressed.
    expect(padPress(defaults, 7, false)).toBeNull();
    expect(readWorldPad(pad([0, 0, 0, 0], [8]), defaults).view).toBe(true);
  });

  test("a remapped pad leaps with B and opens the Almanac with Y", () => {
    const remapped = resolve("pad", {
      "pad.leap": "b1",
      "pad.openAlmanac": "b3",
      "pad.openBag": "b8",
    });
    expect(readWorldPad(pad([0, 0, 0, 0], [1]), remapped).leap).toBe(true);
    expect(readWorldPad(pad([0, 0, 0, 0], [3]), remapped).view).toBe(true);
    expect(padPress(remapped, 8, false)).toEqual({ type: "openBag" });
  });
});

describe("the key that opens a screen closes it (issue #248)", () => {
  const keyboard = async () => {
    vi.stubGlobal("HTMLElement", function HTMLElement() {});
    const { startKeyboardMouse } = await import("./keyboard");
    const hub = createInputHub();
    const target = new EventTarget();
    startKeyboardMouse(
      hub,
      target as unknown as Window,
      new EventTarget() as unknown as HTMLElement,
    );
    const key = (code: string) =>
      target.dispatchEvent(
        Object.assign(new Event("keydown", { cancelable: true }), {
          code,
          key: code,
          repeat: false,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
        }),
      );
    return { hub, key };
  };

  test("with a screen open, only what opens a screen reaches the toggle listener", () => {
    const hub = createInputHub();
    const toggled = vi.fn<(action: InputAction) => void>();
    const heard = vi.fn<(action: InputAction) => void>();
    hub.onToggle(toggled);
    hub.onAction(heard);
    hub.press("keyboard", { type: "openBag" });
    hub.press("keyboard", { type: "menu" });
    hub.press("keyboard", { type: "openAlmanac" });
    hub.press("keyboard", { type: "secondary" });
    expect(toggled.mock.calls.map(([action]) => action.type)).toEqual([
      "openBag",
      "menu",
      "openAlmanac",
    ]);
    expect(heard).not.toHaveBeenCalled();
    // In the world they open things as before, and the toggle listener hears nothing.
    hub.setEnabled(true);
    hub.press("keyboard", { type: "openBag" });
    expect(heard).toHaveBeenCalledExactlyOnceWith({ type: "openBag" });
    expect(toggled).toHaveBeenCalledTimes(3);
  });

  test("Tab and J toggle on a keyboard, Escape is left to the screen, and other keys rest", async () => {
    const { hub, key } = await keyboard();
    const toggled = vi.fn<(action: InputAction) => void>();
    hub.onToggle(toggled);
    key("Tab");
    key("KeyI");
    key("Escape");
    key("KeyJ");
    key("KeyW");
    key("KeyE");
    expect(toggled.mock.calls.map(([action]) => action.type)).toEqual([
      "openBag",
      "openBag",
      "openAlmanac",
    ]);
    vi.unstubAllGlobals();
  });

  test("a remapped bag key toggles, and the old one no longer does", async () => {
    const { hub, key } = await keyboard();
    hub.setBindings({ "key.openBag": "KeyK" });
    const toggled = vi.fn<(action: InputAction) => void>();
    hub.onToggle(toggled);
    key("Tab");
    key("KeyK");
    expect(toggled).toHaveBeenCalledExactlyOnceWith({ type: "openBag" });
    vi.unstubAllGlobals();
  });
});
