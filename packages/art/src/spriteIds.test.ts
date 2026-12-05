import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";
import { CHAR_GUIDE } from "./charGuide";
import { SPRITES } from "./spriteIds";

interface Source {
  id: string;
  variants?: Record<string, unknown>;
}
const legacy: Source[] = readdirSync(import.meta.dirname, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".sprite.json"))
  .map((entry) => JSON.parse(readFileSync(join(entry.parentPath, entry.name), "utf8")) as Source);

// Dotquill files (D-050): the path under pixel/ is the id, with "/" as ".".
const pixelDir = join(import.meta.dirname, "../pixel");
const metaPath = join(pixelDir, "sprites.meta.json");
const meta = (existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {}) as Record<
  string,
  { variants?: Record<string, unknown>; edges?: string }
>;
const drawn: Source[] = readdirSync(pixelDir, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".pixel.json"))
  .map((entry) => relative(pixelDir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
  .filter((path) => ![".dotquill", "exports", "style"].includes(path.split("/")[0] ?? ""))
  .map((path) => {
    const id = path.replace(/\.pixel\.json$/, "").replaceAll("/", ".");
    return { id, ...(meta[id]?.variants ? { variants: meta[id].variants } : {}) };
  });
// Edge sets are made by art:build from the masks, which are not packed (D-068):
// one for every block top whose style is not "none", and one for its front
// unless the style is foam. Each keeps the variants of the face it is made from.
const faces = [...legacy, ...drawn];
const byId = new Map(faces.map((source) => [source.id, source]));
const edgeSets: Source[] = faces.flatMap((top) => {
  const base = /^(block\.[a-z0-9_]+)\.top$/.exec(top.id)?.[1];
  const style = meta[top.id]?.edges ?? "straight";
  if (!base || style === "none") return [];
  const front = byId.get(`${base}.front`);
  return [
    { ...top, id: `${base}.edge.top` },
    ...(front && style !== "foam" ? [{ ...front, id: `${base}.edge.front` }] : []),
  ];
});
const sources = [...faces.filter((source) => !source.id.startsWith("mask.")), ...edgeSets];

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
