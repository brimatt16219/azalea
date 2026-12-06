import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  paletteHash,
  PaletteFileSchema,
  buildPalette,
  lintPalette,
  type Palette,
  type PaletteFile,
} from "./palette";
import { CharGuideSchema, expandHair, type CharGuide } from "./character";
import {
  DotquillFileSchema,
  SpriteMetaFileSchema,
  spriteFromDotquill,
  spriteIdOfPixelFile,
  type SpriteMetaFile,
} from "./dotquill";
import { edgeSets } from "./edges";
import { LooksFileSchema, withLooks, type LooksFile } from "./looks";
import {
  SpriteSourceSchema,
  categoryOf,
  expandVariants,
  validateSprite,
  type ResolvedSprite,
} from "./sprite";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const artDir = join(repoRoot, "packages/art");
export const atlasOutDir = join(repoRoot, "apps/client/public/atlas");
export const clientGeneratedDir = join(repoRoot, "apps/client/src/generated");
export const previewDir = join(repoRoot, "tmp/preview");
/** The Dotquill workspace: where art is drawn (D-050). */
export const pixelDir = join(artDir, "pixel");
/** Folders of the workspace that hold no sprites: Dotquill's own state, its exports, and approved style targets. */
// `app` holds the shells' icon (11.3), drawn in Dotquill but never packed into the atlas.
const NOT_SPRITES = new Set([".dotquill", "app", "exports", "style"]);
export const charGuidePath = join(artDir, "src/char/char.guide.json");

export interface Project {
  paletteFile: PaletteFile;
  palette: Palette;
  /** Base sprites and their variants, sorted by id. */
  sprites: ResolvedSprite[];
  /** Faces that have holes on purpose, such as leaves (D-068), by base id. */
  holes: ReadonlySet<string>;
  /** Where the head and hand are on every character frame. Absent until characters exist. */
  guide?: CharGuide;
  /** Problems that make the art unusable: bad shape, unknown colors, wrong sizes. */
  errors: string[];
}

function findFiles(dir: string, ending: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(ending))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}
const findSpriteFiles = (dir: string) => findFiles(dir, ".sprite.json");

function findPixelFiles(): string[] {
  return findFiles(pixelDir, ".pixel.json").filter((file) => {
    const top = relative(pixelDir, file).replaceAll("\\", "/").split("/")[0] ?? "";
    return !NOT_SPRITES.has(top);
  });
}

/** Loads and validates the palette and every sprite source. Never throws on bad art. */
export function loadProject(): Project {
  const errors: string[] = [];
  const paletteFile = PaletteFileSchema.parse(
    JSON.parse(readFileSync(join(artDir, "palette.json"), "utf8")),
  );
  errors.push(...lintPalette(paletteFile).map((p) => `palette.json: ${p}`));
  const locked = readFileSync(join(artDir, "palette.lock"), "utf8").trim();
  if (paletteHash(paletteFile) !== locked) {
    errors.push(
      "palette.json: colors differ from the approved palette (palette.lock). " +
        "Changing the palette needs a decision log entry, then an updated lock.",
    );
  }
  const palette = buildPalette(paletteFile);

  const sprites: ResolvedSprite[] = [];
  const seen = new Map<string, string>();
  for (const file of findSpriteFiles(join(artDir, "src"))) {
    const name = relative(repoRoot, file).replaceAll("\\", "/");
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      errors.push(`${name}: not valid JSON (${(error as Error).message})`);
      continue;
    }
    const parsed = SpriteSourceSchema.safeParse(json);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${name}: ${issue.path.join(".")}: ${issue.message}`);
      }
      continue;
    }
    const source = parsed.data;
    if (!name.endsWith(`/${source.id}.sprite.json`)) {
      errors.push(`${name}: file name must match the sprite id "${source.id}"`);
    }
    const other = seen.get(source.id);
    if (other) errors.push(`${name}: id "${source.id}" is already used by ${other}`);
    seen.set(source.id, name);

    const problems = validateSprite(source, palette);
    errors.push(...problems.map((p) => `${name}: ${p}`));
    if (problems.length === 0) sprites.push(...expandVariants(source));
  }
  let meta: SpriteMetaFile = {};
  const metaPath = join(pixelDir, "sprites.meta.json");
  if (existsSync(metaPath)) {
    const parsedMeta = SpriteMetaFileSchema.safeParse(JSON.parse(readFileSync(metaPath, "utf8")));
    if (parsedMeta.success) meta = parsedMeta.data;
    else
      errors.push(
        ...parsedMeta.error.issues.map(
          (i) => `sprites.meta.json: ${i.path.join(".")}: ${i.message}`,
        ),
      );
  }
  let looks: LooksFile = {};
  const looksPath = join(pixelDir, "looks.json");
  if (existsSync(looksPath)) {
    const parsedLooks = LooksFileSchema.safeParse(JSON.parse(readFileSync(looksPath, "utf8")));
    if (parsedLooks.success) looks = parsedLooks.data;
    else
      errors.push(
        ...parsedLooks.error.issues.map((i) => `looks.json: ${i.path.join(".")}: ${i.message}`),
      );
  }
  const rampSizes = Object.fromEntries(
    Object.entries(paletteFile.ramps).map(([ramp, colors]) => [ramp, colors.length]),
  );
  // Faces with holes on purpose (D-068), by base id.
  const holes = new Set(
    Object.entries(meta)
      .filter(([, entry]) => entry.holes)
      .map(([id]) => id),
  );
  const pixelIds = new Set<string>();
  for (const file of findPixelFiles()) {
    const name = relative(repoRoot, file).replaceAll("\\", "/");
    const id = spriteIdOfPixelFile(relative(pixelDir, file));
    pixelIds.add(id);
    const parsed = DotquillFileSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    if (!parsed.success) {
      errors.push(
        `${name}: not a Dotquill file (${parsed.error.issues[0]?.message ?? "bad shape"})`,
      );
      continue;
    }
    const other = seen.get(id);
    if (other) errors.push(`${name}: id "${id}" is already used by ${other}`);
    seen.set(id, name);
    const result = spriteFromDotquill(id, parsed.data, paletteFile, meta[id]);
    if ("errors" in result) {
      errors.push(...result.errors.map((p) => `${name}: ${p}`));
      continue;
    }
    const sets = meta[id]?.looks;
    if (sets) {
      const made = withLooks(result.source, sets, looks, rampSizes);
      errors.push(...made.errors.map((p) => `sprites.meta.json: "${id}" ${p}`));
      result.source.variants = made.variants;
    }
    const source = SpriteSourceSchema.safeParse(result.source);
    if (!source.success) {
      errors.push(
        `${name}: "${id}" is not a valid sprite id (lowercase letters, digits and "_" in folders)`,
      );
      continue;
    }
    const problems = validateSprite(source.data, palette);
    errors.push(...problems.map((p) => `${name}: ${p}`));
    if (problems.length === 0) sprites.push(...expandVariants(source.data));
  }
  for (const id of Object.keys(meta)) {
    if (!pixelIds.has(id))
      errors.push(`sprites.meta.json: "${id}" is not a sprite in packages/art/pixel`);
  }

  // Edge sets are made from each block's own faces and the edge masks (D-068).
  // The masks are tools, not sprites: they never reach the atlas.
  const styles = Object.fromEntries(Object.entries(meta).map(([id, m]) => [id, m.edges]));
  const edges = edgeSets(
    sprites.filter((sprite) => !sprite.id.includes("@")),
    paletteFile,
    styles,
  );
  errors.push(...edges.errors);
  const kept = sprites.filter((sprite) => categoryOf(sprite.id) !== "mask");
  sprites.length = 0;
  sprites.push(...kept);
  for (const source of edges.sources) {
    const other = seen.get(source.id);
    if (other)
      errors.push(`${other}: "${source.id}" is made by art:build from the edge mask (D-068)`);
    const problems = validateSprite(source, palette);
    errors.push(...problems.map((p) => `${source.id} (made from the edge mask): ${p}`));
    if (problems.length === 0) sprites.push(...expandVariants(source));
  }

  sprites.sort((a, b) => a.id.localeCompare(b.id));
  if (!existsSync(charGuidePath)) return { paletteFile, palette, sprites, holes, errors };

  const guide = CharGuideSchema.safeParse(JSON.parse(readFileSync(charGuidePath, "utf8")));
  if (!guide.success) {
    for (const issue of guide.error.issues) {
      errors.push(`char.guide.json: ${issue.path.join(".")}: ${issue.message}`);
    }
    return { paletteFile, palette, sprites, holes, errors };
  }
  const withHair = expandHair(sprites, guide.data);
  errors.push(...withHair.errors);
  return { paletteFile, palette, sprites: withHair.sprites, holes, guide: guide.data, errors };
}

/** Prints problems and sets a failing exit code. Returns true when there were any. */
export function reportProblems(label: string, problems: string[]): boolean {
  for (const problem of problems) console.error(`  ${problem}`);
  if (problems.length > 0) {
    console.error(`${label} failed with ${problems.length} problem(s).`);
    process.exitCode = 1;
  }
  return problems.length > 0;
}
