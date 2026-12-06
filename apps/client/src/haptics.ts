/** A short buzz where the device has one (11.1). Phones in a browser use the vibration API; others do nothing. */
export type HapticKind = "light" | "strong";

const PATTERN: Record<HapticKind, number> = { light: 15, strong: 40 };

export function haptic(kind: HapticKind): void {
  try {
    globalThis.navigator?.vibrate?.(PATTERN[kind]);
  } catch {
    // Some browsers refuse without a recent tap. A missed buzz changes nothing.
  }
}
