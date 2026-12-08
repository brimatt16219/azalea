import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const NO_DEFAULT_EXPORT = {
  selector: "ExportDefaultDeclaration",
  message: "No default exports. Use a named export.",
};

/**
 * Layering rules from docs/01-architecture.md:
 *   content <- sim <- host <- server
 *   protocol <- host, client
 * Each entry lists what a package must not import.
 */
const engineLibs = [
  "phaser",
  "colyseus",
  "@colyseus/*",
  "@supabase/*",
  "react",
  "react-dom",
  "zustand",
];
const nodeBuiltins = ["node:*", "fs", "path", "os", "crypto", "http", "https", "child_process"];

function forbidImports(files, patterns, message, ignores = []) {
  return {
    files,
    ignores: ["**/*.test.ts", ...ignores],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: patterns, message }] }],
    },
  };
}

export default defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.turbo/**",
      "tmp/**",
      "apps/client/public/atlas/**",
      "apps/client/src/generated/**",
      // The shells' native projects: a copy of the built client and Tauri's build output.
      "apps/mobile/android/**",
      "apps/desktop/src-tauri/target/**",
      "apps/desktop/src-tauri/gen/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.es2023 } },
    linterOptions: { reportUnusedDisableDirectives: true },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "no-restricted-syntax": ["error", NO_DEFAULT_EXPORT],
    },
  },
  {
    // Tool config files are required to use default exports.
    files: ["*.config.{js,ts,mjs}", "**/*.config.{js,ts,mjs}"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    files: ["tools/**/*.{mjs,ts}", "apps/server/**/*.ts", "*.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },

  {
    files: ["apps/client/src/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
  },

  // content depends on nothing in the workspace.
  forbidImports(
    ["packages/content/**/*.ts"],
    ["@azalea/*", ...engineLibs, ...nodeBuiltins],
    "content is pure data: no workspace, engine or Node imports.",
  ),
  forbidImports(["packages/art/**/*.ts"], ["@azalea/*", ...engineLibs], "art holds sources only."),

  // sim depends only on content, and is pure: time and randomness are injected.
  forbidImports(
    ["packages/sim/**/*.ts"],
    [
      "@azalea/sim",
      "@azalea/protocol",
      "@azalea/host",
      "@azalea/art",
      "@azalea/server",
      "@azalea/client",
      "zod",
      ...engineLibs,
      ...nodeBuiltins,
    ],
    "sim may import only @azalea/content.",
  ),
  {
    files: ["packages/sim/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "sim is pure. Use ctx.clock." },
        { object: "Math", property: "random", message: "sim is pure. Use ctx.rng." },
        { object: "performance", property: "now", message: "sim is pure. Use ctx.clock." },
      ],
      "no-restricted-globals": [
        "error",
        ...["window", "document", "localStorage", "fetch", "setTimeout", "setInterval"].map(
          (name) => ({ name, message: "sim has no IO and no timers." }),
        ),
      ],
      "no-restricted-syntax": [
        "error",
        NO_DEFAULT_EXPORT,
        {
          selector: "NewExpression[callee.name='Date']",
          message: "sim is pure. Use ctx.clock.",
        },
      ],
    },
  },

  forbidImports(
    ["packages/protocol/**/*.ts"],
    [
      "@azalea/sim",
      "@azalea/host",
      "@azalea/server",
      "@azalea/client",
      "phaser",
      "react",
      "@supabase/*",
    ],
    "protocol is shared types and schemas only.",
  ),
  forbidImports(
    ["packages/host/**/*.ts"],
    ["@azalea/server", "@azalea/client", "@azalea/protocol/colyseus", ...engineLibs],
    "host is transport-agnostic: no Colyseus, Supabase or client code.",
  ),
  forbidImports(
    ["apps/client/**/*.{ts,tsx}"],
    ["@azalea/server", "@azalea/host", "@azalea/host/*"],
    "The client reaches host only through the local worker entry (added in v0.6).",
    // The offline world (call 47): its worker runs the host, and its storage is the host's.
    ["apps/client/src/local/**"],
  ),
  forbidImports(
    ["apps/server/**/*.ts"],
    ["@azalea/client", "phaser", "react", "react-dom"],
    "The server never imports client code.",
  ),
);
