import {
  balance,
  glyphDef,
  holderCapacity,
  spellCost,
  spellLength,
  spellProblem,
  type GlyphKind,
  type Spell,
  type StringKey,
} from "@azalea/content";
import type { ItemStack } from "@azalea/protocol";
import { t } from "../i18n";

/**
 * Spellweaving on screen (docs/30-milestone-v0.9-spec.md 11.1, D-361): the
 * pieces of the Scribe's Table composer worked out without the host. The
 * host still decides every spell kept and every inscription.
 */

/** A glyph's name, from its id. */
export function glyphName(id: string): string {
  const name = glyphDef(id)?.name;
  return name ? t(`glyph.${name}.name` as StringKey) : id;
}

/** What a glyph does, in a line. */
export function glyphText(id: string): string {
  const name = glyphDef(id)?.name;
  return name ? t(`glyph.${name}.desc` as StringKey) : "";
}

/** The glyphs of a kind a character has learned, in the order learned. */
export function learnedOf(kind: GlyphKind, learned: readonly string[]): string[] {
  return learned.filter((id) => glyphDef(id)?.kind === kind);
}

/** The longest spell the table keeps: an archmage's. */
export const LONGEST = balance.spells.capacity[balance.spells.capacity.length - 1] ?? 10;

/** A spell being composed: a form chosen or not, and its effects so far. */
export interface Draft {
  readonly name: string;
  readonly color: number;
  readonly form: string | null;
  readonly effects: readonly { readonly glyph: string; readonly augments: readonly string[] }[];
}

export const BLANK: Draft = { name: "", color: 0, form: null, effects: [] };

/** A spell from what was kept, to edit again. */
export function draftOf(spell: Spell): Draft {
  return {
    name: spell.name,
    color: spell.color,
    form: spell.form,
    effects: spell.effects.map((one) => ({ glyph: one.glyph, augments: [...one.augments] })),
  };
}

/** The draft as a spell, once it has a form, an effect and a name. */
export function spellOf(draft: Draft): Spell | undefined {
  const name = draft.name.trim();
  if (!draft.form || draft.effects.length === 0 || !name) return undefined;
  return {
    name: name.slice(0, balance.spells.nameChars),
    color: draft.color,
    form: draft.form,
    effects: draft.effects.map((one) => ({ glyph: one.glyph, augments: [...one.augments] })),
  };
}

/** The cost and length of a draft so far: every glyph counts, as the table counts them. */
export function draftNumbers(draft: Draft): { cost: number; length: number } {
  const ids = [
    ...(draft.form ? [draft.form] : []),
    ...draft.effects.flatMap((one) => [one.glyph, ...one.augments]),
  ];
  return {
    cost: ids.reduce((sum, id) => sum + (glyphDef(id)?.cost ?? 0), 0),
    length: ids.length,
  };
}

/** A glyph added: a form takes the form's place, an effect goes last, an augment under an effect. */
export function addGlyph(draft: Draft, id: string, under?: number): Draft {
  const kind = glyphDef(id)?.kind;
  if (draftNumbers(draft).length >= LONGEST && !(kind === "form" && draft.form)) return draft;
  if (kind === "form") return { ...draft, form: id };
  if (kind === "effect")
    return { ...draft, effects: [...draft.effects, { glyph: id, augments: [] }] };
  if (kind === "augment" && under !== undefined && draft.effects[under]) {
    return {
      ...draft,
      effects: draft.effects.map((one, i) =>
        i === under ? { ...one, augments: [...one.augments, id] } : one,
      ),
    };
  }
  return draft;
}

/** An effect taken out with its augments, or one augment from under it. */
export function removeGlyph(draft: Draft, effect: number, augment?: number): Draft {
  if (augment === undefined)
    return { ...draft, effects: draft.effects.filter((_, i) => i !== effect) };
  return {
    ...draft,
    effects: draft.effects.map((one, i) =>
      i === effect ? { ...one, augments: one.augments.filter((_, j) => j !== augment) } : one,
    ),
  };
}

/** The holders in the bag a spell fits: a focus, a book or a parchment that holds its length. */
export function holdersFor(
  inventory: readonly (ItemStack | null)[],
  spell: Spell,
): { slot: number; item: string }[] {
  const found: { slot: number; item: string }[] = [];
  inventory.forEach((stack, slot) => {
    const capacity = stack ? holderCapacity(stack.item) : undefined;
    if (stack && capacity !== undefined && !spellProblem(spell, capacity))
      found.push({ slot, item: stack.item });
  });
  return found;
}

/** Every holder in the bag with a spell on it, for Sable's services. */
export function spelledIn(
  inventory: readonly (ItemStack | null)[],
): { slot: number; spell: Spell }[] {
  const found: { slot: number; spell: Spell }[] = [];
  inventory.forEach((stack, slot) => {
    if (stack?.inst && "spell" in stack.inst) found.push({ slot, spell: stack.inst.spell });
  });
  return found;
}

/** A spell's lines wherever a holder is shown: its name, cost and length, then its glyphs. */
export function spellLines(spell: Spell): string[] {
  return [
    t("ui.spells.line", { name: spell.name, cost: spellCost(spell), length: spellLength(spell) }),
    [spell.form, ...spell.effects.map((one) => one.glyph)].map(glyphName).join(", "),
  ];
}
