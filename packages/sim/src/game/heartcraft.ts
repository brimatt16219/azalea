import { refreshStarlight, starlightPlaced } from "./starlight";
import { perkInZone } from "./callingHooks";
import { RUNE_KINDS, orbTier, type RuneKind } from "@azalea/content";
import type { TileEntity } from "../world/tileEntities";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { patternCells, standingTurn } from "./foundry";
import type { Cell, GameReject, Player } from "./state";
import { maxHealthOf } from "./vitals";
import { factorOf } from "./skills";

/**
 * Heartcraft's Vitality (docs/30-milestone-v0.9-spec.md, 5.2 and 6.2, D-350):
 * the Vitality Font with its rings of runes, hearts given with the Thorn
 * Charm, sap taps and the Hearth Totem, and orbs that pour into a
 * character's Wellspring.
 */

type Outcome = GameReject | undefined;
type Runes = Readonly<Record<RuneKind, number>>;

const FONT_PATTERNS = ["pattern.font_2", "pattern.font_3", "pattern.font_4", "pattern.font_5"];
const THORN_CHARM = "item.thorn_charm";
const HEARTWOOD = "block.heartwood_log";

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The Font in a cell, if one stands there. */
export function fontAt(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity && componentOf(zone.entityDef(entity), "font") ? entity : undefined;
}

function stateOf(entity: TileEntity): NonNullable<TileEntity["state"]["font"]> {
  return entity.state.font ?? { vt: 0, tier: 1 };
}

/** The tier a Font's rings stand at: 1 alone, and one more for each ring that stands in turn. */
export function fontTier(draft: Draft, zone: ZoneDraft, at: Cell): number {
  let tier = 1;
  for (const id of FONT_PATTERNS) {
    const pattern = draft.lookups.pattern(id);
    if (!pattern || standingTurn(zone, pattern, at) === null) break;
    tier += 1;
  }
  return tier;
}

/** The cells the next tier of a Font still lacks (Rowan's reading, 5.7). 0 at the top. */
export function fontLacks(draft: Draft, zone: ZoneDraft, at: Cell): number {
  const tier = fontTier(draft, zone, at);
  const pattern = draft.lookups.pattern(FONT_PATTERNS[tier - 1] ?? "");
  if (!pattern) return 0;
  return patternCells(pattern, at, 0).filter(({ cell, want }) => {
    const block = zone.blockDef(cell.x, cell.y, cell.z);
    return !(want.tag !== undefined && block?.tags.includes(want.tag));
  }).length;
}

/** How many of each marked rune stand in the rings that count at this tier (5.2). */
export function runesOf(draft: Draft, zone: ZoneDraft, at: Cell, tier: number): Runes {
  const counts: Record<RuneKind, number> = {
    speed: 0,
    capacity: 0,
    efficiency: 0,
    sacrifice: 0,
    gratitude: 0,
    charging: 0,
    orb: 0,
    flow: 0,
  };
  for (const id of FONT_PATTERNS.slice(0, tier - 1)) {
    const pattern = draft.lookups.pattern(id);
    if (!pattern) continue;
    for (const { cell, want } of patternCells(pattern, at, 0)) {
      if (want.tag !== "rune") continue;
      const tags = zone.blockDef(cell.x, cell.y, cell.z)?.tags ?? [];
      for (const kind of RUNE_KINDS) {
        if (tags.includes(`heart_rune_${kind}`)) counts[kind] += 1;
      }
    }
  }
  return counts;
}

/** What a Font's tank holds at its tier, with its capacity runes. */
export function fontCapacity(draft: Draft, zone: ZoneDraft, entity: TileEntity): number {
  const { tanks, runes } = draft.balance.font;
  const tier = stateOf(entity).tier;
  const capacity = runesOf(draft, zone, entity, tier).capacity;
  return Math.round((tanks[tier - 1] ?? tanks[0] ?? 0) * (1 + runes.capacity * capacity));
}

function putFont(
  zone: ZoneDraft,
  entity: TileEntity,
  font: NonNullable<TileEntity["state"]["font"]>,
): void {
  zone.putEntity({ ...entity, state: { ...entity.state, font } });
}

/**
 * Reads a Font's tier again (5.2, 3.3): when it is set down and when a block
 * near it changes. Vitality over the new tank is kept, never lost (rule 5).
 */
export function refreshFont(draft: Draft, zone: ZoneDraft, entity: TileEntity): void {
  const tier = fontTier(draft, zone, entity);
  const state = stateOf(entity);
  // Its tank and what its next tier lacks, kept for its screen (11.1).
  const cap = fontCapacity(draft, zone, {
    ...entity,
    state: { ...entity.state, font: { ...state, tier } },
  });
  const lacks = fontLacks(draft, zone, entity);
  if (entity.state.font && state.tier === tier && state.cap === cap && state.lacks === lacks)
    return;
  putFont(zone, entity, { ...state, tier, cap, lacks });
  const best = draft.counters["font_tier"] ?? 0;
  if (tier > best) draft.tally("font_tier", tier - best);
}

/** Adds Vitality to a Font, up to its tank. Returns what went in. */
export function fillFont(draft: Draft, zone: ZoneDraft, entity: TileEntity, vt: number): number {
  const state = stateOf(entity);
  const room = Math.max(0, fontCapacity(draft, zone, entity) - state.vt);
  const added = Math.max(0, Math.min(room, Math.floor(vt)));
  if (added > 0) {
    putFont(zone, entity, { ...state, vt: state.vt + added });
    wakeFont(draft, zone, entity);
  }
  return added;
}

/** Vitality a Font has banked with its charging runes since its last craft (5.2). */
function banked(draft: Draft, zone: ZoneDraft, entity: TileEntity): number {
  const { runes } = draft.balance.font;
  const state = stateOf(entity);
  const charging = runesOf(draft, zone, entity, state.tier).charging;
  if (charging === 0) return 0;
  const idleSec = (draft.tick - (state.lastCraft ?? 0)) / ticks(1);
  return Math.min(runes.chargingMax * charging, Math.floor(runes.charging * charging * idleSec));
}

/**
 * What a craft at a Font costs and how much faster it goes (5.2): the tier
 * it needs, its Vitality less a tenth an efficiency rune, and a fifth faster
 * a speed rune. Refused with what is short.
 */
export function fontCraft(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  need: { vt: number; tier: number },
  count: number,
): { cost: number; speed: number } | "locked" | "no_vitality" | "wrong_target" {
  const entity = fontAt(zone, cell);
  if (!entity) return "wrong_target";
  const state = stateOf(entity);
  if (state.tier < need.tier) return "locked";
  const { runes } = draft.balance.font;
  const counts = runesOf(draft, zone, entity, state.tier);
  const less = Math.min(runes.efficiencyMax, runes.efficiency * counts.efficiency);
  const cost = Math.ceil(need.vt * (1 - less)) * count;
  if (state.vt + banked(draft, zone, entity) < cost) return "no_vitality";
  return { cost, speed: 1 + runes.speed * counts.speed };
}

/** Takes a craft's Vitality from a Font, its banked Vitality first. */
export function drawFont(draft: Draft, zone: ZoneDraft, cell: Cell, cost: number): void {
  const entity = fontAt(zone, cell);
  if (!entity) return;
  const state = stateOf(entity);
  const fromBank = Math.min(cost, banked(draft, zone, entity));
  putFont(zone, entity, {
    ...state,
    vt: Math.max(0, state.vt - (cost - fromBank)),
    lastCraft: draft.tick,
  });
}

// Hearts (5.2, test 372)

function within(player: Player, cell: Cell, tiles: number): boolean {
  const dx = player.body.x - (cell.x + 0.5);
  const dy = player.body.y - (cell.y + 0.5);
  return dx * dx + dy * dy <= tiles * tiles;
}

/**
 * Gives a heart at a Font within reach of the Thorn Charm (5.2): its health
 * into the Font as Vitality, more with sacrifice runes. Never below two
 * hearts, never in a zone that fights, and the heart grows back.
 */
export function thorn(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const rules = draft.balance.vitality;
  // Carried, so it is given from the Font's screen on every device (11.1).
  if (!player.inventory.some((stack) => stack?.item === THORN_CHARM)) return "missing";
  if (zone.fights) return "not_allowed";
  const entity = fontAt(zone, cell);
  if (!entity) return "wrong_target";
  if (!within(player, cell, rules.thornTiles)) return "too_far";
  if (player.health - rules.heartHealth < rules.minHearts * rules.heartHealth) return "min_hearts";
  const state = stateOf(entity);
  if (state.vt >= fontCapacity(draft, zone, entity)) return "tank_full";
  const sacrifice = runesOf(draft, zone, entity, state.tier).sacrifice;
  const given = fillFont(draft, zone, entity, rules.heart * (1 + rules.sacrifice * sacrifice));
  const hearts = player.heartsGiven ?? 0;
  draft.setPlayer({
    ...player,
    health: player.health - rules.heartHealth,
    heartsGiven: hearts + 1,
    heartBackAt:
      hearts > 0 ? (player.heartBackAt ?? draft.tick) : draft.tick + heartBack(draft, player),
  });
  draft.count("vitality_given", "heart", given);
  draft.out.push({ type: "vitals", profileId: player.profileId });
  draft.out.push({ type: "vitality", profileId: player.profileId });
  return undefined;
}

/** How long a given heart takes to grow back: the heartstring band halves it (v0.9, 5.9). */
function heartBack(draft: Draft, player: Player): number {
  const faster = Math.max(1, factorOf(draft, player, "heartRegrow"));
  return ticks(draft.balance.vitality.heartBackSec / faster);
}

/** Given hearts grow back, one each `heartBackSec`, never in a zone that fights (5.2). */
export function heartsTick(draft: Draft): void {
  const rules = draft.balance.vitality;
  fontKeyTick(draft);
  for (const player of draft.sortedPlayers()) {
    const hearts = player.heartsGiven ?? 0;
    if (hearts <= 0) continue;
    const zone = draft.zone(player.zoneId);
    // A fight holds the clock still.
    if (zone?.fights) {
      draft.setPlayer({ ...player, heartBackAt: (player.heartBackAt ?? draft.tick) + 1 });
      continue;
    }
    if (draft.tick < (player.heartBackAt ?? 0)) continue;
    const left = hearts - 1;
    draft.setPlayer({
      ...player,
      health: Math.min(maxHealthOf(draft, player), player.health + rules.heartHealth),
      heartsGiven: left,
      heartBackAt: left > 0 ? draft.tick + heartBack(draft, player) : 0,
    });
    draft.out.push({ type: "vitals", profileId: player.profileId });
    draft.out.push({ type: "vitality", profileId: player.profileId });
  }
}

// Sap, the totem and the orb (5.2, tests 374 and 378)

/** Sap poured from a bucket into a Font: every charge that fits (5.2). */
export function pourSap(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  const entity = fontAt(zone, cell);
  if (!entity) return "wrong_target";
  const held = player.inventory[player.selected];
  const item = held ? draft.lookups.item(held.item) : undefined;
  if (!held || item?.holds !== "fluid.sap" || !item.charges) return "wrong_fluid";
  const inst = held.inst;
  const charges = inst && "charges" in inst ? inst.charges : item.charges.max;
  const each = draft.balance.fluids.chargeMb;
  const room = fontCapacity(draft, zone, entity) - stateOf(entity).vt;
  const poured = Math.min(charges, Math.floor(room / each));
  if (poured < 1) return "tank_full";
  const left =
    charges > poured
      ? { ...held, inst: { charges: charges - poured } }
      : (draft.stacksOf(item.charges.emptyItem, 1)[0] ?? null);
  const inventory = player.inventory.slice();
  inventory[player.selected] = left;
  draft.setPlayer({ ...player, inventory });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  fillFont(draft, zone, entity, poured * each);
  return undefined;
}

const hourKey = (cell: Cell) => `vt:${cell.x},${cell.y},${cell.z}`;
const fontKey = (cell: Cell) => `font:${cell.x},${cell.y},${cell.z}`;

/** A tap or a totem set down starts its hourly event; a Font reads its tier (5.2). */
export function heartcraftPlaced(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !def) return;
  if (componentOf(def, "font")) refreshFont(draft, zone, entity);
  // A collector crystal starts its hourly event (v0.9, 5.3).
  starlightPlaced(draft, zone, cell);
  if (componentOf(def, "sapTap") || componentOf(def, "totem")) {
    zone.schedule({
      atTick: draft.tick + draft.balance.time.ticksPerHour,
      key: hourKey(cell),
      kind: "vitality",
      ...cell,
    });
  }
}

function besideLog(zone: ZoneDraft, cell: Cell): boolean {
  return SIDES.some(
    ([dx, dy]) => zone.blockDef(cell.x + dx, cell.y + dy, cell.z)?.id === HEARTWOOD,
  );
}

/** The taps that drip: those beside the Heartwood Tree, the first `taps` of them in reading order. */
function drippingTaps(draft: Draft, zone: ZoneDraft): Set<string> {
  const taps: TileEntity[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (componentOf(zone.entityDef(entity), "sapTap") && besideLog(zone, entity)) taps.push(entity);
  }
  taps.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
  return new Set(taps.slice(0, draft.balance.vitality.taps).map((one) => hourKey(one)));
}

/** The Font on one of a cell's four sides, on its layer. */
function fontBeside(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  for (const [dx, dy] of SIDES) {
    const font = fontAt(zone, { x: cell.x + dx, y: cell.y + dy, z: cell.z });
    if (font) return font;
  }
  return undefined;
}

/** What a Hearth Totem gives in an hour: its happy animals and resting pets (5.2). */
function totemGives(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  const rules = draft.balance.vitality;
  const cx = cell.x + 0.5;
  const cy = cell.y + 0.5;
  const near = (x: number, y: number, tiles: number) =>
    (x - cx) * (x - cx) + (y - cy) * (y - cy) <= tiles * tiles;
  let vt = 0;
  for (const animal of Object.values(draft.animals)) {
    if (animal.zoneId !== zone.id || !near(animal.pos.x, animal.pos.y, rules.totemTiles)) continue;
    vt += rules.totem * (animal.affection / 100);
  }
  // The Rancher's perk: a quarter more while one is in the zone (v0.9, 5.12).
  vt *= perkInZone(draft, zone.id, "totemYield");
  for (const player of draft.sortedPlayers(zone.id)) {
    if (player.pet && player.petAt && near(player.petAt.x, player.petAt.y, rules.totemPetTiles)) {
      vt += rules.totemPet;
    }
  }
  return vt;
}

/** A tap's drip or a totem's gift, each game hour, through banked time too (test 378). */
export function vitalityHour(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const def = entity ? zone.entityDef(entity) : undefined;
  if (!entity || !def) return;
  const rules = draft.balance.vitality;
  if (
    componentOf(def, "sapTap") &&
    entity.state.tank &&
    drippingTaps(draft, zone).has(hourKey(cell))
  ) {
    const tank = entity.state.tank;
    const mb = Math.min(rules.tapMax, tank.mb + rules.tap);
    if (mb > tank.mb) {
      zone.putEntity({ ...entity, state: { ...entity.state, tank: { fluid: "fluid.sap", mb } } });
    }
  }
  if (componentOf(def, "totem")) {
    const font = fontBeside(zone, cell);
    if (font) {
      const gratitude = runesOf(draft, zone, font, stateOf(font).tier).gratitude;
      fillFont(
        draft,
        zone,
        font,
        totemGives(draft, zone, cell) * (1 + rules.gratitude * gratitude),
      );
    }
  }
  zone.schedule({
    atTick: draft.tick + draft.balance.time.ticksPerHour,
    key: hourKey(cell),
    kind: "vitality",
    ...cell,
  });
}

/** Starts a Font's pouring, once a second while an orb sits in it and it holds Vitality. */
export function wakeFont(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = fontAt(zone, cell);
  if (!entity?.state.container?.slots[0] || stateOf(entity).vt <= 0) return;
  const key = fontKey(entity);
  if (zone.events.some((event) => event.key === key)) return;
  zone.schedule({
    atTick: zone.after(1),
    key,
    kind: "font",
    x: entity.x,
    y: entity.y,
    z: entity.z,
  });
}

/** The Wellspring's cap for a character, from the best orb that has poured into it (5.2). */
export function wellspringCap(draft: Draft, player: Player): number {
  const orb = player.vitality?.orb ?? 0;
  return orb > 0 ? (draft.balance.orbs[orb - 1] ?? 0) : 0;
}

/**
 * An orb in a Font pours into its binder's Wellspring (5.2, test 374), up
 * to the orb's cap, while its binder is here. It stops when the Font is dry
 * or the orb is taken out, and starts again when either comes back.
 */
export function fontPour(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = fontAt(zone, cell);
  const orb = entity?.state.container?.slots[0];
  if (!entity || !orb) return;
  const state = stateOf(entity);
  if (state.vt <= 0) return;
  const inst = orb.inst;
  const binder = inst && "orb" in inst ? draft.player(inst.orb) : undefined;
  const tier = orbTier(orb.item);
  if (binder && tier > 0) {
    const { runes } = draft.balance.font;
    const counts = runesOf(draft, zone, entity, state.tier);
    const cap = Math.round((draft.balance.orbs[tier - 1] ?? 0) * (1 + runes.orb * counts.orb));
    const was = binder.vitality ?? { stored: 0, orb: 0 };
    const rate = draft.balance.vitality.pourRate + runes.flow * counts.flow;
    const poured = Math.max(0, Math.min(rate, state.vt, cap - was.stored));
    if (poured > 0 || tier > was.orb) {
      putFont(zone, entity, { ...state, vt: state.vt - poured });
      draft.setPlayer({
        ...binder,
        vitality: { stored: was.stored + poured, orb: Math.max(was.orb, tier) },
      });
      draft.out.push({ type: "vitality", profileId: binder.profileId });
    }
  }
  zone.schedule({ atTick: zone.after(1), key: fontKey(entity), kind: "font", ...cell });
}

/** Binds an orb made at a Font to whoever made it (5.2). */
export function bindOrbs<T extends { item: string }>(
  stacks: readonly T[],
  profileId: string,
): (T | (T & { inst: { orb: string } }))[] {
  return stacks.map((stack) =>
    orbTier(stack.item) > 0 ? { ...stack, inst: { orb: profileId } } : stack,
  );
}

/** Rowan reads a Font: its tier and the cells its next tier lacks (5.7). */
export function readFont(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell | undefined,
  tell: (items: readonly string[]) => void,
): Outcome {
  if (!cell) return "missing";
  const entity = fontAt(zone, cell);
  if (!entity) return "wrong_target";
  tell([String(fontTier(draft, zone, entity)), String(fontLacks(draft, zone, entity))]);
  return undefined;
}

/**
 * On load (and the tests' worlds): every Font reads its rings and starts
 * pouring, and every tap and totem keeps an hourly event.
 */
export function refreshHeartcraft(draft: Draft): void {
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    if (!zone) continue;
    refreshStarlight(draft, zone);
    for (const entity of [...zone.tileEntities.values()]) {
      const def = zone.entityDef(entity);
      if (componentOf(def, "font")) {
        refreshFont(draft, zone, entity);
        wakeFont(draft, zone, entity);
      }
      const hourly = componentOf(def, "sapTap") || componentOf(def, "totem");
      if (hourly && !zone.events.some((event) => event.key === hourKey(entity))) {
        heartcraftPlaced(draft, zone, entity);
      }
    }
  }
}

/**
 * The Heartwright's Font key links the Wellspring (v0.9, 5.12): each second,
 * a character carrying it with the calling active draws from the fullest
 * Font in their zone, at an orb's pour, up to their orb's cap.
 */
function fontKeyTick(draft: Draft): void {
  for (const player of draft.sortedPlayers()) {
    if (player.callings?.active !== "calling.heartwright") continue;
    if (!player.inventory.some((stack) => stack?.item === "item.font_key")) continue;
    const cap = wellspringCap(draft, player);
    const was = player.vitality ?? { stored: 0, orb: 0 };
    if (cap <= was.stored) continue;
    const zone = draft.zone(player.zoneId);
    if (!zone) continue;
    let best: TileEntity | undefined;
    for (const entity of zone.tileEntities.values()) {
      if (entity.def !== "te.vitality_font") continue;
      if (!best || stateOf(entity).vt > stateOf(best).vt) best = entity;
    }
    if (!best) continue;
    const state = stateOf(best);
    const poured = Math.max(
      0,
      Math.min(draft.balance.vitality.pourRate, state.vt, cap - was.stored),
    );
    if (poured <= 0) continue;
    putFont(zone, best, { ...state, vt: state.vt - poured });
    draft.setPlayer({ ...player, vitality: { ...was, stored: was.stored + poured } });
    draft.out.push({ type: "vitality", profileId: player.profileId });
  }
}
