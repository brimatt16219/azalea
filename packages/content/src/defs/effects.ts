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

/** A one-shot in every element look, on the given hooks. */
const elemental = (id: string, sprite: string, on: readonly string[]): EffectDef => ({
  id,
  sprite,
  kind: "once",
  layer: "front",
  on,
  looks: ALL_ELEMENTS,
});

/** The bosses with a set piece of their own when soothed (row 2). */
const BOSS_CALMS = [
  "old_prickle",
  "great_puffbun",
  "old_mossback",
  "mycelial_mother",
  "dune_warden",
  "ruin_sentinel",
  "rime_stag_king",
  "old_smolder",
  "squall_matron",
  "overseer",
  "unraveled",
  "hive_mother",
] as const;

/** A status's loop, played on whoever holds it (row 1). */
const status = (name: string): EffectDef => ({
  id: `effect.status_${name}`,
  sprite: `fx.status.${name}`,
  kind: "follow",
  layer: "front",
  on: [`status:status.${name}`],
});

export const EFFECTS: readonly EffectDef[] = [
  // Hits (rows 0 and 1): a look per weapon class, a spark for anything else.
  elemental("effect.hit_spark", "fx.hit.spark", ["hit:*"]),
  elemental("effect.hit_slash", "fx.hit.slash", ["hit:sword"]),
  elemental("effect.hit_pierce", "fx.hit.pierce", ["hit:dagger"]),
  elemental("effect.hit_thunk", "fx.hit.thunk", ["hit:bow"]),
  elemental("effect.hit_magic", "fx.hit.magic", ["hit:staff"]),
  elemental("effect.hit_crit", "fx.hit.crit", ["crit:*"]),
  elemental("effect.hit_block", "fx.hit.block", ["hit:guard"]),
  { id: "effect.hit_heal", sprite: "fx.hit.heal", kind: "once", layer: "front", on: ["hit:heal"] },
  // Casts (row 1): one per group of patterns, where the attack leaves.
  elemental("effect.cast_flash", "fx.cast.flash", [
    "pattern:shot",
    "pattern:volley",
    "pattern:line",
    "pattern:lob",
    "pattern:boomerang",
    "pattern:bounce",
  ]),
  elemental("effect.cast_ring", "fx.cast.ring", ["pattern:aura", "pattern:zone", "pattern:strike"]),
  elemental("effect.cast_swirl", "fx.cast.swirl", ["pattern:gust", "pattern:orbit"]),
  elemental("effect.cast_sprout", "fx.cast.sprout", ["pattern:summon", "pattern:heal"]),
  elemental("effect.cast_bubble", "fx.cast.bubble", ["pattern:shield"]),
  elemental("effect.cast_arc", "fx.cast.arc", ["pattern:chain"]),
  elemental("effect.cast_smear", "fx.cast.smear", ["pattern:trail", "pattern:thrust"]),
  // Creatures (row 2): a wind-up loop by the kind of attack, played until it lands.
  {
    id: "effect.windup_gather",
    sprite: "fx.creature.gather",
    kind: "loop",
    layer: "front",
    on: ["windup:*", "windup:ring", "windup:burst", "windup:summon", "windup:yawn", "windup:bump"],
  },
  {
    id: "effect.windup_aim",
    sprite: "fx.creature.aim",
    kind: "loop",
    layer: "front",
    on: ["windup:shot", "windup:fan", "windup:sweep", "windup:lunge", "windup:charge"],
  },
  {
    id: "effect.windup_stomp",
    sprite: "fx.creature.stomp",
    kind: "loop",
    layer: "back",
    on: ["windup:slam", "windup:leap", "windup:bounce", "windup:roll"],
  },
  {
    id: "effect.windup_flap",
    sprite: "fx.creature.flap",
    kind: "loop",
    layer: "front",
    on: ["windup:wingbeat"],
  },
  {
    id: "effect.soothe",
    sprite: "fx.creature.soothe",
    kind: "once",
    layer: "front",
    on: ["soothe:*"],
  },
  {
    id: "effect.spawn",
    sprite: "fx.creature.spawn",
    kind: "once",
    layer: "back",
    on: ["spawn:*", "leave:*"],
  },
  {
    id: "effect.boss_phase",
    sprite: "fx.boss.phase",
    kind: "once",
    layer: "front",
    on: ["phase:*"],
  },
  // A set piece for each Keeper and mini-boss soothed (row 2).
  ...BOSS_CALMS.map((boss): EffectDef => ({
    id: `effect.calm_${boss}`,
    sprite: `fx.boss.calm_${boss}`,
    kind: "once",
    layer: "front",
    on: [`soothe:creature.${boss}`],
  })),
  // Statuses (row 1).
  ...[
    "singed",
    "poisoned",
    "chilled",
    "shocked",
    "slowed",
    "rooted",
    "soaked",
    "dazzled",
    "updraft",
  ].map(status),
];

/** The element a status gives an attack's look. */
const STATUS_ELEMENT: Readonly<Record<string, EffectElement>> = {
  "status.singed": "ember",
  "status.chilled": "frost",
  "status.soaked": "frost",
  "status.shocked": "storm",
  "status.poisoned": "nature",
  "status.rooted": "nature",
  "status.dazzled": "star",
  "status.updraft": "storm",
};

/**
 * The element an attack is drawn in (D-337): a heal is heart, an attack that
 * leaves a status takes that status's element, a staff with none is arcane,
 * and the rest are plain.
 */
export function attackElement(
  attack: { readonly pattern: string; readonly effect?: string | undefined },
  weaponClass: string,
): EffectElement {
  if (attack.pattern === "heal") return "heart";
  const fromStatus = attack.effect ? STATUS_ELEMENT[attack.effect] : undefined;
  if (fromStatus) return fromStatus;
  return weaponClass === "staff" ? "arcane" : "plain";
}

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
