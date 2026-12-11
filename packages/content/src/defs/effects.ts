/**
 * Effects (D-316, D-317, docs/30-milestone-v0.9-spec.md 4 and 5.1): each a
 * baked pixelfx sprite and what it shows. The client's effect player looks
 * an effect up by a hook, a short "kind:what" naming what happened (a
 * weapon pattern firing, a hit by a class, a status held, a block broken),
 * so drawing an effect for something new is one entry here (rule 3).
 * Drawing only: no rule reads this list.
 */

/** How an effect is played. */
export const EFFECT_KINDS = [
  /** Plays once where it was started, then goes. */
  "once",
  /** Plays over and over where it was started, until stopped. */
  "loop",
  /** Plays over and over on whoever it belongs to, moving with them. */
  "follow",
  /** Stretched between two points, over and over. */
  "beam",
] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];

/** What a hook names, before its colon. */
export const EFFECT_HOOKS = [
  "pattern",
  "hit",
  "crit",
  "status",
  "windup",
  "soothe",
  "spawn",
  "leave",
  "phase",
  "break",
  "place",
  "step",
  "ambient",
  "weather",
  "machine",
  "event",
  "sky",
] as const;
export type EffectHook = (typeof EFFECT_HOOKS)[number];

/**
 * The looks an element recolor can take (the "element" look set in
 * packages/art/pixel/looks.json). "plain" is the effect as drawn.
 */
export const EFFECT_ELEMENTS = [
  "plain",
  "ember",
  "frost",
  "storm",
  "nature",
  "star",
  "heart",
  "arcane",
] as const;
export type EffectElement = (typeof EFFECT_ELEMENTS)[number];

export interface EffectDef {
  id: string;
  /** The baked sprite. Its anchor is in sprites.meta.json, as every sprite's. */
  sprite: string;
  kind: EffectKind;
  /** Drawn behind what it belongs to, or in front. */
  layer: "back" | "front";
  /** Hooks it plays on, "kind:what"; "kind:*" for any of a kind. */
  on: readonly string[];
  /** Element looks it has, as `<sprite>@<look>`. Plain only when left out. */
  looks?: readonly EffectElement[];
}

const ALL_ELEMENTS = EFFECT_ELEMENTS.filter((one) => one !== "plain");

export const EFFECTS: readonly EffectDef[] = [
  {
    id: "effect.hit_spark",
    sprite: "fx.hit.spark",
    kind: "once",
    layer: "front",
    on: ["hit:*"],
    looks: ALL_ELEMENTS,
  },
];

const BY_HOOK = new Map<string, EffectDef>();
for (const effect of EFFECTS) for (const hook of effect.on) BY_HOOK.set(hook, effect);

/** The effect for a hook: one made for exactly it, else one for its whole kind. */
export function effectFor(hook: string): EffectDef | undefined {
  const exact = BY_HOOK.get(hook);
  if (exact) return exact;
  const kind = hook.slice(0, hook.indexOf(":"));
  return BY_HOOK.get(`${kind}:*`);
}

/** The sprite an effect is drawn with in an element: its look, or as drawn. */
export function effectSprite(effect: EffectDef, element?: EffectElement): string {
  return element && element !== "plain" && effect.looks?.includes(element)
    ? `${effect.sprite}@${element}`
    : effect.sprite;
}
