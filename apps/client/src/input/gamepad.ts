import type { PadLike } from "./gamepadFocus";
import type { InputAction, InputHub } from "./hub";

const STICK_THRESHOLD = 0.5;
const AIM_THRESHOLD = 0.3;
const TRIGGER_THRESHOLD = 0.4;

/** Standard mapping button numbers (12). */
const BUTTON = {
  a: 0,
  x: 2,
  y: 3,
  lb: 4,
  rt: 7,
  view: 8,
  start: 9,
  rightStick: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

const PRESSES: readonly (readonly [number, InputAction])[] = [
  [BUTTON.a, { type: "secondary" }],
  [BUTTON.y, { type: "openBag" }],
  [BUTTON.x, { type: "openChat" }],
  [BUTTON.view, { type: "openAlmanac" }],
  [BUTTON.rightStick, { type: "lookUp" }],
  [BUTTON.start, { type: "menu" }],
  [BUTTON.up, { type: "layerUp" }],
  [BUTTON.down, { type: "layerDown" }],
  [BUTTON.left, { type: "hotbarPrev" }],
  [BUTTON.right, { type: "hotbarNext" }],
];

type ButtonLike = PadLike["buttons"][number] & { value?: number };
const isDown = (pad: PadLike, index: number): boolean => {
  const button: ButtonLike | undefined = pad.buttons[index];
  return (button?.pressed ?? false) || (button?.value ?? 0) > TRIGGER_THRESHOLD;
};

/** What a gamepad says right now, in the terms of the action layer. */
export function readWorldPad(pad: PadLike) {
  const push = (value: number | undefined, threshold: number) =>
    Math.abs(value ?? 0) > threshold ? (value ?? 0) : 0;
  return {
    dx: push(pad.axes[0], STICK_THRESHOLD),
    dy: push(pad.axes[1], STICK_THRESHOLD),
    aimX: push(pad.axes[2], AIM_THRESHOLD),
    aimY: push(pad.axes[3], AIM_THRESHOLD),
    leap: isDown(pad, BUTTON.lb),
    primary: isDown(pad, BUTTON.rt),
    pressed: PRESSES.filter(([index]) => isDown(pad, index)).map(([index]) => index),
  };
}

/**
 * The gamepad in the world (12): left stick to move, right stick to aim
 * inside reach (let go and the aim is what is in front), RT to break, A to
 * place and use, the d-pad for layers and the hotbar, LB to leap, Y for the
 * bag, X to chat, View (Select) for the Almanac, a click of the right stick to
 * look up the thing in hand, Start for the menu. While a menu is open the focus
 * navigation from M0 has the pad instead.
 */
export function startGamepad(hub: InputHub): () => void {
  let frame = 0;
  let before = new Set<number>();
  let aiming = false;
  let active = false;

  const tick = () => {
    frame = requestAnimationFrame(tick);
    const pad = navigator.getGamepads?.().find((entry) => entry !== null);
    if (!pad) return;
    const now = readWorldPad(pad);
    const pressed = new Set(now.pressed);
    const fresh = now.pressed.filter((index) => !before.has(index));
    // Always tracked, so a button still down from closing a menu does not fire in the world.
    before = pressed;
    if (!hub.enabled) {
      active = false;
      return;
    }

    const busy = now.dx !== 0 || now.dy !== 0 || now.leap || now.primary;
    if (busy || active) {
      hub.hold("gamepad", { dx: now.dx, dy: now.dy, leap: now.leap, primary: now.primary });
      active = busy;
    }
    if (now.aimX !== 0 || now.aimY !== 0) {
      hub.point("gamepad", { kind: "stick", dx: now.aimX, dy: now.aimY });
      aiming = true;
    } else if (aiming) {
      hub.point("gamepad", { kind: "front" });
      aiming = false;
    }
    for (const [index, action] of PRESSES) {
      if (fresh.includes(index)) {
        // Whoever presses a pad button wants the aim of the pad, not of a mouse left lying.
        if (hub.device() !== "gamepad" && !aiming) hub.point("gamepad", { kind: "front" });
        hub.press("gamepad", action);
      }
    }
  };

  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
