import {
  glyphOfScroll,
  holderCapacity,
  holderTier,
  spellAttack,
  spellCost,
  spellProblem,
  type Spell,
  type WeaponDef,
} from "@azalea/content";
import { takeFromSlot, withSlot } from "./inventory";
import { reaches, skillOf, statOf } from "./skills";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import type { ItemStack } from "../world/tileEntities";
import type { Cell, GameReject, Player, SpellsState } from "./state";

/**
 * Spellweaving, its first part (docs/30-milestone-v0.9-spec.md 5.4 and 6.4,
 * D-327, D-328, D-359): glyphs learned from scrolls, spells composed at the
 * Scribe's Table and inscribed on a focus, a spellbook or a parchment, the
 * Aether reserve, and a focus fighting from a weapon slot through
 * `spellAttack` while its holder has the Aether.
 */

type Outcome = GameReject | undefined;

const ARCANA = "skill.arcana";
const empty: SpellsState = { aether: 0, max: 0, glyphs: [], kept: [] };
export const spellsOf = (player: Player): SpellsState => player.spells ?? empty;

function setSpells(draft: Draft, player: Player, spells: SpellsState): Player {
  const next = { ...player, spells };
  draft.setPlayer(next);
  draft.out.push({ type: "spells", profileId: player.profileId });
  return next;
}

/** The spell a stack holds, if it is a holder with one inscribed. */
export function spellOn(stack: ItemStack | null | undefined): Spell | undefined {
  return stack?.inst && "spell" in stack.inst ? stack.inst.spell : undefined;
}

/**
 * The Aether reserve (5.4): 100, 10 for each glyph learned, 20 for each tier
 * of the best focus or book carried (in the bag or a weapon slot), then a
 * share more for each Arcana level and the `aether` stat.
 */
export function aetherMax(draft: Draft, player: Player): number {
  const rules = draft.balance.spells;
  let tier = 0;
  for (const stack of [...player.inventory, ...player.weapons]) {
    const holder = stack ? holderTier(stack.item) : undefined;
    if (holder) tier = Math.max(tier, holder.index + 1);
  }
  const base =
    rules.aetherBase + rules.perGlyph * spellsOf(player).glyphs.length + rules.perTier * tier;
  const arcana = 1 + rules.perArcana * Math.max(0, skillOf(player, ARCANA).level - 1);
  return Math.round(base * arcana + statOf(draft, player, ["aether"]).add);
}

/** Takes Aether, or refuses with none taken. */
export function spendAether(draft: Draft, player: Player, cost: number): Player | undefined {
  const spells = spellsOf(player);
  if (spells.aether < cost) return undefined;
  return setSpells(draft, player, { ...spells, aether: spells.aether - cost });
}

/** Near a Nectar pool, by zone: the pools' cells, found once a second. */
function poolsIn(zone: ZoneDraft): { x: number; y: number }[] {
  const found: { x: number; y: number }[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (zone.entityDef(entity)?.tags.includes("pool")) found.push({ x: entity.x, y: entity.y });
  }
  return found;
}

/**
 * Each second: Aether comes back, 2 a second, 4 within 6 tiles of a Nectar
 * pool or under the open sky at night (5.4). Never past the reserve.
 */
export function aetherTick(draft: Draft, night: boolean): void {
  if (draft.tick % ticks(1) !== 0) return;
  const rules = draft.balance.spells;
  const pools = new Map<string, { x: number; y: number }[]>();
  for (const player of draft.sortedPlayers()) {
    if (!player.spells) continue;
    const max = aetherMax(draft, player);
    if (player.spells.aether >= max) {
      // A reserve that shrank keeps no more than it holds; one that grew says so.
      if (player.spells.aether > max || player.spells.max !== max)
        setSpells(draft, player, {
          ...player.spells,
          aether: Math.min(max, player.spells.aether),
          max,
        });
      continue;
    }
    const zone = draft.zone(player.zoneId);
    let rate = rules.regen;
    if (zone) {
      const { x, y } = player.body;
      const z = Math.floor(player.body.h / 2);
      const near =
        (night && zone.openSky(Math.floor(x), Math.floor(y), z)) ||
        (pools.get(zone.id) ?? pools.set(zone.id, poolsIn(zone)).get(zone.id) ?? []).some(
          (pool) => Math.hypot(pool.x + 0.5 - x, pool.y + 0.5 - y) <= rules.poolTiles,
        );
      if (near) rate = rules.regenNear;
    }
    setSpells(draft, player, {
      ...player.spells,
      aether: Math.min(max, player.spells.aether + rate),
      max,
    });
  }
}

/** Reads a glyph scroll: the glyph is learned, and the reserve grows by 10 (test 389). */
export function learnGlyph(draft: Draft, player: Player, slot: number): Outcome {
  const stack = player.inventory[slot];
  const glyph = stack ? glyphOfScroll(stack.item) : undefined;
  if (!glyph) return "wrong_target";
  const spells = spellsOf(player);
  if (spells.glyphs.includes(glyph.id)) return "already_known";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing";
  const next = setSpells(
    draft,
    { ...player, inventory: taken.slots },
    { ...spells, glyphs: [...spells.glyphs, glyph.id] },
  );
  draft.out.push({ type: "inventory", profileId: player.profileId });
  // A first glyph starts the reserve full.
  const max = aetherMax(draft, next);
  setSpells(draft, next, {
    ...spellsOf(next),
    aether: player.spells ? spellsOf(next).aether : max,
    max,
  });
  draft.count("glyphs", glyph.id);
  return undefined;
}

/** A Scribe's Table in reach. */
function atTable(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes("scribes_table")) return "wrong_target";
  return reaches(draft, player, cell) ? undefined : "too_far";
}

export type SpellOp =
  | { readonly op: "keep"; readonly index: number; readonly spell: Spell }
  | { readonly op: "forget"; readonly index: number }
  | { readonly op: "inscribe"; readonly index: number; readonly slot: number };

/**
 * At the Scribe's Table (5.4): keep a spell composed from the glyphs known
 * (up to 8, at most an archmage's length), forget one, or inscribe one on a
 * focus, a spellbook or a parchment in the bag that holds its length.
 */
export function spellAction(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  op: SpellOp,
): Outcome {
  const refused = atTable(draft, player, zone, cell);
  if (refused) return refused;
  const rules = draft.balance.spells;
  const spells = spellsOf(player);
  if (op.index < 0 || op.index >= rules.kept) return "wrong_target";
  if (op.op === "keep") {
    const problem = spellProblem(
      op.spell,
      rules.capacity[rules.capacity.length - 1] ?? 10,
      spells.glyphs,
    );
    if (problem) return problem === "unknown" ? "locked" : "wrong_target";
    // A new spell goes after the last; an old one is written over.
    if (op.index > spells.kept.length) return "wrong_target";
    const kept = [...spells.kept];
    kept[op.index] = op.spell;
    setSpells(draft, player, { ...spells, kept });
    return undefined;
  }
  if (op.op === "forget") {
    if (op.index >= spells.kept.length) return "wrong_target";
    setSpells(draft, player, { ...spells, kept: spells.kept.filter((_, i) => i !== op.index) });
    return undefined;
  }
  const spell = spells.kept[op.index];
  const stack = player.inventory[op.slot];
  if (!spell || !stack) return "missing";
  const capacity = holderCapacity(stack.item);
  if (capacity === undefined) return "wrong_target";
  if (spellProblem(spell, capacity)) return "too_long";
  draft.setPlayer({
    ...player,
    inventory: withSlot(player.inventory, op.slot, { ...stack, inst: { spell } }),
  });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  return undefined;
}

const focusWeapons = new WeakMap<object, WeaponDef | null>();

/**
 * What a focus fights with (5.4, 6.4): its weapon with the attack its spell
 * makes. A focus with no spell, or one that does not fight, fights with nothing.
 */
export function focusWeapon(
  stack: ItemStack | null | undefined,
  base: WeaponDef,
): WeaponDef | undefined {
  const spell = spellOn(stack);
  if (!spell || !stack?.inst) return undefined;
  const known = focusWeapons.get(stack.inst);
  if (known !== undefined) return known ?? undefined;
  const attack = spellAttack(spell);
  const weapon = attack ? { ...base, attacks: [attack] } : null;
  focusWeapons.set(stack.inst, weapon);
  return weapon ?? undefined;
}

/** A focus's cost in Aether for each cast, or 0 for anything else. */
export function castCost(stack: ItemStack | null | undefined): number {
  const spell = spellOn(stack);
  return spell && stack?.item.startsWith("item.focus_") ? spellCost(spell) : 0;
}
