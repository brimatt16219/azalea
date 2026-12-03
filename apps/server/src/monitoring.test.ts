import { expect, test } from "vitest";
import { loadConfig } from "./config";
import { silentLogger } from "./log";
import { startMonitoring } from "./monitoring";

test("with no DSN, reporting is off and the logger is untouched", () => {
  const config = loadConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_test",
  });
  expect(config.sentryDsn).toBeNull();
  expect(startMonitoring(config, silentLogger)).toBe(silentLogger);
});
