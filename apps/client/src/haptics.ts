import { nativeBuzz } from "./platform/native";

/**
 * A short buzz where the device has one (11.1). A phone shell uses its own
 * haptics, a phone in a browser the vibration API, and others do nothing.
 */
export type HapticKind = "light" | "strong";

const PATTERN: Record<HapticKind, number> = { light: 15, strong: 40 };

function vibrate(kind: HapticKind): void {
  try {
    globalThis.navigator?.vibrate?.(PATTERN[kind]);
  } catch {
    // Some browsers refuse without a recent tap. A missed buzz changes nothing.
  }
}

export function haptic(kind: HapticKind): void {
  nativeBuzz(kind === "strong").then(
    (done) => {
      if (!done) vibrate(kind);
    },
    () => vibrate(kind),
  );
}
