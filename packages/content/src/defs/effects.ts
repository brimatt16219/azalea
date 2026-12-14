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
  "set",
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

/** The material families a block breaks as (5.1), each a burst in its own ramp. */
export const BLOCK_FAMILIES = [
  "earth",
  "sand",
  "stone",
  "ore",
  "wood",
  "leaves",
  "glass",
  "metal",
  "crystal",
  "magic",
] as const;
export type BlockFamily = (typeof BLOCK_FAMILIES)[number];

/** The grounds a footstep sounds on (5.1). */
export const GROUND_FAMILIES = ["grass", "dirt", "sand", "stone", "wood", "snow", "water"] as const;
export type GroundFamily = (typeof GROUND_FAMILIES)[number];

/** What a block at rest does now and then. */
export const BLOCK_AMBIENTS = [
  "glint",
  "shimmer",
  "ripple",
  "drip",
  "leaf",
  "petal",
  "sparkle",
  "moss",
  "smoke",
  "bubble",
] as const;
export type BlockAmbient = (typeof BLOCK_AMBIENTS)[number];

/** The families a machine finishes and works as (5.1). */
export const MACHINE_FAMILIES = [
  "heat",
  "torque",
  "spark",
  "liquid",
  "magic",
  "cook",
  "plain",
] as const;
export type MachineFamily = (typeof MACHINE_FAMILIES)[number];

/** What each family shows now and then while it works; a plain machine shows nothing. */
const MACHINE_WORK: Readonly<Partial<Record<MachineFamily, string>>> = {
  heat: "fx.ambient.smoke",
  torque: "fx.machine.spin",
  spark: "fx.machine.sparks",
  liquid: "fx.machine.bubble",
  magic: "fx.ambient.sparkle",
  cook: "fx.machine.steam",
};

/** The moments of play that have an effect, and its sprite. */
export const EVENT_SPRITES = {
  levelup: "fx.event.levelup",
  quest: "fx.event.quest",
  festival: "fx.event.festival",
  minigame: "fx.event.minigame",
  wave: "fx.event.wave",
  boon: "fx.event.boon",
  voyage: "fx.event.voyage",
  landed: "fx.event.voyage",
  down: "fx.player.down",
  wake: "fx.event.wake",
} as const;
export type EventEffect = keyof typeof EVENT_SPRITES;

/** A piece's components and tags, as much of a tile entity as its family needs. */
interface PieceLike {
  id: string;
  tags?: readonly string[];
  components?: readonly { kind: string }[];
}

/** The family a machine or station finishes and works as, read from its tags and components. */
export function machineFamily(piece: PieceLike): MachineFamily {
  const tags = piece.tags ?? [];
  const kinds = (piece.components ?? []).map((one) => one.kind);
  if (kinds.includes("cooking") || tags.includes("kitchen")) return "cook";
  if (tags.includes("magic")) return "magic";
  if (tags.includes("spark")) return "spark";
  if (kinds.includes("tank") || tags.includes("artisan")) return "liquid";
  if (tags.includes("torque")) return "torque";
  if (kinds.includes("light") || kinds.includes("foundry")) return "heat";
  return "plain";
}

/** What a block is, read from its tags, its tool and its name, so a new block needs nothing here. */
interface BlockLike {
  id: string;
  tool: string;
  shape: string;
  tags?: readonly string[];
}

const has = (block: BlockLike, ...tags: string[]): boolean =>
  tags.some((tag) => block.tags?.includes(tag) === true);
const named = (block: BlockLike, ...words: string[]): boolean =>
  words.some((word) => block.id.includes(word));

/** The family a block breaks as, or none (water). */
export function blockFamily(block: BlockLike): BlockFamily | null {
  if (block.shape === "liquid") return null;
  if (
    has(block, "leaves", "resource_leaves", "fruit_leaves") ||
    named(block, "hedge", "bramble", "leaf_pad")
  )
    return "leaves";
  if (named(block, "geode", "ice", "crystal")) return "crystal";
  if (has(block, "glass") || named(block, "glass")) return "glass";
  if (has(block, "metal") || named(block, "plating", "scrap")) return "metal";
  if (has(block, "ore")) return "ore";
  if (
    has(block, "living") ||
    named(block, "petals_", "knot_", "distillery_", "reach_moss", "glow_moss")
  )
    return "magic";
  if (has(block, "sand") || named(block, "sand")) return "sand";
  if (has(block, "wood") || named(block, "deck", "hull", "wood", "comb", "drawer", "shelf"))
    return "wood";
  if (
    has(block, "soil", "farmland", "grass") ||
    named(block, "turf", "soil", "_earth", "meadow", "glade")
  )
    return "earth";
  if (block.tool === "shovel") return "earth";
  if (block.tool === "axe") return "wood";
  return "stone";
}

/** The ground a footstep on this block's top sounds like. */
export function groundFamily(block: BlockLike): GroundFamily {
  if (block.shape === "liquid") return "water";
  if (named(block, "frost", "ice", "rime", "snow")) return "snow";
  if (has(block, "grass") || named(block, "turf", "meadow", "glade", "moss", "hedge"))
    return "grass";
  const family = blockFamily(block);
  if (family === "earth") return "dirt";
  if (family === "sand") return "sand";
  if (family === "leaves") return "grass";
  if (family === "wood") return "wood";
  return "stone";
}

/** What a block does now and then while nothing touches it, or nothing. */
export function blockAmbient(block: BlockLike): BlockAmbient | null {
  if (block.shape === "liquid") return "ripple";
  if (named(block, "glow_moss", "reach_moss")) return "moss";
  if (named(block, "cherry")) return "petal";
  if (has(block, "leaves", "resource_leaves", "fruit_leaves")) return "leaf";
  const family = blockFamily(block);
  if (family === "crystal") return "shimmer";
  if (family === "ore") return "glint";
  if (family === "magic") return "sparkle";
  return null;
}

/** A status's loop, played on whoever holds it (row 1). */
const status = (name: string): EffectDef => ({
  id: `effect.status_${name}`,
  sprite: `fx.status.${name}`,
  kind: "follow",
  layer: "front",
  on: [`status:status.${name}`],
});

/** The callings a set piece is baked for, by the end of their id (v0.7 10.3). */
export const CALLING_KEYS = [
  "engineer",
  "florist",
  "arcanist",
  "heartwright",
  "rancher",
  "chef",
  "wayfarer",
  "mason",
] as const;

/**
 * The set pieces owed since v0.7 and v0.8 (their 10.3, section 17 of v0.7),
 * baked in v0.9 row 6: each plays as `fx.<name>` on `set:<name>`.
 */
export const SET_PIECES = [
  ...CALLING_KEYS.flatMap((key) => [`calling_awaken_${key}`, `capstone_burst_${key}`]),
  "nectar_bloom",
  "brew_done",
  "ritual_rise",
  "infusion_done",
  "enchant_take",
  "research_solved",
  "bookwyrm_rise",
  "unravel",
  "bud_open",
  "species_bred",
  "queen_crowned",
  "workshop_open",
  "district_formed",
  "museum_set",
  "hive_mother_calm",
  // Heartcraft (v0.9, 10.4).
  "font_tier",
  "vitality_give",
  "rite_begin",
  // The rest of v0.9's 10.4 (D-371).
  "attune",
  "trace_done",
  "starmetal",
  "glyph_learn",
  "spell_burst",
  "golem_wake",
  "familiar_bind",
  "fallen_star_rise",
  "bud_open_2",
  "starfall",
  "hollow_lantern",
] as const;

/** Set pieces that also play on another hook: the Fallen Star rises home when soothed (D-371). */
const SET_HOOKS: Partial<Record<(typeof SET_PIECES)[number], string[]>> = {
  fallen_star_rise: ["soothe:creature.fallen_star"],
};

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
  // Blocks (row 3): a break burst per material family and a place puff.
  ...BLOCK_FAMILIES.map((family): EffectDef => ({
    id: `effect.break_${family}`,
    sprite: `fx.block.break_${family}`,
    kind: "once",
    layer: "front",
    on: [`break:${family}`],
  })),
  { id: "effect.place", sprite: "fx.block.place", kind: "once", layer: "back", on: ["place:*"] },
  // A footstep per ground family.
  ...GROUND_FAMILIES.map((ground): EffectDef => ({
    id: `effect.step_${ground}`,
    sprite: `fx.step.${ground}`,
    kind: "once",
    layer: "back",
    on: [`step:${ground}`],
  })),
  // Blocks at rest, now and then.
  ...BLOCK_AMBIENTS.map((ambient): EffectDef => ({
    id: `effect.ambient_${ambient}`,
    sprite: `fx.ambient.${ambient}`,
    kind: "once",
    layer: "front",
    on: [`ambient:${ambient}`],
  })),
  // Machines (row 4): a puff as a job finishes, and a loop now and then while one works.
  ...MACHINE_FAMILIES.map((family): EffectDef => ({
    id: `effect.machine_done_${family}`,
    sprite: `fx.machine.done_${family}`,
    kind: "once",
    layer: "front",
    on: [`machine:done_${family}`],
  })),
  ...(Object.entries(MACHINE_WORK) as [MachineFamily, string][]).map(
    ([family, sprite]): EffectDef => ({
      id: `effect.machine_work_${family}`,
      sprite,
      kind: "once",
      layer: "front",
      on: [`machine:work_${family}`],
    }),
  ),
  // Events (row 4): the moments of play.
  ...(Object.entries(EVENT_SPRITES) as [string, string][]).map(([event, sprite]): EffectDef => ({
    id: `effect.event_${event}`,
    sprite,
    kind: "once",
    layer: event === "wave" || event === "voyage" || event === "landed" ? "back" : "front",
    on: [`event:${event}`],
  })),
  // Weather on blocks (call 46, D-335): drawing only.
  ...["splash", "settle", "frost", "puddle", "flake"].map((what): EffectDef => ({
    id: `effect.weather_${what}`,
    sprite: `fx.weather.${what}`,
    kind: what === "frost" || what === "puddle" || what === "flake" ? "loop" : "once",
    layer: what === "flake" ? "front" : "back",
    on: [`weather:${what}`],
  })),
  // The night sky (row 5): the moon's phases as frames, shooting stars and the aurora.
  { id: "effect.sky_moon", sprite: "fx.sky.moon", kind: "loop", layer: "back", on: ["sky:moon"] },
  {
    id: "effect.sky_meteor",
    sprite: "fx.sky.meteor",
    kind: "once",
    layer: "back",
    on: ["sky:meteor"],
  },
  {
    id: "effect.sky_aurora",
    sprite: "fx.sky.aurora",
    kind: "loop",
    layer: "back",
    on: ["sky:aurora"],
  },
  // A bee over a working hive (v0.8, 10.4).
  { id: "effect.bee", sprite: "fx.bee", kind: "loop", layer: "front", on: ["machine:bee"] },
  // The owed set pieces (row 6).
  ...SET_PIECES.map((name): EffectDef => ({
    id: `effect.set_${name}`,
    sprite: `fx.${name}`,
    kind: "once",
    layer: "front",
    on: [`set:${name}`, ...(SET_HOOKS[name] ?? [])],
  })),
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
