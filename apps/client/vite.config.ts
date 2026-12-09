import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Every file the build made, for the service worker to keep (public/sw.js, call 47). */
function precacheList(): Plugin {
  let outDir = "dist";
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
    );
  return {
    name: "azalea-precache",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const skip = /(\.map$|^sw\.js$|^precache\.json$|^index\.html$)/;
      const files = walk(outDir)
        .map((file) => relative(outDir, file).replaceAll("\\", "/"))
        .filter((file) => !skip.test(file));
      writeFileSync(join(outDir, "precache.json"), JSON.stringify(files));
    },
  };
}

// Set by Vercel at build time. Ties an error report to the exact commit.
const release = process.env["VERCEL_GIT_COMMIT_SHA"] ?? "dev";
// Source maps are uploaded only where the build has a Sentry token (Vercel).
const sentryToken = process.env["SENTRY_AUTH_TOKEN"];
const sentryOrg = process.env["SENTRY_ORG"];
const sentryProject = process.env["SENTRY_PROJECT"];

export default defineConfig({
  define: { __RELEASE__: JSON.stringify(release) },
  plugins: [
    react(),
    tailwindcss(),
    precacheList(),
    ...(sentryToken && sentryOrg && sentryProject
      ? [
          sentryVitePlugin({
            authToken: sentryToken,
            org: sentryOrg,
            project: sentryProject,
            release: { name: release },
            telemetry: false,
            // The maps go to Sentry and are then removed, so they are never served to players.
            sourcemaps: { filesToDeleteAfterUpload: ["dist/**/*.map"] },
          }),
        ]
      : []),
  ],
  server: { port: 5173, strictPort: true },
  // The offline world's worker (call 47) imports modules of its own.
  worker: { format: "es" },
  build: {
    sourcemap: sentryToken ? "hidden" : false,
    // Phaser is one large module. Keep it in its own chunk so UI changes do not bust its cache.
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes("node_modules/phaser") ? "phaser" : undefined),
      },
    },
  },
});
