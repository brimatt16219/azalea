import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";
import { CHAR_GUIDE } from "./charGuide";
import { ATLAS_PAGES, SPRITES } from "./spriteIds";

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
  { variants?: Record<string, unknown>; edges?: string; looks?: string[] }
>;
// Look sets add a variant per look, on the sprite and on each variant it had.
const looksPath = join(pixelDir, "looks.json");
const looks = (existsSync(looksPath) ? JSON.parse(readFileSync(looksPath, "utf8")) : {}) as Record<
  string,
  Record<string, unknown>
>;
function variantsOf(id: string): Record<string, unknown> | undefined {
  const own = meta[id]?.variants ?? {};
  const all: Record<string, unknown> = { ...own };
  for (const set of meta[id]?.looks ?? []) {
    for (const look of Object.keys(looks[set] ?? {})) {
      all[look] = true;
      for (const base of Object.keys(own)) all[`${base}_${look}`] = true;
    }
  }
  return Object.keys(all).length > 0 ? all : undefined;
}
const drawn: Source[] = readdirSync(pixelDir, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".pixel.json"))
  .map((entry) => relative(pixelDir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
  .filter((path) => ![".dotquill", "app", "exports", "style"].includes(path.split("/")[0] ?? ""))
  .map((path) => {
    const id = path.replace(/\.pixel\.json$/, "").replaceAll("/", ".");
    const variants = variantsOf(id);
    return { id, ...(variants ? { variants } : {}) };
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
// A front whose block borrows another block's top (a slab) gets an edge of its own.
for (const front of faces) {
  const base = /^(block\.[a-z0-9_]+)\.front$/.exec(front.id)?.[1];
  if (base && !byId.has(`${base}.top`)) edgeSets.push({ ...front, id: `${base}.edge.front` });
}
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

// Test 370 (D-318): the atlas is at most 4 pages of 2048 x 2048, and every
// sprite names a page that exists.
test("the atlas holds at most 4 pages, and every sprite is on one of them", () => {
  expect(ATLAS_PAGES.length).toBeGreaterThanOrEqual(1);
  expect(ATLAS_PAGES.length).toBeLessThanOrEqual(4);
  const pages = new Set<string>(ATLAS_PAGES);
  for (const [id, sprite] of Object.entries(SPRITES)) {
    if (!pages.has(sprite.atlas))
      throw new Error(`${id} is on page ${sprite.atlas}, which is not built`);
  }
});
