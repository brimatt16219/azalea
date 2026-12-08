import { defineConfig } from "vitest/config";

// Some tests validate the whole of content several times over, which grows with
// every island; on a busy machine that passes the default of 5 seconds.
export default defineConfig({ test: { testTimeout: 20_000 } });
