import { z } from "zod";

const ConfigSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(2567),
  SUPABASE_URL: z.url(),
  /** The secret key. It bypasses Row Level Security, so it never leaves the server. */
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
  /** Comma separated list of sites allowed to call the HTTP endpoints. */
  CLIENT_ORIGINS: z.string().default("http://localhost:5173"),
});

export interface ServerConfig {
  port: number;
  supabaseUrl: string;
  supabaseSecretKey: string;
  clientOrigins: string[];
}

/** Reads settings from the environment. Fails loudly at start, never later. */
export function loadConfig(env: Record<string, string | undefined>): ServerConfig {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    // Names only: a value could be a secret.
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Missing or invalid environment variables: ${names.join(", ")}`);
  }
  return {
    port: parsed.data.PORT,
    supabaseUrl: parsed.data.SUPABASE_URL.replace(/\/+$/, ""),
    supabaseSecretKey: parsed.data.SUPABASE_SECRET_KEY,
    clientOrigins: parsed.data.CLIENT_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  };
}
