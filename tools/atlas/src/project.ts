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
import { SpriteSourceSchema, expandVariants, validateSprite, type ResolvedSprite } from "./sprite";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const artDir = join(repoRoot, "packages/art");
export const atlasOutDir = join(repoRoot, "apps/client/public/atlas");
export const clientGeneratedDir = join(repoRoot, "apps/client/src/generated");
export const previewDir = join(repoRoot, "tmp/preview");
export const charGuidePath = join(artDir, "src/char/char.guide.json");

export interface Project {
  paletteFile: PaletteFile;
  palette: Palette;
  /** Base sprites and their variants, sorted by id. */
  sprites: ResolvedSprite[];
  /** Where the head and hand are on every character frame. Absent until characters exist. */
  guide?: CharGuide;
  /** Problems that make the art unusable: bad shape, unknown colors, wrong sizes. */
  errors: string[];
}

function findSpriteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sprite.json"))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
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
  sprites.sort((a, b) => a.id.localeCompare(b.id));
  if (!existsSync(charGuidePath)) return { paletteFile, palette, sprites, errors };

  const guide = CharGuideSchema.safeParse(JSON.parse(readFileSync(charGuidePath, "utf8")));
  if (!guide.success) {
    for (const issue of guide.error.issues) {
      errors.push(`char.guide.json: ${issue.path.join(".")}: ${issue.message}`);
    }
    return { paletteFile, palette, sprites, errors };
  }
  const withHair = expandHair(sprites, guide.data);
  errors.push(...withHair.errors);
  return { paletteFile, palette, sprites: withHair.sprites, guide: guide.data, errors };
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
