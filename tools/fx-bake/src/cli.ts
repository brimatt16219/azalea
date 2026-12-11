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
import { anchorOf, bake, composite, dropEmptyTail, flattenPalette, toDotquill } from "./bake";
import { EFFECTS, PIXELFX_COMMIT, type EffectSpec } from "./effects";
import type { Core, EffectModule } from "./pixelfx";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const pixelDir = join(repoRoot, "packages/art/pixel");

/** The part of pixelfx's own tool library this uses (tools/lib/fxlib.mjs). */
interface LoadedFx {
  id: string;
  mod: unknown;
  meta: { origin: readonly [number, number]; name?: string };
}
interface FxLib {
  loadEffect(id: string): Promise<LoadedFx>;
  renderFrames(
    fx: LoadedFx,
    opts: { fps: number; bg: "none"; actor: false; options: Record<string, unknown> },
  ): { w: number; h: number; n: number; frames: { raw: Uint32Array; light: Uint32Array }[] };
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
const core = (await import(pathToFileURL(join(dir, "src/core/index.js")).href)) as Core;
const effectsDir = join(repoRoot, "tools/fx-bake/effects");
const metaPath = join(pixelDir, "sprites.meta.json");
const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Record<string, { anchor?: number[] }>;

/** A list of palette names becomes hex; anything else is handed on as it is. */
const toHex = (value: unknown): unknown =>
  Array.isArray(value) &&
  value.every((v) => typeof v === "string" && palette.some((c) => c.name === v))
    ? (value as string[]).map(hexOf)
    : value;

/** One of our own effect files, made into the shape pixelfx's tools load. */
async function loadOurs(id: string): Promise<LoadedFx> {
  const file = join(effectsDir, `${id}.ts`);
  if (!existsSync(file)) throw new Error(`no effect file ${file}`);
  const module = (await import(pathToFileURL(file).href)) as EffectModule;
  const impl = module.make(core);
  const fxMeta = {
    fps: 30,
    bg: "none",
    tags: [],
    ...module.meta,
    size: [...module.meta.size],
    origin: [module.meta.origin[0], module.meta.origin[1]] as const,
    options: Object.fromEntries(
      Object.entries(module.meta.options).map(([key, value]) => [key, toHex(value)]),
    ),
  };
  return { id, mod: { ...impl, meta: fxMeta }, meta: fxMeta as LoadedFx["meta"] };
}

/** Every palette index of the ramps a spec names, so a glow stays in its own ramps. */
function allowedOf(spec: EffectSpec, extra: readonly unknown[]): number[] {
  const names = new Set<string>();
  const take = (value: unknown) => {
    if (Array.isArray(value)) for (const v of value) if (typeof v === "string") names.add(v);
  };
  for (const list of Object.values(spec.colors)) take(list);
  for (const value of extra) take(value);
  const ramps = new Set([...names].map((name) => name.slice(0, name.lastIndexOf("_"))));
  return palette.flatMap((color, i) =>
    ramps.has(color.name.slice(0, color.name.lastIndexOf("_"))) ? [i] : [],
  );
}

const only = process.argv.slice(3);
for (const spec of EFFECTS) {
  if (only.length > 0 && !only.some((prefix) => spec.id.startsWith(prefix))) continue;
  const fx = spec.effect ? await loadOurs(spec.effect) : await fxlib.loadEffect(spec.source ?? "");
  const given = { ...(spec.options ?? {}), ...spec.colors };
  const options = Object.fromEntries(
    Object.entries(given).map(([key, value]) => [key, toHex(value)]),
  );
  const rendered = fxlib.renderFrames(fx, { fps: spec.fps, bg: "none", actor: false, options });
  const keep =
    spec.seconds === undefined
      ? rendered.n
      : Math.min(rendered.n, Math.ceil(spec.seconds * spec.fps));
  const ownDefaults = spec.effect
    ? Object.values((fx.mod as { meta: { options: Record<string, unknown> } }).meta.options)
    : [];
  const allowed = spec.effect
    ? allowedOf(spec, [...ownDefaults, ...Object.values(spec.options ?? {})])
    : undefined;
  const lightK = spec.lightK ?? 1;
  const baked = dropEmptyTail(
    bake(
      {
        width: rendered.w,
        height: rendered.h,
        frames: rendered.frames
          .slice(0, keep)
          .map((frame) => composite(frame.raw, frame.light, lightK)),
      },
      palette,
      spec.alphaCut,
      { ...(allowed ? { allowed } : {}), ...(spec.dither ? { dither: true } : {}) },
    ),
  );
  const file = join(pixelDir, `${spec.id.replaceAll(".", "/")}.pixel.json`);
  mkdirSync(dirname(file), { recursive: true });
  const from = spec.effect
    ? `our effect ${spec.effect} (tools/fx-bake/effects) on the pixelfx core`
    : `pixelfx ${spec.source ?? ""}`;
  const notes =
    `Baked by tools/fx-bake from ${from} (pixelfx is MIT, github.com/patch-gg/pixelfx, ` +
    `commit ${PIXELFX_COMMIT.slice(0, 12)}). Do not edit by hand: change effects.ts and bake again.`;
  writeFileSync(
    file,
    `${JSON.stringify(toDotquill(baked, palette, Math.round(1000 / spec.fps), notes), null, 2)}\n`,
  );
  meta[spec.id] = { ...meta[spec.id], anchor: anchorOf(baked, fx.meta.origin) };
  const area = baked.width * baked.height * baked.frames.length;
  console.log(
    `${spec.id}: ${baked.frames.length} frames of ${baked.width}x${baked.height} (${area} px) from ${spec.effect ?? spec.source ?? ""}`,
  );
}
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
