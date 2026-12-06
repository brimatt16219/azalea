import { createClient } from "@supabase/supabase-js";
import type { ClientConfig } from "../config";
import { onDeepLink, openOutside } from "../platform/native";
import { AUTH_DEEP_LINK, inShell, readAuthLink } from "../platform/shell";

/** Signing in and out. Supabase sits behind this so stores can be tested without it. */
export interface AuthClient {
  /**
   * True when Google sign-in opens outside the game and the game stays as it
   * is (a shell), false when the page itself leaves for Google (the web).
   */
  readonly signsInOutside: boolean;
  /** A fresh access token, or null when nobody is signed in. */
  getAccessToken(): Promise<string | null>;
  /** Makes a guest account on this device. True if it worked. */
  signInAsGuest(): Promise<boolean>;
  /** Leaves for Google, then comes back signed in. False if it could not start. */
  signInWithGoogle(): Promise<boolean>;
  /** Attaches Google to the current guest account, keeping everything they have. */
  linkGoogle(): Promise<boolean>;
  signOut(): Promise<void>;
  /**
   * Calls `done` each time a sign-in that left the game comes back (a shell's
   * deep link): true when it worked. Never called on the web.
   */
  onReturn(done: (ok: boolean) => void): void;
}

export function createSupabaseAuth(config: ClientConfig): AuthClient {
  // The publishable key is public by design. Row Level Security is what protects data.
  // A shell gets the code flow: the deep link carries a code, never a token (section 9).
  const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: inShell ? { flowType: "pkce", detectSessionInUrl: false } : {},
  });
  const redirectTo = () => (inShell ? AUTH_DEEP_LINK : window.location.href);

  /** On the web the page leaves. In a shell the system browser opens and the game stays. */
  async function goTo(start: Promise<{ data: { url: string | null }; error: unknown }>) {
    const { data, error } = await start;
    if (error !== null) return false;
    if (inShell) {
      if (!data.url) return false;
      await openOutside(data.url);
    }
    return true;
  }

  return {
    signsInOutside: inShell,
    async getAccessToken() {
      // getSession refreshes an expired token before handing it over.
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },
    async signInAsGuest() {
      const { error } = await supabase.auth.signInAnonymously();
      return error === null;
    },
    signInWithGoogle: () =>
      goTo(
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: redirectTo(), skipBrowserRedirect: inShell },
        }),
      ),
    linkGoogle: () =>
      goTo(
        supabase.auth.linkIdentity({
          provider: "google",
          options: { redirectTo: redirectTo(), skipBrowserRedirect: inShell },
        }),
      ),
    async signOut() {
      await supabase.auth.signOut({ scope: "local" });
    },
    onReturn(done) {
      void onDeepLink((url) => {
        const link = readAuthLink(url);
        if (!link) return;
        if ("error" in link) {
          done(false);
          return;
        }
        supabase.auth.exchangeCodeForSession(link.code).then(
          ({ error }) => done(error === null),
          () => done(false),
        );
      });
    },
  };
}
