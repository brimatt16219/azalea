import { describe, expect, test, vi } from "vitest";
import { readWorldPad } from "./gamepad";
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

  test("sticks have a dead zone, the aim stick a smaller one", () => {
    expect(readWorldPad(pad([0.4, -0.9, 0.4, 0.2]))).toMatchObject({
      dx: 0,
      dy: -0.9,
      aimX: 0.4,
      aimY: 0,
    });
  });

  test("RT breaks when pulled part of the way, LB leaps (and takes back in build mode), the rest are presses", () => {
    const now = readWorldPad(pad([0, 0, 0, 0], [0, 4, 15], { 7: 0.6 }));
    expect(now.primary).toBe(true);
    expect(now.leap).toBe(true);
    expect(now.pressed).toEqual([0, 4, 15]);
    expect(readWorldPad(pad([0, 0, 0, 0], [], { 7: 0.2 })).primary).toBe(false);
  });

  test("X is chat, RB turns and a click of the right stick looks up; View is read on its own", () => {
    const now = readWorldPad(pad([0, 0, 0, 0], [2, 5, 8, 11]));
    expect(now.pressed).toEqual([2, 5, 11]);
    expect(now.view).toBe(true);
  });
});
