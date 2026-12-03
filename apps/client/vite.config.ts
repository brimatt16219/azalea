import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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
