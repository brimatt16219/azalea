import type { HeldInput } from "../game/prediction";

/**
 * What the player is holding down right now, whatever device it came from.
 * The game layer reads this and never a device (docs/20-milestone-v0.1-spec.md, 12).
 */
export interface MoveSource {
  held(): HeldInput;
}

export interface KeyboardInput extends MoveSource {
  /** Off while a menu is open, so typing and menu keys never move the character. */
  setEnabled(enabled: boolean): void;
  stop(): void;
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

const sign = (value: number): -1 | 0 | 1 => (value < 0 ? -1 : value > 0 ? 1 : 0);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Movement from the keyboard: WASD or the arrows, Shift to leap. */
export function startKeyboard(target: Window): KeyboardInput {
  const down = new Set<string>();
  let enabled = false;

  const onKeyDown = (event: KeyboardEvent) => {
    if (!enabled || isTyping(event.target)) return;
    if (!(event.code in MOVE_KEYS) && !LEAP_KEYS.has(event.code)) return;
    down.add(event.code);
    // The arrows would scroll the page otherwise.
    event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => down.delete(event.code);
  // A key released while the window is elsewhere never sends keyup.
  const release = () => down.clear();

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  target.addEventListener("blur", release);

  return {
    held() {
      let dx = 0;
      let dy = 0;
      for (const code of down) {
        const move = MOVE_KEYS[code];
        if (!move) continue;
        dx += move[0];
        dy += move[1];
      }
      return {
        dx: sign(dx),
        dy: sign(dy),
        leap: [...LEAP_KEYS].some((code) => down.has(code)),
      };
    },
    setEnabled(next) {
      enabled = next;
      if (!next) release();
    },
    stop() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
      target.removeEventListener("blur", release);
    },
  };
}
