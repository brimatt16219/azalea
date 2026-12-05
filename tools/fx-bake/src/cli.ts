/**
 * pnpm fx:bake [path to a pixelfx checkout]
 *
 * Renders the effects listed in effects.ts with pixelfx, puts them on the
 * locked palette and writes them as sprite sources under packages/art/pixel/fx,
 * with their anchors in sprites.meta.json. The path defaults to PIXELFX_DIR,
 * then to a `pixelfx` folder beside this repository.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { anchorOf, bake, dropEmptyTail, flattenPalette, toDotquill } from "./bake";
import { EFFECTS, PIXELFX_COMMIT } from "./effects";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const pixelDir = join(repoRoot, "packages/art/pixel");

/** The part of pixelfx's own tool library this uses (tools/lib/fxlib.mjs). */
interface FxLib {
  loadEffect(id: string): Promise<{ meta: { origin: [number, number]; name?: string } }>;
  renderFrames(
    fx: unknown,
    opts: { fps: number; bg: "none"; actor: false; options: Record<string, unknown> },
  ): { w: number; h: number; n: number; frames: { clear: Uint8ClampedArray }[] };
}

const dir = resolve(process.argv[2] ?? process.env["PIXELFX_DIR"] ?? join(repoRoot, "../pixelfx"));
const lib = join(dir, "tools/lib/fxlib.mjs");
if (!existsSync(lib)) {
  console.error(`fx:bake: no pixelfx checkout at ${dir}. Clone github.com/patch-gg/pixelfx there.`);
  process.exit(1);
}
const head = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (head !== PIXELFX_COMMIT) {
  console.error(
    `fx:bake: pixelfx is at ${head}, the sprites were baked from ${PIXELFX_COMMIT}.\n` +
      "Check that commit out, or update PIXELFX_COMMIT in effects.ts and look at every sprite again.",
  );
  process.exit(1);
}

const paletteFile = JSON.parse(
  readFileSync(join(repoRoot, "packages/art/palette.json"), "utf8"),
) as {
  ramps: Record<string, string[]>;
};
const palette = flattenPalette(paletteFile.ramps);
const hexOf = (name: string): string => {
  const color = palette.find((entry) => entry.name === name);
  if (!color) throw new Error(`"${name}" is not in the locked palette`);
  return color.hex;
};

const fxlib = (await import(pathToFileURL(lib).href)) as FxLib;
const metaPath = join(pixelDir, "sprites.meta.json");
const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Record<string, { anchor?: number[] }>;

for (const spec of EFFECTS) {
  const fx = await fxlib.loadEffect(spec.source);
  const options = Object.fromEntries(
    Object.entries(spec.colors).map(([key, names]) => [key, names.map(hexOf)]),
  );
  const rendered = fxlib.renderFrames(fx, { fps: spec.fps, bg: "none", actor: false, options });
  const keep =
    spec.seconds === undefined
      ? rendered.n
      : Math.min(rendered.n, Math.ceil(spec.seconds * spec.fps));
  const baked = dropEmptyTail(
    bake(
      {
        width: rendered.w,
        height: rendered.h,
        frames: rendered.frames.slice(0, keep).map((frame) => frame.clear),
      },
      palette,
      spec.alphaCut,
    ),
  );
  const file = join(pixelDir, `${spec.id.replaceAll(".", "/")}.pixel.json`);
  mkdirSync(dirname(file), { recursive: true });
  const notes =
    `Baked by tools/fx-bake from pixelfx ${spec.source} (MIT, github.com/patch-gg/pixelfx, ` +
    `commit ${PIXELFX_COMMIT.slice(0, 12)}). Do not edit by hand: change effects.ts and bake again.`;
  writeFileSync(
    file,
    `${JSON.stringify(toDotquill(baked, palette, Math.round(1000 / spec.fps), notes), null, 2)}\n`,
  );
  meta[spec.id] = { ...meta[spec.id], anchor: anchorOf(baked, fx.meta.origin) };
  const area = baked.width * baked.height * baked.frames.length;
  console.log(
    `${spec.id}: ${baked.frames.length} frames of ${baked.width}x${baked.height} (${area} px) from ${spec.source}`,
  );
}
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
