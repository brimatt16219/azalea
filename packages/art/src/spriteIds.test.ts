import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { SPRITES } from "./spriteIds";

const sources = readdirSync(import.meta.dirname, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".sprite.json"))
  .map(
    (entry) =>
      JSON.parse(readFileSync(join(entry.parentPath, entry.name), "utf8")) as {
        id: string;
        variants?: Record<string, unknown>;
      },
  );

test("the generated sprite list matches the sprite sources (run pnpm art:build if this fails)", () => {
  const expected = sources.flatMap((source) => [
    source.id,
    ...Object.keys(source.variants ?? {}).map((variant) => `${source.id}@${variant}`),
  ]);
  expect(Object.keys(SPRITES).sort()).toEqual(expected.sort());
});
