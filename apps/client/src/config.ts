/** Public settings from the build environment. Nothing secret ever belongs here (rule 8). */
export interface ClientConfig {
  supabaseUrl: string;
  supabasePublishableKey: string;
  serverUrl: string;
  googleSignIn: boolean;
  /** Local tests only: sign in through the in-memory dev server instead of Supabase. */
  devAuth: boolean;
}

export function readConfig(env: Record<string, string | boolean | undefined>): ClientConfig {
  const text = (name: string): string => {
    const value = env[name];
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`${name} is not set. Copy apps/client/.env.example to .env.local.`);
    }
    return value;
  };
  const key = text("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (!key.startsWith("sb_publishable_")) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY must be the publishable key.");
  }
  const server = env["VITE_SERVER_URL"];
  return {
    supabaseUrl: text("VITE_SUPABASE_URL").replace(/\/+$/, ""),
    supabasePublishableKey: key,
    serverUrl: (typeof server === "string" && server ? server : "http://localhost:2567").replace(
      /\/+$/,
      "",
    ),
    googleSignIn: env["VITE_GOOGLE_SIGN_IN"] === "true",
    devAuth: env["VITE_DEV_AUTH"] === "true",
  };
}
