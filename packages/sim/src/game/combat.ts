import { checkTrace } from "@azalea/content";
import { learn, livingEarn } from "./living";
import { castCost, castXp, focusWeapon, glyphCostOf, spendAether } from "./spells";
import { wardTakes } from "./charms";
import { foundGear } from "./gear";
import type {
  AttackDef,
  CreatureAttackDef,
  CreatureDef,
  WeaponClass,
  WeaponDef,
} from "@azalea/content";
import { bodyAt, dodging, shoveBody, standsAt } from "../movement";
import type { ItemStack } from "../world/tileEntities";
import { NO_COMBAT, componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { hold } from "./days";
import { heartsOf } from "./friendship";
import {
  bossSoothed,
  cutPieces,
  brambleCut,
  fixtureRoleOf,
  pieceDone,
  restOf,
  roomCleared,
  roomPieces,
  shotOpens,
  wellAspects,
} from "./dungeons";
import { credit } from "./economy";
import { canSee } from "./light";
import { addXp, statOf } from "./skills";
import { GOLEM_WEAPON, HOME_ZONE, golemBody } from "@azalea/content";
import type {
  Aim,
  CombatTarget,
  Companion,
  Creature,
  GameReject,
  HeldStatus,
  Lasting,
  Player,
  Villager,
} from "./state";

/**
 * Combat (docs/25-milestone-v0.4-spec.md, 5.11 and 6.8, D-071, D-098). Only
 * in a zone that fights (a dungeon): weapons fire by themselves when their
 * cooldown is ready and their pattern finds a creature, creatures wind up
 * every attack where a player can see it, and a player at 0 health is down
 * until a friend stands by them or the time is up. Nothing is ever lost but a
 * few Pels on waking (call 7).
 */

/** Two layers up or down still counts as the same floor for a fight. */
const SAME_FLOOR_HALF = 4;
/** A creature's melee reach when its attack says no radius. */
const MELEE_RADIUS = 1;

// Reading the numbers

/** How many weapon slots are open: one, a second after the second Blooming, a third after the fourth (D-071). */
export function weaponSlotsOpen(draft: Draft): number {
  const slots = draft.balance.combat.weaponSlots;
  return slots[Math.min(draft.blooms, slots.length - 1)] ?? 1;
}

/** The slot a weapon lent by an Eddy boon fights from, past the three of the bag (5.10). */
export const BORROWED_SLOT = 3;

/** What a player fights with in a slot: the bag's, or the borrowed weapon. */
function stackIn(player: Player, slot: number): ItemStack | null {
  if (slot === BORROWED_SLOT) return player.borrowed ? { item: player.borrowed, count: 1 } : null;
  return player.weapons[slot] ?? null;
}

/** The weapon a stack is, if it is one. */
export function weaponOf(draft: Draft, stack: ItemStack | null | undefined): WeaponDef | undefined {
  const id = stack ? draft.lookups.item(stack.item)?.weapon : undefined;
  const weapon = id ? draft.lookups.weapon(id) : undefined;
  // A focus fights with the spell inscribed on it (v0.9, 5.4).
  if (weapon && stack?.item.startsWith("item.focus_")) return focusWeapon(stack, weapon);
  return weapon;
}

/** What one attack of a weapon does in a player's hands now: power, reach, cooldown and crit. */
export interface AttackNumbers {
  readonly power: number;
  readonly range: number;
  readonly cooldownTicks: number;
  readonly crit: number;
}

function classStat(
  draft: Draft,
  player: Player | null,
  stat: "attackPower" | "attackCooldown" | "attackRange",
  cls: WeaponClass,
) {
  return player ? statOf(draft, player, [stat, `${stat}.${cls}`]) : { add: 0, mul: 1 };
}

/** The numbers of an attack. A companion (no player) fights with the plain numbers. */
export function attackNumbers(
  draft: Draft,
  player: Player | null,
  weapon: WeaponDef,
  attack: AttackDef,
  stack: ItemStack | null | undefined,
): AttackNumbers {
  const base = draft.balance.weaponClass[weapon.class];
  const rules = draft.balance.combat;
  const inst = stack?.inst && "weapon" in stack.inst ? stack.inst.weapon : undefined;
  const power = classStat(draft, player, "attackPower", weapon.class);
  const cooldown = classStat(draft, player, "attackCooldown", weapon.class);
  const range = classStat(draft, player, "attackRange", weapon.class);
  return {
    power:
      attack.power *
      base.power *
      // A bud may temper every slot a level higher (the second bud, call 41).
      (1 + ((inst?.temper ?? 0) + budTemper(draft)) * draft.balance.temper.perLevel) *
      (1 + (inst?.stars ?? 0) * rules.starPower) *
      (1 + power.add) *
      power.mul,
    range: Math.max(0.5, ((attack.range ?? base.range) + range.add) * range.mul),
    cooldownTicks: Math.max(
      1,
      Math.round(ticks(attack.cooldownSec ?? base.cooldownSec) * (1 + cooldown.add) * cooldown.mul),
    ),
    crit: Math.max(0, rules.baseCrit + (player ? statOf(draft, player, ["critChance"]).add : 0)),
  };
}

/** A creature's attacks now: a boss's phase by its health, otherwise its own. */
function attacksOf(def: CreatureDef, creature: Creature): readonly CreatureAttackDef[] {
  // Hidden, its caps puff for it (D-182).
  if (creature.hiding && def.hides) return [def.hides.puff];
  // Under the sand, its only move is to come up (D-183).
  if (creature.diving && def.dives) return [def.dives.surface];
  // A boss that shifts fights with the set it is in (D-370).
  if (def.shifts) return def.shifts.sets[creature.shift ?? 0]?.attacks ?? def.attacks;
  const fraction = creature.health / creature.maxHealth;
  let attacks = def.attacks;
  for (const phase of def.phases ?? []) if (fraction <= phase.below) attacks = phase.attacks;
  return attacks;
}

function statusEffects(draft: Draft, statuses: readonly HeldStatus[], stat: string) {
  let add = 0;
  let mul = 1;
  for (const held of statuses) {
    for (const effect of draft.lookups.status(held.id)?.effects ?? []) {
      if (effect.stat !== stat) continue;
      if (effect.op === "add") add += effect.value;
      else mul *= effect.value;
    }
  }
  return { add, mul };
}

// Geometry on the ground

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

function toward(ax: number, ay: number, bx: number, by: number): Aim {
  const length = Math.hypot(bx - ax, by - ay);
  return length === 0 ? { dx: 0, dy: 1 } : { dx: (bx - ax) / length, dy: (by - ay) / length };
}

function turn(aim: Aim, degrees: number): Aim {
  const r = (degrees * Math.PI) / 180;
  return {
    dx: aim.dx * Math.cos(r) - aim.dy * Math.sin(r),
    dy: aim.dx * Math.sin(r) + aim.dy * Math.cos(r),
  };
}

/** How far along a ray a point lies, and how far it is from the ray. */
function alongRay(ox: number, oy: number, aim: Aim, x: number, y: number) {
  const along = (x - ox) * aim.dx + (y - oy) * aim.dy;
  const across = Math.abs((x - ox) * aim.dy - (y - oy) * aim.dx);
  return { along, across };
}

// Who fights: a player, or a villager along as a companion (call 40)

const COMPANION_KEY = "companion:";

/** Whoever holds a weapon in a fight. Both fire by the same rules (D-099). */
interface Fighter {
  /** What it leaves is keyed by this: a profile id, or `companion:<villager>`. */
  readonly key: string;
  /** Whom a hit counts for: the player, or the player a companion came with. */
  readonly credit: string;
  /** The villager, for a companion. */
  readonly villager: string | null;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly aim: Aim;
  /** A player's own numbers; a companion has none. */
  readonly player: Player | null;
}

function playerFighter(player: Player): Fighter {
  const { x, y, h } = player.body;
  const key = player.profileId;
  return { key, credit: key, villager: null, x, y, h, aim: player.aim, player };
}

function companionFighter(one: Companion): Fighter {
  const { x, y, h, aim } = one;
  const key = COMPANION_KEY + one.villager;
  return { key, credit: one.owner, villager: one.villager, x, y, h, aim, player: null };
}

/** A fighter still able to fight in this zone, by its key. */
function fighterOf(draft: Draft, zone: ZoneDraft, key: string): Fighter | undefined {
  if (key.startsWith(COMPANION_KEY)) {
    const villager = key.slice(COMPANION_KEY.length);
    const one = zone.combat.companions.find((c) => c.villager === villager);
    return one ? companionFighter(one) : undefined;
  }
  const player = draft.player(key);
  if (!player || player.zoneId !== zone.id || player.combat.down) return undefined;
  return playerFighter(player);
}

/** A villager's signature weapon (D-105). */
function signatureOf(draft: Draft, villager: string): WeaponDef | undefined {
  // A guard golem fights with its slam (v0.9, 5.5, D-363).
  if (villager.startsWith(GOLEM_PREFIX)) return draft.lookups.weapon(GOLEM_WEAPON);
  const id = draft.lookups.villager(villager)?.weapon;
  return id ? draft.lookups.weapon(id) : undefined;
}

/** The weapon a fighter holds in a slot, and its stack (a companion's has none). */
function armsOf(
  draft: Draft,
  fighter: Fighter,
  slot: number,
): { weapon: WeaponDef; stack: ItemStack | null } | undefined {
  if (fighter.player) {
    const stack = stackIn(fighter.player, slot);
    const weapon = weaponOf(draft, stack);
    return weapon ? { weapon, stack } : undefined;
  }
  const weapon = fighter.villager && slot === 0 ? signatureOf(draft, fighter.villager) : undefined;
  return weapon ? { weapon, stack: null } : undefined;
}

// The zone's creatures

function sameFloor(a: { h: number }, b: { h: number }): boolean {
  return Math.abs(a.h - b.h) <= SAME_FLOOR_HALF;
}

/** Creatures a fighter can reach now, nearest first. In the dark, only those someone sees. */
function creaturesNear(draft: Draft, zone: ZoneDraft, from: Fighter, range: number): Creature[] {
  return zone.combat.creatures
    .filter(
      (one) =>
        one.health > 0 && !hidden(one) && sameFloor(one, from) && canSee(draft, zone, from, one),
    )
    .map((one) => ({ one, d: dist(from.x, from.y, one.x, one.y) }))
    .filter(({ d }) => d <= range)
    .sort((a, b) => a.d - b.d || a.one.id - b.one.id)
    .map(({ one }) => one);
}

function updateCreature(zone: ZoneDraft, next: Creature): void {
  zone.setCombat({
    ...zone.combat,
    creatures: zone.combat.creatures.map((one) => (one.id === next.id ? next : one)),
  });
}

function creatureById(zone: ZoneDraft, id: number): Creature | undefined {
  return zone.combat.creatures.find((one) => one.id === id);
}

/** Puts a creature in a zone (a room's spawn, a test, a dev tool). At the cap it waits: refused. */
export function spawnCreature(
  draft: Draft,
  zone: ZoneDraft,
  id: string,
  at: { x: number; y: number; h: number },
  room: string | null = null,
  /** Health times this (an Eddy wave at depth, 6.8). */
  mul = 1,
): Creature | undefined {
  const def = draft.lookups.creature(id);
  if (!def) return undefined;
  const alive = zone.combat.creatures.filter((one) => one.health > 0).length;
  if (alive >= draft.balance.combat.creaturesPerZone) return undefined;
  const players = draft.sortedPlayers(zone.id).length;
  const boss = def.behavior === "boss";
  const maxHealth = Math.round(
    def.health *
      mul *
      (boss ? 1 + draft.balance.combat.bossPerExtraPlayer * Math.max(0, players - 1) : 1),
  );
  const creature: Creature = {
    id: zone.combat.nextId,
    def: id,
    x: at.x,
    y: at.y,
    h: at.h,
    aim: { dx: 0, dy: 1 },
    health: maxHealth,
    maxHealth,
    home: { x: at.x, y: at.y, h: at.h },
    statuses: [],
    ready: attacksOf(def, { health: 1, maxHealth: 1 } as Creature).map(() => draft.tick),
    made: 0,
    windup: null,
    roam: null,
    lastHitBy: null,
    room,
    scaledFor: Math.max(1, players),
    dizzyUntilTick: 0,
    dizzyMul: 1,
    opening: null,
    ...(mul !== 1 ? { mul } : {}),
    ...(def.strands ? { strands: weave(draft, zone, def.strands.count, room) } : {}),
  };
  zone.setCombat({
    ...zone.combat,
    creatures: [...zone.combat.creatures, creature],
    nextId: zone.combat.nextId + 1,
  });
  return creature;
}

/**
 * When a zone empties, its creatures go back where they were put, with full
 * health and nothing on them, and what weapons left there is gone (call 6).
 */
export function restCreatures(zone: ZoneDraft): void {
  if (zone.combat === NO_COMBAT) return;
  zone.setCombat({
    ...zone.combat,
    lasting: [],
    companions: [],
    creatures: zone.combat.creatures.map((creature) => {
      const one = { ...creature };
      delete one.hideAtTick;
      delete one.strandParts;
      // Its strands wind up again (5.10).
      if (one.strands) one.strands = one.strands.map((strand) => ({ ...strand, undone: false }));
      return {
        ...one,
        ...one.home,
        health: one.maxHealth,
        statuses: [],
        windup: null,
        roam: null,
        dizzyUntilTick: 0,
        opening: null,
        hiding: null,
        diving: null,
      };
    }),
  });
}

// Hits

function emitHit(
  draft: Draft,
  zone: ZoneDraft,
  target: CombatTarget,
  amount: number,
  at: { x: number; y: number },
  crit = false,
  heal = false,
  from?: { x: number; y: number },
  /** The weapon and its attack that landed it, so the client draws its look (D-337). */
  by?: { weapon: string; attack: number },
): void {
  draft.out.push({
    type: "hit",
    zoneId: zone.id,
    target,
    amount,
    crit,
    heal,
    x: at.x,
    y: at.y,
    ...(from ? { from: { x: from.x, y: from.y } } : {}),
    ...(by ? { weapon: by.weapon, attack: by.attack } : {}),
  });
}

function withStatus(statuses: readonly HeldStatus[], held: HeldStatus): HeldStatus[] {
  return [...statuses.filter((one) => one.id !== held.id), held];
}

/** A weapon's hit on a creature: the damage formula of 6.8, its front armor, its effect. */
function hitCreature(
  draft: Draft,
  zone: ZoneDraft,
  by: Fighter,
  target: Creature,
  numbers: AttackNumbers,
  attack: AttackDef,
  options: {
    fromAbove?: boolean;
    source?: { x: number; y: number };
    weapon?: { id: string; attacks: readonly AttackDef[] };
  } = {},
): void {
  const found = creatureById(zone, target.id);
  const def = found ? draft.lookups.creature(found.def) : undefined;
  if (!found || !def || found.health <= 0 || hidden(found)) return;
  // Shielded while too few of its pylons are cut (the Overseer, 6.11).
  if (def.shield && cutPieces(draft, zone, found.room ?? "", def.shield.role) < def.shield.down) {
    return;
  }
  const rules = draft.balance.combat;
  const crit = draft.rng.chance(Math.min(1, numbers.crit));
  const defense = def.defense + statusEffects(draft, found.statuses, "defense").add;
  let raw = numbers.power * (crit ? rules.critMul : 1) - defense * rules.defenseMul;
  // Sitting dizzy, it takes more (a sneeze, the end of a roll).
  if (found.dizzyUntilTick > draft.tick) raw *= found.dizzyMul;
  // Armored in front: a hit from where it faces is softened (a shellbug: go around).
  const from = toward(found.x, found.y, by.x, by.y);
  if (def.frontArmor !== undefined && !options.fromAbove) {
    if (from.dx * found.aim.dx + from.dy * found.aim.dy > 0.5) raw *= def.frontArmor;
  }
  // Armor that falls away on a piece (Old Mossback on glowing moss the Lantern woke).
  // Or for a foe the wind lifted (the Squall Matron and `updraft`, D-195).
  if (def.armor && !armorFalls(draft, zone, found, def, def.armor, by)) raw *= def.armor.mul;
  // A set that reflects sends a shot back at its shooter while it is not dizzy (D-370).
  if (reflects(draft, found, def, attack)) {
    if (by.player) reflectShot(draft, zone, found, def, by.player, raw);
    emitHit(draft, zone, { kind: "creature", id: found.id }, 0, found);
    return;
  }
  // Thorns are cut, not hurt: every hit takes one (a bramble wall, D-115).
  const amount = def.brittle ? 1 : Math.max(1, Math.round(raw));
  let next: Creature = {
    ...found,
    health: Math.max(0, found.health - amount),
    lastHitBy: by.credit,
  };
  next = applyEffect(draft, zone, next, attack.effect, by);
  // The copper coil ring (5.9): now and then a hit leaves it shocked. Rolled only for a wearer.
  const shock = by.player ? statOf(draft, by.player, ["shockOnHit"]).add : 0;
  if (shock > 0 && draft.rng.chance(Math.min(1, shock))) {
    next = applyEffect(draft, zone, next, "status.shocked", by);
  }
  updateCreature(zone, next);
  // Living armor learns a keen edge from hits landed (v0.9, 5.2).
  if (!by.villager) livingEarn(draft, by.credit, "keen", 1);
  emitHit(
    draft,
    zone,
    { kind: "creature", id: found.id },
    amount,
    next,
    crit,
    false,
    options.source,
    options.weapon
      ? { weapon: options.weapon.id, attack: Math.max(0, options.weapon.attacks.indexOf(attack)) }
      : undefined,
  );
}

/** The cells under a creature's footprint, on the layer its feet stand on. */
function cellsUnder(creature: Creature, def: CreatureDef): { x: number; y: number; z: number }[] {
  const [w, h] = def.size;
  const z = Math.ceil(creature.h / 2);
  const out: { x: number; y: number; z: number }[] = [];
  for (let y = Math.floor(creature.y - h / 2); y <= Math.floor(creature.y + h / 2 - 0.01); y++) {
    for (let x = Math.floor(creature.x - w / 2); x <= Math.floor(creature.x + w / 2 - 0.01); x++) {
      out.push({ x, y, z });
    }
  }
  return out;
}

/** Whether a creature stands on a piece of this role that shows its done look. */
function armorFalls(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  armor: NonNullable<CreatureDef["armor"]>,
  by: Fighter,
): boolean {
  if (armor.unlessOn) return standsOnDone(draft, zone, creature, def, armor.unlessOn);
  // A rust beetle the Charge Glove stunned (6.11).
  if (armor.unlessDizzy) return creature.dizzyUntilTick > draft.tick;
  const held = by.player ? draft.player(by.player.profileId)?.statuses : undefined;
  return (held ?? []).some((one) => one.id === armor.unlessFoe && one.untilTick > draft.tick);
}

/** A glide that lands gives `status.updraft` for a moment (D-195). */
export function landGlide(draft: Draft, profileId: string): void {
  const player = draft.player(profileId);
  const status = draft.lookups.status(UPDRAFT);
  if (!player || !status) return;
  const held = { id: UPDRAFT, sinceTick: draft.tick, untilTick: draft.tick + ticks(status.sec) };
  draft.setPlayer({ ...player, statuses: withStatus(player.statuses, held) });
}

const UPDRAFT = "status.updraft";

function standsOnDone(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  role: string,
): boolean {
  return cellsUnder(creature, def).some(({ x, y, z }) => {
    const entity = zone.entity(x, y, z);
    return (
      entity !== undefined && fixtureRoleOf(draft, entity.def) === role && pieceDone(draft, entity)
    );
  });
}

/**
 * Awake glowing moss under a creature and where its slam landed goes back to
 * sleep (Old Mossback, 5.12).
 */
function trample(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  at: { x: number; y: number },
  radius: number,
): void {
  const z = Math.ceil(creature.h / 2);
  const cells = cellsUnder(creature, def);
  const r = Math.ceil(radius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = Math.floor(at.x) + dx;
      const y = Math.floor(at.y) + dy;
      if (Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y) <= radius + 0.5) cells.push({ x, y, z });
    }
  }
  for (const { x, y } of cells) {
    const entity = zone.entity(x, y, z);
    const fixture = entity?.state.fixture;
    if (!entity || !fixture || fixtureRoleOf(draft, entity.def) !== "moss") continue;
    if (fixture.look === null) continue;
    zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look: null } } });
  }
}

/**
 * The Ember Lantern's flame on a bramble wall: cut at once, as if by its last
 * hit (D-115, D-142). False for anything else, which a flame does not hurt.
 */
export function burnBramble(draft: Draft, zone: ZoneDraft, id: number, by: string): boolean {
  const found = creatureById(zone, id);
  const def = found ? draft.lookups.creature(found.def) : undefined;
  if (!found || !def?.brittle || found.health <= 0) return false;
  updateCreature(zone, { ...found, health: 0, lastHitBy: by });
  return true;
}

/** A status or a shove a weapon leaves on a creature. */
function applyEffect(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  effect: AttackDef["effect"],
  by: Fighter,
): Creature {
  if (!effect) return creature;
  if (effect === "knockback" || effect === "pull") {
    const away = toward(by.x, by.y, creature.x, creature.y);
    const rules = draft.balance.combat;
    const to =
      effect === "knockback"
        ? { x: creature.x + away.dx * rules.shoveTiles, y: creature.y + away.dy * rules.shoveTiles }
        : { x: by.x + away.dx, y: by.y + away.dy };
    return standsAt(bodyAt(to.x, to.y, creature.h), zone.view, draft.config)
      ? { ...creature, ...to }
      : creature;
  }
  const status = draft.lookups.status(effect);
  if (!status) return creature;
  // The static eel familiar: a shock its character lands lasts longer (v0.9, 5.5).
  const longer =
    effect === "status.shocked" && by.player ? statOf(draft, by.player, ["shockTime"]).mul : 1;
  const held = {
    id: effect,
    sinceTick: draft.tick,
    untilTick: draft.tick + ticks(status.sec * longer),
    from: by.credit,
  };
  return { ...creature, statuses: withStatus(creature.statuses, held) };
}

/** A creature blown along a way by a gust, as far as it can stand (5.9). */
function pushed(draft: Draft, zone: ZoneDraft, creature: Creature, way: Aim): Creature {
  const tiles = draft.balance.combat.gustTiles;
  // Step back from the full push until the creature can stand there.
  for (let share = 1; share > 0; share -= 0.25) {
    const to = { x: creature.x + way.dx * tiles * share, y: creature.y + way.dy * tiles * share };
    if (standsAt(bodyAt(to.x, to.y, creature.h), zone.view, draft.config)) {
      return { ...creature, ...to };
    }
  }
  return creature;
}

// Weapons (5.11, v0.5 5.9): the eighteen patterns

/** True when the pattern found something and fired. */
function fire(
  draft: Draft,
  zone: ZoneDraft,
  fighter: Fighter,
  slot: number,
  index: number,
  manual = false,
): boolean {
  const arms = armsOf(draft, fighter, slot);
  const weapon = arms?.weapon;
  const attack = weapon?.attacks[index];
  if (!arms || !weapon || !attack) return false;
  const numbers = attackNumbers(draft, fighter.player, weapon, attack, arms.stack);
  const rules = draft.balance.combat;
  const near = creaturesNear(draft, zone, fighter, numbers.range);
  const { x, y, aim } = fighter;
  const hit = (target: Creature, fromAbove = false) =>
    hitCreature(draft, zone, fighter, target, numbers, attack, { fromAbove, weapon });
  // Manual mode (D-151): an aimed attack takes the nearest creature inside a
  // cone around where the player points, and swings at the air without one.
  const aimed = manual && AIMED_PATTERNS.has(attack.pattern);
  const coneCos = Math.cos((rules.manualConeDegrees * Math.PI) / 180);
  const inCone = (one: Creature) => {
    const to = toward(x, y, one.x, one.y);
    return to.dx * aim.dx + to.dy * aim.dy >= coneCos;
  };
  const pick = (): Creature | undefined => {
    if (aimed) return near.find(inCone);
    switch (attack.target ?? "nearest") {
      case "nearest":
        return near[0];
      case "farthest":
        return near.at(-1);
      case "random":
        return near.length > 0 ? draft.rng.pick(near) : undefined;
      case "facing":
        return inLine(near, aim)[0];
    }
  };
  const inLine = (list: readonly Creature[], aim: Aim) =>
    list
      .map((one) => ({ one, ...alongRay(x, y, aim, one.x, one.y) }))
      .filter(({ along, across }) => along > 0 && across <= rules.lineWidth)
      .sort((a, b) => a.along - b.along)
      .map(({ one }) => one);
  const fired = (tx: number, ty: number) =>
    draft.out.push({
      type: "fired",
      zoneId: zone.id,
      profileId: fighter.credit,
      villager: fighter.villager,
      weapon: weapon.id,
      attack: index,
      x,
      y,
      tx,
      ty,
    });

  const shoot = (): boolean => {
    switch (attack.pattern) {
      case "slash": {
        const cos = Math.cos((rules.arcDegrees * Math.PI) / 180);
        const inArc = near.filter((one) => {
          const to = toward(x, y, one.x, one.y);
          return to.dx * aim.dx + to.dy * aim.dy >= cos;
        });
        if (inArc.length === 0) return false;
        for (const one of inArc) hit(one);
        fired(x + aim.dx, y + aim.dy);
        return true;
      }
      case "thrust": {
        const line = inLine(near, aim);
        if (line.length === 0) return false;
        for (const one of attack.pierce ? line : line.slice(0, 1)) hit(one);
        fired(x + aim.dx * numbers.range, y + aim.dy * numbers.range);
        return true;
      }
      case "shot":
      case "strike": {
        const target = pick();
        if (!target) return false;
        const shots = attack.pattern === "shot" ? (attack.count ?? 1) : 1;
        for (let shot = 0; shot < shots; shot++) hit(target, attack.pattern === "strike");
        fired(target.x, target.y);
        return true;
      }
      case "volley": {
        const first = pick();
        if (!first) return false;
        const aim = aimed ? fighter.aim : toward(x, y, first.x, first.y);
        const count = attack.count ?? 3;
        for (let shot = 0; shot < count; shot++) {
          const way = turn(aim, (shot - (count - 1) / 2) * rules.volleyDegrees);
          const line = inLine(near, way);
          for (const one of attack.pierce ? line : line.slice(0, 1)) hit(one);
        }
        fired(first.x, first.y);
        return true;
      }
      case "line":
      case "boomerang": {
        const first = pick();
        if (!first) return false;
        const line = inLine(near, aimed ? aim : toward(x, y, first.x, first.y));
        // A beam goes through everything; a boomerang hits each going out and coming back.
        const times = attack.pattern === "boomerang" ? 2 : 1;
        for (let pass = 0; pass < times; pass++) for (const one of line) hit(one);
        fired(first.x, first.y);
        return true;
      }
      case "aura": {
        const radius = attack.radius ?? numbers.range;
        const around = near.filter((one) => dist(x, y, one.x, one.y) <= radius);
        if (around.length === 0) return false;
        for (const one of around) hit(one);
        fired(x, y);
        return true;
      }
      case "lob": {
        const target = pick();
        if (!target) return false;
        const radius = attack.radius ?? 1;
        const landed = zone.combat.creatures.filter(
          (one) =>
            one.health > 0 &&
            sameFloor(one, fighter) &&
            dist(target.x, target.y, one.x, one.y) <= radius,
        );
        for (const one of landed) hit(one);
        fired(target.x, target.y);
        return true;
      }
      case "bounce": {
        const first = pick();
        if (!first) return false;
        const done = new Set<number>();
        let at: Creature | undefined = first;
        for (let hop = 0; hop < (attack.count ?? 3) && at; hop++) {
          hit(at);
          done.add(at.id);
          const from: Creature = at;
          at = zone.combat.creatures
            .filter((one) => one.health > 0 && !done.has(one.id) && sameFloor(one, from))
            .map((one) => ({ one, d: dist(from.x, from.y, one.x, one.y) }))
            .filter(({ d }) => d <= numbers.range)
            .sort((a, b) => a.d - b.d || a.one.id - b.one.id)[0]?.one;
        }
        fired(first.x, first.y);
        return true;
      }
      case "chain": {
        // Lightning (5.9): from the first creature it jumps to the nearest one
        // not yet struck, within its jump, each a little weaker than the last.
        const first = pick();
        if (!first) return false;
        const jump = attack.radius ?? rules.chainRadius;
        const extra = fighter.player ? statOf(draft, fighter.player, ["chainCount"]).add : 0;
        const count = (attack.count ?? 3) + Math.max(0, Math.round(extra));
        const done = new Set<number>();
        let at: Creature | undefined = first;
        let power = numbers.power;
        for (let hop = 0; hop < count && at; hop++) {
          hitCreature(draft, zone, fighter, at, { ...numbers, power }, attack, { weapon });
          done.add(at.id);
          power *= rules.chainFalloff;
          const from: Creature = at;
          at = zone.combat.creatures
            .filter((one) => one.health > 0 && !done.has(one.id) && sameFloor(one, from))
            .map((one) => ({ one, d: dist(from.x, from.y, one.x, one.y) }))
            .filter(({ d }) => d <= jump)
            .sort((a, b) => a.d - b.d || a.one.id - b.one.id)[0]?.one;
        }
        fired(first.x, first.y);
        return true;
      }
      case "gust": {
        // Wind (5.9): everything in a wide cone in front is hit and pushed away.
        const first = aimed ? undefined : pick();
        const way = aimed || !first ? aim : toward(x, y, first.x, first.y);
        const cos = Math.cos((rules.gustDegrees * Math.PI) / 180);
        const inCone = near.filter((one) => {
          const to = toward(x, y, one.x, one.y);
          return to.dx * way.dx + to.dy * way.dy >= cos;
        });
        if (inCone.length === 0) return false;
        for (const one of inCone) {
          hit(one);
          const now = creatureById(zone, one.id);
          if (now && now.health > 0) updateCreature(zone, pushed(draft, zone, now, way));
        }
        fired(x + way.dx * numbers.range, y + way.dy * numbers.range);
        return true;
      }
      case "trail": {
        // A path (5.9): a patch on the ground where its holder stands, which
        // hurts what walks in it; a few lie behind them at once.
        if (!pick()) return false;
        const patch: Lasting = {
          id: zone.combat.nextId,
          owner: fighter.key,
          pattern: "trail",
          slot,
          attack: index,
          x,
          y,
          radius: attack.radius ?? 0.75,
          untilTick: draft.tick + ticks(attack.sec ?? 2),
          nextHitTick: draft.tick,
        };
        const mine = zone.combat.lasting.filter(
          (one) => one.owner === fighter.key && one.slot === slot && one.attack === index,
        );
        const dropped = new Set(
          mine.slice(0, Math.max(0, mine.length - (attack.count ?? 6) + 1)).map((one) => one.id),
        );
        zone.setCombat({
          ...zone.combat,
          lasting: [...zone.combat.lasting.filter((one) => !dropped.has(one.id)), patch],
          nextId: zone.combat.nextId + 1,
        });
        fired(x, y);
        return true;
      }
      case "heal": {
        const radius = attack.radius ?? numbers.range;
        const hurt = draft
          .sortedPlayers(zone.id)
          .filter(
            (one) =>
              !one.combat.down &&
              one.health < maxHealthOf(draft, one) &&
              dist(x, y, one.body.x, one.body.y) <= radius,
          );
        const hurtCompanions = zone.combat.companions.filter(
          (one) => one.health < one.maxHealth && dist(x, y, one.x, one.y) <= radius,
        );
        if (hurt.length === 0 && hurtCompanions.length === 0) return false;
        for (const one of hurtCompanions) {
          const amount = Math.min(Math.round(numbers.power), one.maxHealth - one.health);
          updateCompanion(zone, { ...one, health: one.health + amount });
          emitHit(
            draft,
            zone,
            { kind: "companion", villager: one.villager },
            amount,
            one,
            false,
            true,
          );
        }
        for (const one of hurt) {
          const amount = Math.min(Math.round(numbers.power), maxHealthOf(draft, one) - one.health);
          draft.setPlayer({ ...one, health: one.health + amount });
          draft.out.push({ type: "vitals", profileId: one.profileId });
          emitHit(
            draft,
            zone,
            { kind: "player", profileId: one.profileId },
            amount,
            one.body,
            false,
            true,
          );
        }
        fired(x, y);
        return true;
      }
      case "orbit":
      case "zone":
      case "summon":
      case "shield": {
        const target = pick();
        if (!target) return false;
        const at = attack.pattern === "zone" ? target : fighter;
        // The ruin seal holds a shield up longer (D-184).
        const held =
          attack.pattern === "shield" && fighter.player
            ? statOf(draft, fighter.player, ["shieldTime"]).mul
            : 1;
        const lasting: Lasting = {
          id: zone.combat.nextId,
          owner: fighter.key,
          pattern: attack.pattern,
          slot,
          attack: index,
          x: at.x,
          y: at.y,
          radius: attack.radius ?? (attack.pattern === "orbit" ? 1.5 : numbers.range),
          untilTick: draft.tick + ticks((attack.sec ?? 3) * held),
          nextHitTick: draft.tick,
        };
        // One at a time of each: a new one takes the old one's place.
        const kept = zone.combat.lasting.filter(
          (one) => !(one.owner === fighter.key && one.slot === slot && one.attack === index),
        );
        zone.setCombat({
          ...zone.combat,
          lasting: [...kept, lasting],
          nextId: zone.combat.nextId + 1,
        });
        fired(at.x, at.y);
        return true;
      }
    }
  };
  if (shoot()) return true;
  if (!aimed) return false;
  fired(x + aim.dx * numbers.range, y + aim.dy * numbers.range);
  return true;
}

/**
 * The patterns that go where they are aimed, so in manual mode they wait for
 * the player to attack (D-151). The rest keep their own timers in both modes.
 */
export const AIMED_PATTERNS: ReadonlySet<string> = new Set([
  "slash",
  "thrust",
  "shot",
  "volley",
  "line",
  "lob",
  "boomerang",
  "bounce",
  "strike",
  "chain",
  "gust",
]);

/** Every open weapon slot of a player fires what is ready and has a target. */
function playerWeapons(draft: Draft, zone: ZoneDraft, profileId: string): void {
  const open = weaponSlotsOpen(draft);
  const slots = [...Array.from({ length: open }, (_, i) => i), BORROWED_SLOT];
  for (const slot of slots) {
    const start = draft.player(profileId);
    if (!start || start.combat.down) return;
    const weapon = weaponOf(draft, stackIn(start, slot));
    if (!weapon) continue;
    weapon.attacks.forEach((attack, index) => {
      // An attack that comes every nth time rides on the first attack's firing.
      if (attack.every !== undefined) return;
      const player = draft.player(profileId);
      if (!player) return;
      const key = `${slot}:${index}`;
      if ((player.combat.ready[key] ?? 0) > draft.tick) return;
      // Manual mode: an aimed attack waits for the player's swing (D-151).
      const manual = player.combatMode === "manual";
      if (manual && AIMED_PATTERNS.has(attack.pattern) && !(player.drawn && player.attacking))
        return;
      // A focus casts only while its holder has the Aether, and otherwise rests (v0.9, 5.4).
      const cost = castCost(stackIn(player, slot)) * glyphCostOf(draft, player);
      if (cost > (player.spells?.aether ?? 0)) return;
      if (!fire(draft, zone, playerFighter(player), slot, index, manual)) return;
      if (cost > 0) {
        const caster = draft.player(profileId);
        if (caster) spendAether(draft, caster, cost);
        draft.count("spells_cast", "focus");
        castXp(draft, profileId);
      }
      const after = draft.player(profileId) ?? player;
      const numbers = attackNumbers(draft, after, weapon, attack, stackIn(after, slot));
      const ready = { ...after.combat.ready, [key]: draft.tick + numbers.cooldownTicks };
      let fired = after.combat.fired;
      if (index === 0) {
        const count = (fired[String(slot)] ?? 0) + 1;
        fired = { ...fired, [String(slot)]: count };
        draft.setPlayer({ ...after, combat: { ...after.combat, ready, fired } });
        weapon.attacks.forEach((extra, extraIndex) => {
          if (extra.every === undefined || count % extra.every !== 0) return;
          const now = draft.player(profileId);
          if (now) fire(draft, zone, playerFighter(now), slot, extraIndex, manual);
        });
        return;
      }
      draft.setPlayer({ ...after, combat: { ...after.combat, ready } });
    });
  }
}

/** What weapons left keeps working: a zone, an orbit or a summon hits what is in it. */
function lastingTick(draft: Draft, zone: ZoneDraft): void {
  if (zone.combat.lasting.length === 0) return;
  const every = ticks(draft.balance.combat.lastingHitSec);
  const kept: Lasting[] = [];
  const due: Lasting[] = [];
  for (const one of zone.combat.lasting) {
    const owner = fighterOf(draft, zone, one.owner);
    if (one.untilTick <= draft.tick || !owner) continue;
    const follows = one.pattern === "orbit" || one.pattern === "shield";
    const at = follows ? { x: owner.x, y: owner.y } : one;
    const next = { ...one, x: at.x, y: at.y };
    if (next.nextHitTick <= draft.tick && one.pattern !== "shield") {
      due.push(next);
      kept.push({ ...next, nextHitTick: draft.tick + every });
    } else {
      kept.push(next);
    }
  }
  zone.setCombat({ ...zone.combat, lasting: kept });
  for (const one of due) {
    const owner = fighterOf(draft, zone, one.owner);
    const arms = owner ? armsOf(draft, owner, one.slot) : undefined;
    const attack = arms?.weapon.attacks[one.attack];
    if (!owner || !arms || !attack) continue;
    const numbers = attackNumbers(draft, owner.player, arms.weapon, attack, arms.stack);
    const inside = zone.combat.creatures
      .filter(
        (c) => c.health > 0 && sameFloor(c, owner) && dist(one.x, one.y, c.x, c.y) <= one.radius,
      )
      .sort((a, b) => dist(one.x, one.y, a.x, a.y) - dist(one.x, one.y, b.x, b.y) || a.id - b.id);
    // A summon picks one creature at a time; a zone and an orbit touch everything in them.
    for (const target of one.pattern === "summon" ? inside.slice(0, 1) : inside) {
      // A summon shoots from where it stands, and says so (issue #242).
      const source = one.pattern === "summon" ? { x: one.x, y: one.y } : undefined;
      hitCreature(draft, zone, owner, target, numbers, attack, {
        weapon: arms.weapon,
        ...(source ? { source } : {}),
      });
    }
  }
}

/** The shield a fighter holds up now, if any (5.11: a hit while it guards pricks back). */
function shieldOf(zone: ZoneDraft, key: string): Lasting | undefined {
  return zone.combat.lasting.find((one) => one.owner === key && one.pattern === "shield");
}

/** A guard takes a hit and pricks back. False when there is none. */
function guarded(
  draft: Draft,
  zone: ZoneDraft,
  fighter: Fighter,
  target: CombatTarget,
  creature: Creature,
  attack: CreatureAttackDef,
): boolean {
  const shield = shieldOf(zone, fighter.key);
  if (!shield) return false;
  emitHit(draft, zone, target, 0, fighter);
  const arms = armsOf(draft, fighter, shield.slot);
  const guard = arms?.weapon.attacks[shield.attack];
  if (arms && guard && attack.damage > 0) {
    const numbers = attackNumbers(draft, fighter.player, arms.weapon, guard, arms.stack);
    hitCreature(draft, zone, fighter, creature, numbers, guard, { weapon: arms.weapon });
  }
  return true;
}

// Creatures (engine 9)

function creatureSpeed(draft: Draft, creature: Creature, def: CreatureDef): number {
  const slow = statusEffects(draft, creature.statuses, "moveSpeed");
  return Math.max(0, (def.speed + slow.add) * slow.mul) / ticks(1);
}

/** Moves a creature a step toward a spot, if it can stand there. */
function stepToward(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  to: { x: number; y: number },
  step: number,
  away = false,
): Creature {
  const d = dist(creature.x, creature.y, to.x, to.y);
  if (d < 1e-6 || step <= 0) return creature;
  const way = toward(creature.x, creature.y, to.x, to.y);
  const sign = away ? -1 : 1;
  const travel = away ? step : Math.min(step, d);
  const x = creature.x + way.dx * travel * sign;
  const y = creature.y + way.dy * travel * sign;
  const aim = { dx: way.dx * sign, dy: way.dy * sign };
  if (!standsAt(bodyAt(x, y, creature.h), zone.view, draft.config)) return { ...creature, aim };
  return { ...creature, x, y, aim };
}

/** Where a creature aims: a player or a companion it can see. */
interface Foe {
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/** The nearest player or companion a creature can see and go for (call 40: alike). */
function targetOf(draft: Draft, zone: ZoneDraft, creature: Creature): Foe | undefined {
  const aggro = draft.balance.combat.aggroTiles;
  const players: Foe[] = draft
    .sortedPlayers(zone.id)
    .filter((one) => !one.combat.down && one.body.fallMs <= 0)
    .map((one) => one.body);
  return [...players, ...zone.combat.companions]
    .filter((one) => sameFloor(one, creature))
    .map((one) => ({ one, d: dist(one.x, one.y, creature.x, creature.y) }))
    .filter(({ d }) => d <= aggro)
    .sort((a, b) => a.d - b.d)[0]?.one;
}

/** Attacks centered on the creature itself, with no reach: started at any distance once it has a foe. */
const SELF_KINDS: readonly string[] = ["ring", "burst", "bump", "summon", "yawn", "wingbeat"];

/** Picks the attack it can start now: one whose turn it is (every nth), then any that is ready and in reach. */
function readyAttack(
  draft: Draft,
  creature: Creature,
  attacks: readonly CreatureAttackDef[],
  target: Foe,
): number | undefined {
  const d = dist(creature.x, creature.y, target.x, target.y);
  const usable = (attack: CreatureAttackDef, index: number) =>
    (creature.ready[index] ?? 0) <= draft.tick &&
    (d <= attack.range + 0.5 || (attack.range === 0 && SELF_KINDS.includes(attack.kind)));
  const turn = attacks.findIndex(
    (attack, index) =>
      attack.every !== undefined &&
      (creature.made + 1) % attack.every === 0 &&
      usable(attack, index),
  );
  if (turn >= 0) return turn;
  const plain = attacks.findIndex(
    (attack, index) => attack.every === undefined && usable(attack, index),
  );
  return plain >= 0 ? plain : undefined;
}

/**
 * Whether a signal above 0 reaches a creature's cell: a lever, a sensor, a
 * wire or a gate pointing in on any of its four sides (an assembly arm's
 * pause input, 6.11).
 */
function signalReaches(zone: ZoneDraft, creature: Creature): boolean {
  const x = Math.floor(creature.x);
  const y = Math.floor(creature.y);
  const z = Math.ceil(creature.h / 2);
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([dx, dy]) => {
    const piece = zone.entity(x + (dx ?? 0), y + (dy ?? 0), z);
    if (!piece || !componentOf(zone.entityDef(piece), "signal")) return false;
    return (piece.state.signal?.value ?? 0) > 0;
  });
}

/** Assist mode (6.8) is gentler with bosses only. */
function assisted(draft: Draft, def: CreatureDef): boolean {
  return draft.assist && def.behavior === "boss";
}

/** The greatest calm of a player standing near a creature (v0.7, 5.4, D-252). */
function calmNear(draft: Draft, zone: ZoneDraft, creature: Creature): number {
  const reach = draft.balance.brewing.calmTiles;
  let calm = 0;
  for (const player of draft.sortedPlayers(zone.id)) {
    if (player.combat.down) continue;
    if (Math.hypot(player.body.x - creature.x, player.body.y - creature.y) > reach) continue;
    calm = Math.max(calm, statOf(draft, player, ["calm"]).add);
  }
  return calm;
}

function startAttack(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  attacks: readonly CreatureAttackDef[],
  index: number,
  target: Foe,
): Creature {
  const attack = attacks[index];
  if (!attack) return creature;
  const rules = draft.balance.combat;
  const stretch = assisted(draft, def) ? rules.assist.windupMul : 1;
  const windup = ticks(Math.max(attack.windupSec * stretch, rules.telegraphMinSec));
  const landsAtTick = draft.tick + windup;
  const self = SELF_KINDS.includes(attack.kind);
  const spot = self ? { x: creature.x, y: creature.y } : { x: target.x, y: target.y };
  // Shocked, it is slower to go again (status.shocked, 5.9).
  // A calming draught near it slows it too (v0.7, 5.4).
  const slower =
    statusEffects(draft, creature.statuses, "attackCooldown").mul *
    (1 + calmNear(draft, zone, creature));
  const ready = attacks.map((_, at) =>
    at === index
      ? landsAtTick + ticks(attack.cooldownSec * slower)
      : (creature.ready[at] ?? draft.tick),
  );
  // A sweep shows every spot it will cross, the plates lighting in a row (D-184).
  const shown = attack.kind === "sweep" ? sweepSpots(creature, spot, attack) : [spot];
  for (const at of shown) {
    draft.out.push({
      type: "telegraph",
      zoneId: zone.id,
      creature: creature.id,
      attack: attack.kind,
      x: at.x,
      y: at.y,
      radius: attack.radius ?? MELEE_RADIUS,
      landsAtTick,
    });
  }
  // An attack weak to something is an opening from its first breath: a yawn
  // until a moment after it ends (5.12), any other until it lands (D-184).
  const opening =
    attack.weakTo !== undefined
      ? {
          weakTo: attack.weakTo,
          untilTick: landsAtTick + (attack.kind === "yawn" ? ticks(rules.yawnSec) : 0),
          dizzySec: attack.dizzySec ?? 1,
          mul: attack.dizzyDamageMul ?? 1,
        }
      : creature.opening;
  return {
    ...creature,
    aim: toward(creature.x, creature.y, target.x, target.y),
    ready,
    made: creature.made + 1,
    windup: { attack: index, landsAtTick, ...spot },
    opening,
  };
}

/**
 * The spots a sweep crosses: `count` of them, evenly along the line from the
 * creature toward where it aimed, out to its range (the Ruin Sentinel, D-184).
 */
export function sweepSpots(
  from: { readonly x: number; readonly y: number },
  aim: { readonly x: number; readonly y: number },
  attack: CreatureAttackDef,
): { x: number; y: number }[] {
  const way = toward(from.x, from.y, aim.x, aim.y);
  const count = attack.count ?? 4;
  const out: { x: number; y: number }[] = [];
  for (let one = 1; one <= count; one++) {
    const far = (attack.range * one) / count;
    out.push({ x: from.x + way.dx * far, y: from.y + way.dy * far });
  }
  return out;
}

/** Leaves a creature sitting dizzy: what it was winding up is gone, and hits count `mul` times. */
function makeDizzy(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  sec: number,
  mul: number,
): Creature {
  const untilTick = draft.tick + ticks(sec);
  const next = {
    ...creature,
    windup: null,
    opening: null,
    dizzyUntilTick: untilTick,
    dizzyMul: mul,
  };
  updateCreature(zone, next);
  draft.out.push({ type: "dizzy", zoneId: zone.id, creature: creature.id, untilTick });
  return next;
}

/**
 * The frost hare familiar's snowball (v0.9, 5.5): the nearest creature within
 * `range` of a spot sits dizzy for `sec`. True when one did.
 */
export function snowball(
  draft: Draft,
  zone: ZoneDraft,
  x: number,
  y: number,
  range: number,
  sec: number,
): boolean {
  let best: Creature | undefined;
  let bestD = range;
  for (const one of zone.combat.creatures) {
    if (one.health <= 0 || one.hiding) continue;
    const d = Math.hypot(one.x - x, one.y - y);
    if (d <= bestD) {
      best = one;
      bestD = d;
    }
  }
  if (!best) return false;
  makeDizzy(draft, zone, best, sec, 1);
  return true;
}

/**
 * Something thrown into a creature (the Seed Sling into a yawn, row 7): when
 * it is what the creature's opening is weak to, it sits dizzy. True when it was.
 */
export function throwInto(
  draft: Draft,
  zone: ZoneDraft,
  creatureId: number,
  item: string,
): boolean {
  const creature = creatureById(zone, creatureId);
  const opening = creature?.opening;
  if (!creature || !opening || creature.health <= 0) return false;
  if (opening.untilTick < draft.tick) return false;
  // Any sling does what the Seed Sling does: a seed is a seed (D-184).
  const kind = (id: string) => draft.lookups.item(id)?.use?.kind;
  if (opening.weakTo !== item && (kind(item) !== "sling" || kind(opening.weakTo) !== "sling")) {
    return false;
  }
  makeDizzy(draft, zone, creature, opening.dizzySec, opening.mul);
  return true;
}

// Strands and phial shots (the Unraveled, thread wisps, crystal mites, v0.7, 5.10)

/**
 * New strands, each an aspect drawn with the world's dice from the aspects of
 * the room's wells and the compounds of two of them, or from the six primal
 * aspects where the room has no wells.
 */
function weave(
  draft: Draft,
  zone: ZoneDraft,
  count: number,
  room: string | null,
): { aspect: string; undone: boolean }[] {
  const wells = room ? wellAspects(draft, zone, room) : [];
  const base = new Set(
    wells.length > 0
      ? wells
      : draft.lookups.aspects.filter((one) => one.parents.length === 0).map((one) => one.id),
  );
  const compounds = draft.lookups.aspects
    .filter((one) => one.parents.length === 2 && one.parents.every((parent) => base.has(parent)))
    .map((one) => one.id);
  const pool = [...new Set([...base, ...compounds])].sort();
  if (pool.length === 0) return [];
  return Array.from({ length: count }, () => ({
    aspect: pool[draft.rng.int(0, pool.length - 1)] ?? pool[0] ?? "",
    undone: false,
  }));
}

/**
 * A Phial Sling shot of an aspect lands on a creature (5.10): a crystal mite
 * cracks open, and a strand of that aspect (or of a compound whose other
 * parent was shot within 4 s) unravels. With every strand unravelled a thread
 * wisp is soothed at once and the Unraveled sits dizzy. Null when it shrugs
 * the shot off.
 */
export function phialHit(
  draft: Draft,
  zone: ZoneDraft,
  creatureId: number,
  aspect: string,
  by: string,
): "strand" | "cracked" | null {
  let creature = creatureById(zone, creatureId);
  const def = creature ? draft.lookups.creature(creature.def) : undefined;
  if (!creature || !def || creature.health <= 0) return null;
  let hit: "strand" | "cracked" | null = null;
  if (def.shotDizzySec !== undefined) {
    creature = makeDizzy(draft, zone, creature, def.shotDizzySec, 1);
    hit = "cracked";
  }
  const strands = creature.strands;
  if (!def.strands || !strands) return hit;
  const parts = creature.strandParts ?? [];
  let kept = parts;
  let at = -1;
  for (const [i, strand] of strands.entries()) {
    if (strand.undone) continue;
    const shot = shotOpens(draft, strand.aspect, aspect, parts);
    if (shot.opens) {
      at = i;
      kept = shot.parts;
      break;
    }
    kept = shot.parts;
  }
  if (at < 0) {
    updateCreature(zone, { ...creature, strandParts: kept });
    return hit;
  }
  const next = strands.map((one, i) => (i === at ? { ...one, undone: true } : one));
  creature = { ...creature, strands: next, strandParts: kept };
  updateCreature(zone, creature);
  if (next.every((one) => one.undone)) {
    if (def.strands.soothes) {
      updateCreature(zone, { ...creature, health: 0, lastHitBy: by });
    } else {
      makeDizzy(draft, zone, creature, def.strands.dizzySec ?? 1, def.strands.dizzyMul ?? 1);
    }
  }
  return "strand";
}

/**
 * A Charge Glove throw at a creature (6.11): one tagged `machine` sits
 * stunned for `stunSec`, taking hits `stunMul` times. Returns false for
 * anything else, which shrugs the charge off.
 */
export function stunMachine(draft: Draft, zone: ZoneDraft, creatureId: number): boolean {
  const creature = creatureById(zone, creatureId);
  const def = creature ? draft.lookups.creature(creature.def) : undefined;
  if (!creature || !def || creature.health <= 0 || !def.tags.includes("machine")) return false;
  const rules = draft.balance.foundryIsland;
  makeDizzy(draft, zone, creature, rules.stunSec, rules.stunMul);
  return true;
}

/** Who stands within a circle on the creature's floor: players and companions. */
interface Struck {
  readonly players: Set<string>;
  readonly companions: Set<string>;
}

function strikeWithin(draft: Draft, zone: ZoneDraft, at: Foe, r: number, into: Struck): void {
  for (const one of draft.sortedPlayers(zone.id)) {
    if (sameFloor(one.body, at) && dist(one.body.x, one.body.y, at.x, at.y) <= r) {
      into.players.add(one.profileId);
    }
  }
  for (const one of zone.combat.companions) {
    if (sameFloor(one, at) && dist(one.x, one.y, at.x, at.y) <= r)
      into.companions.add(one.villager);
  }
}

/** Rolling step by step, a roll bounces off what it cannot pass, one bounce a leg. */
const ROLL_STEP = 0.25;

function roll(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  aim: Aim,
  attack: CreatureAttackDef,
  struck: Struck,
): Creature {
  const radius = attack.radius ?? MELEE_RADIUS;
  const free = (x: number, y: number) =>
    standsAt(bodyAt(x, y, creature.h), zone.view, draft.config);
  let { x, y } = creature;
  let way = aim;
  for (let leg = 0; leg < (attack.count ?? 1); leg++) {
    for (let gone = 0; gone < attack.range; gone += ROLL_STEP) {
      const nx = x + way.dx * ROLL_STEP;
      const ny = y + way.dy * ROLL_STEP;
      if (!free(nx, ny)) {
        // Off the wall it bounces: back along whichever way was blocked.
        const flipX = !free(nx, y);
        const flipY = !free(x, ny);
        way = {
          dx: flipX || !flipY ? -way.dx : way.dx,
          dy: flipY || !flipX ? -way.dy : way.dy,
        };
        break;
      }
      x = nx;
      y = ny;
      strikeWithin(draft, zone, { x, y, h: creature.h }, radius, struck);
    }
  }
  return { ...creature, x, y, aim: way };
}

/**
 * A charge (D-187): straight on along its way up to its range, striking
 * whoever it passes, until something stops it. Stopped beside a piece of role
 * `stuckOn` (within 1.5 tiles of where it stands), it is stuck there, dizzy.
 */
function charge(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  aim: Aim,
  attack: CreatureAttackDef,
  struck: Struck,
): Creature {
  const radius = attack.radius ?? MELEE_RADIUS;
  const free = (x: number, y: number) =>
    standsAt(bodyAt(x, y, creature.h), zone.view, draft.config);
  let { x, y } = creature;
  let stopped = false;
  for (let gone = 0; gone < attack.range; gone += ROLL_STEP) {
    const nx = x + aim.dx * ROLL_STEP;
    const ny = y + aim.dy * ROLL_STEP;
    if (!free(nx, ny)) {
      stopped = true;
      break;
    }
    x = nx;
    y = ny;
    strikeWithin(draft, zone, { x, y, h: creature.h }, radius, struck);
  }
  const moved: Creature = { ...creature, x, y, aim };
  if (!stopped || attack.stuckOn === undefined || moved.room === null || moved.room === undefined) {
    return moved;
  }
  const stuck = roomPieces(draft, zone, moved.room, attack.stuckOn).some(
    (one) => dist(one.x + 0.5, one.y + 0.5, x, y) <= STUCK_TILES,
  );
  if (!stuck) return moved;
  updateCreature(zone, moved);
  return makeDizzy(draft, zone, moved, attack.dizzySec ?? 3, attack.dizzyDamageMul ?? 1);
}

/** How near a charge must stop to a piece to be stuck in it. */
const STUCK_TILES = 1.5;

/** A wound-up attack lands: on whoever is still where it aimed. */
function landAttack(draft: Draft, zone: ZoneDraft, creature: Creature, def: CreatureDef): Creature {
  const windup = creature.windup;
  const attack = windup ? attacksOf(def, creature)[windup.attack] : undefined;
  let next: Creature = { ...creature, windup: null };
  if (!windup || !attack) return next;
  const radius = attack.radius ?? MELEE_RADIUS;
  const rules = draft.balance.combat;
  const struck: Struck = { players: new Set(), companions: new Set() };

  switch (attack.kind) {
    case "lunge":
    case "leap":
    case "bounce": {
      // It goes to where it aimed, as far as its reach and the ground let it.
      const way = toward(next.x, next.y, windup.x, windup.y);
      const far = Math.min(attack.range, dist(next.x, next.y, windup.x, windup.y));
      const to = { x: next.x + way.dx * far, y: next.y + way.dy * far };
      if (standsAt(bodyAt(to.x, to.y, next.h), zone.view, draft.config)) next = { ...next, ...to };
      strikeWithin(draft, zone, next, radius, struck);
      break;
    }
    case "charge":
      // A charge runs straight on past where it aimed, and sticks in a snow pillar (D-187).
      next = charge(draft, zone, next, toward(next.x, next.y, windup.x, windup.y), attack, struck);
      break;
    case "roll":
      // A roll goes on past where it aimed, leg after leg off the walls (5.12).
      next = roll(draft, zone, next, toward(next.x, next.y, windup.x, windup.y), attack, struck);
      break;
    case "shot":
    case "fan": {
      const aim = toward(next.x, next.y, windup.x, windup.y);
      const count = attack.kind === "fan" ? (attack.count ?? 3) : 1;
      const foes = [
        ...draft
          .sortedPlayers(zone.id)
          .map((one) => ({ x: one.body.x, y: one.body.y, h: one.body.h, player: one.profileId })),
        ...zone.combat.companions.map((one) => ({
          x: one.x,
          y: one.y,
          h: one.h,
          player: null,
          villager: one.villager,
        })),
      ].filter((one) => sameFloor(one, next));
      for (let shot = 0; shot < count; shot++) {
        const way = turn(aim, (shot - (count - 1) / 2) * rules.volleyDegrees);
        const first = foes
          .map((one) => ({ one, ...alongRay(next.x, next.y, way, one.x, one.y) }))
          .filter(
            ({ along, across }) =>
              along > 0 && along <= attack.range + 0.5 && across <= rules.lineWidth,
          )
          .sort((a, b) => a.along - b.along)[0]?.one;
        if (first?.player) struck.players.add(first.player);
        else if (first && "villager" in first) struck.companions.add(first.villager);
      }
      break;
    }
    case "summon": {
      const kind = attack.summons;
      for (let one = 0; kind && one < (attack.count ?? 1); one++) {
        const angle = (one / (attack.count ?? 1)) * Math.PI * 2;
        const spot = { x: next.x + Math.cos(angle), y: next.y + Math.sin(angle), h: next.h };
        if (standsAt(bodyAt(spot.x, spot.y, spot.h), zone.view, draft.config)) {
          spawnCreature(draft, zone, kind, spot);
        }
      }
      break;
    }
    case "yawn":
      // An opening, not a hit: it began with the wind-up (startAttack).
      break;
    case "wingbeat":
      // Every foe around it, unless cover breaks the wind (the Squall Matron, D-195).
      strikeWithin(draft, zone, next, radius, struck);
      for (const profileId of [...struck.players]) {
        const one = draft.player(profileId);
        if (one && covered(zone, next, one.body)) struck.players.delete(profileId);
      }
      for (const villager of [...struck.companions]) {
        const one = zone.combat.companions.find((c) => c.villager === villager);
        if (one && covered(zone, next, one)) struck.companions.delete(villager);
      }
      break;
    case "sweep":
      for (const at of sweepSpots(next, windup, attack)) {
        strikeWithin(draft, zone, { x: at.x, y: at.y, h: next.h }, radius, struck);
      }
      break;
    default:
      strikeWithin(draft, zone, { x: windup.x, y: windup.y, h: next.h }, radius, struck);
  }
  updateCreature(zone, next);
  if (attack.tramples) trample(draft, zone, next, def, windup, radius);
  for (const profileId of struck.players) hitPlayer(draft, zone, profileId, next, def, attack);
  for (const villager of struck.companions) hitCompanion(draft, zone, villager, next, def, attack);
  const after = creatureById(zone, next.id) ?? next;
  if (attack.thenDizzySec !== undefined && after.health > 0) {
    return makeDizzy(draft, zone, after, attack.thenDizzySec, 1);
  }
  return after;
}

/**
 * Whether something solid stands between a creature and a foe at the foe's
 * height: a block of cover breaks a wingbeat's wind (D-195).
 */
function covered(
  zone: ZoneDraft,
  from: { x: number; y: number },
  to: { x: number; y: number; h: number },
): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(length * 4));
  const z = Math.floor(to.h / 2);
  const start = `${Math.floor(from.x)},${Math.floor(from.y)}`;
  const end = `${Math.floor(to.x)},${Math.floor(to.y)}`;
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const cx = Math.floor(from.x + (to.x - from.x) * t);
    const cy = Math.floor(from.y + (to.y - from.y) * t);
    const key = `${cx},${cy}`;
    if (key === start || key === end) continue;
    if (zone.blockDef(cx, cy, z)?.solid || zone.view.blockedByEntity(cx, cy, z)) return true;
  }
  return false;
}

/** The damage of a creature's attack before defense: softened for a boss in Assist mode. */
function attackDamage(draft: Draft, def: CreatureDef, attack: CreatureAttackDef): number {
  return attack.damage * (assisted(draft, def) ? draft.balance.combat.assist.damageMul : 1);
}

/** Whether something worn keeps a status off (`resist.singed` for `status.singed`). */
function resists(draft: Draft, player: Player, status: string): boolean {
  const name = status.startsWith("status.") ? status.slice("status.".length) : status;
  return statOf(draft, player, [`resist.${name}`]).add > 0;
}

/** A creature's attacks that land from up close, which thorns prick back (v0.9, 5.2). */
const CLOSE_ATTACKS: ReadonlySet<string> = new Set([
  "bump",
  "lunge",
  "slam",
  "leap",
  "roll",
  "charge",
]);

/** The thorns charm: a share of a close hit back at the creature that landed it. */
function thornsBack(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  player: Player,
  hit: number,
): void {
  const share = statOf(draft, player, ["thorns"]).add;
  if (share <= 0 || hit <= 0) return;
  const found = creatureById(zone, creature.id);
  if (!found || found.health <= 0 || hidden(found)) return;
  const back = Math.max(1, Math.round(hit * share));
  updateCreature(zone, { ...found, health: Math.max(0, found.health - back) });
  emitHit(draft, zone, { kind: "creature", id: found.id }, back, found);
}

/** A creature's hit on a player: missed while they roll or just after a hit, blocked by a shield. */
function hitPlayer(
  draft: Draft,
  zone: ZoneDraft,
  profileId: string,
  creature: Creature,
  def: CreatureDef,
  attack: CreatureAttackDef,
): void {
  const player = draft.player(profileId);
  if (!player || player.combat.down) return;
  if (dodging(player.body) || player.combat.safeUntilTick > draft.tick) return;
  const rules = draft.balance.combat;
  if (
    guarded(draft, zone, playerFighter(player), { kind: "player", profileId }, creature, attack)
  ) {
    return;
  }
  const defense = statOf(draft, player, ["defense"]).add;
  const damage = attackDamage(draft, def, attack);
  const landed = damage > 0 ? Math.max(1, Math.round(damage - defense * rules.defenseMul)) : 0;
  // The Shield's keystone ignores the first hit after a quiet spell (v0.9, 5.3); the ward
  // charm's shield takes what it can of the rest (5.2).
  const firstHit =
    landed > 0 &&
    (player.guardAt === undefined ||
      draft.tick >= player.guardAt + ticks(draft.balance.stars.guardSec)) &&
    statOf(draft, player, ["firstGuard"]).add >= 1;
  // The Shield's mantle stops a whole hit with a charge, back over a minute (v0.9, D-357).
  const charge = !firstHit && landed > 0 ? mantleCharge(draft, player) : undefined;
  const warded = firstHit || charge ? { amount: 0 } : wardTakes(draft, player, landed);
  const amount = warded.amount;
  let next: Player = {
    guardAt: draft.tick,
    ...(charge ? { charges: charge } : {}),
    // Living armor learns a tough hide from hits taken (v0.9, 5.2).
    ...(amount > 0 ? learn(draft, player, "tough", 1) : player),
    health: Math.max(0, player.health - amount),
    combat: { ...player.combat, safeUntilTick: draft.tick + ticks(rules.iframesSec) },
    ...("ward" in warded && warded.ward ? { ward: warded.ward } : {}),
  };
  // The thorns charm pricks a close hitter back (v0.9, 5.2).
  if (CLOSE_ATTACKS.has(attack.kind)) thornsBack(draft, zone, creature, player, landed);
  const effect = attack.effect;
  if (effect === "knockback" || effect === "push" || effect === "pull") {
    // It walks the body as far as fits, and never over an edge (D-195).
    const away = toward(creature.x, creature.y, player.body.x, player.body.y);
    const sign = effect === "pull" ? -1 : 1;
    const tiles = attack.pushTiles ?? rules.shoveTiles;
    const body = shoveBody(
      player.body,
      away.dx * sign,
      away.dy * sign,
      tiles,
      zone.view,
      draft.config,
    );
    next = { ...next, body };
  } else if (effect && !resists(draft, player, effect)) {
    // A pin that keeps a status off (the Ember pin and `singed`).
    const status = draft.lookups.status(effect);
    if (status) {
      const held = { id: effect, sinceTick: draft.tick, untilTick: draft.tick + ticks(status.sec) };
      next = { ...next, statuses: withStatus(next.statuses, held) };
    }
  }
  draft.setPlayer(next);
  if (amount > 0) draft.out.push({ type: "vitals", profileId });
  emitHit(draft, zone, { kind: "player", profileId }, amount, next.body);
  if (next.health <= 0) goDown(draft, zone, next);
}

/** One tick of a creature: its statuses, a wind-up landing, a new attack, or a step. */
function creatureTick(draft: Draft, zone: ZoneDraft, id: number): void {
  const start = creatureById(zone, id);
  const def = start ? draft.lookups.creature(start.def) : undefined;
  if (!start || !def || start.health <= 0) return;
  let creature = start;
  // Sitting dizzy: it does nothing at all.
  if (creature.dizzyUntilTick > draft.tick) return;
  // With every strand unravelled and the dizzy spell over, it weaves new ones (5.10).
  if (def.strands && !def.strands.soothes && creature.strands?.every((one) => one.undone)) {
    creature = { ...creature, strands: weave(draft, zone, def.strands.count, creature.room) };
    updateCreature(zone, creature);
  }
  if (def.hides && hideTick(draft, zone, creature, def, def.hides)) return;
  if (def.dives && diveTick(draft, zone, creature, def, def.dives)) return;
  if (def.shifts) creature = shiftTick(draft, zone, creature, def.shifts);
  // An assembly arm holds while a signal reaches the cell it stands on (6.11).
  if (def.pausedBySignal && !creature.windup && signalReaches(zone, creature)) return;
  if (creature.windup) {
    if (draft.tick >= creature.windup.landsAtTick) landAttack(draft, zone, creature, def);
    return;
  }
  const target = targetOf(draft, zone, creature);
  const attacks = attacksOf(def, creature);
  const index = target ? readyAttack(draft, creature, attacks, target) : undefined;
  if (target && index !== undefined) {
    updateCreature(zone, startAttack(draft, zone, creature, def, attacks, index, target));
    return;
  }
  const step = creatureSpeed(draft, creature, def);
  const rules = draft.balance.combat;
  const reach = Math.max(0.6, ...attacks.map((attack) => attack.range));
  switch (def.behavior) {
    case "rooted":
      break;
    case "guard": {
      const leash = rules.leashTiles;
      const fromHome = target ? dist(target.x, target.y, creature.home.x, creature.home.y) : 0;
      if (target && fromHome <= leash + reach) {
        if (dist(creature.x, creature.y, target.x, target.y) > reach * 0.8) {
          creature = stepToward(draft, zone, creature, target, step);
        }
      } else {
        creature = stepToward(draft, zone, creature, creature.home, step);
      }
      break;
    }
    case "skittish": {
      if (target) {
        const d = dist(creature.x, creature.y, target.x, target.y);
        if (d < reach * 0.6) creature = stepToward(draft, zone, creature, target, step, true);
        else if (d > reach) creature = stepToward(draft, zone, creature, target, step);
      } else {
        creature = roam(draft, zone, creature, step);
      }
      break;
    }
    default: {
      // Wanderers, chargers, drifters and bosses close in; with nobody near they amble.
      if (target) {
        if (dist(creature.x, creature.y, target.x, target.y) > reach * 0.8) {
          creature = stepToward(draft, zone, creature, target, step);
        }
      } else if (def.behavior !== "boss") {
        creature = roam(draft, zone, creature, step * 0.5);
      }
    }
  }
  if (creature !== start) updateCreature(zone, creature);
}

/** Out of reach of every hit: hiding in a cap or under the sand. */
export function hidden(creature: Creature): boolean {
  return Boolean(creature.hiding) || Boolean(creature.diving);
}

// Diving (the Dune Warden, 5.6, D-183)

type Shifts = NonNullable<CreatureDef["shifts"]>;

/** The patterns that fly at their target: what a reflecting shell sends back (D-370). */
const FLYING: ReadonlySet<string> = new Set([
  "shot",
  "volley",
  "line",
  "lob",
  "boomerang",
  "bounce",
  "chain",
]);

function reflects(draft: Draft, creature: Creature, def: CreatureDef, attack: AttackDef): boolean {
  const set = def.shifts?.sets[creature.shift ?? 0];
  return (
    set?.reflects === true && creature.dizzyUntilTick <= draft.tick && FLYING.has(attack.pattern)
  );
}

/** A shot sent back: its share of the hit lands on the shooter as the boss's own. */
function reflectShot(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  player: Player,
  raw: number,
): void {
  const damage = Math.round(Math.max(0, raw) * (def.shifts?.reflectMul ?? 0));
  if (damage <= 0) return;
  const back: CreatureAttackDef = {
    kind: "shot",
    windupSec: 0.1,
    cooldownSec: 1,
    range: 0,
    damage,
  };
  hitPlayer(draft, zone, player.profileId, creature, def, back);
}

/**
 * A boss that shifts (the Fallen Star, D-370), each tick: once it has a foe
 * it shifts every `everySec` to its next set, between attacks, and opens that
 * set's constellation in the sky for `openSec`. An opening past its time closes.
 */
function shiftTick(draft: Draft, zone: ZoneDraft, creature: Creature, shifts: Shifts): Creature {
  let next = creature;
  if (next.open && draft.tick >= next.open.untilTick) next = { ...next, open: null };
  if (!next.windup && targetOf(draft, zone, next)) {
    if (next.shiftAtTick === undefined) {
      next = { ...next, shift: 0, shiftAtTick: draft.tick + ticks(shifts.everySec) };
    } else if (draft.tick >= next.shiftAtTick) {
      const shift = ((next.shift ?? 0) + 1) % shifts.sets.length;
      const set = shifts.sets[shift];
      next = {
        ...next,
        shift,
        shiftAtTick: draft.tick + ticks(shifts.everySec),
        // A breath after a shift before the new set's first attack.
        ready: (set?.attacks ?? []).map(() => draft.tick + ticks(1)),
        open: set
          ? { constellation: set.constellation, untilTick: draft.tick + ticks(shifts.openSec) }
          : null,
      };
    }
  }
  if (next !== creature) updateCreature(zone, next);
  return next;
}

/**
 * `trace` at a boss (D-370): the constellation it opened, traced while it is
 * open, by anyone in its zone, leaves it dizzy and closes the opening.
 */
export function traceStar(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  id: number,
  constellation: string,
  pairs: readonly (readonly [number, number])[],
): GameReject | undefined {
  const creature = creatureById(zone, id);
  const def = creature ? draft.lookups.creature(creature.def) : undefined;
  const shifts = def?.shifts;
  if (!creature || !def || !shifts || creature.health <= 0) return "wrong_target";
  const open = creature.open;
  if (!open || draft.tick >= open.untilTick) return "not_ready";
  if (open.constellation !== constellation || !checkTrace(constellation, pairs)) {
    return "wrong_trace";
  }
  const dizzy = makeDizzy(draft, zone, creature, shifts.dizzySec, shifts.dizzyMul);
  updateCreature(zone, { ...dizzy, open: null });
  draft.count("star_traced", def.id);
  return undefined;
}

type Dives = NonNullable<CreatureDef["dives"]>;

/**
 * A boss that dives, each tick: under the ground it waits for its surfacing
 * wind-up, then comes up where it aimed, and sits dizzy when a piece of role
 * `under` (a cracked mound) is within a tile and a half; above, it dives once
 * its time comes and nothing is winding up. True when that was its whole tick.
 */
function diveTick(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  dives: Dives,
): boolean {
  if (creature.diving) {
    if (!creature.windup || draft.tick < creature.windup.landsAtTick) return true;
    const at = creature.diving.at;
    const up: Creature = { ...creature, x: at.x, y: at.y };
    updateCreature(zone, up);
    const landed = landAttack(draft, zone, up, def);
    const next: Creature = {
      ...landed,
      diving: null,
      diveAtTick: draft.tick + ticks(dives.everySec),
    };
    updateCreature(zone, next);
    const bumped =
      next.room !== null &&
      next.room !== undefined &&
      roomPieces(draft, zone, next.room, dives.under).some(
        (one) => dist(one.x + 0.5, one.y + 0.5, at.x, at.y) <= draft.balance.combat.diveBumpTiles,
      );
    if (bumped && next.health > 0) makeDizzy(draft, zone, next, dives.dizzySec, dives.dizzyMul);
    return true;
  }
  if (creature.windup) return false;
  const target = targetOf(draft, zone, creature);
  if (!target) return false;
  if (creature.diveAtTick === undefined) {
    updateCreature(zone, { ...creature, diveAtTick: draft.tick + ticks(dives.everySec) });
    return true;
  }
  if (draft.tick < creature.diveAtTick) return false;
  const rules = draft.balance.combat;
  const stretch = assisted(draft, def) ? rules.assist.windupMul : 1;
  const landsAtTick = draft.tick + ticks(Math.max(dives.underSec * stretch, rules.telegraphMinSec));
  const spot = { x: target.x, y: target.y };
  draft.out.push({
    type: "telegraph",
    zoneId: zone.id,
    creature: creature.id,
    attack: dives.surface.kind,
    ...spot,
    radius: dives.surface.radius ?? MELEE_RADIUS,
    landsAtTick,
  });
  updateCreature(zone, {
    ...creature,
    windup: { attack: 0, landsAtTick, ...spot },
    diving: { at: spot },
  });
  return true;
}

// Hiding (the Mycelial Mother, 5.6, D-182)

type Hides = NonNullable<CreatureDef["hides"]>;

/** Puts every cap of its room back to its plain look. */
function freshCaps(draft: Draft, zone: ZoneDraft, creature: Creature, hides: Hides): void {
  if (!creature.room) return;
  for (const cap of roomPieces(draft, zone, creature.room, hides.in)) {
    const fixture = cap.state.fixture;
    if (fixture && fixture.look !== null) {
      zone.putEntity({ ...cap, state: { ...cap.state, fixture: { ...fixture, look: null } } });
    }
  }
}

/** Out of its cap, where it went in, ready to hide again in a while. */
function comeOut(draft: Draft, zone: ZoneDraft, creature: Creature, hides: Hides): Creature {
  freshCaps(draft, zone, creature, hides);
  const next: Creature = {
    ...creature,
    ...(creature.hiding?.from ?? {}),
    hiding: null,
    windup: null,
    hideAtTick: draft.tick + ticks(hides.everySec),
  };
  updateCreature(zone, next);
  return next;
}

/**
 * A boss that hides, each tick: in its cap it lets the other caps puff one
 * after another and comes out when its time is up; out, it goes in once its
 * time comes and nothing is winding up. True when that was its whole tick.
 */
function hideTick(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  def: CreatureDef,
  hides: Hides,
): boolean {
  const hiding = creature.hiding;
  if (hiding) {
    if (draft.tick >= hiding.untilTick) {
      comeOut(draft, zone, creature, hides);
      return true;
    }
    if (creature.windup) {
      if (draft.tick >= creature.windup.landsAtTick) landAttack(draft, zone, creature, def);
      return true;
    }
    const target = targetOf(draft, zone, creature);
    if (!target || draft.tick < hiding.puffAtTick || !creature.room) return true;
    const decoys = roomPieces(draft, zone, creature.room, hides.in).filter(
      (one) =>
        !(one.x === hiding.cap.x && one.y === hiding.cap.y) &&
        !hiding.burnt.includes(`${one.x},${one.y}`),
    );
    const cap = decoys[hiding.puffs % Math.max(1, decoys.length)];
    if (!cap) return true;
    const rules = draft.balance.combat;
    const stretch = assisted(draft, def) ? rules.assist.windupMul : 1;
    const landsAtTick =
      draft.tick + ticks(Math.max(hides.puff.windupSec * stretch, rules.telegraphMinSec));
    const spot = { x: cap.x + 0.5, y: cap.y + 0.5 };
    draft.out.push({
      type: "telegraph",
      zoneId: zone.id,
      creature: creature.id,
      attack: hides.puff.kind,
      ...spot,
      radius: hides.puff.radius ?? MELEE_RADIUS,
      landsAtTick,
    });
    updateCreature(zone, {
      ...creature,
      windup: { attack: 0, landsAtTick, ...spot },
      hiding: {
        ...hiding,
        puffAtTick: landsAtTick + ticks(hides.puff.cooldownSec),
        puffs: hiding.puffs + 1,
      },
    });
    return true;
  }
  if (creature.windup) return false;
  const target = targetOf(draft, zone, creature);
  if (!target) return false;
  if (creature.hideAtTick === undefined) {
    updateCreature(zone, { ...creature, hideAtTick: draft.tick + ticks(hides.everySec) });
    return true;
  }
  if (draft.tick < creature.hideAtTick || !creature.room) return false;
  const caps = roomPieces(draft, zone, creature.room, hides.in);
  const cap = caps[draft.rng.int(0, caps.length - 1)];
  if (!cap) return false;
  freshCaps(draft, zone, creature, hides);
  updateCreature(zone, {
    ...creature,
    x: cap.x + 0.5,
    y: cap.y + 0.5,
    hiding: {
      cap: { x: cap.x, y: cap.y },
      from: { x: creature.x, y: creature.y },
      untilTick: draft.tick + ticks(hides.forSec),
      puffAtTick: draft.tick + ticks(hides.puff.cooldownSec / 2),
      puffs: 0,
      burnt: [],
    },
  });
  return true;
}

/**
 * The Ember Lantern's flame on a cap a boss hides among (D-182): its own cap
 * brings it out dizzy; another has its spores burnt and stops puffing. False
 * when nobody hides there or the cap was burnt already.
 */
export function burnCap(draft: Draft, zone: ZoneDraft, x: number, y: number): boolean {
  for (const creature of zone.combat.creatures) {
    const hiding = creature.hiding;
    const hides = hiding ? draft.lookups.creature(creature.def)?.hides : undefined;
    if (!hiding || !hides || creature.health <= 0 || !creature.room) continue;
    const caps = roomPieces(draft, zone, creature.room, hides.in);
    const cap = caps.find((one) => one.x === x && one.y === y);
    if (!cap) continue;
    if (hiding.cap.x === x && hiding.cap.y === y) {
      const out = comeOut(draft, zone, creature, hides);
      makeDizzy(draft, zone, out, hides.dizzySec, hides.dizzyMul);
      return true;
    }
    const key = `${x},${y}`;
    if (hiding.burnt.includes(key)) return false;
    const fixture = cap.state.fixture;
    if (fixture) {
      zone.putEntity({ ...cap, state: { ...cap.state, fixture: { ...fixture, look: "burnt" } } });
    }
    updateCreature(zone, { ...creature, hiding: { ...hiding, burnt: [...hiding.burnt, key] } });
    return true;
  }
  return false;
}

/**
 * A bell rung in the room of a boss that hides in bells (the Bookwyrm, 5.9):
 * it comes out where the bell was rung, dizzy if that is the bell it hid in.
 * False when nobody hides among that room's bells.
 */
export function ringOut(draft: Draft, zone: ZoneDraft, x: number, y: number): boolean {
  for (const creature of zone.combat.creatures) {
    const hiding = creature.hiding;
    const hides = hiding ? draft.lookups.creature(creature.def)?.hides : undefined;
    if (!hiding || !hides || hides.in !== "bell" || creature.health <= 0 || !creature.room) {
      continue;
    }
    const bells = roomPieces(draft, zone, creature.room, hides.in);
    if (!bells.some((one) => one.x === x && one.y === y)) continue;
    const own = hiding.cap.x === x && hiding.cap.y === y;
    const out = comeOut(draft, zone, creature, hides);
    const moved = { ...out, x: x + 0.5, y: y + 0.5 };
    updateCreature(zone, moved);
    if (own) makeDizzy(draft, zone, moved, hides.dizzySec, hides.dizzyMul);
    return true;
  }
  return false;
}

/** With nobody near, a creature ambles to spots near where it was put. */
function roam(draft: Draft, zone: ZoneDraft, creature: Creature, step: number): Creature {
  const spot = creature.roam;
  if (!spot || dist(creature.x, creature.y, spot.x, spot.y) < 0.2) {
    const leash = draft.balance.combat.leashTiles;
    const next = {
      x: creature.home.x + (draft.rng.next() * 2 - 1) * leash,
      y: creature.home.y + (draft.rng.next() * 2 - 1) * leash,
    };
    return { ...creature, roam: next };
  }
  const moved = stepToward(draft, zone, creature, spot, step);
  // A spot it cannot reach is given up for another.
  return moved.x === creature.x && moved.y === creature.y ? { ...moved, roam: null } : moved;
}

// Statuses over time (engine 8)

/** Statuses tick: damage each whole second, and they fall away when their time is up. */
function statusTick(draft: Draft, zone: ZoneDraft): void {
  const second = ticks(1);
  const due = (held: HeldStatus) =>
    draft.tick > held.sinceTick && (draft.tick - held.sinceTick) % second === 0;
  for (const creature of [...zone.combat.creatures]) {
    if (creature.statuses.length === 0 || creature.health <= 0) continue;
    let damage = 0;
    let from = creature.lastHitBy;
    for (const held of creature.statuses) {
      const perSec = draft.lookups.status(held.id)?.perSec ?? 0;
      if (perSec > 0 && due(held)) {
        damage += perSec;
        from = held.from ?? from;
      }
    }
    const statuses = creature.statuses.filter((held) => held.untilTick > draft.tick);
    const health = Math.max(0, creature.health - damage);
    updateCreature(zone, { ...creature, statuses, health, lastHitBy: from });
    if (damage > 0) emitHit(draft, zone, { kind: "creature", id: creature.id }, damage, creature);
  }
  for (const player of draft.sortedPlayers(zone.id)) {
    if (player.statuses.length === 0) continue;
    let damage = 0;
    for (const held of player.statuses) {
      const perSec = draft.lookups.status(held.id)?.perSec ?? 0;
      if (perSec > 0 && due(held) && !player.combat.down) damage += perSec;
    }
    const statuses = player.statuses.filter((held) => held.untilTick > draft.tick);
    const next = { ...player, statuses, health: Math.max(0, player.health - damage) };
    draft.setPlayer(next);
    if (damage > 0) {
      draft.out.push({ type: "vitals", profileId: player.profileId });
      emitHit(draft, zone, { kind: "player", profileId: player.profileId }, damage, player.body);
      if (next.health <= 0) goDown(draft, zone, next);
    }
  }
}

// Soothed creatures, XP and drops (6.8, D-107)

function soothe(draft: Draft, zone: ZoneDraft): void {
  const gone = zone.combat.creatures.filter((one) => one.health <= 0);
  if (gone.length === 0) return;
  zone.setCombat({
    ...zone.combat,
    creatures: zone.combat.creatures.filter((one) => one.health > 0),
  });
  // A dungeon room whose last creature went is clear for good (6.9).
  for (const room of new Set(gone.map((one) => one.room))) {
    if (room !== null && !zone.combat.creatures.some((one) => one.room === room)) {
      roomCleared(draft, zone, room);
    }
  }
  const range = draft.balance.combat.xpTiles;
  for (const creature of gone) {
    const def = draft.lookups.creature(creature.def);
    // Thorns cut open their bramble wall, which grows back; nobody is owed anything (D-115).
    if (def?.brittle) {
      brambleCut(draft, zone, creature.x, creature.y);
      continue;
    }
    draft.out.push({
      type: "soothed",
      zoneId: zone.id,
      creature: creature.id,
      def: creature.def,
      x: creature.x,
      y: creature.y,
    });
    if (!def) continue;
    draft.count("soothed", creature.def);
    if (def.soothed) bossSoothed(draft, zone, creature.def);
    // The last hit and everyone near: each gets the whole XP and their own roll (cozy co-op).
    const near = draft
      .sortedPlayers(zone.id)
      .filter(
        (one) =>
          one.profileId === creature.lastHitBy ||
          dist(one.body.x, one.body.y, creature.x, creature.y) <= range,
      );
    const pels = pelsFor(def, draft.balance.combat.pels);
    for (const player of near) {
      addXp(draft, player.profileId, def.xp);
      creaturePels(draft, player.profileId, pels, def.behavior !== "boss");
      // Found gear rolls its rarity per character (5.11, D-239).
      const seed = `${zone.id}:${creature.id}:${player.profileId}:${draft.tick}`;
      for (const stack of foundGear(draft, player, zone.roll(def.drops, creature.def), seed)) {
        zone.spawnDrop(stack, creature.x, creature.y, creature.h, undefined, player.profileId);
      }
      // The Echo's mantle rolls a creature's drops once more, once a day (v0.9, D-357).
      const echo = `echo:${player.profileId}`;
      if ((draft.daily[echo] ?? 0) === 0 && statOf(draft, player, ["echoDrop"]).add >= 1) {
        draft.daily = { ...draft.daily, [echo]: 1 };
        const again = `${seed}:echo`;
        for (const stack of foundGear(draft, player, zone.roll(def.drops, creature.def), again)) {
          zone.spawnDrop(stack, creature.x, creature.y, creature.h, undefined, player.profileId);
        }
      }
      // A champion's rare drop comes once to each character (5.6, D-176).
      if (def.champion && !draft.counters[`champion:${creature.def}:${player.profileId}`]) {
        draft.count("champion", `${creature.def}:${player.profileId}`);
        const seed = `${zone.id}:champion:${creature.def}:${player.profileId}`;
        for (const stack of foundGear(draft, player, def.champion.gives, seed)) {
          zone.spawnDrop(stack, creature.x, creature.y, creature.h, undefined, player.profileId);
        }
        draft.out.push({
          type: "champion",
          zoneId: zone.id,
          profileId: player.profileId,
          creature: creature.def,
        });
      }
    }
  }
}

/** What a soothed creature gives each player near it, before the daily cap (#169). */
export function pelsFor(def: CreatureDef, rules: Draft["balance"]["combat"]["pels"]): number {
  if (def.brittle) return 0;
  if (def.behavior === "boss") return def.tags?.includes("mini_boss") ? rules.miniBoss : rules.boss;
  return Math.max(rules.min, Math.round(def.health * rules.perHealth));
}

/** Pays a character for a creature, ordinary ones up to the day's cap. */
function creaturePels(draft: Draft, profileId: string, pels: number, capped: boolean): void {
  const player = draft.player(profileId);
  if (!player || pels <= 0) return;
  let paid = pels;
  if (capped) {
    const key = `pels:${profileId}`;
    const used = draft.daily[key] ?? 0;
    paid = Math.min(pels, Math.max(0, draft.balance.combat.pels.dailyCap - used));
    if (paid <= 0) return;
    draft.daily = { ...draft.daily, [key]: used + paid };
  }
  credit(draft, player, paid, "creature");
}

/**
 * How long a player who goes down now waits (#184): longer while a mini-boss
 * or a boss still stands near them, Assist keeps the plain wait, and with no
 * friend standing to help it is only a breath.
 */
export function downSecFor(draft: Draft, zone: ZoneDraft, player: Player): number {
  const rules = draft.balance.combat;
  const friendUp = draft
    .sortedPlayers(zone.id)
    .some((one) => one.profileId !== player.profileId && !one.combat.down);
  if (!friendUp) return rules.downSecAlone;
  if (draft.assist) return rules.downSec;
  let seconds = rules.downSec;
  for (const creature of zone.combat.creatures) {
    if (creature.health <= 0) continue;
    const def = draft.lookups.creature(creature.def);
    if (def?.behavior !== "boss") continue;
    if (dist(player.body.x, player.body.y, creature.x, creature.y) > rules.bossFightTiles) continue;
    const wait = def.tags?.includes("mini_boss") ? rules.downSecMiniBoss : rules.downSecBoss;
    seconds = Math.max(seconds, wait);
  }
  return seconds;
}

// Down and revive (call 7, 47)

export function maxHealthOf(draft: Draft, player: Player): number {
  const bonus = statOf(draft, player, ["maxHealth"]);
  return Math.round(
    (player.maxHearts * draft.balance.character.hpPerHeart + bonus.add) * bonus.mul,
  );
}

function goDown(draft: Draft, zone: ZoneDraft, player: Player): void {
  const seconds = downSecFor(draft, zone, player);
  draft.setPlayer({
    ...player,
    health: 0,
    statuses: [],
    combat: { ...player.combat, down: { untilTick: draft.tick + ticks(seconds), revive: 0 } },
  });
  zone.setCombat({
    ...zone.combat,
    lasting: zone.combat.lasting.filter((one) => one.owner !== player.profileId),
  });
  draft.out.push({ type: "down", zoneId: zone.id, profileId: player.profileId, seconds });
}

/**
 * Wakes a player who was down and not revived: at the dungeon's entrance (a
 * rest room touched, once rooms exist, call 47) with full hearts and every
 * item, a few Pels lighter and woozy.
 */
function wake(draft: Draft, zone: ZoneDraft, player: Player): void {
  const rules = draft.balance.combat;
  const lost = Math.floor(Math.min(player.pels * rules.downPelsLoss, rules.downPelsCap));
  // At the last rest room they touched here, or the zone's door (call 47).
  const spawn = restOf(zone, player.profileId) ?? zone.spawn;
  const woke: Player = {
    ...player,
    health: maxHealthOf(draft, player),
    pels: player.pels - lost,
    body: bodyAt(spawn.x, spawn.y, spawn.h),
    statuses: [],
    combat: { ...player.combat, down: null, safeUntilTick: draft.tick + ticks(rules.iframesSec) },
  };
  draft.setPlayer(woke);
  draft.out.push({ type: "vitals", profileId: player.profileId });
  if (lost > 0) {
    draft.out.push({
      type: "wallet",
      profileId: player.profileId,
      pels: woke.pels,
      gained: -lost,
      reason: "down",
    });
  }
  const time = draft.balance.time;
  hold(draft, woke, time.woozy, draft.tick + time.woozyHours * time.ticksPerHour);
  draft.out.push({ type: "revived", zoneId: zone.id, profileId: player.profileId, by: null });
}

/** A friend standing by a downed player brings them back at 1 heart; alone, the time runs out. */
function downTick(draft: Draft, zone: ZoneDraft): void {
  const rules = draft.balance.combat;
  const players = draft.sortedPlayers(zone.id);
  const up = players.filter((one) => !one.combat.down);
  for (const player of players) {
    const down = player.combat.down;
    if (!down) continue;
    if (draft.tick >= down.untilTick) {
      wake(draft, zone, player);
      continue;
    }
    // Nobody left standing to help (a solo player, or the last friend down):
    // only the short wait, a breath and no more (#184).
    if (up.length === 0) {
      const soon = draft.tick + ticks(rules.downSecAlone);
      if (down.untilTick > soon) {
        draft.setPlayer({
          ...player,
          combat: { ...player.combat, down: { ...down, untilTick: soon } },
        });
        const seconds = rules.downSecAlone;
        draft.out.push({ type: "down", zoneId: zone.id, profileId: player.profileId, seconds });
      }
      continue;
    }
    const helper = up.find(
      (one) => dist(one.body.x, one.body.y, player.body.x, player.body.y) <= rules.reviveTiles,
    );
    if (!helper) continue;
    const revive = down.revive + 1;
    if (revive >= ticks(rules.reviveSec)) {
      draft.setPlayer({
        ...player,
        health: draft.balance.character.hpPerHeart,
        combat: {
          ...player.combat,
          down: null,
          safeUntilTick: draft.tick + ticks(rules.iframesSec),
        },
      });
      draft.out.push({ type: "vitals", profileId: player.profileId });
      draft.out.push({
        type: "revived",
        zoneId: zone.id,
        profileId: player.profileId,
        by: helper.profileId,
      });
    } else {
      draft.setPlayer({ ...player, combat: { ...player.combat, down: { ...down, revive } } });
    }
  }
}

// Companions (call 40, D-099)

function updateCompanion(zone: ZoneDraft, next: Companion): void {
  zone.setCombat({
    ...zone.combat,
    companions: zone.combat.companions.map((one) => (one.villager === next.villager ? next : one)),
  });
}

function setVillagerOf(draft: Draft, id: string, villager: Villager): void {
  draft.villagers = { ...draft.villagers, [id]: villager };
}

/** The villager along with a player, if any. */
export function companionOf(draft: Draft, profileId: string): string | undefined {
  return Object.entries(draft.villagers).find(([, one]) => one.companionOf === profileId)?.[0];
}

/** True while a villager is off with their player in another zone: they are not at home. */
export function awayAsCompanion(draft: Draft, villager: Villager): boolean {
  if (!villager.companionOf) return false;
  const owner = draft.player(villager.companionOf);
  return owner !== undefined && owner.zoneId !== HOME_ZONE;
}

/**
 * A companion goes home: sent home, worn out (back from the next 6:00), or
 * because their player left the dungeon or the world. They walk home at once.
 */
export function releaseCompanion(draft: Draft, profileId: string, worn = false): void {
  const id = companionOf(draft, profileId);
  const villager = id ? draft.villagers[id] : undefined;
  if (!id || !villager) return;
  setVillagerOf(draft, id, {
    ...villager,
    companionOf: null,
    restsUntilDay: worn ? draft.clock.day + 1 : villager.restsUntilDay,
  });
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone || !zone.combat.companions.some((one) => one.villager === id)) continue;
    const key = COMPANION_KEY + id;
    zone.setCombat({
      ...zone.combat,
      companions: zone.combat.companions.filter((one) => one.villager !== id),
      lasting: zone.combat.lasting.filter((one) => one.owner !== key),
    });
  }
  draft.out.push({ type: "companion", profileId, villager: null, worn });
}

/**
 * `companionInvite`: a villager at 4 hearts or more comes along, asked
 * standing at a gangplank (or any link). `villager` null sends them home.
 */
export function inviteCompanion(
  draft: Draft,
  player: Player,
  villager: string | null,
  linkNear: boolean,
): GameReject | undefined {
  if (villager === null) {
    if (!companionOf(draft, player.profileId)) return "not_allowed";
    releaseCompanion(draft, player.profileId);
    return undefined;
  }
  const def = draft.lookups.villager(villager);
  const one = draft.villagers[villager];
  if (!def || !one || !signatureOf(draft, villager)) return "not_allowed";
  if (!linkNear) return "too_far";
  if (heartsOf(draft, player, villager) < draft.balance.villagers.companionHearts)
    return "few_hearts";
  if (one.companionOf === player.profileId) return undefined;
  if (one.companionOf !== null || one.scene || one.restsUntilDay > draft.clock.day) return "busy";
  // One each (perPlayer): a new friend takes the place of the one before.
  if (companionOf(draft, player.profileId)) releaseCompanion(draft, player.profileId);
  setVillagerOf(draft, villager, { ...one, companionOf: player.profileId, path: null });
  draft.out.push({ type: "companion", profileId: player.profileId, villager, worn: false });
  return undefined;
}

/** A creature's hit on a companion: worn out at 0 health, they walk home (call 40). */
function hitCompanion(
  draft: Draft,
  zone: ZoneDraft,
  villager: string,
  creature: Creature,
  def: CreatureDef,
  attack: CreatureAttackDef,
): void {
  const one = zone.combat.companions.find((c) => c.villager === villager);
  if (!one || one.safeUntilTick > draft.tick) return;
  const target: CombatTarget = { kind: "companion", villager };
  if (guarded(draft, zone, companionFighter(one), target, creature, attack)) return;
  const damage = attackDamage(draft, def, attack);
  const amount = damage > 0 ? Math.max(1, Math.round(damage)) : 0;
  const rules = draft.balance.combat;
  const next: Companion = {
    ...one,
    health: Math.max(0, one.health - amount),
    safeUntilTick: draft.tick + ticks(rules.iframesSec),
  };
  updateCompanion(zone, next);
  emitHit(draft, zone, target, amount, next);
  if (next.health <= 0) {
    if (villager.startsWith(GOLEM_PREFIX)) wornGuard(draft, zone, villager);
    else releaseCompanion(draft, one.owner, true);
  }
}

/** Their weapon fires what is ready and has a target, by the player's rules. */
function companionWeapons(draft: Draft, zone: ZoneDraft, villager: string): void {
  const weapon = signatureOf(draft, villager);
  if (!weapon) return;
  weapon.attacks.forEach((attack, index) => {
    if (attack.every !== undefined) return;
    const one = zone.combat.companions.find((c) => c.villager === villager);
    if (!one || (one.ready[String(index)] ?? 0) > draft.tick) return;
    if (!fire(draft, zone, companionFighter(one), 0, index)) return;
    const after = zone.combat.companions.find((c) => c.villager === villager) ?? one;
    const numbers = attackNumbers(draft, null, weapon, attack, null);
    const ready = { ...after.ready, [String(index)]: draft.tick + numbers.cooldownTicks };
    const fired = index === 0 ? after.fired + 1 : after.fired;
    updateCompanion(zone, { ...after, ready, fired });
    if (index !== 0) return;
    weapon.attacks.forEach((extra, extraIndex) => {
      if (extra.every === undefined || fired % extra.every !== 0) return;
      const now = zone.combat.companions.find((c) => c.villager === villager);
      if (now) fire(draft, zone, companionFighter(now), 0, extraIndex);
    });
  });
}

/**
 * Companions in a zone that fights: one comes in beside a player who brought
 * them, keeps within `follow` tiles of them, faces the nearest creature and
 * fights. One whose player is gone from the zone goes with them.
 */
/** Golem ids begin so; a guard golem is a companion by its id (D-363). */
const GOLEM_PREFIX = "golem.";

/** A guard golem that may stand beside its builder: a guard, not worn out today. */
function guardFor(draft: Draft, id: string, owner: string): boolean {
  const golem = draft.golems.find((one) => one.id === id);
  return (
    golem !== undefined &&
    golem.job === "guard" &&
    golem.by === owner &&
    (golem.wornDay ?? -1) < draft.clock.day
  );
}

/** A guard golem worn out in a fight goes home to its bench until the next day (D-363). */
function wornGuard(draft: Draft, zone: ZoneDraft, id: string): void {
  const key = COMPANION_KEY + id;
  zone.setCombat({
    ...zone.combat,
    companions: zone.combat.companions.filter((one) => one.villager !== id),
    lasting: zone.combat.lasting.filter((one) => one.owner !== key),
  });
  draft.golems = draft.golems.map((one) =>
    one.id === id ? { ...one, wornDay: draft.clock.day } : one,
  );
  draft.out.push({ type: "golems" });
}

/** Guard golems come in beside their builder, one each, with their body's health (5.5). */
function guardsIn(draft: Draft, zone: ZoneDraft, player: Player): void {
  const rules = draft.balance.companion;
  const guards = draft.golems.filter((one) => guardFor(draft, one.id, player.profileId));
  for (const golem of guards.slice(0, rules.perPlayer)) {
    if (zone.combat.companions.some((one) => one.villager === golem.id)) continue;
    const body = golemBody(golem.body);
    const health = Math.round(rules.health * draft.balance.golems.guardHealth * (body?.carry ?? 1));
    const { x, y, h } = player.body;
    const one: Companion = {
      villager: golem.id,
      owner: player.profileId,
      x,
      y,
      h,
      aim: player.aim,
      health,
      maxHealth: health,
      ready: {},
      fired: 0,
      safeUntilTick: draft.tick,
    };
    zone.setCombat({ ...zone.combat, companions: [...zone.combat.companions, one] });
    draft.out.push({ type: "golems" });
  }
}

function companionsTick(draft: Draft, zone: ZoneDraft): void {
  const rules = draft.balance.companion;
  for (const player of draft.sortedPlayers(zone.id)) guardsIn(draft, zone, player);
  for (const player of draft.sortedPlayers(zone.id)) {
    const id = companionOf(draft, player.profileId);
    if (!id || zone.combat.companions.some((one) => one.villager === id)) continue;
    const { x, y, h } = player.body;
    const one: Companion = {
      villager: id,
      owner: player.profileId,
      x,
      y,
      h,
      aim: player.aim,
      health: rules.health,
      maxHealth: rules.health,
      ready: {},
      fired: 0,
      safeUntilTick: draft.tick,
    };
    zone.setCombat({ ...zone.combat, companions: [...zone.combat.companions, one] });
  }
  const step = rules.speed / ticks(1);
  for (const start of [...zone.combat.companions]) {
    const owner = draft.player(start.owner);
    if (
      !owner ||
      owner.zoneId !== zone.id ||
      (start.villager.startsWith(GOLEM_PREFIX)
        ? !guardFor(draft, start.villager, owner.profileId)
        : draft.villagers[start.villager]?.companionOf !== owner.profileId)
    ) {
      zone.setCombat({
        ...zone.combat,
        companions: zone.combat.companions.filter((one) => one.villager !== start.villager),
      });
      continue;
    }
    const body = owner.body;
    const d = dist(start.x, start.y, body.x, body.y);
    let one = start;
    if (d > rules.follow * 2 || !sameFloor(one, body)) {
      // Left far behind (stairs, a fall): they catch up at once.
      one = { ...one, x: body.x, y: body.y, h: body.h };
    } else if (d > rules.follow / 2) {
      const way = toward(one.x, one.y, body.x, body.y);
      const travel = Math.min(step, d - rules.follow / 4);
      const x = one.x + way.dx * travel;
      const y = one.y + way.dy * travel;
      if (standsAt(bodyAt(x, y, one.h), zone.view, draft.config)) one = { ...one, x, y, aim: way };
    }
    const near = creaturesNear(
      draft,
      zone,
      companionFighter(one),
      draft.balance.combat.aggroTiles,
    )[0];
    if (near) one = { ...one, aim: toward(one.x, one.y, near.x, near.y) };
    if (one !== start) updateCompanion(zone, one);
    companionWeapons(draft, zone, one.villager);
  }
}

// Bosses (6.8)

/** A boss's health follows the players in its zone, keeping how hurt it is. */
function scaleBosses(draft: Draft, zone: ZoneDraft): void {
  const players = Math.max(1, draft.sortedPlayers(zone.id).length);
  for (const creature of zone.combat.creatures) {
    if (creature.scaledFor === players || creature.health <= 0) continue;
    const def = draft.lookups.creature(creature.def);
    if (!def || def.behavior !== "boss") continue;
    const maxHealth = Math.round(
      def.health *
        (creature.mul ?? 1) *
        (1 + draft.balance.combat.bossPerExtraPlayer * (players - 1)),
    );
    const health = Math.max(1, Math.round((creature.health / creature.maxHealth) * maxHealth));
    updateCreature(zone, { ...creature, maxHealth, health, scaledFor: players });
  }
}

/** `setAssist`: any member may turn Assist mode on or off for the world (6.8, D-112). */
export function setAssist(draft: Draft, on: boolean): void {
  if (draft.assist === on) return;
  draft.assist = on;
  draft.out.push({ type: "assist", on });
}

/** One tick of the fight in every live zone that fights (6.8). Nowhere else does anything happen. */
export function combatTick(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone || !zone.fights) continue;
    scaleBosses(draft, zone);
    statusTick(draft, zone);
    for (const player of draft.sortedPlayers(zoneId)) playerWeapons(draft, zone, player.profileId);
    companionsTick(draft, zone);
    lastingTick(draft, zone);
    for (const creature of [...zone.combat.creatures]) creatureTick(draft, zone, creature.id);
    soothe(draft, zone);
    downTick(draft, zone);
    regenTick(draft, zone);
  }
}

/**
 * Health back each second from the `regen` stat (the Dew pendant), once
 * `regenAfterSec` have passed since the last hit, and never while down.
 */
function regenTick(draft: Draft, zone: ZoneDraft): void {
  const second = ticks(1);
  if (draft.tick % second !== 0) return;
  const rules = draft.balance.combat;
  const calm = ticks(rules.regenAfterSec) - ticks(rules.iframesSec);
  for (const player of draft.sortedPlayers(zone.id)) {
    if (player.combat.down || draft.tick < player.combat.safeUntilTick + calm) continue;
    const regen = statOf(draft, player, ["regen"]).add;
    const max = maxHealthOf(draft, player);
    if (regen <= 0 || player.health >= max) continue;
    draft.setPlayer({ ...player, health: Math.min(max, player.health + regen) });
    draft.out.push({ type: "vitals", profileId: player.profileId });
  }
}

/**
 * A Shield mantle's charges (v0.9, D-357): up to its `wardCharges`, one
 * back every `starlight.chargeSec`. Returns the charges left after one is
 * spent, or nothing when there is none to spend.
 */
function mantleCharge(draft: Draft, player: Player): Player["charges"] {
  const most = Math.floor(statOf(draft, player, ["wardCharges"]).add);
  if (most <= 0) return undefined;
  const every = ticks(draft.balance.starlight.chargeSec);
  const was = player.charges ?? { n: most, at: draft.tick };
  const back = Math.floor((draft.tick - was.at) / every);
  const now = Math.min(most, was.n + back);
  if (now <= 0) return undefined;
  return { n: now - 1, at: now === most ? draft.tick : was.at + back * every };
}

/** Temper levels every weapon attacks higher with the buds open (call 41). */
export function budTemper(draft: Draft): number {
  const list = draft.balance.buds.temper;
  return list[Math.min(draft.buds, list.length - 1)] ?? 0;
}
