import { expect, test } from "vitest";
import { loadConfig } from "./config";

const good = {
  SUPABASE_URL: "https://example.supabase.co/",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};

test("reads settings and applies defaults", () => {
  expect(loadConfig(good)).toEqual({
    port: 2567,
    supabaseUrl: "https://example.supabase.co",
    supabaseSecretKey: "sb_secret_test",
    clientOrigins: ["http://localhost:5173"],
    sentryDsn: null,
    release: "dev",
    devTools: false,
  });
  const custom = loadConfig({
    ...good,
    PORT: "8080",
    CLIENT_ORIGINS: "https://a.test, https://b.test",
  });
  expect(custom.port).toBe(8080);
  expect(custom.clientOrigins).toEqual(["https://a.test", "https://b.test"]);
  // Dev tools only with exactly "1" (D-086).
  expect(loadConfig({ ...good, DEV_TOOLS: "1" }).devTools).toBe(true);
  expect(loadConfig({ ...good, DEV_TOOLS: "true" }).devTools).toBe(false);
});

test("a missing or wrong-looking secret stops the server, without printing it", () => {
  expect(() => loadConfig({ SUPABASE_URL: good.SUPABASE_URL })).toThrow("SUPABASE_SECRET_KEY");
  const publishable = { ...good, SUPABASE_SECRET_KEY: "sb_publishable_oops" };
  expect(() => loadConfig(publishable)).toThrow("SUPABASE_SECRET_KEY");
  expect(() => loadConfig(publishable)).not.toThrow("sb_publishable_oops");
});
