import { shell, onPhone } from "./shell";

/**
 * Thin adapters over each shell's plugins (11.3). Every function works in a
 * plain browser too, with the web's own way or by doing nothing, so callers
 * never ask which shell they are in. Plugin modules are imported on first
 * use, and only inside their shell.
 */

/** Opens a page outside the game: the system browser in a shell, this tab on the web. */
export async function openOutside(url: string): Promise<void> {
  if (onPhone) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
  } else if (shell === "desktop") {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    globalThis.location.assign(url);
  }
}

/**
 * Calls `handler` with every deep link the shell is opened with, the one it
 * was started by included. Does nothing on the web, where a redirect simply
 * loads the page again.
 */
export async function onDeepLink(handler: (url: string) => void): Promise<void> {
  if (onPhone) {
    const { App } = await import("@capacitor/app");
    await App.addListener("appUrlOpen", ({ url }) => handler(url));
    const launch = await App.getLaunchUrl();
    if (launch?.url) handler(launch.url);
    // The sign-in page stays open behind the game on iOS until it is closed.
    if (shell === "ios") {
      const { Browser } = await import("@capacitor/browser");
      await App.addListener("appUrlOpen", () => void Browser.close());
    }
  } else if (shell === "desktop") {
    const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
    await onOpenUrl((urls) => urls.forEach(handler));
    const launch = await getCurrent();
    launch?.forEach(handler);
  }
}

/**
 * The Android back button (11.3). `handler` gets whether the page history can
 * go back and returns true when it closed something. When it closes nothing
 * and there is no history left, the app goes to the background, as Android
 * apps do. Nothing happens on any other shell.
 */
export async function onBackButton(handler: (canGoBack: boolean) => boolean): Promise<void> {
  if (shell !== "android") return;
  const { App } = await import("@capacitor/app");
  await App.addListener("backButton", ({ canGoBack }) => {
    if (!handler(canGoBack)) void App.minimizeApp();
  });
}

/** The phone shell's own keep-awake, a small plugin in the Android project (iOS adds its own with its project). */
interface KeepAwakePlugin {
  keepAwake(): Promise<void>;
  allowSleep(): Promise<void>;
}

let wakeLock: WakeLockSentinel | null = null;
let wantAwake = false;

async function requestWakeLock(): Promise<void> {
  if (!wantAwake || wakeLock || document.visibilityState !== "visible") return;
  try {
    wakeLock = (await navigator.wakeLock?.request("screen")) ?? null;
    wakeLock?.addEventListener("release", () => {
      wakeLock = null;
    });
  } catch {
    // Refused (low battery, no permission). The screen may dim, nothing else changes.
  }
}

if (!onPhone && typeof document !== "undefined") {
  // The browser drops a wake lock whenever the page is hidden. Take it again on return.
  document.addEventListener("visibilitychange", () => void requestWakeLock());
}

/**
 * Keeps the screen on while `awake` is true: in a world, so a player watching
 * a machine or waiting for a bite is not put to sleep (11.3). A phone shell
 * uses its own plugin, everything else the web's Screen Wake Lock.
 */
export async function keepAwake(awake: boolean): Promise<void> {
  wantAwake = awake;
  if (onPhone) {
    const { registerPlugin } = await import("@capacitor/core");
    const plugin = registerPlugin<KeepAwakePlugin>("KeepAwake");
    try {
      await (awake ? plugin.keepAwake() : plugin.allowSleep());
    } catch {
      // An older shell without the plugin. The screen may dim, nothing else changes.
    }
    return;
  }
  if (awake) {
    await requestWakeLock();
  } else if (wakeLock) {
    const lock = wakeLock;
    wakeLock = null;
    await lock.release();
  }
}

/** A buzz through the phone shell's haptics plugin. False when not in a phone shell. */
export async function nativeBuzz(strong: boolean): Promise<boolean> {
  if (!onPhone) return false;
  const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
  await Haptics.impact({ style: strong ? ImpactStyle.Heavy : ImpactStyle.Light });
  return true;
}
