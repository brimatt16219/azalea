import { MINIMAP_SIZES, defaultMinimapSize, type MinimapSize } from "./ui/minimapIcons";

/** Choices that belong to this device, not to a world or a character. */
export type LightingLevel = "full" | "low";

const KEY = "azalea.lighting";
const listeners = new Set<(level: LightingLevel) => void>();

function read(): LightingLevel {
  try {
    return globalThis.localStorage?.getItem(KEY) === "low" ? "low" : "full";
  } catch {
    // Storage is off (private mode). The choice lasts until the tab closes.
    return "full";
  }
}

let level: LightingLevel = read();

/** Full: the tint of the hour, lights that glow, shaded depths. Low: the tint only (11.2). */
export function lightingLevel(): LightingLevel {
  return level;
}

export function setLightingLevel(next: LightingLevel): void {
  level = next;
  try {
    globalThis.localStorage?.setItem(KEY, next);
  } catch {
    // See above.
  }
  for (const listener of [...listeners]) listener(next);
}

export function onLightingLevel(listener: (level: LightingLevel) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const EASY_KEY = "azalea.easyMinigames";
const easyListeners = new Set<(easy: boolean) => void>();

function readEasy(): boolean {
  try {
    return globalThis.localStorage?.getItem(EASY_KEY) === "on";
  } catch {
    return false;
  }
}

let easy = readEasy();

/** Easy minigames: every timing window and zone is wider (D-079). Off by default. */
export function easyMinigames(): boolean {
  return easy;
}

export function setEasyMinigames(next: boolean): void {
  easy = next;
  try {
    globalThis.localStorage?.setItem(EASY_KEY, next ? "on" : "off");
  } catch {
    // Storage is off. The choice lasts until the tab closes.
  }
  for (const listener of [...easyListeners]) listener(next);
}

export function onEasyMinigames(listener: (easy: boolean) => void): () => void {
  easyListeners.add(listener);
  return () => {
    easyListeners.delete(listener);
  };
}

/** A choice kept on this device, told to listeners when it changes. */
function deviceSetting<T>(key: string, fallback: T, parse: (stored: string) => T | null) {
  const listeners = new Set<(value: T) => void>();
  let value: T = fallback;
  try {
    const stored = globalThis.localStorage?.getItem(key);
    if (stored !== null && stored !== undefined) value = parse(stored) ?? fallback;
  } catch {
    // Storage is off. The choice lasts until the tab closes.
  }
  return {
    get: (): T => value,
    set(next: T, stored: string): void {
      value = next;
      try {
        globalThis.localStorage?.setItem(key, stored);
      } catch {
        // See above.
      }
      for (const listener of [...listeners]) listener(next);
    },
    on(listener: (value: T) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const haptics = deviceSetting("azalea.haptics", true, (stored) => stored !== "off");

/** Buzzes on a bite, a hook, a catch and a harvest (11.1). On by default. */
export function hapticsOn(): boolean {
  return haptics.get();
}

export function setHapticsOn(next: boolean): void {
  haptics.set(next, next ? "on" : "off");
}

/**
 * The touch layout (12): `both` has the stick on the left and the buttons on
 * the right. `left` and `right` put the stick, the buttons and the build
 * tools all on one side, for one thumb.
 */
export type TouchHand = "both" | "left" | "right";

const TOUCH_HANDS: readonly TouchHand[] = ["both", "left", "right"];
const touchHandSetting = deviceSetting<TouchHand>(
  "azalea.touchHand",
  "both",
  (stored) => TOUCH_HANDS.find((hand) => hand === stored) ?? null,
);

export function touchHand(): TouchHand {
  return touchHandSetting.get();
}

export function setTouchHand(next: TouchHand): void {
  touchHandSetting.set(next, next);
}

export function onTouchHand(listener: (hand: TouchHand) => void): () => void {
  return touchHandSetting.on(listener);
}

/**
 * The last bindings used on this device (12). A character with none of its
 * own takes these, so a remap follows the player into a new world.
 */
const deviceBindings = deviceSetting<Readonly<Record<string, string>>>(
  "azalea.bindings",
  {},
  (stored) => {
    try {
      const parsed: unknown = JSON.parse(stored);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
      const entries = Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      );
      return Object.fromEntries(entries);
    } catch {
      return null;
    }
  },
);

export function lastBindings(): Readonly<Record<string, string>> {
  return deviceBindings.get();
}

export function keepBindings(bindings: Readonly<Record<string, string>>): void {
  deviceBindings.set(bindings, JSON.stringify(bindings));
}

/**
 * How many quarters the view is turned, clockwise (issue #233). Each player's
 * own, kept on this device. The world itself never turns.
 */
const viewTurnSetting = deviceSetting<0 | 1 | 2 | 3>("azalea.viewTurn", 0, (stored) => {
  const turn = Number(stored);
  return turn === 0 || turn === 1 || turn === 2 || turn === 3 ? turn : null;
});

export function viewTurn(): 0 | 1 | 2 | 3 {
  return viewTurnSetting.get();
}

export function setViewTurn(next: 0 | 1 | 2 | 3): void {
  viewTurnSetting.set(next, String(next));
}

export function onViewTurn(listener: (turn: 0 | 1 | 2 | 3) => void): () => void {
  return viewTurnSetting.on(listener);
}

/**
 * How big the minimap is (issue #249, D-306): small, medium, large or hidden.
 * Kept on this device. A narrow phone starts small.
 */
const minimapSizeSetting = deviceSetting<MinimapSize>(
  "azalea.minimapSize",
  defaultMinimapSize(typeof window === "undefined" ? 1920 : window.innerWidth),
  (stored) => MINIMAP_SIZES.find((size) => size === stored) ?? null,
);

export function minimapSize(): MinimapSize {
  return minimapSizeSetting.get();
}

export function setMinimapSize(next: MinimapSize): void {
  minimapSizeSetting.set(next, next);
}

export function onMinimapSize(listener: (size: MinimapSize) => void): () => void {
  return minimapSizeSetting.on(listener);
}

/**
 * How much of the effects play (D-316, docs/30 11.2): all of them, reduced
 * (loops stand on their first frame and one-shots show a still), or off.
 * Kept on this device, beside lighting.
 */
export const EFFECTS_LEVELS = ["full", "reduced", "off"] as const;
export type EffectsLevel = (typeof EFFECTS_LEVELS)[number];

const effectsSetting = deviceSetting<EffectsLevel>(
  "azalea.effects",
  "full",
  (stored) => EFFECTS_LEVELS.find((level) => level === stored) ?? null,
);

export function effectsLevel(): EffectsLevel {
  return effectsSetting.get();
}

export function setEffectsLevel(next: EffectsLevel): void {
  effectsSetting.set(next, next);
}

export function onEffectsLevel(listener: (level: EffectsLevel) => void): () => void {
  return effectsSetting.on(listener);
}
