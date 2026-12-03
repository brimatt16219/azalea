import { createClient } from "@supabase/supabase-js";
import type { ClientConfig } from "../config";

/** Signing in and out. Supabase sits behind this so stores can be tested without it. */
export interface AuthClient {
  /** A fresh access token, or null when nobody is signed in. */
  getAccessToken(): Promise<string | null>;
  /** Makes a guest account on this device. True if it worked. */
  signInAsGuest(): Promise<boolean>;
  /** Leaves the page for Google, then comes back signed in. False if it could not start. */
  signInWithGoogle(): Promise<boolean>;
  /** Attaches Google to the current guest account, keeping everything they have. */
  linkGoogle(): Promise<boolean>;
  signOut(): Promise<void>;
}

export function createSupabaseAuth(config: ClientConfig): AuthClient {
  // The publishable key is public by design. Row Level Security is what protects data.
  const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey);
  const redirectTo = () => window.location.href;

  return {
    async getAccessToken() {
      // getSession refreshes an expired token before handing it over.
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },
    async signInAsGuest() {
      const { error } = await supabase.auth.signInAnonymously();
      return error === null;
    },
    async signInWithGoogle() {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: redirectTo() },
      });
      return error === null;
    },
    async linkGoogle() {
      const { error } = await supabase.auth.linkIdentity({
        provider: "google",
        options: { redirectTo: redirectTo() },
      });
      return error === null;
    },
    async signOut() {
      await supabase.auth.signOut({ scope: "local" });
    },
  };
}
