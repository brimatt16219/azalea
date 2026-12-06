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
