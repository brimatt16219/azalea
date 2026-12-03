import { defineConfig } from "@playwright/test";

// Ports of their own, so a smoke run does not collide with `pnpm dev`.
const CLIENT_PORT = 5183;
const SERVER_PORT = 2577;
const CLIENT_URL = `http://localhost:${CLIENT_PORT}`;
const SERVER_URL = `http://localhost:${SERVER_PORT}`;

/**
 * Runs the real client against the in-memory server with local test sign-in.
 * No network, no secrets, no accounts made anywhere.
 */
export default defineConfig({
  testDir: "tests",
  // One at a time: two worlds drawn without a graphics card starve each other.
  workers: 1,
  // The world is drawn without a graphics card here, which is slow going.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["github"], ["list"]] : "list",
  use: { baseURL: CLIENT_URL, trace: "retain-on-failure" },
  webServer: [
    {
      command: "pnpm --filter @azalea/server exec tsx src/devMemory.ts",
      url: `${SERVER_URL}/health`,
      env: { DEV_AUTH: "local", PORT: String(SERVER_PORT), CLIENT_ORIGINS: CLIENT_URL },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // --bypass-lock lets this run beside a `pnpm dev` that is already open.
      command: `pnpm --filter @azalea/client dev --port ${CLIENT_PORT} --bypass-lock`,
      url: CLIENT_URL,
      env: {
        VITE_DEV_AUTH: "true",
        VITE_SERVER_URL: SERVER_URL,
        // Required by the client's settings check, unused with local sign-in.
        VITE_SUPABASE_URL: "http://localhost:1",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_smoke",
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
