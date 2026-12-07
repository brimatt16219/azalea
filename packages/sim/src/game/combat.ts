import type {
  AttackDef,
  CreatureAttackDef,
  CreatureDef,
  WeaponClass,
  WeaponDef,
} from "@azalea/content";
import { bodyAt, dodging, standsAt } from "../movement";
import type { ItemStack } from "../world/tileEntities";
import { NO_COMBAT, ticks, type Draft, type ZoneDraft } from "./draft";
import { hold } from "./days";
import { addXp, statOf } from "./skills";
import type { Aim, CombatTarget, Creature, HeldStatus, Lasting, Player } from "./state";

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

/** The weapon a stack is, if it is one. */
export function weaponOf(draft: Draft, stack: ItemStack | null | undefined): WeaponDef | undefined {
  const id = stack ? draft.lookups.item(stack.item)?.weapon : undefined;
  return id ? draft.lookups.weapon(id) : undefined;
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
  player: Player,
  stat: "attackPower" | "attackCooldown" | "attackRange",
  cls: WeaponClass,
) {
  return statOf(draft, player, [stat, `${stat}.${cls}`]);
}

export function attackNumbers(
  draft: Draft,
  player: Player,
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
      (1 + (inst?.temper ?? 0) * draft.balance.temper.perLevel) *
      (1 + (inst?.stars ?? 0) * rules.starPower) *
      (1 + power.add) *
      power.mul,
    range: Math.max(0.5, ((attack.range ?? base.range) + range.add) * range.mul),
    cooldownTicks: Math.max(
      1,
      Math.round(ticks(attack.cooldownSec ?? base.cooldownSec) * (1 + cooldown.add) * cooldown.mul),
    ),
    crit: Math.max(0, rules.baseCrit + statOf(draft, player, ["critChance"]).add),
  };
}

/** A creature's attacks now: a boss's phase by its health, otherwise its own. */
function attacksOf(def: CreatureDef, creature: Creature): readonly CreatureAttackDef[] {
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

// The zone's creatures

function sameFloor(a: { h: number }, b: { h: number }): boolean {
  return Math.abs(a.h - b.h) <= SAME_FLOOR_HALF;
}

/** Creatures a player can fight now, nearest first. */
function creaturesNear(zone: ZoneDraft, from: Player, range: number): Creature[] {
  return zone.combat.creatures
    .filter((one) => one.health > 0 && sameFloor(one, from.body))
    .map((one) => ({ one, d: dist(from.body.x, from.body.y, one.x, one.y) }))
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
): Creature | undefined {
  const def = draft.lookups.creature(id);
  if (!def) return undefined;
  const alive = zone.combat.creatures.filter((one) => one.health > 0).length;
  if (alive >= draft.balance.combat.creaturesPerZone) return undefined;
  const players = draft.sortedPlayers(zone.id).length;
  const boss = def.behavior === "boss";
  const maxHealth = Math.round(
    def.health *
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
    creatures: zone.combat.creatures.map((one) => ({
      ...one,
      ...one.home,
      health: one.maxHealth,
      statuses: [],
      windup: null,
      roam: null,
    })),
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
): void {
  draft.out.push({ type: "hit", zoneId: zone.id, target, amount, crit, heal, x: at.x, y: at.y });
}

function withStatus(statuses: readonly HeldStatus[], held: HeldStatus): HeldStatus[] {
  return [...statuses.filter((one) => one.id !== held.id), held];
}

/** A weapon's hit on a creature: the damage formula of 6.8, its front armor, its effect. */
function hitCreature(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  target: Creature,
  numbers: AttackNumbers,
  attack: AttackDef,
  options: { fromAbove?: boolean } = {},
): void {
  const found = creatureById(zone, target.id);
  const def = found ? draft.lookups.creature(found.def) : undefined;
  if (!found || !def || found.health <= 0) return;
  const rules = draft.balance.combat;
  const crit = draft.rng.chance(Math.min(1, numbers.crit));
  const defense = def.defense + statusEffects(draft, found.statuses, "defense").add;
  let raw = numbers.power * (crit ? rules.critMul : 1) - defense * rules.defenseMul;
  // Armored in front: a hit from where it faces is softened (a shellbug: go around).
  const from = toward(found.x, found.y, player.body.x, player.body.y);
  if (def.frontArmor !== undefined && !options.fromAbove) {
    if (from.dx * found.aim.dx + from.dy * found.aim.dy > 0.5) raw *= def.frontArmor;
  }
  const amount = Math.max(1, Math.round(raw));
  let next: Creature = {
    ...found,
    health: Math.max(0, found.health - amount),
    lastHitBy: player.profileId,
  };
  next = applyEffect(draft, zone, next, attack.effect, player);
  updateCreature(zone, next);
  emitHit(draft, zone, { kind: "creature", id: found.id }, amount, next, crit);
}

/** A status or a shove a weapon leaves on a creature. */
function applyEffect(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  effect: AttackDef["effect"],
  by: Player,
): Creature {
  if (!effect) return creature;
  if (effect === "knockback" || effect === "pull") {
    const away = toward(by.body.x, by.body.y, creature.x, creature.y);
    const rules = draft.balance.combat;
    const to =
      effect === "knockback"
        ? { x: creature.x + away.dx * rules.shoveTiles, y: creature.y + away.dy * rules.shoveTiles }
        : { x: by.body.x + away.dx, y: by.body.y + away.dy };
    return standsAt(bodyAt(to.x, to.y, creature.h), zone.view, draft.config)
      ? { ...creature, ...to }
      : creature;
  }
  const status = draft.lookups.status(effect);
  if (!status) return creature;
  const held = {
    id: effect,
    sinceTick: draft.tick,
    untilTick: draft.tick + ticks(status.sec),
    from: by.profileId,
  };
  return { ...creature, statuses: withStatus(creature.statuses, held) };
}

// Weapons (5.11): the fifteen patterns

/** True when the pattern found something and fired. */
function fire(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  slot: number,
  weapon: WeaponDef,
  index: number,
): boolean {
  const attack = weapon.attacks[index];
  if (!attack) return false;
  const stack = player.weapons[slot];
  const numbers = attackNumbers(draft, player, weapon, attack, stack);
  const rules = draft.balance.combat;
  const near = creaturesNear(zone, player, numbers.range);
  const { x, y } = player.body;
  const hit = (target: Creature, fromAbove = false) =>
    hitCreature(draft, zone, player, target, numbers, attack, { fromAbove });
  const pick = (): Creature | undefined => {
    switch (attack.target ?? "nearest") {
      case "nearest":
        return near[0];
      case "farthest":
        return near.at(-1);
      case "random":
        return near.length > 0 ? draft.rng.pick(near) : undefined;
      case "facing":
        return inLine(near, player.aim)[0];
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
      profileId: player.profileId,
      weapon: weapon.id,
      attack: index,
      x,
      y,
      tx,
      ty,
    });

  switch (attack.pattern) {
    case "slash": {
      const cos = Math.cos((rules.arcDegrees * Math.PI) / 180);
      const inArc = near.filter((one) => {
        const to = toward(x, y, one.x, one.y);
        return to.dx * player.aim.dx + to.dy * player.aim.dy >= cos;
      });
      if (inArc.length === 0) return false;
      for (const one of inArc) hit(one);
      fired(x + player.aim.dx, y + player.aim.dy);
      return true;
    }
    case "thrust": {
      const line = inLine(near, player.aim);
      if (line.length === 0) return false;
      for (const one of attack.pierce ? line : line.slice(0, 1)) hit(one);
      fired(x + player.aim.dx * numbers.range, y + player.aim.dy * numbers.range);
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
      const aim = toward(x, y, first.x, first.y);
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
      const line = inLine(near, toward(x, y, first.x, first.y));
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
          sameFloor(one, player.body) &&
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
      if (hurt.length === 0) return false;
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
      const at = attack.pattern === "zone" ? target : player.body;
      const lasting: Lasting = {
        id: zone.combat.nextId,
        owner: player.profileId,
        pattern: attack.pattern,
        slot,
        attack: index,
        x: at.x,
        y: at.y,
        radius: attack.radius ?? (attack.pattern === "orbit" ? 1.5 : numbers.range),
        untilTick: draft.tick + ticks(attack.sec ?? 3),
        nextHitTick: draft.tick,
      };
      // One at a time of each: a new one takes the old one's place.
      const kept = zone.combat.lasting.filter(
        (one) => !(one.owner === player.profileId && one.slot === slot && one.attack === index),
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
}

/** Every open weapon slot of a player fires what is ready and has a target. */
function playerWeapons(draft: Draft, zone: ZoneDraft, profileId: string): void {
  const open = weaponSlotsOpen(draft);
  for (let slot = 0; slot < open; slot++) {
    const start = draft.player(profileId);
    if (!start || start.combat.down) return;
    const weapon = weaponOf(draft, start.weapons[slot]);
    if (!weapon) continue;
    weapon.attacks.forEach((attack, index) => {
      // An attack that comes every nth time rides on the first attack's firing.
      if (attack.every !== undefined) return;
      const player = draft.player(profileId);
      if (!player) return;
      const key = `${slot}:${index}`;
      if ((player.combat.ready[key] ?? 0) > draft.tick) return;
      if (!fire(draft, zone, player, slot, weapon, index)) return;
      const after = draft.player(profileId) ?? player;
      const numbers = attackNumbers(draft, after, weapon, attack, after.weapons[slot]);
      const ready = { ...after.combat.ready, [key]: draft.tick + numbers.cooldownTicks };
      let fired = after.combat.fired;
      if (index === 0) {
        const count = (fired[String(slot)] ?? 0) + 1;
        fired = { ...fired, [String(slot)]: count };
        draft.setPlayer({ ...after, combat: { ...after.combat, ready, fired } });
        weapon.attacks.forEach((extra, extraIndex) => {
          if (extra.every === undefined || count % extra.every !== 0) return;
          const now = draft.player(profileId);
          if (now) fire(draft, zone, now, slot, weapon, extraIndex);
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
    const owner = draft.player(one.owner);
    if (one.untilTick <= draft.tick || !owner || owner.zoneId !== zone.id || owner.combat.down) {
      continue;
    }
    const follows = one.pattern === "orbit" || one.pattern === "shield";
    const at = follows ? { x: owner.body.x, y: owner.body.y } : one;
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
    const owner = draft.player(one.owner);
    const weapon = owner ? weaponOf(draft, owner.weapons[one.slot]) : undefined;
    const attack = weapon?.attacks[one.attack];
    if (!owner || !weapon || !attack) continue;
    const numbers = attackNumbers(draft, owner, weapon, attack, owner.weapons[one.slot]);
    const inside = zone.combat.creatures
      .filter(
        (c) =>
          c.health > 0 && sameFloor(c, owner.body) && dist(one.x, one.y, c.x, c.y) <= one.radius,
      )
      .sort((a, b) => dist(one.x, one.y, a.x, a.y) - dist(one.x, one.y, b.x, b.y) || a.id - b.id);
    // A summon picks one creature at a time; a zone and an orbit touch everything in them.
    for (const target of one.pattern === "summon" ? inside.slice(0, 1) : inside) {
      hitCreature(draft, zone, owner, target, numbers, attack);
    }
  }
}

/** The shield a player holds up now, if any (5.11: a hit while it guards pricks back). */
function shieldOf(zone: ZoneDraft, profileId: string): Lasting | undefined {
  return zone.combat.lasting.find((one) => one.owner === profileId && one.pattern === "shield");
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

/** The nearest player a creature can see and go for. */
function targetOf(draft: Draft, zone: ZoneDraft, creature: Creature): Player | undefined {
  const aggro = draft.balance.combat.aggroTiles;
  return draft
    .sortedPlayers(zone.id)
    .filter((one) => !one.combat.down && one.body.fallMs <= 0 && sameFloor(one.body, creature))
    .map((one) => ({ one, d: dist(one.body.x, one.body.y, creature.x, creature.y) }))
    .filter(({ d }) => d <= aggro)
    .sort((a, b) => a.d - b.d)[0]?.one;
}

/** Picks the attack it can start now: one whose turn it is (every nth), then any that is ready and in reach. */
function readyAttack(
  draft: Draft,
  creature: Creature,
  attacks: readonly CreatureAttackDef[],
  target: Player,
): number | undefined {
  const d = dist(creature.x, creature.y, target.body.x, target.body.y);
  const usable = (attack: CreatureAttackDef, index: number) =>
    (creature.ready[index] ?? 0) <= draft.tick && d <= attack.range + 0.5;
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

function startAttack(
  draft: Draft,
  zone: ZoneDraft,
  creature: Creature,
  attacks: readonly CreatureAttackDef[],
  index: number,
  target: Player,
): Creature {
  const attack = attacks[index];
  if (!attack) return creature;
  const rules = draft.balance.combat;
  const windup = ticks(Math.max(attack.windupSec, rules.telegraphMinSec));
  const landsAtTick = draft.tick + windup;
  const self = ["ring", "burst", "bump", "summon", "yawn"].includes(attack.kind);
  const spot = self ? { x: creature.x, y: creature.y } : { x: target.body.x, y: target.body.y };
  const ready = attacks.map((_, at) =>
    at === index ? landsAtTick + ticks(attack.cooldownSec) : (creature.ready[at] ?? draft.tick),
  );
  draft.out.push({
    type: "telegraph",
    zoneId: zone.id,
    creature: creature.id,
    attack: attack.kind,
    x: spot.x,
    y: spot.y,
    radius: attack.radius ?? MELEE_RADIUS,
    landsAtTick,
  });
  return {
    ...creature,
    aim: toward(creature.x, creature.y, target.body.x, target.body.y),
    ready,
    made: creature.made + 1,
    windup: { attack: index, landsAtTick, ...spot },
  };
}

/** A wound-up attack lands: on whoever is still where it aimed. */
function landAttack(draft: Draft, zone: ZoneDraft, creature: Creature, def: CreatureDef): Creature {
  const windup = creature.windup;
  const attack = windup ? attacksOf(def, creature)[windup.attack] : undefined;
  let next: Creature = { ...creature, windup: null };
  if (!windup || !attack) return next;
  const radius = attack.radius ?? MELEE_RADIUS;
  const rules = draft.balance.combat;
  const struck = new Set<string>();

  const playersWithin = (x: number, y: number, r: number) =>
    draft
      .sortedPlayers(zone.id)
      .filter((one) => sameFloor(one.body, next) && dist(one.body.x, one.body.y, x, y) <= r);

  switch (attack.kind) {
    case "lunge":
    case "leap":
    case "bounce":
    case "roll": {
      // It goes to where it aimed, as far as its reach and the ground let it.
      const way = toward(next.x, next.y, windup.x, windup.y);
      const far = Math.min(attack.range, dist(next.x, next.y, windup.x, windup.y));
      const to = { x: next.x + way.dx * far, y: next.y + way.dy * far };
      if (standsAt(bodyAt(to.x, to.y, next.h), zone.view, draft.config)) next = { ...next, ...to };
      for (const one of playersWithin(next.x, next.y, radius)) struck.add(one.profileId);
      break;
    }
    case "shot":
    case "fan": {
      const aim = toward(next.x, next.y, windup.x, windup.y);
      const count = attack.kind === "fan" ? (attack.count ?? 3) : 1;
      for (let shot = 0; shot < count; shot++) {
        const way = turn(aim, (shot - (count - 1) / 2) * rules.volleyDegrees);
        const first = draft
          .sortedPlayers(zone.id)
          .filter((one) => sameFloor(one.body, next))
          .map((one) => ({ one, ...alongRay(next.x, next.y, way, one.body.x, one.body.y) }))
          .filter(
            ({ along, across }) =>
              along > 0 && along <= attack.range + 0.5 && across <= rules.lineWidth,
          )
          .sort((a, b) => a.along - b.along)[0];
        if (first) struck.add(first.one.profileId);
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
      // An opening, not a hit (the Great Puffbun, 6b).
      break;
    default:
      for (const one of playersWithin(windup.x, windup.y, radius)) struck.add(one.profileId);
  }
  updateCreature(zone, next);
  for (const profileId of struck) hitPlayer(draft, zone, profileId, next, attack);
  return creatureById(zone, next.id) ?? next;
}

/** A creature's hit on a player: missed while they roll or just after a hit, blocked by a shield. */
function hitPlayer(
  draft: Draft,
  zone: ZoneDraft,
  profileId: string,
  creature: Creature,
  attack: CreatureAttackDef,
): void {
  const player = draft.player(profileId);
  if (!player || player.combat.down) return;
  if (dodging(player.body) || player.combat.safeUntilTick > draft.tick) return;
  const rules = draft.balance.combat;
  const shield = shieldOf(zone, profileId);
  if (shield) {
    // The guard takes the hit and pricks back.
    const weapon = weaponOf(draft, player.weapons[shield.slot]);
    const guard = weapon?.attacks[shield.attack];
    emitHit(draft, zone, { kind: "player", profileId }, 0, player.body);
    if (weapon && guard && attack.damage > 0) {
      const numbers = attackNumbers(draft, player, weapon, guard, player.weapons[shield.slot]);
      hitCreature(draft, zone, player, creature, numbers, guard);
    }
    return;
  }
  const defense = statOf(draft, player, ["defense"]).add;
  const amount =
    attack.damage > 0 ? Math.max(1, Math.round(attack.damage - defense * rules.defenseMul)) : 0;
  let next: Player = {
    ...player,
    health: Math.max(0, player.health - amount),
    combat: { ...player.combat, safeUntilTick: draft.tick + ticks(rules.iframesSec) },
  };
  const effect = attack.effect;
  if (effect === "knockback" || effect === "push" || effect === "pull") {
    const away = toward(creature.x, creature.y, player.body.x, player.body.y);
    const sign = effect === "pull" ? -1 : 1;
    const to = {
      x: player.body.x + away.dx * rules.shoveTiles * sign,
      y: player.body.y + away.dy * rules.shoveTiles * sign,
    };
    const body = { ...player.body, x: to.x, y: to.y };
    if (standsAt(body, zone.view, draft.config)) next = { ...next, body };
  } else if (effect) {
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
  if (creature.windup) {
    if (draft.tick >= creature.windup.landsAtTick) landAttack(draft, zone, creature, def);
    return;
  }
  const target = targetOf(draft, zone, creature);
  const attacks = attacksOf(def, creature);
  const index = target ? readyAttack(draft, creature, attacks, target) : undefined;
  if (target && index !== undefined) {
    updateCreature(zone, startAttack(draft, zone, creature, attacks, index, target));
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
      const fromHome = target
        ? dist(target.body.x, target.body.y, creature.home.x, creature.home.y)
        : 0;
      if (target && fromHome <= leash + reach) {
        if (dist(creature.x, creature.y, target.body.x, target.body.y) > reach * 0.8) {
          creature = stepToward(draft, zone, creature, target.body, step);
        }
      } else {
        creature = stepToward(draft, zone, creature, creature.home, step);
      }
      break;
    }
    case "skittish": {
      if (target) {
        const d = dist(creature.x, creature.y, target.body.x, target.body.y);
        if (d < reach * 0.6) creature = stepToward(draft, zone, creature, target.body, step, true);
        else if (d > reach) creature = stepToward(draft, zone, creature, target.body, step);
      } else {
        creature = roam(draft, zone, creature, step);
      }
      break;
    }
    default: {
      // Wanderers, chargers, drifters and bosses close in; with nobody near they amble.
      if (target) {
        if (dist(creature.x, creature.y, target.body.x, target.body.y) > reach * 0.8) {
          creature = stepToward(draft, zone, creature, target.body, step);
        }
      } else if (def.behavior !== "boss") {
        creature = roam(draft, zone, creature, step * 0.5);
      }
    }
  }
  if (creature !== start) updateCreature(zone, creature);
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
  const range = draft.balance.combat.xpTiles;
  for (const creature of gone) {
    const def = draft.lookups.creature(creature.def);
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
    // The last hit and everyone near: each gets the whole XP and their own roll (cozy co-op).
    const near = draft
      .sortedPlayers(zone.id)
      .filter(
        (one) =>
          one.profileId === creature.lastHitBy ||
          dist(one.body.x, one.body.y, creature.x, creature.y) <= range,
      );
    for (const player of near) {
      addXp(draft, player.profileId, def.xp);
      for (const stack of zone.roll(def.drops, creature.def)) {
        zone.spawnDrop(stack, creature.x, creature.y, creature.h, undefined, player.profileId);
      }
    }
  }
}

// Down and revive (call 7, 47)

export function maxHealthOf(draft: Draft, player: Player): number {
  const bonus = statOf(draft, player, ["maxHealth"]);
  return Math.round(
    (player.maxHearts * draft.balance.character.hpPerHeart + bonus.add) * bonus.mul,
  );
}

function goDown(draft: Draft, zone: ZoneDraft, player: Player): void {
  const rules = draft.balance.combat;
  draft.setPlayer({
    ...player,
    health: 0,
    statuses: [],
    combat: { ...player.combat, down: { untilTick: draft.tick + ticks(rules.downSec), revive: 0 } },
  });
  zone.setCombat({
    ...zone.combat,
    lasting: zone.combat.lasting.filter((one) => one.owner !== player.profileId),
  });
  draft.out.push({ type: "down", zoneId: zone.id, profileId: player.profileId });
}

/**
 * Wakes a player who was down and not revived: at the dungeon's entrance (a
 * rest room touched, once rooms exist, call 47) with full hearts and every
 * item, a few Pels lighter and woozy.
 */
function wake(draft: Draft, zone: ZoneDraft, player: Player): void {
  const rules = draft.balance.combat;
  const lost = Math.floor(Math.min(player.pels * rules.downPelsLoss, rules.downPelsCap));
  const { spawn } = zone;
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
    // Nobody left standing to help (a solo player): wake at once.
    if (up.length === 0 || draft.tick >= down.untilTick) {
      wake(draft, zone, player);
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

/** One tick of the fight in every live zone that fights (6.8). Nowhere else does anything happen. */
export function combatTick(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone || !zone.fights) continue;
    statusTick(draft, zone);
    for (const player of draft.sortedPlayers(zoneId)) playerWeapons(draft, zone, player.profileId);
    lastingTick(draft, zone);
    for (const creature of [...zone.combat.creatures]) creatureTick(draft, zone, creature.id);
    soothe(draft, zone);
    downTick(draft, zone);
  }
}
