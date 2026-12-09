import { PAD_MENU_BUTTON } from "@azalea/protocol";
import { actionAt, pressOf, resolve, type Resolved } from "./bindings";
import type { PadLike } from "./gamepadFocus";
import { isToggle, type InputAction, type InputHub } from "./hub";

const STICK_THRESHOLD = 0.5;
const AIM_THRESHOLD = 0.3;
const TRIGGER_THRESHOLD = 0.4;
/** View held this long turns build mode on or off. A shorter press opens the Almanac (D-091). */
export const VIEW_HOLD_MS = 400;

/** Buttons of the standard mapping (12): 17, the last being Home. */
const BUTTONS = 17;
/** Start always opens the menu, whatever is remapped. */
const START = PAD_MENU_BUTTON;

/**
 * A button that is two in one (D-091): a tap does one thing when it comes
 * up, a hold does another as soon as it has been held long enough. `step`
 * takes whether the button is down and the time, and says what happened.
 * `hush` lets a press still down from a menu come up without counting.
 */
export function createHoldButton(
  tap: InputAction,
  hold: InputAction,
): {
  step(down: boolean, nowMs: number): InputAction | null;
  hush(): void;
} {
  let since: number | null = null;
  let fired = false;
  const step = (down: boolean, nowMs: number): InputAction | null => {
    if (down) {
      since ??= nowMs;
      if (!fired && nowMs - since >= VIEW_HOLD_MS) {
        fired = true;
        return hold;
      }
      return null;
    }
    const tapped = since !== null && !fired;
    since = null;
    fired = false;
    return tapped ? tap : null;
  };
  return {
    step,
    hush() {
      since ??= 0;
      fired = true;
    },
  };
}

/** View: a tap opens the Almanac, a hold turns build mode on or off (D-091). */
export function createViewButton() {
  return createHoldButton({ type: "openAlmanac" }, { type: "buildMode" });
}

/** The bag's button (Y): a tap opens the bag, a hold uses the capstone (v0.7, 12). */
export function createBagButton() {
  return createHoldButton({ type: "openBag" }, { type: "capstone" });
}

type ButtonLike = PadLike["buttons"][number] & { value?: number };
const isDown = (pad: PadLike, index: number): boolean => {
  const button: ButtonLike | undefined = pad.buttons[index];
  return (button?.pressed ?? false) || (button?.value ?? 0) > TRIGGER_THRESHOLD;
};

const anyDown = (pad: PadLike, inputs: readonly string[] | undefined): boolean =>
  (inputs ?? []).some((input) => isDown(pad, Number(input.slice(1))));

/**
 * What a gamepad says right now, in the terms of the action layer, with the
 * character's bindings (12): the sticks, the held actions, every button
 * down, and whether the Almanac's button is down (a tap or a hold, D-091).
 */
export function readWorldPad(pad: PadLike, resolved: Resolved) {
  const push = (value: number | undefined, threshold: number) =>
    Math.abs(value ?? 0) > threshold ? (value ?? 0) : 0;
  return {
    dx: push(pad.axes[0], STICK_THRESHOLD),
    dy: push(pad.axes[1], STICK_THRESHOLD),
    aimX: push(pad.axes[2], AIM_THRESHOLD),
    aimY: push(pad.axes[3], AIM_THRESHOLD),
    leap: anyDown(pad, resolved.get("leap")),
    primary: anyDown(pad, resolved.get("primary")),
    down: Array.from({ length: BUTTONS }, (_, index) => index).filter((index) =>
      isDown(pad, index),
    ),
    view: anyDown(pad, resolved.get("openAlmanac")),
    bag: anyDown(pad, resolved.get("openBag")),
  };
}

/**
 * What a fresh press of a button does: Start opens the menu, the Almanac's
 * button is left to the tap or hold, held actions are read as state, and
 * anything else is the action bound to it in this mode.
 */
export function padPress(
  resolved: Resolved,
  button: number,
  building: boolean,
  bagHeld = false,
): InputAction | null {
  if (button === START) return { type: "menu" };
  const input = `b${button}`;
  if (resolved.get("openAlmanac")?.includes(input)) return null;
  // In the world the bag's button is a tap or a hold too (v0.7, 12); over a menu it closes the bag.
  if (bagHeld && resolved.get("openBag")?.includes(input)) return null;
  return pressOf(actionAt("pad", resolved, input, building));
}

/**
 * The gamepad in the world (12), as it is before any remapping: left stick
 * to move, right stick to aim inside reach (let go and the aim is what is in
 * front), RT to break, A to
 * place and use, the d-pad for layers and the hotbar, LB to leap, Y for the
 * bag (held for the capstone), X to chat, View (Select) for the Almanac or held for build mode, a click
 * of the right stick to look up the thing in hand, Start for the menu. In build
 * mode LB takes back, RB turns and the right stick picks (D-091). While a menu is open the focus
 * navigation from M0 has the pad instead.
 */
export function startGamepad(
  hub: InputHub,
  capstoneReady: () => boolean = () => false,
): () => void {
  let frame = 0;
  let before = new Set<number>();
  let boundFrom = hub.bindings();
  let resolved = resolve("pad", boundFrom);
  let aiming = false;
  let active = false;
  const view = createViewButton();
  const bag = createBagButton();

  const tick = () => {
    frame = requestAnimationFrame(tick);
    const pad = navigator.getGamepads?.().find((entry) => entry !== null);
    if (!pad) return;
    const bindings = hub.bindings();
    if (bindings !== boundFrom) {
      boundFrom = bindings;
      resolved = resolve("pad", bindings);
    }
    const now = readWorldPad(pad, resolved);
    const fresh = now.down.filter((index) => !before.has(index));
    // Always tracked, so a button still down from closing a menu does not fire in the world.
    before = new Set(now.down);
    if (!hub.enabled) {
      // The button that opened a screen closes it (issue #248): Start the menu, the bag's the bag.
      for (const index of fresh) {
        const action = padPress(resolved, index, false);
        if (action && isToggle(action)) hub.press("gamepad", action);
      }
      active = false;
      // A View or a bag button still down from a menu must not count as a tap when it comes up.
      view.hush();
      bag.hush();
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
    const viewed = view.step(now.view, performance.now());
    if (viewed) hub.press("gamepad", viewed);
    // Only while a capstone is ready is the bag's button two in one: otherwise a press opens the
    // bag at once, as it always did, and a slow frame can never turn a tap into a hold.
    const holds = capstoneReady();
    if (holds) {
      const bagged = bag.step(now.bag, performance.now());
      if (bagged) hub.press("gamepad", bagged);
    } else bag.hush();
    const building = hub.build().on;
    for (const index of fresh) {
      const action = padPress(resolved, index, building, holds);
      if (!action) continue;
      // Whoever presses a pad button wants the aim of the pad, not of a mouse left lying.
      if (hub.device() !== "gamepad" && !aiming) hub.point("gamepad", { kind: "front" });
      hub.press("gamepad", action);
    }
  };

  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
