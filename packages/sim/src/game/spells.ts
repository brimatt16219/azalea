import {
  spellLength,
  effectScale,
  glyphDef,
  glyphOfScroll,
  glyphsOf,
  holderCapacity,
  holderTier,
  spellAttack,
  spellCost,
  spellProblem,
  type Spell,
  type WeaponDef,
} from "@azalea/content";
import { addXp } from "./skills";
import { addStack, takeFromSlot, withSlot } from "./inventory";
import { breakTargetAt, place } from "./actions";
import { maxHealthOf } from "./combat";
import { harvestCropInto, showerAt } from "./growing";
import { drawNectar, nectarHeld } from "./nectar";
import { createTileEntity } from "../world/tileEntities";
import { facedWay } from "./sling";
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
    // The thread wisp familiar: Aether comes back a little quicker (v0.9, 5.5).
    rate *= statOf(draft, player, ["aetherRegen"]).mul;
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
  // A spell of the longest kind on its holder, for the Stargazing capstone (5.11).
  if (spellLength(spell) >= (draft.balance.spells.capacity.at(-1) ?? 10))
    draft.count("long_spells", stack.item);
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

// Casting (6.4): a spellbook from the hand, a turret on its signal or timer, a rune trap on its cell.

/** Where a spell is cast from, and who pays. A turret and a rune have no caster. */
interface Caster {
  readonly player?: Player;
  /** The pickaxe tier a Break works as. */
  readonly tier: number;
  /** Where drops go when there is no one to hold them. */
  readonly at: Cell;
}

const named = (id: string) => glyphDef(id)?.name;
const countOf = (effect: Spell["effects"][number], augment: string) =>
  effect.augments.filter((id) => id === `glyph.${augment}`).length;

/** The cells an effect reaches: its target, and the square round it for each Area. */
function cellsOf(target: Cell, effect: Spell["effects"][number]): Cell[] {
  const r = countOf(effect, "area");
  const cells: Cell[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++)
      cells.push({ x: target.x + dx, y: target.y + dy, z: target.z });
  return cells;
}

/** The cell over a block, or the cell itself when it holds a piece. */
function pieceCell(zone: ZoneDraft, cell: Cell): Cell {
  if (zone.entity(cell.x, cell.y, cell.z)) return cell;
  return { ...cell, z: cell.z + 1 };
}

/** Breaks a block as a pickaxe of the caster's tier: nothing a tool could not break (387). */
function spellBreak(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  tier: number,
  fortune: number,
): boolean {
  if (zone.entity(cell.x, cell.y, cell.z)) return false;
  const found = breakTargetAt(zone, cell);
  if (!found.ok) return false;
  const def = zone.blockDef(cell.x, cell.y, cell.z);
  if (!def) return false;
  zone.removeBlock(cell.x, cell.y, cell.z);
  draft.count("broken", def.id);
  const earned =
    tier >= def.minTier && (def.tool === "pickaxe" || def.tool === "any" || def.minTier === 0);
  if (!earned) return true;
  const drops = zone.roll(def.drops, def.id);
  // Fortune: each rolls the block's drops once more, a third of the time (rolled only with it).
  for (let i = 0; i < fortune; i++)
    if (draft.rng.next() < 1 / 3) drops.push(...zone.roll(def.drops, def.id));
  zone.spawnDrops(drops, cell.x + 0.5, cell.y + 0.5, 2 * cell.z);
  return true;
}

/** Places the first block in the caster's bag in an empty cell over the target. Nothing replaced (387). */
function spellPlace(
  draft: Draft,
  zone: ZoneDraft,
  player: Player | undefined,
  cell: Cell,
): boolean {
  if (!player) return false;
  const slot = player.inventory.findIndex((stack) => {
    const places = stack ? draft.lookups.item(stack.item)?.places : undefined;
    return places !== undefined && draft.lookups.blockDef(places) !== undefined;
  });
  if (slot < 0) return false;
  const at = zone.isEmpty(cell.x, cell.y, cell.z) ? cell : { ...cell, z: cell.z + 1 };
  if (!zone.isEmpty(at.x, at.y, at.z)) return false;
  const current = draft.player(player.profileId) ?? player;
  return (
    place(
      draft,
      current,
      zone,
      { type: "place", profileId: player.profileId, slot, ...at },
      false,
    ) === undefined
  );
}

/** Swaps the target block for the first block in the bag, as the trowel's swap (387). */
function spellExchange(
  draft: Draft,
  zone: ZoneDraft,
  player: Player | undefined,
  cell: Cell,
): boolean {
  if (!player || zone.entity(cell.x, cell.y, cell.z)) return false;
  const old = zone.blockDef(cell.x, cell.y, cell.z);
  if (!old || old.unbreakable) return false;
  const found = breakTargetAt(zone, cell);
  if (!found.ok) return false;
  const current = draft.player(player.profileId) ?? player;
  const slot = current.inventory.findIndex((stack) => {
    const places = stack ? draft.lookups.item(stack.item)?.places : undefined;
    return (
      places !== undefined && places !== old.id && draft.lookups.blockDef(places) !== undefined
    );
  });
  const stack = current.inventory[slot];
  const next = stack ? draft.lookups.item(stack.item)?.places : undefined;
  const oldItem = draft.lookups.items.find((item) => item.places === old.id)?.id;
  if (!stack || !next || !oldItem) return false;
  const taken = takeFromSlot(current.inventory, slot, 1);
  if (!taken) return false;
  const added = addStack(taken.slots, { item: oldItem, count: 1 }, draft.lookups.item);
  if (added.left > 0) return false;
  draft.setPlayer({ ...current, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  zone.setBlock(cell.x, cell.y, cell.z, next);
  return true;
}

/** Lays a lamp of Light in the empty cell over the target, until 6:00 (D-268). */
function spellLight(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const at = zone.isEmpty(cell.x, cell.y, cell.z) ? cell : { ...cell, z: cell.z + 1 };
  if (!zone.isEmpty(at.x, at.y, at.z)) return false;
  const def = draft.lookups.tileEntityDef("te.phial_lamp");
  if (!def) return false;
  zone.putEntity(createTileEntity(def, at.x, at.y, at.z));
  return true;
}

/** Harvest picks a ripe crop and keeps the plant; Grow grows one a stage, once a day each. */
function spellHarvest(draft: Draft, zone: ZoneDraft, caster: Caster, cell: Cell): boolean {
  const at = pieceCell(zone, cell);
  return harvestCropInto(draft, zone, at, (stacks) => {
    if (caster.player) draft.give(caster.player.profileId, stacks);
    else zone.spawnDrops(stacks, caster.at.x + 0.5, caster.at.y + 0.5, 2 * caster.at.z);
    return true;
  });
}

function spellGrow(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const at = pieceCell(zone, cell);
  const key = `spellGrow:${zone.id}:${at.x},${at.y},${at.z}`;
  if ((draft.daily[key] ?? 0) > 0) return false;
  if (!showerAt(draft, zone, at)) return false;
  draft.daily = { ...draft.daily, [key]: 1 };
  return true;
}

/** The ground a body can stand on at a spot: an empty cell and the one over it, on a solid block. */
function standAt(zone: ZoneDraft, x: number, y: number, z: number): number | undefined {
  for (const layer of [z, z + 1, z - 1]) {
    const solid =
      zone.blockDef(x, y, layer - 1)?.solid !== false && !!zone.blockDef(x, y, layer - 1);
    if (solid && zone.isEmpty(x, y, layer) && zone.isEmpty(x, y, layer + 1)) return layer;
  }
  return undefined;
}

function moveTo(draft: Draft, player: Player, x: number, y: number, z: number): void {
  const current = draft.player(player.profileId) ?? player;
  draft.setPlayer({ ...current, body: { ...current.body, x: x + 0.5, y: y + 0.5, h: 2 * z } });
}

/**
 * Works a spell's effects at a target (6.4): each effect on its cells, with
 * its augments. Combat effects work only from a focus. Returns how many
 * things it did, so a spell that did nothing is refused and costs nothing.
 */
export function castEffects(
  draft: Draft,
  zone: ZoneDraft,
  spell: Spell,
  target: Cell,
  caster: Caster,
): number {
  let done = 0;
  for (const effect of spell.effects) {
    const name = named(effect.glyph);
    const cells = cellsOf(target, effect);
    const amplify = countOf(effect, "amplify");
    switch (name) {
      case "break":
        for (const cell of cells)
          if (spellBreak(draft, zone, cell, caster.tier + amplify, countOf(effect, "fortune")))
            done++;
        break;
      case "place":
        for (const cell of cells)
          if (spellPlace(draft, zone, caster.player && draft.player(caster.player.profileId), cell))
            done++;
        break;
      case "exchange":
        for (const cell of cells)
          if (
            spellExchange(draft, zone, caster.player && draft.player(caster.player.profileId), cell)
          )
            done++;
        break;
      case "harvest":
        for (const cell of cells) if (spellHarvest(draft, zone, caster, cell)) done++;
        break;
      case "grow":
        for (const cell of cells) if (spellGrow(draft, zone, cell)) done++;
        break;
      case "light":
        if (spellLight(draft, zone, target)) done++;
        break;
      case "heal": {
        const player = caster.player && draft.player(caster.player.profileId);
        if (!player) break;
        const max = maxHealthOf(draft, player);
        if (player.health >= max) break;
        const heal = draft.balance.spells.heal * effectScale(effect);
        draft.setPlayer({ ...player, health: Math.min(max, player.health + heal) });
        done++;
        break;
      }
      case "blink": {
        const player = caster.player && draft.player(caster.player.profileId);
        if (!player) break;
        const far = Math.hypot(target.x + 0.5 - player.body.x, target.y + 0.5 - player.body.y);
        if (far > draft.balance.spells.blinkTiles + 0.5) break;
        const z = standAt(zone, target.x, target.y, target.z + 1);
        if (z === undefined) break;
        moveTo(draft, player, target.x, target.y, z);
        done++;
        break;
      }
      case "leap": {
        const player = caster.player && draft.player(caster.player.profileId);
        if (!player) break;
        const [dx, dy] = facedWay(player.aim);
        const tiles = draft.balance.spells.leapTiles;
        const x = Math.floor(player.body.x) + dx * tiles;
        const y = Math.floor(player.body.y) + dy * tiles;
        const z = standAt(zone, x, y, Math.floor(player.body.h / 2));
        if (z === undefined) break;
        moveTo(draft, player, x, y, z);
        done++;
        break;
      }
      default:
        // Harm, Ignite, Freeze, Pull, Push and Gust fight from a focus (spellAttack).
        break;
    }
  }
  return done;
}

/** The target of a form, from where a caster stands, toward a cell. */
function formTarget(
  draft: Draft,
  zone: ZoneDraft,
  spell: Spell,
  from: { x: number; y: number; z: number },
  cell: Cell,
): Cell | undefined {
  switch (named(spell.form)) {
    case "touch":
    case "rune_trap":
      return cell;
    case "self":
      return { x: Math.floor(from.x), y: Math.floor(from.y), z: from.z };
    case "underfoot":
      return { x: Math.floor(from.x), y: Math.floor(from.y), z: from.z - 1 };
    case "projectile": {
      // The first thing it meets on its way, up to 8 tiles.
      const range = draft.balance.spells.projectileTiles;
      const dx = cell.x + 0.5 - from.x;
      const dy = cell.y + 0.5 - from.y;
      const far = Math.hypot(dx, dy);
      if (far > range + 0.5) return undefined;
      const steps = Math.max(1, Math.ceil(far * 2));
      for (let i = 1; i <= steps; i++) {
        const x = Math.floor(from.x + (dx * i) / steps);
        const y = Math.floor(from.y + (dy * i) / steps);
        if (x === cell.x && y === cell.y) break;
        if (!zone.isEmpty(x, y, cell.z) && !zone.entity(x, y, cell.z)?.def.startsWith("te.rune"))
          return { x, y, z: cell.z };
      }
      return cell;
    }
    default:
      return undefined;
  }
}

/** Lays a rune trap on the cell over a target: it casts there for a game hour (5.4). */
function layRune(draft: Draft, zone: ZoneDraft, spell: Spell, target: Cell, by?: string): boolean {
  const at = pieceCell(zone, target);
  if (!zone.isEmpty(at.x, at.y, at.z)) return false;
  const def = draft.lookups.tileEntityDef("te.rune_trap");
  if (!def) return false;
  const until = draft.tick + draft.balance.time.ticksPerHour;
  const rune = { ...createTileEntity(def, at.x, at.y, at.z) };
  zone.putEntity({
    ...rune,
    state: { ...rune.state, rune: { spell, until, ...(by ? { by } : {}) } },
  });
  scheduleRune(draft, zone, at);
  return true;
}

const runeKey = (cell: Cell) => `rune:${cell.x},${cell.y},${cell.z}`;
function scheduleRune(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  zone.schedule({
    atTick: zone.after(draft.balance.spells.runeEverySec),
    key: runeKey(cell),
    kind: "rune",
    ...cell,
  });
}

/** A rune trap's event: it casts on its cell, and goes when its hour is over. */
export function runeEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const rune = entity?.state.rune;
  if (!entity || !rune) return;
  if (draft.tick >= rune.until) {
    zone.removeEntity(cell.x, cell.y, cell.z);
    return;
  }
  const by = rune.by ? draft.player(rune.by) : undefined;
  const ground = { ...cell, z: cell.z - 1 };
  // A rune works its effects on the cell it lies on, with no caster but who laid it.
  castEffects(draft, zone, { ...rune.spell, form: "glyph.touch" }, ground, {
    ...(by && by.zoneId === zone.id ? { player: by } : {}),
    tier: draft.balance.spells.breakTiers[0] ?? 3,
    at: cell,
  });
  scheduleRune(draft, zone, cell);
}

/**
 * A spellbook in hand cast at a cell (5.4, test 387): its spell's form finds
 * the target, its effects work there with every check a tool has, and it
 * costs its Aether only when it did something.
 */
export function castBook(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const stack = player.inventory[player.selected];
  const tier = stack ? holderTier(stack.item) : undefined;
  const spell = spellOn(stack);
  if (!stack || !tier || !stack.item.startsWith("item.spellbook_") || !spell) return "wrong_target";
  const cost = spellCost(spell) * glyphCostOf(draft, player);
  if (spellsOf(player).aether < cost) return "no_aether";
  const feet = { x: player.body.x, y: player.body.y, z: Math.floor(player.body.h / 2) };
  const form = named(spell.form);
  // Touch, Place and Break reach no further than the hand.
  if ((form === "touch" || form === "rune_trap") && !reaches(draft, player, cell)) return "too_far";
  if (form === "orbit") return "wrong_target";
  const target = formTarget(draft, zone, spell, feet, cell);
  if (!target) return "too_far";
  const caster: Caster = {
    player,
    tier: draft.balance.spells.breakTiers[tier.index] ?? 3,
    at: target,
  };
  const done =
    form === "rune_trap"
      ? layRune(draft, zone, spell, target, player.profileId)
        ? 1
        : 0
      : castEffects(draft, zone, spell, target, caster);
  if (done === 0) return "wrong_target";
  const after = draft.player(player.profileId) ?? player;
  spendAether(draft, after, cost);
  draft.count("spells_cast", "book");
  castXp(draft, player.profileId);
  return undefined;
}

/** Sets a turret's timer, 2 to 60 seconds, or 0 for its signal alone (5.4). */
export function turretSet(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  every: number,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !zone.entityDef(entity)?.tags.includes("spell_turret")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const rules = draft.balance.spells;
  const sec = every <= 0 ? 0 : Math.max(rules.turretMinSec, Math.min(rules.turretMaxSec, every));
  zone.putEntity({ ...entity, state: { ...entity.state, turret: { every: sec } } });
  const key = `turret:${cell.x},${cell.y},${cell.z}`;
  zone.cancel(key);
  if (sec > 0) zone.schedule({ atTick: zone.after(sec), key, kind: "turret", ...cell });
  return undefined;
}

/** A turret's timer: it casts, and waits its seconds again. */
export function turretEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const every = entity?.state.turret?.every ?? 0;
  if (!entity || every <= 0) return;
  castTurret(draft, zone, cell);
  zone.schedule({
    atTick: zone.after(every),
    key: `turret:${cell.x},${cell.y},${cell.z}`,
    kind: "turret",
    ...cell,
  });
}

const FACED: Record<string, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/**
 * A turret casts its parchment's spell at the cell it faces (5.4, test 388),
 * paying 2 Nectar an Aether from the nearest pool within 6. Blink and Leap
 * never work from a turret, and a cast that did nothing costs nothing.
 */
export function castTurret(draft: Draft, zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const spell = spellOn(entity?.state.container?.slots[0]);
  if (!entity || !spell) return false;
  if (glyphsOf(spell).some((id) => id === "glyph.blink" || id === "glyph.leap")) return false;
  const rules = draft.balance.spells;
  const cost = spellCost(spell) * rules.turretNectar;
  const pool = [...zone.tileEntities.values()]
    .filter((one) => zone.entityDef(one)?.tags.includes("pool"))
    .map((one) => ({ one, far: Math.hypot(one.x - cell.x, one.y - cell.y) }))
    .filter(({ far }) => far <= rules.poolTiles)
    .sort((a, b) => a.far - b.far || a.one.y - b.one.y || a.one.x - b.one.x)[0]?.one;
  if (!pool || nectarHeld(draft, zone, pool) < cost) return false;
  const [dx, dy] = FACED[entity.state.facing ?? "s"] ?? [0, 1];
  const front = { x: cell.x + dx, y: cell.y + dy, z: cell.z };
  // The cell it faces: a piece there, or the ground under it.
  const target = zone.entity(front.x, front.y, front.z) ? front : { ...front, z: front.z - 1 };
  const form = named(spell.form);
  const done =
    form === "rune_trap"
      ? layRune(draft, zone, spell, target)
        ? 1
        : 0
      : castEffects(draft, zone, spell, target, {
          tier: rules.breakTiers[2] ?? 5,
          at: front,
        });
  if (done === 0) return false;
  drawNectar(draft, zone, pool, cost);
  draft.count("spells_cast", "turret");
  return true;
}

/** What a character's glyphs cost: the Arcanist's perk makes them cheaper (v0.9, 5.12). */
export function glyphCostOf(draft: Draft, player: Player): number {
  return statOf(draft, player, ["glyphCost"]).mul;
}

/** Arcana XP for a spell cast, which the Arcanist earns as calling XP (v0.9, 5.12). */
export function castXp(draft: Draft, profileId: string): void {
  addXp(
    draft,
    profileId,
    { skill: "skill.arcana", amount: draft.balance.spells.castXp },
    1,
    "spell",
  );
}
