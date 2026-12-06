import type { HeldInput } from "../game/prediction";
import type { InputAction, InputHub } from "./hub";

/**
 * What the player is holding down right now, whatever device it came from.
 * The game layer reads this and never a device (docs/20-milestone-v0.1-spec.md, 12).
 */
export interface MoveSource {
  held(): HeldInput;
}

const MOVE_KEYS: Record<string, readonly [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const LEAP_KEYS = new Set(["ShiftLeft", "ShiftRight"]);

/** Keys that do one thing per press. */
const PRESS_KEYS: Record<string, InputAction> = {
  KeyE: { type: "secondary" },
  KeyQ: { type: "layerUp" },
  KeyZ: { type: "layerDown" },
  Tab: { type: "openBag" },
  KeyI: { type: "openBag" },
  Enter: { type: "openChat" },
  KeyJ: { type: "openAlmanac" },
  KeyR: { type: "lookUp" },
  KeyB: { type: "buildMode" },
  Escape: { type: "menu" },
};

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Keyboard and mouse (12): WASD or the arrows, Shift to leap, the mouse to
 * aim, left button to break, right button or E to place and use, Q and Z for
 * layers, 1 to 9 and the wheel for the hotbar, Tab or I for the bag, Enter to
 * chat, J for the Almanac, R to look up the thing in hand (to rotate in build
 * mode), B for build mode, Ctrl+Z to undo, the middle button to pick, Esc for the menu. `world` is the element the game is drawn in: only
 * the mouse over it counts, never over a button of the HUD.
 */
export function startKeyboardMouse(hub: InputHub, target: Window, world: HTMLElement): () => void {
  const down = new Set<string>();

  const sync = () => {
    let dx = 0;
    let dy = 0;
    for (const code of down) {
      const move = MOVE_KEYS[code];
      if (!move) continue;
      dx += move[0];
      dy += move[1];
    }
    hub.hold("keyboard", { dx, dy, leap: [...LEAP_KEYS].some((code) => down.has(code)) });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!hub.enabled || isTyping(event.target)) return;
    // Ctrl+Z (Cmd+Z on a Mac) takes back the last placement (v0.3 spec, 12).
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.code === "KeyZ") {
      if (!event.repeat) hub.press("keyboard", { type: "undo" });
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVE_KEYS || LEAP_KEYS.has(event.code)) {
      down.add(event.code);
      sync();
      // The arrows would scroll the page otherwise.
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    const digit = /^Digit([1-9])$/.exec(event.code);
    const action: InputAction | undefined = digit
      ? { type: "hotbar", slot: Number(digit[1]) - 1 }
      : PRESS_KEYS[event.code];
    if (!action) return;
    // R looks up the thing in hand, and turns the block to place in build mode.
    hub.press("keyboard", action.type === "lookUp" && hub.build().on ? { type: "rotate" } : action);
    // Tab would walk the focus off the game, and Enter would press whatever has it.
    event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (!down.delete(event.code)) return;
    sync();
  };
  // A key released while the window is elsewhere never sends keyup.
  const release = () => {
    down.clear();
    hub.hold("keyboard", { dx: 0, dy: 0, leap: false, primary: false });
  };

  const isMouse = (event: PointerEvent) => event.pointerType === "mouse";
  const onPointerMove = (event: PointerEvent) => {
    if (isMouse(event))
      hub.point("keyboard", { kind: "point", x: event.clientX, y: event.clientY });
  };
  const onPointerDown = (event: PointerEvent) => {
    if (!isMouse(event)) return;
    hub.point("keyboard", { kind: "point", x: event.clientX, y: event.clientY });
    if (event.button === 0) hub.hold("keyboard", { primary: true });
    if (event.button === 2) hub.press("keyboard", { type: "secondary" });
    if (event.button === 1) {
      // The middle button picks the block aimed at, and would start the browser's autoscroll.
      event.preventDefault();
      hub.press("keyboard", { type: "pickBlock" });
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (isMouse(event) && event.button === 0) hub.hold("keyboard", { primary: false });
  };
  const onContextMenu = (event: Event) => event.preventDefault();
  const onWheel = (event: WheelEvent) => {
    if (event.deltaY === 0) return;
    hub.press("keyboard", { type: event.deltaY > 0 ? "hotbarNext" : "hotbarPrev" });
  };

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  target.addEventListener("blur", release);
  world.addEventListener("pointermove", onPointerMove);
  world.addEventListener("pointerdown", onPointerDown);
  target.addEventListener("pointerup", onPointerUp);
  world.addEventListener("contextmenu", onContextMenu);
  world.addEventListener("wheel", onWheel, { passive: true });

  return () => {
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("keyup", onKeyUp);
    target.removeEventListener("blur", release);
    world.removeEventListener("pointermove", onPointerMove);
    world.removeEventListener("pointerdown", onPointerDown);
    target.removeEventListener("pointerup", onPointerUp);
    world.removeEventListener("contextmenu", onContextMenu);
    world.removeEventListener("wheel", onWheel);
  };
}
