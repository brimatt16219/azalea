import type { HeldInput } from "../game/prediction";

/** The device a player is using right now. The HUD shows its glyphs (12). */
export type Device = "keyboard" | "touch" | "gamepad";

/** Things that happen once per press (12). Held things are read as state instead. */
export type InputAction =
  | { type: "secondary" }
  | { type: "layerUp" }
  | { type: "layerDown" }
  | { type: "hotbar"; slot: number }
  | { type: "hotbarNext" }
  | { type: "hotbarPrev" }
  | { type: "openBag" }
  | { type: "openChat" }
  | { type: "openAlmanac" }
  /** Tell me about the thing in hand. */
  | { type: "lookUp" }
  | { type: "menu" };

/**
 * Where the player points. A point on the screen (mouse, a finger on the
 * world), a direction away from the character (the right stick), or nothing,
 * which means "whatever is in front of me".
 */
export type Aim =
  | { kind: "point"; x: number; y: number }
  | { kind: "stick"; dx: number; dy: number }
  | { kind: "front" };

interface Held {
  dx: number;
  dy: number;
  leap: boolean;
  primary: boolean;
}

const REST: Held = { dx: 0, dy: 0, leap: false, primary: false };
const sign = (value: number): -1 | 0 | 1 => (value < 0 ? -1 : value > 0 ? 1 : 0);

/**
 * The action layer (docs/20-milestone-v0.1-spec.md, 12). Devices write what
 * the player is doing in here, and the game and the screens read it from
 * here. Nothing else ever reads a device.
 */
export interface InputHub {
  /** Movement and leap, summed over the devices. */
  held(): HeldInput;
  /** True while the break button is down. */
  primary(): boolean;
  aim(): Aim;
  device(): Device;
  /** False while a menu or a screen covers the world: everything rests. */
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;

  /** For devices. Only the fields given change. */
  hold(device: Device, state: Partial<Held>): void;
  point(device: Device, aim: Aim): void;
  press(device: Device, action: InputAction): void;

  onAction(listener: (action: InputAction) => void): () => void;
  onDevice(listener: (device: Device) => void): () => void;
}

export function createInputHub(first: Device = "keyboard"): InputHub {
  const held = new Map<Device, Held>();
  let aim: Aim = { kind: "front" };
  let device = first;
  let enabled = false;
  const actionListeners = new Set<(action: InputAction) => void>();
  const deviceListeners = new Set<(device: Device) => void>();

  const used = (next: Device) => {
    if (next === device) return;
    device = next;
    for (const listener of [...deviceListeners]) listener(device);
  };

  return {
    held() {
      let dx = 0;
      let dy = 0;
      let leap = false;
      if (enabled) {
        for (const state of held.values()) {
          dx += state.dx;
          dy += state.dy;
          leap ||= state.leap;
        }
      }
      return { dx: sign(dx), dy: sign(dy), leap };
    },
    primary: () => enabled && [...held.values()].some((state) => state.primary),
    aim: () => aim,
    device: () => device,
    get enabled() {
      return enabled;
    },
    setEnabled(next) {
      enabled = next;
      // A key let go while a menu was open never tells us. Start from rest.
      if (!next) held.clear();
    },

    hold(from, state) {
      if (!enabled) return;
      const next = { ...(held.get(from) ?? REST), ...state };
      held.set(from, next);
      if (next.dx !== 0 || next.dy !== 0 || next.leap || next.primary) used(from);
    },
    point(from, next) {
      aim = next;
      if (next.kind !== "front") used(from);
    },
    press(from, action) {
      used(from);
      if (!enabled) return;
      for (const listener of [...actionListeners]) listener(action);
    },

    onAction(listener) {
      actionListeners.add(listener);
      return () => {
        actionListeners.delete(listener);
      };
    },
    onDevice(listener) {
      deviceListeners.add(listener);
      return () => {
        deviceListeners.delete(listener);
      };
    },
  };
}
