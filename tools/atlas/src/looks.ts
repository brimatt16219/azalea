import { z } from "zod";
import type { SpriteSource } from "./sprite";

/**
 * Look sets (docs/24-milestone-v0.3-spec.md, section 10): recolors made at
 * build time for every sprite that asks for a set in `sprites.meta.json`,
 * written as ordinary ramp-swap variants. A look maps each tone of a ramp,
 * by its place from dark to light, onto its own list of tones. Ramps it
 * keeps (a green stem) are left as they are, and a look with no tones is the
 * sprite as drawn (a Giant is the same picture, drawn bigger).
 */
export const LookSchema = z.strictObject({
  /** Palette colors from dark to light. Each ramp is spread over them by place. Empty: no change. */
  tones: z.array(z.string()),
  /** Ramps left as drawn. */
  keep: z.array(z.string()).optional(),
});
export const LooksFileSchema = z.record(
  z.string().regex(/^[a-z0-9_]+$/),
  z.record(z.string().regex(/^[a-z0-9_]+$/), LookSchema),
);
export type Look = z.infer<typeof LookSchema>;
export type LooksFile = z.infer<typeof LooksFileSchema>;

/** `warm_3` is the third tone of the ramp `warm`. */
function placeOf(color: string): { ramp: string; index: number } | undefined {
  const match = /^([a-z]+)_(\d+)$/.exec(color);
  if (!match?.[1] || !match[2]) return undefined;
  return { ramp: match[1], index: Number(match[2]) };
}

/**
 * What one color becomes under a look. The darkest tone a sprite uses of a
 * ramp is its outline, so it always takes the look's darkest tone, and an
 * outlined sprite stays outlined. Lighter tones keep their place in the ramp.
 */
export function recolor(
  color: string,
  look: Look,
  rampSizes: Record<string, number>,
  darkest?: ReadonlyMap<string, number>,
): string {
  const place = placeOf(color);
  if (!place || look.tones.length === 0 || look.keep?.includes(place.ramp)) return color;
  const last = look.tones.length - 1;
  if (place.index === darkest?.get(place.ramp)) return look.tones[0] ?? color;
  const size = rampSizes[place.ramp] ?? 1;
  const at = size <= 1 ? last : Math.max(1, Math.round(((place.index - 1) * last) / (size - 1)));
  return look.tones[at] ?? color;
}

/**
 * The sprite's variants with every look of its sets added: `<look>` on the
 * sprite as drawn, and `<variant>_<look>` on each variant it already had.
 * Only colors the sprite uses are swapped, and only when they change.
 */
export function withLooks(
  source: SpriteSource,
  sets: readonly string[],
  file: LooksFile,
  rampSizes: Record<string, number>,
): { variants: NonNullable<SpriteSource["variants"]>; errors: string[] } {
  const errors: string[] = [];
  const own = source.variants ?? {};
  const variants: NonNullable<SpriteSource["variants"]> = { ...own };
  const used = [...new Set(Object.values(source.legend))].filter(
    (color): color is string => color !== null,
  );
  const bases: [string, Record<string, string>][] = [["", {}], ...Object.entries(own)];
  for (const set of sets) {
    const looks = file[set];
    if (!looks) {
      errors.push(`asks for the look set "${set}", which looks.json does not have`);
      continue;
    }
    for (const [name, look] of Object.entries(looks)) {
      for (const [base, swaps] of bases) {
        const id = base ? `${base}_${name}` : name;
        if (variants[id]) {
          errors.push(`the look "${name}" makes the variant "${id}", which it already has`);
          continue;
        }
        const made: Record<string, string> = {};
        const darkest = new Map<string, number>();
        for (const color of used) {
          const place = placeOf(swaps[color] ?? color);
          if (place) darkest.set(place.ramp, Math.min(darkest.get(place.ramp) ?? 99, place.index));
        }
        for (const color of used) {
          const to = recolor(swaps[color] ?? color, look, rampSizes, darkest);
          if (to !== color) made[color] = to;
        }
        variants[id] = made;
      }
    }
  }
  return { variants, errors };
}
