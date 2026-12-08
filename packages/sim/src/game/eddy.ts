import { GROUND_Z, HOME_ZONE, type EddyDef } from "@azalea/content";
import type { ItemStack, LinkEnd } from "../world/tileEntities";
import { maxHealthOf, spawnCreature } from "./combat";
import { ticks, type Draft, type ZoneDraft } from "./draft";
import { layPier, putGangplank } from "./dungeons";
import { addStacks } from "./inventory";
import { createZoneState } from "./step";
import { keepSafe } from "./tick";
import { moveToZone } from "./zones";
import type { EddyOp, EddyRun, GameReject, Player } from "./state";

/**
 * The Eddy (docs/26-milestone-v0.5-spec.md, 5.10 and 6.8, D-072, D-179).
 * Its islet docks at 6:00 like a capstone dungeon. Standing in the whirl
 * stone's circle, a player starts a run for everyone in the circle, and others
 * may still join from the stone until the first wave. A run is an arena zone
 * of its own with a wave clock: each wave brings its creatures by depth and
 * by the players in it, pays its tokens as it ends and, on six of them,
 * offers each player boons to pick. Wave ten is the Gustling. All players
 * down ends the run, and so does leaving; nothing is ever taken away, and
 * the arena zone is removed.
 */

type Outcome = GameReject | undefined;

/** Feet on the ground, in half layers. */
const FEET_H = 2 * GROUND_Z + 2;
/** A boon lasts until the run ends; this is only a backstop for a character saved mid-run. */
const BOON_SEC = 3600;
/** An Eddy run's arena zone is named this and a number. */
export const EDDY_RUN = "eddy:";
const RUN_PREFIX = EDDY_RUN;

function eddyOfIslet(draft: Draft, zone: ZoneDraft): EddyDef | undefined {
  return draft.lookups.eddies.find((one) => one.islet === zone.template);
}

/** The deepest a run can go now: one past the Blooms done, up to five (5.10). */
export function maxDepth(draft: Draft): number {
  return depthCap(draft.blooms, draft.balance.eddy.offer.length);
}

/** One past the Blooms done, up to the depths there are: the client's picker reads it too. */
export function depthCap(blooms: number, depths: number): number {
  return Math.min(depths, blooms + 1);
}

/** The whirl stone of an islet. */
function stoneOf(zone: ZoneDraft, eddy: EddyDef) {
  for (const entity of zone.tileEntities.values()) if (entity.def === eddy.stone) return entity;
  return undefined;
}

function inCircle(draft: Draft, zone: ZoneDraft, eddy: EddyDef, player: Player): boolean {
  const stone = stoneOf(zone, eddy);
  if (!stone) return false;
  const d = Math.hypot(player.body.x - (stone.x + 0.5), player.body.y - (stone.y + 0.5));
  return d <= draft.balance.eddy.circle;
}

/** Where a run's players stand when it ends: beside the stone, or home's spawn with the islet gone. */
function backTo(draft: Draft, run: EddyRun): LinkEnd {
  const islet = draft.zone(run.islet);
  const eddy = draft.lookups.eddies.find((one) => one.id === run.eddy);
  const stone = islet && eddy ? stoneOf(islet, eddy) : undefined;
  if (islet && stone) return { zoneId: islet.id, x: stone.x + 0.5, y: stone.y + 1.5, h: FEET_H };
  const home = draft.zone(HOME_ZONE);
  return { zoneId: HOME_ZONE, ...(home?.spawn ?? { x: 0.5, y: 0.5, h: FEET_H }) };
}

// Docking

/**
 * At 6:00: the Eddy's islet drifts in once its quests are done, with a pier
 * and a gangplank at home as a capstone dungeon's (6.9, D-115).
 */
export function dockEddy(draft: Draft): void {
  const home = draft.zone(HOME_ZONE);
  if (!home) return;
  for (const eddy of draft.lookups.eddies) {
    const template = draft.lookups.zoneTemplate(eddy.islet);
    if (!template || draft.zone(template.id)) continue;
    if (!eddy.docksAfter.every((quest) => draft.quests[quest])) continue;
    const landing = layPier(home, eddy.dock.at, eddy.dock.pier);
    draft.addZone(template.id, {
      ...createZoneState(template, draft, draft.tick),
      pausedAt: draft.tick,
    });
    const islet = draft.zone(template.id);
    if (islet) putGangplank(draft, islet, [0, Math.floor(template.spawn.y)], landing);
    putGangplank(draft, home, eddy.dock.at, { zoneId: template.id, ...template.spawn });
    draft.out.push({ type: "docked", dungeon: eddy.id, zoneId: template.id });
  }
}

// Starting and joining

/** `eddy`: start a run at the whirl stone, or pick a boon in one. */
export function eddyAction(draft: Draft, player: Player, zone: ZoneDraft, op: EddyOp): Outcome {
  return op.kind === "start"
    ? start(draft, player, zone, op.depth)
    : pickBoon(draft, player, zone, op.boon);
}

function start(draft: Draft, player: Player, zone: ZoneDraft, depth: number): Outcome {
  const eddy = eddyOfIslet(draft, zone);
  if (!eddy) return "wrong_target";
  if (!inCircle(draft, zone, eddy, player)) return "too_far";
  if (player.combat.down) return "not_allowed";
  if (player.activity || player.fishing || player.craftGame || player.lying) return "busy";
  // A run still gathering from this islet takes them in at its own depth.
  const gathering = runsFrom(draft, zone.id).find((one) => one.eddy?.wave === 0);
  if (gathering) {
    join(draft, gathering, player);
    return undefined;
  }
  if (!Number.isInteger(depth) || depth < 1 || depth > maxDepth(draft)) return "locked";
  const template = draft.lookups.zoneTemplate(eddy.arena);
  if (!template) return "wrong_target";

  draft.tally("eddy_runs");
  const id = `${RUN_PREFIX}${draft.counters["eddy_runs"] ?? 1}`;
  const rules = draft.balance.eddy;
  const run: EddyRun = {
    eddy: eddy.id,
    depth,
    wave: 0,
    untilTick: draft.tick + ticks(rules.gatherSec),
    sinceTick: draft.tick,
    players: [],
    offers: {},
    tokens: {},
    islet: zone.id,
  };
  draft.addZone(id, { ...createZoneState(template, draft, draft.tick), eddy: run });
  const arena = draft.zone(id);
  if (!arena) return "wrong_target";
  // A way out, by the wall: leaving ends the run for whoever takes it.
  putGangplank(draft, arena, [Math.floor(template.spawn.x), 2], backTo(draft, run));
  // Everyone standing in the circle comes along (5.10).
  for (const one of draft.sortedPlayers(zone.id)) {
    const busy = one.activity || one.fishing || one.craftGame || one.lying || one.combat.down;
    if (one.profileId === player.profileId || (!busy && inCircle(draft, zone, eddy, one))) {
      join(draft, arena, one);
    }
  }
  return undefined;
}

function runsFrom(draft: Draft, islet: string): ZoneDraft[] {
  return draft
    .zoneIds()
    .filter((id) => id.startsWith(RUN_PREFIX))
    .map((id) => draft.zone(id))
    .filter((zone): zone is ZoneDraft => zone?.eddy?.islet === islet);
}

function join(draft: Draft, arena: ZoneDraft, player: Player): void {
  const run = arena.eddy;
  if (!run) return;
  const seat = run.players.length;
  arena.setEddy({ ...run, players: [...run.players, player.profileId] });
  // Everyone in it hears who is in and how long until wave 1.
  draft.out.push({
    type: "eddyWave",
    zoneId: arena.id,
    wave: run.wave,
    depth: run.depth,
    untilTick: run.untilTick,
  });
  const x = arena.spawn.x + ((seat % 3) - 1) * 1.2;
  const y = arena.spawn.y + Math.floor(seat / 3) * 1.2;
  moveToZone(draft, player, { zoneId: arena.id, x, y, h: arena.spawn.h });
}

// Waves

/** Once a tick: every run gathers, fights its wave, pays it and moves on, or ends. */
export function eddyTick(draft: Draft): void {
  for (const id of draft.liveZoneIds()) {
    if (!id.startsWith(RUN_PREFIX)) continue;
    const zone = draft.zone(id);
    const run = zone?.eddy;
    if (!zone || !run) continue;
    const players = draft.sortedPlayers(id);
    if (players.length === 0) {
      endRun(draft, zone);
      continue;
    }
    if (run.wave === 0) {
      if (draft.tick >= run.untilTick) startWave(draft, zone, run, 1);
      continue;
    }
    if (players.every((one) => one.combat.down)) {
      endRun(draft, zone);
      continue;
    }
    const alive = zone.combat.creatures.filter((one) => one.health > 0).length;
    const rules = draft.balance.eddy;
    const boss = run.wave === rules.waves;
    const cleared = alive === 0 && draft.tick >= run.sinceTick + ticks(rules.minWaveSec);
    // The boss wave waits for the boss; any other ends when cleared or out of time.
    if (cleared || (!boss && draft.tick >= run.untilTick)) waveDone(draft, zone, run);
  }
}

function startWave(draft: Draft, zone: ZoneDraft, run: EddyRun, wave: number): void {
  const eddy = draft.lookups.eddies.find((one) => one.id === run.eddy);
  if (!eddy) return;
  const rules = draft.balance.eddy;
  const players = Math.max(1, draft.sortedPlayers(zone.id).length);
  const mul = rules.health[run.depth - 1] ?? 1;
  const center = zone.spawn;
  const at = (angle: number, radius: number) => ({
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
    h: center.h,
  });
  if (wave === rules.waves) {
    // A boss grows with the players by its own rule (6.8): only the depth is ours.
    spawnCreature(draft, zone, eddy.boss, at(-Math.PI / 2, rules.ring / 2), null, mul);
  } else {
    const pool = [...eddy.waves].reverse().find((one) => one.depth <= run.depth) ?? eddy.waves[0];
    const plain = rules.base + rules.perWave * (wave - 1);
    const count = Math.round(plain * (1 + rules.perExtraPlayer * (players - 1)));
    for (let i = 0; i < count && pool; i++) {
      const kind = pool.creatures[draft.rng.int(0, pool.creatures.length - 1)];
      const angle = draft.rng.next() * Math.PI * 2;
      if (kind) spawnCreature(draft, zone, kind, at(angle, rules.ring), null, mul);
    }
  }
  const untilTick = draft.tick + ticks(rules.waveSec);
  zone.setEddy({ ...run, wave, sinceTick: draft.tick, untilTick });
  draft.out.push({ type: "eddyWave", zoneId: zone.id, wave, depth: run.depth, untilTick });
}

function waveDone(draft: Draft, zone: ZoneDraft, run: EddyRun): void {
  const eddy = draft.lookups.eddies.find((one) => one.id === run.eddy);
  if (!eddy) return;
  const rules = draft.balance.eddy;
  const pay = rules.tokens[run.depth - 1] ?? 1;
  const last = run.wave === rules.waves;
  const offers = { ...run.offers };
  const tokens = { ...run.tokens };
  const offered = rules.offer[run.depth - 1] ?? 3;
  draft.tally("eddy_waves");
  // Paid now, wave by wave, so a run that ends early or a restart loses nothing (3.3).
  for (const player of draft.sortedPlayers(zone.id)) {
    const id = player.profileId;
    giveSafe(draft, id, draft.stacksOf(eddy.token, pay));
    tokens[id] = (tokens[id] ?? 0) + pay;
    draft.out.push({
      type: "eddyPaid",
      zoneId: zone.id,
      profileId: id,
      wave: run.wave,
      tokens: pay,
    });
    if (last) {
      giveSafe(draft, id, zone.roll(eddy.chest, `${eddy.id}:chest`));
      continue;
    }
    if (!rules.boonWaves.includes(run.wave)) continue;
    const boons = pickBoons(draft, eddy, offered);
    offers[id] = [...(offers[id] ?? []), boons];
    draft.out.push({ type: "eddyOffer", zoneId: zone.id, profileId: id, boons });
  }
  const next = { ...run, offers, tokens };
  zone.setEddy(next);
  if (last) {
    draft.tally("eddy_cleared");
    endRun(draft, zone, true);
    return;
  }
  startWave(draft, zone, next, run.wave + 1);
}

/** A few different boons, by the world's dice (6.8). */
function pickBoons(draft: Draft, eddy: EddyDef, count: number): string[] {
  const left = eddy.boons.map((one) => one.id);
  const picked: string[] = [];
  while (picked.length < count && left.length > 0) {
    const [one] = left.splice(draft.rng.int(0, left.length - 1), 1);
    if (one) picked.push(one);
  }
  return picked;
}

/** Into the bag, and what does not fit to the lost and found at home: an arena keeps nothing. */
function giveSafe(draft: Draft, profileId: string, stacks: readonly ItemStack[]): void {
  const player = draft.player(profileId);
  if (!player || stacks.length === 0) return;
  const result = addStacks(player.inventory, stacks, draft.lookups.item);
  if (result.slots !== player.inventory) {
    draft.setPlayer({ ...player, inventory: result.slots });
    draft.out.push({ type: "inventory", profileId });
  }
  const home = draft.zone(HOME_ZONE);
  for (const left of result.left) {
    const lost = home ? keepSafe(draft, home, left) : left.count;
    if (home && lost > 0) {
      home.spawnDrops([{ ...left, count: lost }], home.spawn.x, home.spawn.y, home.spawn.h);
    }
  }
}

// Boons

function pickBoon(draft: Draft, player: Player, zone: ZoneDraft, boon: string): Outcome {
  const run = zone.eddy;
  if (!run) return "wrong_target";
  const [offer, ...later] = run.offers[player.profileId] ?? [];
  if (!offer?.includes(boon)) return "not_allowed";
  const def = draft.lookups.eddies
    .find((one) => one.id === run.eddy)
    ?.boons.find((one) => one.id === boon);
  if (!def) return "not_allowed";
  zone.setEddy({ ...run, offers: { ...run.offers, [player.profileId]: later } });
  let next: Player = player;
  if (def.modifier) {
    next = {
      ...next,
      modifiers: [
        ...next.modifiers,
        { id: def.modifier, untilTick: draft.tick + ticks(BOON_SEC), from: "eddy" },
      ],
    };
    draft.out.push({
      type: "modifiers",
      profileId: player.profileId,
      added: [def.modifier],
      removed: [],
    });
  }
  if (def.heal) next = { ...next, health: maxHealthOf(draft, next) };
  if (def.weapon) next = { ...next, borrowed: def.weapon };
  draft.setPlayer(next);
  draft.out.push({ type: "vitals", profileId: player.profileId });
  draft.out.push({ type: "eddyPicked", zoneId: zone.id, profileId: player.profileId, boon });
  return undefined;
}

/** A player without what the run lent them: its boons and its borrowed weapon. */
export function withoutBoons(draft: Draft, player: Player): Player {
  const kept = player.modifiers.filter((one) => one.from !== "eddy");
  if (kept.length === player.modifiers.length && player.borrowed === undefined) return player;
  const removed = player.modifiers.filter((one) => one.from === "eddy").map((one) => one.id);
  if (removed.length > 0) {
    draft.out.push({ type: "modifiers", profileId: player.profileId, added: [], removed });
  }
  const rest = { ...player, modifiers: kept };
  delete (rest as { borrowed?: string }).borrowed;
  return rest;
}

// The end

/**
 * A run ends (all down, all gone, or wave ten won): everyone in it goes back
 * to the stone on their feet, what fell in the arena goes to the lost and
 * found, and the arena is gone.
 */
export function endRun(draft: Draft, zone: ZoneDraft, cleared = false): void {
  const run = zone.eddy;
  if (!run) return;
  const back = backTo(draft, run);
  // Gone first, so the last player stepping out does not end it again.
  draft.removeZone(zone.id);
  const home = draft.zone(HOME_ZONE);
  for (const drop of zone.drops) {
    const left = home ? keepSafe(draft, home, drop.stack) : 0;
    if (home && left > 0) {
      home.spawnDrops([{ ...drop.stack, count: left }], home.spawn.x, home.spawn.y, home.spawn.h);
    }
  }
  for (const player of draft.sortedPlayers(zone.id)) {
    let next = withoutBoons(draft, player);
    if (next.combat.down) {
      next = {
        ...next,
        health: draft.balance.character.hpPerHeart,
        combat: { ...next.combat, down: null },
      };
      draft.out.push({ type: "vitals", profileId: next.profileId });
    }
    moveToZone(draft, next, back);
  }
  draft.out.push({
    type: "eddyEnded",
    zoneId: zone.id,
    wave: run.wave,
    cleared,
    players: [...run.players],
  });
}
