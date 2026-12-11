import { RITES, riteDef, type RiteDef, type RiteEffect } from "@azalea/content";

import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { addStack } from "./inventory";
import { startMachine } from "./machines";
import { reaches, statOf } from "./skills";
import type { Cell, Drop, GameReject, Player, Rite } from "./state";
import { toolOf, toolStats } from "./tools";

/**
 * Heartcraft's lasting rites (docs/30-milestone-v0.9-spec.md, 5.2 and 6.2,
 * D-352). A rite stands as a pattern of ritual stones round a Master Stone.
 * Begun with an activation crystal in the bag, it takes its start from the
 * starter's Wellspring and its upkeep at each game hour of play (Fair
 * Weather at 6:00). With the Wellspring dry, the starter away or a stone
 * gone, it pauses and harms nothing; banked time and an empty world draw
 * nothing, since only hours of play pass.
 */

type Outcome = GameReject | undefined;

const MASTER = "te.master_stone";
const CRYSTAL = "item.activation_crystal";
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** The rite whose stones all stand round a Master Stone: the one with the most stones. */
export function matchRite(zone: ZoneDraft, at: Cell): RiteDef | undefined {
  const sorted = [...RITES].sort((a, b) => b.stones.length - a.stones.length);
  return sorted.find((rite) => standing(zone, at, rite));
}

/** Whether every stone of a rite stands round a Master Stone. */
function standing(zone: ZoneDraft, at: Cell, rite: RiteDef): boolean {
  if (zone.entity(at.x, at.y, at.z)?.def !== MASTER) return false;
  return rite.stones.every((one) =>
    zone.blockDef(at.x + one.dx, at.y + one.dy, at.z)?.tags.includes(`ritual_stone_${one.stone}`),
  );
}

/** `rite`: a Master Stone in reach begins the rite its stones make, or ends the one it runs. */
export function riteAction(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  start: boolean,
): Outcome {
  if (zone.entity(cell.x, cell.y, cell.z)?.def !== MASTER) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const running = draft.rites.find((one) => one.zone === zone.id && same(one.at, cell));
  if (!start) {
    if (!running) return "wrong_target";
    if (running.by !== player.profileId) return "not_allowed";
    endRite(draft, zone, running);
    return undefined;
  }
  if (running) return "busy";
  if (!player.inventory.some((stack) => stack?.item === CRYSTAL)) return "missing";
  const rite = matchRite(zone, cell);
  if (!rite) return "rite_incomplete";
  const stored = player.vitality?.stored ?? 0;
  const cost = rite.start * riteMul(draft, player);
  if (stored < cost) return "no_vitality";
  draft.setPlayer({
    ...player,
    vitality: { stored: stored - cost, orb: player.vitality?.orb ?? 0 },
  });
  draft.out.push({ type: "vitality", profileId: player.profileId });
  const next: Rite = {
    zone: zone.id,
    at: cell,
    kind: rite.id,
    by: player.profileId,
    paused: false,
  };
  draft.rites = [...draft.rites, next];
  draft.count("rites", rite.id);
  effectNow(draft, zone, next, rite);
  draft.out.push({ type: "rites" });
  return undefined;
}

/** The Heartwright's perk: rituals and rites cost a share less (5.1). */
function riteMul(draft: Draft, player: Player): number {
  return statOf(draft, player, ["riteCost"]).mul;
}

function endRite(draft: Draft, zone: ZoneDraft, rite: Rite): void {
  void zone;
  draft.rites = draft.rites.filter((one) => one !== rite);
  draft.out.push({ type: "rites" });
}

/** A rite's starter, here and holding the upkeep, pays it; otherwise it pauses. */
function pay(draft: Draft, rite: Rite, def: RiteDef): boolean {
  const zone = draft.zone(rite.zone);
  const starter = draft.player(rite.by);
  if (!zone || !standing(zone, rite.at, def) || !starter) return false;
  const stored = starter.vitality?.stored ?? 0;
  const cost = def.upkeep * riteMul(draft, starter);
  if (stored < cost) return false;
  draft.setPlayer({
    ...starter,
    vitality: { stored: stored - cost, orb: starter.vitality?.orb ?? 0 },
  });
  draft.out.push({ type: "vitality", profileId: starter.profileId });
  return true;
}

function setPaused(draft: Draft, rite: Rite, paused: boolean): Rite {
  if (rite.paused === paused) return rite;
  const next = { ...rite, paused };
  draft.rites = draft.rites.map((one) => (one === rite ? next : one));
  draft.out.push({ type: "rites" });
  return next;
}

/** Each game hour of play: every rite but Fair Weather pays its upkeep or pauses (6.2). */
export function ritesHour(draft: Draft): void {
  // A rite whose Master Stone is gone is gone too.
  draft.rites = draft.rites.filter(
    (one) => draft.zone(one.zone)?.entity(one.at.x, one.at.y, one.at.z)?.def === MASTER,
  );
  for (const rite of draft.rites) {
    const def = riteDef(rite.kind);
    if (!def || def.effect === "fair_weather") continue;
    const now = setPaused(draft, rite, !pay(draft, rite, def));
    const zone = draft.zone(now.zone);
    if (!now.paused && zone) effectNow(draft, zone, now, def);
  }
}

/** At 6:00: Fair Weather pays its day; true when one ran, so the day turns clear (5.2). */
export function ritesMorning(draft: Draft): boolean {
  let fair = false;
  for (const rite of draft.rites) {
    const def = riteDef(rite.kind);
    if (def?.effect !== "fair_weather") continue;
    if (!setPaused(draft, rite, !pay(draft, rite, def)).paused) fair = true;
  }
  return fair;
}

/** What a rite does at once, as it begins and at each hour it runs: wells and kilns fill. */
function effectNow(draft: Draft, zone: ZoneDraft, rite: Rite, def: RiteDef): void {
  if (def.effect === "deep_well") fillBeside(draft, zone, rite.at, "fluid.water");
  if (def.effect === "kiln_heart") fillBeside(draft, zone, rite.at, "fluid.magma");
}

/** Every tank on the Master Stone's four sides that takes the fluid is filled to its brim. */
function fillBeside(draft: Draft, zone: ZoneDraft, at: Cell, fluid: string): void {
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const cell = { x: at.x + dx, y: at.y + dy, z: at.z };
    const entity = zone.entity(cell.x, cell.y, cell.z);
    const tank = componentOf(entity ? zone.entityDef(entity) : undefined, "tank");
    if (!entity || !tank?.accepts.includes(fluid)) continue;
    const held = entity.state.tank;
    if (held && held.mb > 0 && held.fluid !== fluid) continue;
    if ((held?.mb ?? 0) >= tank.capacityMb) continue;
    zone.putEntity({ ...entity, state: { ...entity.state, tank: { fluid, mb: tank.capacityMb } } });
    startMachine(draft, zone, cell);
  }
}

/** The rites that run in a zone with an effect. */
export function running(draft: Draft, zoneId: string, effect: RiteEffect): readonly Rite[] {
  return draft.rites.filter(
    (one) => one.zone === zoneId && !one.paused && riteDef(one.kind)?.effect === effect,
  );
}

/** Rite of Plenty: how much faster a crop at a cell grows (read when a stage is scheduled). */
export function plentyMul(draft: Draft, zoneId: string, cell: Cell): number {
  for (const rite of running(draft, zoneId, "plenty")) {
    const r = riteDef(rite.kind)?.radius ?? 0;
    if (Math.abs(cell.x - rite.at.x) <= r && Math.abs(cell.y - rite.at.y) <= r) {
      return draft.balance.rites.plenty;
    }
  }
  return 1;
}

/**
 * Each second: Gathering takes drops near it into the chest on its stone,
 * Open Sky lends its glide to everyone at home near it, and once a minute
 * Mending mends the tools in the chests near it.
 */
export function ritesTick(draft: Draft): void {
  if (draft.rites.length === 0 || draft.tick % ticks(1) !== 0) return;
  for (const rite of draft.rites) {
    if (rite.paused) continue;
    const def = riteDef(rite.kind);
    const zone = draft.zone(rite.zone);
    if (!def || !zone) continue;
    if (def.effect === "open_sky") lendSky(draft, zone, rite, def.radius);
    if (def.effect === "mending" && draft.tick % ticks(60) === 0)
      mend(draft, zone, rite, def.radius);
  }
}

/**
 * Rite of Gathering: a drop no player is pulling, within its reach on its
 * layer, goes into the chest standing on the Master Stone, as much as fits.
 * What is left comes back, or null when all of it went in.
 */
export function gatherTakes(draft: Draft, zone: ZoneDraft, drop: Drop): Drop | null {
  if (drop.for !== undefined) return drop;
  if (drop.heldFrom && draft.tick < drop.heldFrom.untilTick) return drop;
  for (const rite of running(draft, zone.id, "gathering")) {
    const radius = riteDef(rite.kind)?.radius ?? 0;
    if (
      Math.abs(drop.x - (rite.at.x + 0.5)) > radius ||
      Math.abs(drop.y - (rite.at.y + 0.5)) > radius
    )
      continue;
    const chest = zone.entity(rite.at.x, rite.at.y, rite.at.z + 1);
    if (!chest?.state.container) continue;
    const added = addStack(chest.state.container.slots, drop.stack, draft.lookups.item);
    if (added.left === drop.stack.count) continue;
    zone.putEntity(
      {
        ...chest,
        state: { ...chest.state, container: { ...chest.state.container, slots: added.slots } },
      },
      "container",
    );
    return added.left > 0 ? { ...drop, stack: { ...drop.stack, count: added.left } } : null;
  }
  return drop;
}

function lendSky(draft: Draft, zone: ZoneDraft, rite: Rite, radius: number): void {
  const id = draft.balance.rites.openSkyModifier;
  const until = draft.tick + ticks(2);
  for (const player of draft.sortedPlayers(zone.id)) {
    const near =
      Math.abs(player.body.x - (rite.at.x + 0.5)) <= radius &&
      Math.abs(player.body.y - (rite.at.y + 0.5)) <= radius;
    if (!near) continue;
    const modifiers = [
      ...player.modifiers.filter((held) => held.id !== id),
      { id, untilTick: until },
    ];
    const had = player.modifiers.some((held) => held.id === id);
    draft.setPlayer({ ...player, modifiers });
    if (!had) draft.out.push({ type: "vitals", profileId: player.profileId });
  }
}

function mend(draft: Draft, zone: ZoneDraft, rite: Rite, radius: number): void {
  const rules = draft.balance.tools;
  for (const entity of [...zone.tileEntities.values()]) {
    if (Math.abs(entity.x - rite.at.x) > radius || Math.abs(entity.y - rite.at.y) > radius)
      continue;
    const container = entity.state.container;
    if (!container) continue;
    let changed = false;
    const slots = container.slots.map((stack) => {
      const tool = toolOf(draft.lookups, rules, stack);
      if (!stack || !tool) return stack;
      if (tool.durability >= toolStats(draft.lookups, rules, tool).maxDurability) return stack;
      changed = true;
      return { ...stack, inst: { tool: { ...tool, durability: tool.durability + 1 } } };
    });
    if (changed)
      zone.putEntity(
        { ...entity, state: { ...entity.state, container: { ...container, slots } } },
        "container",
      );
  }
}
