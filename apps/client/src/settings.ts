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
