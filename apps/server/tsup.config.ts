import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/main.ts"],
  format: "esm",
  target: "node26",
  platform: "node",
  clean: true,
  sourcemap: true,
  // Workspace packages ship as TypeScript source, so they are compiled into the
  // bundle. Everything from npm stays a normal import from node_modules.
  noExternal: [/^@azalea\//],
});
