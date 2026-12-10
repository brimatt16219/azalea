import type { HeldInput } from "../game/prediction";
import { actionAt, keyInput, pressOf, resolve, type BindAction } from "./bindings";
import { isToggle, type InputAction, type InputHub } from "./hub";

/**
 * What the player is holding down right now, whatever device it came from.
 * The game layer reads this and never a device (docs/20-milestone-v0.1-spec.md, 12).
 */
export interface MoveSource {
  held(): HeldInput;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

const MOVES: Partial<Record<BindAction, readonly [number, number]>> = {
  moveUp: [0, -1],
  moveDown: [0, 1],
  moveLeft: [-1, 0],
  moveRight: [1, 0],
};

/**
 * Keyboard and mouse (12), as they are before any remapping: WASD or the
 * arrows, Shift to leap, the mouse to aim, left button to break, right
 * button to place and use where the mouse is, E to use the cell faced, Q and Z for layers, 1 to 9 and the wheel for
 * the hotbar, Tab or I for the bag, Enter to chat, J for the Almanac, R to
 * look up the thing in hand (to rotate in build mode), B for build mode,
 * Ctrl+Z to undo, the middle button to pick, Esc for the menu. Every key but
 * Esc and the digits can be remapped; the mouse stays as it is. `world` is
 * the element the game is drawn in: only the mouse over it counts, never
 * over a button of the HUD.
 */
export function startKeyboardMouse(hub: InputHub, target: Window, world: HTMLElement): () => void {
  const down = new Set<string>();
  let mouseDown = false;
  let boundFrom = hub.bindings();
  let resolved = resolve("key", boundFrom);
  const actionOf = (input: string): BindAction | null => {
    if (hub.bindings() !== boundFrom) {
      boundFrom = hub.bindings();
      resolved = resolve("key", boundFrom);
    }
    return actionAt("key", resolved, input, hub.build().on);
  };

  const sync = () => {
    let dx = 0;
    let dy = 0;
    let leap = false;
    let primary = false;
    for (const code of down) {
      const action = actionOf(code);
      const move = action ? MOVES[action] : undefined;
      if (move) {
        dx += move[0];
        dy += move[1];
      }
      leap ||= action === "leap";
      primary ||= action === "primary";
    }
    hub.hold("keyboard", { dx, dy, leap, primary: primary || mouseDown });
  };
  const holds = (action: BindAction | null) =>
    action !== null && (action in MOVES || action === "leap" || action === "primary");

  const onKeyDown = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.altKey) return;
    // Escape always opens the menu, so a remap can always be undone. With a screen
    // open the screen hears it itself and steps back (a quest goes back to the graph).
    if (event.code === "Escape" && !event.ctrlKey && !event.metaKey) {
      if (!hub.enabled) return;
      if (!event.repeat) hub.press("keyboard", { type: "menu" });
      event.preventDefault();
      return;
    }
    const chord = event.ctrlKey || event.metaKey;
    const action = actionOf(keyInput(event));
    if (!hub.enabled) {
      // With a screen open, only the key that opens it does anything: it closes it (issue #248).
      const toggle = pressOf(action);
      if (toggle && isToggle(toggle)) {
        event.preventDefault();
        if (!event.repeat) hub.press("keyboard", toggle);
      }
      return;
    }
    if (!chord && holds(action)) {
      down.add(event.code);
      sync();
      // The arrows would scroll the page otherwise.
      event.preventDefault();
      return;
    }
    const digit = chord ? null : /^Digit([1-9])$/.exec(event.code);
    const bound = pressOf(action);
    // A key uses the cell we face; the right button keeps the mouse (issue 164).
    const press: InputAction | null =
      bound?.type === "secondary"
        ? { type: "secondary", front: true }
        : (bound ?? (digit ? { type: "hotbar", slot: Number(digit[1]) - 1 } : null));
    if (!press) return;
    // Tab would walk the focus off the game, Enter would press whatever has it, Ctrl+Z would undo typing.
    event.preventDefault();
    if (!event.repeat) hub.press("keyboard", press);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (!down.delete(event.code)) return;
    sync();
  };
  // A key released while the window is elsewhere never sends keyup.
  const release = () => {
    down.clear();
    mouseDown = false;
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
    if (event.button === 0) {
      mouseDown = true;
      sync();
    }
    if (event.button === 2) hub.press("keyboard", { type: "secondary" });
    if (event.button === 1) {
      // The middle button picks the block aimed at, and would start the browser's autoscroll.
      event.preventDefault();
      hub.press("keyboard", { type: "pickBlock" });
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (isMouse(event) && event.button === 0 && mouseDown) {
      mouseDown = false;
      sync();
    }
  };
  // No menu on a right click or a long press, and no dragging the canvas away as an image.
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
  world.addEventListener("dragstart", onContextMenu);
  world.addEventListener("wheel", onWheel, { passive: true });

  return () => {
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("keyup", onKeyUp);
    target.removeEventListener("blur", release);
    world.removeEventListener("pointermove", onPointerMove);
    world.removeEventListener("pointerdown", onPointerDown);
    target.removeEventListener("pointerup", onPointerUp);
    world.removeEventListener("contextmenu", onContextMenu);
    world.removeEventListener("dragstart", onContextMenu);
    world.removeEventListener("wheel", onWheel);
  };
}
