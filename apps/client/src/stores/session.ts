import type { StringKey } from "@azalea/content";
import { DisplayNameSchema, isPlaceholderName, type MeResponse } from "@azalea/protocol";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiErrorKey } from "../errors";
import type { Api } from "../net/api";
import type { AuthClient } from "../net/auth";

export type SessionStatus =
  /** Finding out whether this device is already signed in. */
  | "loading"
  | "signedOut"
  /** Signed in, but still wearing the placeholder name. */
  | "needsName"
  | "ready"
  /** Signed in, but the server could not be reached. */
  | "unreachable";

export interface SessionState {
  status: SessionStatus;
  me: MeResponse | null;
  busy: boolean;
  error: StringKey | null;
  /** Call once at startup, and again to retry. */
  start(): Promise<void>;
  playAsGuest(): Promise<void>;
  signInWithGoogle(): Promise<void>;
  linkGoogle(): Promise<void>;
  /** Returns true when the name was saved. */
  saveName(name: string): Promise<boolean>;
}

export interface SessionDeps {
  auth: AuthClient;
  api: Api;
}

export function createSessionStore({ auth, api }: SessionDeps): StoreApi<SessionState> {
  return createStore<SessionState>((set, get) => {
    async function loadMe(): Promise<void> {
      const result = await api.me();
      if (result.ok) {
        const status = isPlaceholderName(result.data.displayName) ? "needsName" : "ready";
        set({ status, me: result.data, busy: false, error: null });
      } else if (result.error === "unauthorized") {
        // The saved sign-in is no longer good. Start over, gently.
        await auth.signOut();
        set({ status: "signedOut", me: null, busy: false, error: null });
      } else {
        set({ status: "unreachable", busy: false, error: apiErrorKey(result.error) });
      }
    }

    async function signIn(attempt: () => Promise<boolean>, thenLoad: boolean): Promise<void> {
      if (get().busy) return;
      set({ busy: true, error: null });
      if (!(await attempt())) {
        set({ busy: false, error: "error.signIn" });
      } else if (thenLoad) {
        await loadMe();
      } else if (auth.signsInOutside) {
        // A shell opened the system browser and the game stays. The deep link brings the result.
        set({ busy: false });
      }
      // Otherwise the page is on its way to Google and comes back signed in.
    }

    // A shell's sign-in comes back through a deep link while the game is open.
    auth.onReturn((ok) => {
      if (ok) void get().start();
      else set({ busy: false, error: "error.signIn" });
    });

    return {
      status: "loading",
      me: null,
      busy: false,
      error: null,

      async start() {
        set({ status: "loading", error: null });
        if ((await auth.getAccessToken()) === null) {
          set({ status: "signedOut" });
          return;
        }
        await loadMe();
      },

      playAsGuest: () => signIn(() => auth.signInAsGuest(), true),
      signInWithGoogle: () => signIn(() => auth.signInWithGoogle(), false),
      linkGoogle: () => signIn(() => auth.linkGoogle(), false),

      async saveName(name) {
        const parsed = DisplayNameSchema.safeParse(name);
        if (!parsed.success) {
          set({ error: name.trim().length < 2 ? "ui.name.tooShort" : "ui.name.tooLong" });
          return false;
        }
        if (get().busy) return false;
        set({ busy: true, error: null });
        const result = await api.setName(parsed.data);
        if (!result.ok) {
          set({ busy: false, error: apiErrorKey(result.error) });
          return false;
        }
        set({ status: "ready", me: result.data, busy: false });
        return true;
      },
    };
  });
}
