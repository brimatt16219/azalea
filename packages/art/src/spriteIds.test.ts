import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { CHAR_GUIDE } from "./charGuide";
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
  // A hair drawing (one per style and direction) becomes one sprite per animation of that direction.
  const hair = `${CHAR_GUIDE.hair}.`;
  const expected = sources.flatMap((source) => {
    if (!source.id.startsWith(hair)) {
      return [
        source.id,
        ...Object.keys(source.variants ?? {}).map((variant) => `${source.id}@${variant}`),
      ];
    }
    const cut = source.id.lastIndexOf(".");
    const direction = source.id.slice(cut + 1);
    return Object.keys(CHAR_GUIDE.anims)
      .filter((anim) => anim.endsWith(`_${direction}`))
      .map((anim) => `${source.id.slice(0, cut)}.${anim}`);
  });
  expect(Object.keys(SPRITES).sort()).toEqual(expected.sort());
});
