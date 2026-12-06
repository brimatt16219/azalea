import type { AuthClient } from "./auth";

const STORAGE_KEY = "azalea-dev-token";

/**
 * Sign-in for local tests: guest tokens come from the in-memory dev server
 * (DEV_AUTH=local), so no real accounts are made. Only used when the build sets
 * VITE_DEV_AUTH=true. The live server has no such endpoint and would refuse
 * these tokens anyway.
 */
export function createDevAuth(serverUrl: string): AuthClient {
  return {
    signsInOutside: false,
    getAccessToken: () => Promise.resolve(localStorage.getItem(STORAGE_KEY)),
    async signInAsGuest() {
      try {
        const response = await fetch(`${serverUrl}/dev/guest`, { method: "POST" });
        const body: unknown = await response.json();
        const token =
          typeof body === "object" && body !== null && "token" in body ? body.token : null;
        if (!response.ok || typeof token !== "string") return false;
        localStorage.setItem(STORAGE_KEY, token);
        return true;
      } catch {
        return false;
      }
    },
    signInWithGoogle: () => Promise.resolve(false),
    linkGoogle: () => Promise.resolve(false),
    signOut: () => {
      localStorage.removeItem(STORAGE_KEY);
      return Promise.resolve();
    },
    onReturn: () => undefined,
  };
}
