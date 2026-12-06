/**
 * Which app the client runs in (11.3). The web build, the Capacitor shell on
 * a phone, or the Tauri shell on a desktop all load the same bundle, and only
 * the adapters in this folder tell them apart. Plugins for a shell are loaded
 * only inside that shell, so the web build never fetches them.
 */
export type Shell = "web" | "android" | "ios" | "desktop";

/** The parts of the global scope the shells leave behind. */
export interface ShellGlobals {
  Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  __TAURI_INTERNALS__?: unknown;
}

export function detectShell(scope: ShellGlobals = globalThis as ShellGlobals): Shell {
  const capacitor = scope.Capacitor;
  if (capacitor?.isNativePlatform?.()) {
    return capacitor.getPlatform?.() === "ios" ? "ios" : "android";
  }
  if (scope.__TAURI_INTERNALS__ !== undefined) return "desktop";
  return "web";
}

/** Where Google sends a shell back after sign-in (section 9). Added to Supabase's redirect list. */
export const AUTH_DEEP_LINK = "azalea://auth";

/** The shell this client runs in, read once at startup. */
export const shell: Shell = detectShell();

/** True inside a phone or desktop shell, where a page refresh cannot fetch a newer game. */
export const inShell = shell !== "web";

/** True inside a Capacitor shell. */
export const onPhone = shell === "android" || shell === "ios";

/**
 * What a deep link back from sign-in carries: a PKCE code to trade for a
 * session, or the reason it failed. Anything that is not `azalea://auth` is
 * not ours and gives null.
 */
export function readAuthLink(url: string): { code: string } | { error: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  // `azalea://auth?code=...` parses with "auth" as the host on every engine we run on.
  const target = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, "");
  if (target !== AUTH_DEEP_LINK) return null;
  // Supabase puts an error in the query, or in the fragment for some providers.
  const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const error =
    parsed.searchParams.get("error_description") ??
    parsed.searchParams.get("error") ??
    fragment.get("error_description") ??
    fragment.get("error");
  if (error) return { error };
  const code = parsed.searchParams.get("code");
  return code ? { code } : null;
}
