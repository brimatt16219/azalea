import { z } from "zod";
import { balance } from "../balance";
import { defineItem, defineRecipe, defineTileEntity, defineWeapon } from "../define";
import type { AttackDef, WeaponDef } from "../schema";

/**
 * Spellweaving (docs/30-milestone-v0.9-spec.md 5.4 and 6.4, D-327, D-328,
 * D-359): thirty glyphs composed into spells at the Scribe's Table, a form,
 * then effects with the augments listed under each. A spell is inscribed on
 * a focus, which fights from a weapon slot through `spellAttack`, a
 * spellbook, used as a tool, or a parchment for a turret. Spells cost
 * Aether, each character's own reserve.
 */

export const GLYPH_KINDS = ["form", "effect", "augment"] as const;
export type GlyphKind = (typeof GLYPH_KINDS)[number];

const it = (item: string, count = 1) => [item, count] as const;

/** The thirty glyphs (5.4): their kind, their cost in Aether and what a scroll of one asks. */
const GLYPH_TABLE = [
  ["touch", "form", 5, []],
  ["projectile", "form", 10, [it("item.flint")]],
  ["self", "form", 5, [it("item.glow_moss")]],
  ["underfoot", "form", 5, [it("item.dirt", 4)]],
  ["orbit", "form", 40, [it("item.rock_crystal", 2)]],
  ["rune_trap", "form", 30, [it("item.rune_stone")]],
  ["break", "effect", 10, [it("item.iron_ingot")]],
  ["place", "effect", 10, [it("item.cobblestone", 4)]],
  ["harvest", "effect", 10, [it("item.turnip", 2)]],
  ["grow", "effect", 60, [it("item.bone_meal", 4), it("item.phial_growth")]],
  ["ignite", "effect", 15, [it("item.ember_coal"), it("item.essence_blaze")]],
  ["freeze", "effect", 15, [it("item.frost_crystal")]],
  ["pull", "effect", 15, [it("item.copper_ingot", 2)]],
  ["push", "effect", 15, [it("item.phial_air")]],
  ["light", "effect", 20, [it("item.glow_moss", 2)]],
  ["heal", "effect", 40, [it("item.honey"), it("item.phial_life")]],
  ["harm", "effect", 15, [it("item.flint", 2), it("item.essence_shadow")]],
  ["blink", "effect", 50, [it("item.shifting_star")]],
  ["leap", "effect", 25, [it("item.phial_air", 2)]],
  ["gust", "effect", 30, [it("item.rune_air")]],
  ["exchange", "effect", 40, [it("item.phial_change", 2)]],
  ["amplify", "augment", 20, [it("item.sunstone")]],
  ["dampen", "augment", 0, [it("item.nectar_glass")]],
  ["area", "augment", 35, [it("item.rock_crystal", 4)]],
  ["pierce", "augment", 40, [it("item.skysilver_ingot")]],
  ["extend", "augment", 10, [it("item.stardust")]],
  ["split", "augment", 20, [it("item.phial_craft", 2)]],
  ["delay", "augment", 0, [it("item.phial_dream")]],
  ["fortune", "augment", 80, [it("item.clover"), it("item.royal_jelly")]],
  ["sensitive", "augment", 10, [it("item.essence_lunar")]],
] as const;

export type GlyphName = (typeof GLYPH_TABLE)[number][0];
export type GlyphId = `glyph.${GlyphName}`;

export interface GlyphDef {
  readonly id: GlyphId;
  readonly name: GlyphName;
  readonly kind: GlyphKind;
  readonly cost: number;
  readonly scroll: `item.glyph_${GlyphName}`;
}

export const GLYPHS: readonly GlyphDef[] = GLYPH_TABLE.map(([name, kind, cost]) => ({
  id: `glyph.${name}` as GlyphId,
  name,
  kind,
  cost,
  scroll: `item.glyph_${name}` as const,
}));

const byId = new Map<string, GlyphDef>(GLYPHS.map((glyph) => [glyph.id, glyph]));
export const glyphDef = (id: string): GlyphDef | undefined => byId.get(id);
/** The glyph a scroll teaches. */
export const glyphOfScroll = (item: string): GlyphDef | undefined =>
  GLYPHS.find((glyph) => glyph.scroll === item);

/** The first five scrolls, which Sable sells (5.4). */
export const STARTER_GLYPHS: readonly GlyphId[] = [
  "glyph.touch",
  "glyph.projectile",
  "glyph.self",
  "glyph.harvest",
  "glyph.light",
];

const glyphId = z
  .string()
  .regex(/^glyph\.[a-z_]+$/)
  .max(32);

/** A spell (5.4): a form, then effects, each with the augments listed under it. */
export const SpellSchema = z.strictObject({
  name: z.string().min(1).max(balance.spells.nameChars),
  color: z
    .number()
    .int()
    .min(0)
    .max(balance.spells.colors - 1),
  form: glyphId,
  effects: z
    .array(z.strictObject({ glyph: glyphId, augments: z.array(glyphId).max(10) }))
    .min(1)
    .max(10),
});
export type Spell = z.infer<typeof SpellSchema>;

/** Every glyph of a spell, in order: its form, then each effect and its augments. */
export function glyphsOf(spell: Spell): string[] {
  return [spell.form, ...spell.effects.flatMap((one) => [one.glyph, ...one.augments])];
}

/** A spell's cost in Aether: the sum of its glyphs (test 385). */
export function spellCost(spell: Spell): number {
  return glyphsOf(spell).reduce((sum, id) => sum + (glyphDef(id)?.cost ?? 0), 0);
}

/** A spell's length: every glyph counts (test 385). */
export const spellLength = (spell: Spell): number => glyphsOf(spell).length;

/** Spell tiers: apprentice, adept, archmage, and the glyphs each holds (5.4). */
export const SPELL_TIERS = ["apprentice", "adept", "archmage"] as const;
export type SpellTier = (typeof SPELL_TIERS)[number];

/**
 * What is wrong with a spell, if anything: a form first, effects after it,
 * augments only under an effect, and no more glyphs than its holder holds.
 * `learned` is the glyphs its writer knows (undefined: not checked).
 */
export function spellProblem(
  spell: Spell,
  capacity: number,
  learned?: readonly string[],
): "form" | "effect" | "augment" | "long" | "unknown" | undefined {
  if (glyphDef(spell.form)?.kind !== "form") return "form";
  for (const one of spell.effects) {
    if (glyphDef(one.glyph)?.kind !== "effect") return "effect";
    if (one.augments.some((id) => glyphDef(id)?.kind !== "augment")) return "augment";
  }
  if (spellLength(spell) > capacity) return "long";
  if (learned && glyphsOf(spell).some((id) => !learned.includes(id))) return "unknown";
  return undefined;
}

/** How many of an augment are listed under an effect. */
const under = (effect: Spell["effects"][number], augment: GlyphName) =>
  effect.augments.filter((id) => id === `glyph.${augment}`).length;

/** How much an effect's augments scale it: half again for each Amplify, half for each Dampen. */
export function effectScale(effect: Spell["effects"][number]): number {
  return 1.5 ** under(effect, "amplify") * 0.5 ** under(effect, "dampen");
}

/** What a combat effect gives a focus's attack (5.4): power, and a status or a shove. */
const COMBAT: Partial<Record<GlyphName, { power: number; effect?: AttackDef["effect"] }>> = {
  harm: { power: 1 },
  ignite: { power: 0.4, effect: "status.singed" },
  freeze: { power: 0.4, effect: "status.chilled" },
  pull: { power: 0.3, effect: "pull" },
  push: { power: 0.3, effect: "knockback" },
  gust: { power: 0.5, effect: "knockback" },
  heal: { power: 0.8 },
};

/**
 * What a focus fights with (5.4, test 386): its form sets the pattern
 * (Projectile a `shot`, or a `volley` of 3 with Split; Touch a `thrust`;
 * Self a `heal` with Heal and a `shield` otherwise; Underfoot an `aura`;
 * Orbit an `orbit`; Rune trap a `zone`), its effects give the power and a
 * status or a shove, and its cooldown is 1 s plus its cost over 20. A
 * spell with nothing that fights gives none.
 */
export function spellAttack(spell: Spell): AttackDef | undefined {
  const form = glyphDef(spell.form)?.name;
  if (!form) return undefined;
  let power = 0;
  let effect: AttackDef["effect"];
  let heals = false;
  let area = 0;
  let extend = 0;
  let split = false;
  let pierce = false;
  for (const one of spell.effects) {
    const name = glyphDef(one.glyph)?.name;
    const fights = name ? COMBAT[name] : undefined;
    area += under(one, "area");
    extend += under(one, "extend");
    split ||= under(one, "split") > 0;
    pierce ||= under(one, "pierce") > 0;
    if (!fights) continue;
    if (name === "heal") heals = true;
    power += fights.power * effectScale(one);
    effect ??= fights.effect;
  }
  if (power <= 0) return undefined;
  const cooldownSec = 1 + spellCost(spell) / 20;
  const sec = 4 * 2 ** extend;
  const base = { power: Math.round(power * 100) / 100, cooldownSec, ...(effect ? { effect } : {}) };
  const radius = area > 0 ? 1.5 + area : undefined;
  switch (form) {
    case "projectile":
      return {
        ...base,
        pattern: split ? "volley" : "shot",
        target: "nearest",
        ...(split ? { count: 3 } : {}),
        ...(pierce ? { pierce: true } : {}),
      };
    case "touch":
      return { ...base, pattern: "thrust", ...(pierce ? { pierce: true } : {}) };
    case "self":
      return heals
        ? { ...base, pattern: "heal", radius: radius ?? 2 }
        : { ...base, pattern: "shield", sec };
    case "underfoot":
      return { ...base, pattern: "aura", radius: radius ?? 2 };
    case "orbit":
      return { ...base, pattern: "orbit", count: 3, sec: 8 * 2 ** extend };
    case "rune_trap":
      return { ...base, pattern: "zone", sec, radius: radius ?? 1.5 };
    default:
      return undefined;
  }
}

/** The colors a spell may take, one of 8 (5.4), as ramps for the client to draw it in. */
export const SPELL_COLORS = [
  "petal",
  "sky",
  "glow",
  "leaf",
  "water",
  "warm",
  "ink",
  "metal",
] as const;

const tagged = (...tags: string[]): string[] => tags;
const CANOPY = { flag: "bloom.3" } as const;

// A focus fights only with the spell inscribed on it (`spellAttack`); this stands in.
const focusDef: Omit<WeaponDef, "id" | "name" | "description"> = {
  class: "staff",
  attacks: [{ pattern: "shot", power: 0.1 }],
};

const focusWeapon = (tier: SpellTier) =>
  defineWeapon({
    id: `weapon.focus_${tier}`,
    name: `weapon.focus_${tier}.name`,
    description: `weapon.focus_${tier}.desc`,
    ...focusDef,
  });

export const spellWeapons = SPELL_TIERS.map(focusWeapon);

export const spellItems = [
  defineItem({
    id: "item.spell_turret",
    name: "item.spell_turret.name",
    description: "item.spell_turret.desc",
    sprite: "te.spell_turret",
    maxStack: 8,
    tags: tagged("magic"),
    places: "te.spell_turret",
  }),
  defineItem({
    id: "item.tender_grimoire",
    name: "item.tender_grimoire.name",
    description: "item.tender_grimoire.desc",
    sprite: "item.chart@grimoire",
    maxStack: 1,
    tags: tagged("keepsake"),
    sellPrice: balance.economy.prices.keepsake,
  }),
  defineItem({
    id: "item.scribes_table",
    name: "item.scribes_table.name",
    description: "item.scribes_table.desc",
    sprite: "te.scribes_table",
    maxStack: 4,
    tags: tagged("magic"),
    places: "te.scribes_table",
  }),
  defineItem({
    id: "item.spell_parchment",
    name: "item.spell_parchment.name",
    description: "item.spell_parchment.desc",
    sprite: "item.spell_parchment",
    maxStack: 1,
    tags: tagged("magic", "spell_holder"),
    instanceSchema: "spell",
    sellPrice: 20,
  }),
  ...SPELL_TIERS.map((tier) =>
    defineItem({
      id: `item.focus_${tier}`,
      name: `item.focus_${tier}.name`,
      description: `item.focus_${tier}.desc`,
      sprite: `item.focus@${tier}`,
      maxStack: 1,
      tags: tagged("weapon", "magic", "spell_holder", "focus"),
      weapon: `weapon.focus_${tier}`,
      instanceSchema: "spell",
    }),
  ),
  ...SPELL_TIERS.map((tier) =>
    defineItem({
      id: `item.spellbook_${tier}`,
      name: `item.spellbook_${tier}.name`,
      description: `item.spellbook_${tier}.desc`,
      sprite: `item.spellbook@${tier}`,
      maxStack: 1,
      tags: tagged("magic", "spell_holder", "spellbook"),
      instanceSchema: "spell",
    }),
  ),
  ...GLYPHS.map((glyph) =>
    defineItem({
      id: glyph.scroll,
      name: `${glyph.scroll}.name`,
      description: `${glyph.scroll}.desc`,
      sprite: `item.glyph_scroll@${glyph.kind}`,
      maxStack: 16,
      tags: tagged("magic", "glyph_scroll"),
      sellPrice: 40 + glyph.cost,
    }),
  ),
];

export const spellEntities = [
  // A spell turret (5.4): casts its parchment's spell at the cell it faces, on a rising signal or a timer.
  defineTileEntity({
    id: "te.spell_turret",
    name: "te.spell_turret.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "pickaxe",
      minTier: 0,
      drops: { rolls: [{ item: "item.spell_turret", min: 1, max: 1, chance: 1 }] },
      requiresEmpty: true,
    },
    components: [
      { kind: "container", slots: 1, filter: ["spell_holder"] },
      { kind: "signal", role: "actuator", acts: "spell" },
      { kind: "light", value: 1, color: "petal" },
    ],
    sprite: "te.spell_turret",
    faces: true,
    tags: tagged("magic", "spell_turret"),
  }),
  // A rune trap (5.4): a spell laid on the ground, cast on its cell every few seconds for a game hour.
  defineTileEntity({
    id: "te.rune_trap",
    name: "te.rune_trap.name",
    footprint: [1, 1],
    blocksMovement: false,
    breakable: { hardness: 0, tool: "any", minTier: 0, drops: { rolls: [] } },
    components: [{ kind: "light", value: 1, color: "petal" }],
    sprite: "te.rune_trap",
    tags: tagged("magic", "rune_trap"),
  }),
  defineTileEntity({
    id: "te.scribes_table",
    name: "te.scribes_table.name",
    footprint: [1, 1],
    blocksMovement: true,
    breakable: {
      hardness: 1,
      tool: "axe",
      minTier: 0,
      drops: { rolls: [{ item: "item.scribes_table", min: 1, max: 1, chance: 1 }] },
    },
    components: [
      { kind: "processor", station: "station.scribes_table" },
      { kind: "light", value: 1, color: "petal" },
    ],
    sprite: "te.scribes_table",
    tags: tagged("magic", "scribes_table"),
  }),
];

const ins = (pairs: readonly (readonly [string, number])[]) =>
  pairs.map(([item, count]) => ({ ref: { item }, count }));

/** Which tier a holder is, and how many glyphs it takes. */
export function holderTier(item: string): { tier: SpellTier; index: number } | undefined {
  const index = SPELL_TIERS.findIndex((tier) => item.endsWith(`_${tier}`));
  const tier = SPELL_TIERS[index];
  if (!tier || !(item.startsWith("item.focus_") || item.startsWith("item.spellbook_")))
    return undefined;
  return { tier, index };
}

/** How many glyphs a holder takes: a focus or book by tier, a parchment the most. */
export function holderCapacity(item: string): number | undefined {
  if (item === "item.spell_parchment") return balance.spells.capacity[2];
  const tier = holderTier(item);
  return tier ? balance.spells.capacity[tier.index] : undefined;
}

const AT_TABLE = "station.scribes_table";

export const spellRecipes = [
  defineRecipe({
    id: "recipe.scribes_table",
    station: "station.workbench",
    inputs: ins([
      ["item.livingwood", 4],
      ["item.paper", 4],
      ["item.ink", 2],
    ]),
    outputs: [{ item: "item.scribes_table", count: 1 }],
    timeSec: 0,
    requires: CANOPY,
  }),
  defineRecipe({
    id: "recipe.spell_turret",
    station: AT_TABLE,
    inputs: ins([
      ["item.livingstone", 4],
      ["item.rock_crystal", 1],
      ["item.copper_ingot", 2],
    ]),
    outputs: [{ item: "item.spell_turret", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.spell_parchment",
    station: AT_TABLE,
    inputs: ins([
      ["item.paper", 2],
      ["item.ink", 1],
    ]),
    outputs: [{ item: "item.spell_parchment", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.focus_apprentice",
    station: AT_TABLE,
    inputs: ins([
      ["item.livingwood", 2],
      ["item.rock_crystal", 1],
      ["item.paper", 2],
    ]),
    outputs: [{ item: "item.focus_apprentice", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.focus_adept",
    station: AT_TABLE,
    inputs: ins([
      ["item.focus_apprentice", 1],
      ["item.thaumium_ingot", 2],
      ["item.rock_crystal", 2],
    ]),
    outputs: [{ item: "item.focus_adept", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.focus_archmage",
    station: AT_TABLE,
    inputs: ins([
      ["item.focus_adept", 1],
      ["item.starmetal_ingot", 2],
      ["item.celestial_crystal", 1],
    ]),
    outputs: [{ item: "item.focus_archmage", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.spellbook_apprentice",
    station: AT_TABLE,
    inputs: ins([
      ["item.paper", 6],
      ["item.linen", 2],
      ["item.ink", 1],
    ]),
    outputs: [{ item: "item.spellbook_apprentice", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.spellbook_adept",
    station: AT_TABLE,
    inputs: ins([
      ["item.spellbook_apprentice", 1],
      ["item.thaumium_ingot", 2],
      ["item.paper", 4],
    ]),
    outputs: [{ item: "item.spellbook_adept", count: 1 }],
    timeSec: 0,
  }),
  defineRecipe({
    id: "recipe.spellbook_archmage",
    station: AT_TABLE,
    inputs: ins([
      ["item.spellbook_adept", 1],
      ["item.starmetal_ingot", 2],
      ["item.paper", 4],
    ]),
    outputs: [{ item: "item.spellbook_archmage", count: 1 }],
    timeSec: 0,
  }),
  ...GLYPH_TABLE.map(([name, , , more]) =>
    defineRecipe({
      id: `recipe.glyph_${name}`,
      station: AT_TABLE,
      inputs: ins([["item.paper", 1], ["item.ink", 1], ...more]),
      outputs: [{ item: `item.glyph_${name}`, count: 1 }],
      timeSec: 0,
    }),
  ),
];
