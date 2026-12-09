/**
 * Gamepad navigation for menus: the d-pad or left stick moves focus between
 * controls, A presses the focused one, B goes back. Together with normal Tab
 * and touch behavior this is what lets every screen work on all three inputs.
 */

export type PadDirection = "prev" | "next";

export interface PadState {
  direction: PadDirection | null;
  confirm: boolean;
  back: boolean;
  /** A click of the right stick: tell me about the thing in focus. */
  lookUp: boolean;
}

/** The parts of a Gamepad we read, so tests do not need a real one. */
export interface PadLike {
  buttons: readonly { pressed: boolean }[];
  axes: readonly number[];
}

const STICK_THRESHOLD = 0.5;
const pressed = (pad: PadLike, index: number) => pad.buttons[index]?.pressed ?? false;

/** Reads a standard-mapping gamepad into menu intents. */
export function readPad(pad: PadLike): PadState {
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  const prev = pressed(pad, 12) || pressed(pad, 14) || y < -STICK_THRESHOLD || x < -STICK_THRESHOLD;
  const next = pressed(pad, 13) || pressed(pad, 15) || y > STICK_THRESHOLD || x > STICK_THRESHOLD;
  return {
    direction: prev === next ? null : prev ? "prev" : "next",
    confirm: pressed(pad, 0),
    back: pressed(pad, 1),
    lookUp: pressed(pad, 11),
  };
}

/** Only act when something changes, so holding a button does one thing, not sixty per second. */
export function padEdges(previous: PadState, current: PadState): PadState {
  return {
    direction: current.direction !== previous.direction ? current.direction : null,
    confirm: current.confirm && !previous.confirm,
    back: current.back && !previous.back,
    lookUp: current.lookUp && !previous.lookUp,
  };
}

/** Index of the control that should get focus next. Wraps around at both ends. */
export function nextFocusIndex(current: number, count: number, direction: PadDirection): number {
  if (count <= 0) return -1;
  if (current < 0) return direction === "next" ? 0 : count - 1;
  return (current + (direction === "next" ? 1 : -1) + count) % count;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/**
 * Starts polling gamepads. Returns a function that stops it. `paused` is
 * asked every frame: while it says true (the pad is steering the character)
 * nothing is done, and buttons already down are not counted when it ends.
 */
export function startGamepadFocus(
  onBack: () => void,
  paused: () => boolean = () => false,
  onLookUp: () => void = () => undefined,
): () => void {
  let previous: PadState = { direction: null, confirm: false, back: false, lookUp: false };
  let frame = 0;

  const tick = () => {
    frame = requestAnimationFrame(tick);
    const pad = navigator.getGamepads?.().find((p) => p !== null);
    if (!pad) return;

    const current = readPad(pad);
    const edges = padEdges(previous, current);
    previous = current;
    if (paused()) return;

    if (edges.direction) {
      const controls = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const index = controls.indexOf(document.activeElement as HTMLElement);
      controls[nextFocusIndex(index, controls.length, edges.direction)]?.focus();
    }
    if (edges.confirm && document.activeElement instanceof HTMLElement) {
      document.activeElement.click();
    }
    if (edges.back) onBack();
    if (edges.lookUp) onLookUp();
  };

  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
