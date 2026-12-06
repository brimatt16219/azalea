import { touchHand, type TouchHand } from "../settings";
import type { InputHub } from "./hub";

/** The stick as the HUD draws it: where the thumb went down, and where it is now. */
export interface StickView {
  x: number;
  y: number;
  knobX: number;
  knobY: number;
}

/** A finger that moves less than this has not started to drag. */
const DRAG_PX = 12;
/** A finger that rests this long on a tile is holding it (break). */
const HOLD_MS = 300;
/** How far the knob travels from where the thumb went down. */
export const STICK_RADIUS = 40;
/** The stick does nothing this close to its middle. */
const DEAD_ZONE = 0.35;

type Finger =
  | { role: "undecided"; x: number; y: number; timer: number; stickSide: boolean }
  | { role: "stick"; x: number; y: number }
  | { role: "aim" }
  | { role: "hold" };

/**
 * Whether a finger at `x` is on the stick's half: the left one, or the right
 * one in the right-handed layout (12), where the stick and the buttons share
 * one side.
 */
export function onStickSide(x: number, width: number, hand: TouchHand = touchHand()): boolean {
  return hand === "right" ? x >= width / 2 : x < width / 2;
}

/**
 * Touch on the world (12). A finger on the stick's half that drags becomes the
 * stick, right under the thumb (the left half, or the right with the
 * right-handed layout). Anywhere, a tap uses or places on the tile under it,
 * and a finger that rests breaks it. Dragging on the other half
 * moves the aim, or in build mode with the line or rectangle tool draws a
 * stroke. The round buttons of the HUD do the rest.
 */
export function startTouch(
  hub: InputHub,
  world: HTMLElement,
  onStick: (stick: StickView | null) => void,
): () => void {
  const fingers = new Map<number, Finger>();

  const end = (id: number, tapped: boolean) => {
    const finger = fingers.get(id);
    if (!finger) return;
    fingers.delete(id);
    if (finger.role === "undecided") {
      clearTimeout(finger.timer);
      if (tapped) {
        hub.point("touch", { kind: "point", x: finger.x, y: finger.y });
        hub.press("touch", { type: "secondary" });
      }
    }
    if (finger.role === "stick") {
      hub.hold("touch", { dx: 0, dy: 0 });
      onStick(null);
    }
    if (finger.role === "hold") hub.hold("touch", { primary: false });
    // With no finger on the world, the aim goes back to what is in front.
    const pointing = [...fingers.values()].some((other) => other.role !== "stick");
    if (!pointing) hub.point("touch", { kind: "front" });
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== "touch" || !hub.enabled) return;
    const { clientX: x, clientY: y, pointerId: id } = event;
    const timer = window.setTimeout(() => {
      if (fingers.get(id)?.role !== "undecided") return;
      fingers.set(id, { role: "hold" });
      hub.point("touch", { kind: "point", x, y });
      hub.hold("touch", { primary: true });
    }, HOLD_MS);
    fingers.set(id, {
      role: "undecided",
      x,
      y,
      timer,
      stickSide: onStickSide(x, world.clientWidth),
    });
  };

  const onPointerMove = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const { clientX: x, clientY: y } = event;
    if (finger.role === "undecided") {
      if (Math.hypot(x - finger.x, y - finger.y) < DRAG_PX) return;
      clearTimeout(finger.timer);
      const already = [...fingers.values()].some((other) => other.role === "stick");
      const build = hub.build();
      if (finger.stickSide && !already) {
        fingers.set(event.pointerId, { role: "stick", x: finger.x, y: finger.y });
      } else if (build.on && build.tool !== "single") {
        // In build mode a drag off the stick draws a line or a rectangle from where it went down (11.2).
        fingers.set(event.pointerId, { role: "hold" });
        hub.point("touch", { kind: "point", x: finger.x, y: finger.y });
        hub.hold("touch", { primary: true });
      } else {
        fingers.set(event.pointerId, { role: "aim" });
      }
    }
    const now = fingers.get(event.pointerId);
    if (now?.role === "stick") {
      const far = Math.hypot(x - now.x, y - now.y);
      const scale = far > STICK_RADIUS ? STICK_RADIUS / far : 1;
      const knobX = (x - now.x) * scale;
      const knobY = (y - now.y) * scale;
      const push = (value: number) => (Math.abs(value) / STICK_RADIUS < DEAD_ZONE ? 0 : value);
      hub.hold("touch", { dx: push(knobX), dy: push(knobY) });
      onStick({ x: now.x, y: now.y, knobX, knobY });
    } else if (now?.role === "aim" || now?.role === "hold") {
      hub.point("touch", { kind: "point", x, y });
    }
  };

  const onPointerUp = (event: PointerEvent) => end(event.pointerId, true);
  const onPointerCancel = (event: PointerEvent) => end(event.pointerId, false);

  world.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  return () => {
    world.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
  };
}
