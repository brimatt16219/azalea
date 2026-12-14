import {
  constellationDef,
  lensLoss,
  mergeCrystals,
  NIGHT_RITUALS,
  seasonOfSkyDay,
  skyTonight,
  type NightRitual,
} from "@azalea/content";
import type { CrystalInstance, ItemStack, TileEntity } from "../world/tileEntities";
import { addStack, takeFromSlot } from "./inventory";
import { clearLine } from "./nectar";
import { isNight, reaches } from "./skills";
import type { Draft, ZoneDraft } from "./draft";
import type { Cell, GameReject, Player } from "./state";

/**
 * Starlight (docs/30-milestone-v0.9-spec.md 5.3 and 6.3, D-356). Each
 * collector crystal has an hourly live event. By night it sends what it
 * gathered that hour along the lenses it is bound to, each losing a little
 * by its crystal's purity, to a store (the starlight altar, a lightwell) or
 * onto iron ore, which turns to starmetal ore when a beam falls on it two
 * night hours running (about a minute). Banked time runs the events, and a
 * frozen zone's wait out the gap (D-110).
 */

type Outcome = GameReject | undefined;

const COLLECTOR = "starlight_collector";
const LENS = "starlight_lens";
const STORE = "starlight_store";
const LIGHTWELL = "lightwell";
/** What a beam turns to starmetal: iron ore, or a block of iron set down anywhere (D-373). */
const IRON = new Set(["block.iron_ore", "block.iron_block"]);
const STARMETAL_ORE = "block.starmetal_ore";
const LINKING_WAND = "item.linking_wand";
const PEDESTAL = "ritual_pedestal";
const CELESTIAL = "item.celestial_crystal";
const STARDUST = "item.stardust";
const STARMETAL = "block.starmetal_ore";

const plain: CrystalInstance = { size: 1, purity: 1, collectivity: 1 };

/** A crystal stack's stats; a plain one is 1, 1, 1. */
export function crystalOf(stack: ItemStack | null | undefined): CrystalInstance {
  return stack?.inst && "crystal" in stack.inst ? stack.inst.crystal : plain;
}

const isCrystal = (draft: Draft, stack: ItemStack | null | undefined): stack is ItemStack =>
  !!stack && draft.lookups.item(stack.item)?.tags.includes("crystal") === true;

const tagged = (zone: ZoneDraft, entity: TileEntity | undefined, tag: string) =>
  !!entity && zone.entityDef(entity)?.tags.includes(tag) === true;

const hourKey = (cell: Cell) => `sl:${cell.x},${cell.y},${cell.z}`;
const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** A collector set down starts its hourly event. */
export function starlightPlaced(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!tagged(zone, entity, COLLECTOR) || zone.hasEvent(hourKey(cell))) return;
  scheduleHour(draft, zone, cell);
}

function scheduleHour(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  zone.schedule({
    atTick: draft.tick + draft.balance.time.ticksPerHour,
    key: hourKey(cell),
    kind: "starlight",
    ...cell,
  });
}

/** On load: every collector keeps its hourly event. */
export function refreshStarlight(draft: Draft, zone: ZoneDraft): void {
  for (const entity of [...zone.tileEntities.values()]) {
    if (tagged(zone, entity, COLLECTOR) && !zone.hasEvent(hourKey(entity))) {
      scheduleHour(draft, zone, entity);
    }
  }
}

/**
 * What a collector gathers in a second of night (5.3, test 382): its
 * crystal's collectivity times `collect`, times its height above the
 * ground's layer, twice in winter and three times in a star shower, shared
 * with the collectors within `share` tiles. With no crystal, nothing.
 */
export function gatherRate(draft: Draft, zone: ZoneDraft, cell: Cell): number {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const stack = entity?.state.container?.slots[0];
  if (!entity || !isCrystal(draft, stack)) return 0;
  const rules = draft.balance.starlight;
  const height = Math.min(rules.heightMax, Math.max(1, 1 + rules.heightStep * (cell.z - 9)));
  const winter = seasonOfSkyDay(draft.clock.day) === "season.winter" ? rules.winter : 1;
  const shower = skyTonight(draft.clock.day).shower ? rules.shower : 1;
  // The cells round it, not the whole zone: reading every piece would merge
  // the draft's map again after each store it fed (D-199).
  let near = 0;
  const r = Math.floor(rules.share);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dy) > rules.share) continue;
      const other = zone.entity(cell.x + dx, cell.y + dy, cell.z);
      if (
        other &&
        other.x === cell.x + dx &&
        other.y === cell.y + dy &&
        tagged(zone, other, COLLECTOR)
      )
        near++;
    }
  }
  return (
    (crystalOf(stack).collectivity * rules.collect * height * winter * shower) / Math.max(1, near)
  );
}

/** A collector's hour: by night, its Starlight goes along its beam. */
export function starlightHour(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const collector = zone.entity(cell.x, cell.y, cell.z);
  if (!tagged(zone, collector, COLLECTOR)) return;
  scheduleHour(draft, zone, cell);
  if (!isNight(draft)) return;
  const seconds = draft.balance.time.ticksPerHour / 20;
  sendBeam(draft, zone, cell, gatherRate(draft, zone, cell) * seconds);
}

/**
 * Follows a beam from a piece along what each piece is bound to. A lens
 * loses by its crystal's purity (a lens with no crystal passes nothing). The
 * end is a store, which takes what fits, or iron ore. A loop or too many
 * lenses loses the beam.
 */
function sendBeam(draft: Draft, zone: ZoneDraft, from: Cell, amount: number): void {
  const rules = draft.balance.starlight;
  let at = from;
  let left = amount;
  for (let hop = 0; hop <= rules.maxHops && left > 0; hop++) {
    const piece = zone.entity(at.x, at.y, at.z);
    const to = piece?.state.bound;
    if (!piece || !to) return;
    const target = zone.entity(to.x, to.y, to.z);
    if (!target) {
      if (IRON.has(zone.blockId(to.x, to.y, to.z) ?? "")) oreUnderBeam(draft, zone, piece, to);
      return;
    }
    if (tagged(zone, target, STORE)) {
      fillStore(draft, zone, target, left);
      return;
    }
    if (!tagged(zone, target, LENS)) return;
    const lensCrystal = target.state.container?.slots[0];
    if (!isCrystal(draft, lensCrystal)) return;
    left *= 1 - lensLoss(crystalOf(lensCrystal).purity);
    at = to;
  }
}

/** Iron ore under a beam by night two hours running turns to starmetal ore (test 383). */
function oreUnderBeam(draft: Draft, zone: ZoneDraft, piece: TileEntity, ore: Cell): void {
  const state = piece.state.starlight ?? { stored: 0 };
  const since = state.oreAt;
  const hour = draft.balance.time.ticksPerHour;
  if (since !== undefined && draft.tick - since <= hour + 1 && draft.tick - since > 0) {
    zone.setBlock(ore.x, ore.y, ore.z, STARMETAL_ORE);
    const { oreAt: gone, ...rest } = state;
    void gone;
    zone.putEntity({ ...piece, state: { ...piece.state, starlight: rest } });
    draft.count("starmetal", "ore");
    return;
  }
  zone.putEntity({
    ...piece,
    state: { ...piece.state, starlight: { ...state, oreAt: draft.tick } },
  });
}

/** What a store can hold. */
function capOf(draft: Draft, zone: ZoneDraft, entity: TileEntity): number {
  const rules = draft.balance.starlight;
  return tagged(zone, entity, LIGHTWELL) ? rules.wellCap : rules.altarCap;
}

/**
 * A store takes what fits. A lightwell also grows the crystal in its pool a
 * size, once a night, and with a rock crystal as catalyst makes liquid
 * starlight, its catalyst used up after `catalystNights` nights.
 */
function fillStore(draft: Draft, zone: ZoneDraft, entity: TileEntity, amount: number): void {
  const state = entity.state.starlight ?? { stored: 0 };
  const stored = Math.min(capOf(draft, zone, entity), state.stored + amount);
  let next: TileEntity = {
    ...entity,
    state: { ...entity.state, starlight: { ...state, stored, fedAt: draft.tick } },
  };
  if (tagged(zone, entity, LIGHTWELL) && amount > 0) next = workWell(draft, zone, next);
  if (tagged(zone, entity, PEDESTAL) && amount > 0) pedestalFed(draft, next);
  zone.putEntity(next);
}

function workWell(draft: Draft, zone: ZoneDraft, start: TileEntity): TileEntity {
  const entity = celestialWell(draft, zone, start);
  const rules = draft.balance.starlight;
  const day = draft.clock.day;
  const state = entity.state.starlight ?? { stored: 0 };
  const slots = [...(entity.state.container?.slots ?? [null, null])];
  let starlight = { ...state };
  // The crystal in its pool grows a size, once a night.
  const growing = slots[0];
  if (isCrystal(draft, growing) && state.grewDay !== day) {
    const crystal = crystalOf(growing);
    if (crystal.size < maxOf(draft, growing)) {
      slots[0] = { ...growing, inst: { crystal: { ...crystal, size: crystal.size + 1 } } };
    }
    starlight = { ...starlight, grewDay: day };
    draft.count("crystal", "size");
  }
  // With a catalyst it makes liquid starlight each night hour.
  const catalyst = slots[1];
  const tank = entity.state.tank ?? { fluid: null, mb: 0 };
  if (isCrystal(draft, catalyst) && tank.mb < rules.wellTankMb) {
    const mb = Math.min(rules.wellTankMb, tank.mb + rules.wellMb);
    const nights = (state.nights ?? 0) + (state.nightDay === day ? 0 : 1);
    starlight = { ...starlight, nights, nightDay: day };
    if (nights > rules.catalystNights) {
      slots[1] = takeFromSlot(slots, 1, 1)?.slots[1] ?? null;
      starlight = { ...starlight, nights: 0 };
    }
    return {
      ...entity,
      state: {
        ...entity.state,
        container: { slots },
        tank: { fluid: "fluid.liquid_starlight", mb },
        starlight,
      },
    };
  }
  return { ...entity, state: { ...entity.state, container: { slots }, starlight } };
}

/** The Starlight a store holds now. */
export function starlightHeld(zone: ZoneDraft, cell: Cell): number {
  return zone.entity(cell.x, cell.y, cell.z)?.state.starlight?.stored ?? 0;
}

/** Takes a craft's Starlight from the starlight altar at the cell. */
export function drawStarlight(zone: ZoneDraft, cell: Cell, cost: number): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const state = entity?.state.starlight;
  if (!entity || !state) return;
  zone.putEntity({
    ...entity,
    state: { ...entity.state, starlight: { ...state, stored: Math.max(0, state.stored - cost) } },
  });
}

/** True for a collector or a lens, which `bind` aims with the linking wand. */
export function isBeamPiece(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return tagged(zone, entity, COLLECTOR) || tagged(zone, entity, LENS);
}

/**
 * `bind` with the linking wand (5.3): a collector or a lens in reach aims at
 * a lens, a store or iron ore within `lensSpan` on a clear straight line.
 * Aiming at what it aims at already frees it.
 */
export function bindBeam(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  from: Cell,
  to: Cell,
): Outcome {
  const piece = zone.entity(from.x, from.y, from.z);
  if (!piece || !isBeamPiece(zone, from) || sameCell(from, to)) return "wrong_target";
  const held = player.inventory[player.selected];
  if (held?.item !== LINKING_WAND) return "missing";
  if (!reaches(draft, player, from)) return "too_far";
  const target = zone.entity(to.x, to.y, to.z);
  const takes = target
    ? tagged(zone, target, LENS) || tagged(zone, target, STORE)
    : IRON.has(zone.blockId(to.x, to.y, to.z) ?? "");
  if (!takes) return "wrong_target";
  const bound = piece.state.bound;
  if (bound && sameCell(bound, to)) {
    const { bound: gone, ...state } = piece.state;
    void gone;
    zone.putEntity({ ...piece, state });
    return undefined;
  }
  const span = draft.balance.starlight.lensSpan;
  if (Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) > span) return "too_far";
  if (!clearLine(zone, from, to)) return "no_line";
  zone.putEntity({ ...piece, state: { ...piece.state, bound: { ...to } } });
  draft.count("beams", piece.def);
  return undefined;
}

/**
 * Cuts a crystal from the bag at a grindstone in reach (5.3, test 384): a
 * size smaller, a step purer. A crystal of size 1, or already at its purest,
 * is refused and kept.
 */
export function cutCrystal(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  slot: number,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!tagged(zone, entity, "grindstone")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const stack = player.inventory[slot];
  if (!isCrystal(draft, stack)) return "wrong_target";
  const crystal = crystalOf(stack);
  if (crystal.size <= 1 || crystal.purity >= maxOf(draft, stack)) return "not_allowed";
  const cut = { ...crystal, size: crystal.size - 1, purity: crystal.purity + 1 };
  return swapOne(draft, player, slot, { item: stack.item, count: 1, inst: { crystal: cut } });
}

/**
 * Merges two crystals from the bag at the starlight altar in reach (5.3,
 * test 384): both go in, one better comes out (`mergeCrystals`).
 */
export function mergeCrystal(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  slot: number,
  other: number,
): Outcome {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!tagged(zone, entity, "starlight_altar")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const a = player.inventory[slot];
  const b = player.inventory[other];
  if (!isCrystal(draft, a) || !isCrystal(draft, b)) return "wrong_target";
  if (slot === other && a.count < 2) return "missing_items";
  // A celestial crystal keeps its top of 12, and lifts what it is merged with (D-357).
  const top = Math.max(maxOf(draft, a), maxOf(draft, b));
  const merged = mergeCrystals(crystalOf(a), crystalOf(b), top);
  const item = top > draft.balance.crystals.max ? CELESTIAL : a.item;
  const first = takeFromSlot(player.inventory, slot, 1);
  if (!first) return "missing_items";
  const second = takeFromSlot(first.slots, other, 1);
  if (!second) return "missing_items";
  const added = addStack(
    second.slots,
    { item, count: 1, inst: { crystal: merged } },
    draft.lookups.item,
  );
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("crystal", "merged");
  return undefined;
}

function swapOne(draft: Draft, player: Player, slot: number, made: ItemStack): Outcome {
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  const added = addStack(taken.slots, made, draft.lookups.item);
  if (added.left > 0) return "inventory_full";
  draft.setPlayer({ ...player, inventory: added.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  draft.count("crystal", "cut");
  return undefined;
}

/** The top a crystal's stats reach: 12 for a celestial one (5.3). */
function maxOf(draft: Draft, stack: ItemStack): number {
  return stack.item === CELESTIAL
    ? draft.balance.crystals.celestialMax
    : draft.balance.crystals.max;
}

/**
 * A lightwell standing on starmetal ore, with stardust as its catalyst and
 * liquid starlight in its tank, turns the rock crystal in its pool celestial
 * (5.3, D-357): its stats kept, their top 12.
 */
function celestialWell(draft: Draft, zone: ZoneDraft, entity: TileEntity): TileEntity {
  const slots = entity.state.container?.slots ?? [];
  const crystal = slots[0];
  const dust = slots[1];
  const tank = entity.state.tank;
  const need = draft.balance.starlight.celestialMb;
  if (!crystal || crystal.item !== "item.rock_crystal" || dust?.item !== STARDUST) return entity;
  if (zone.blockId(entity.x, entity.y, entity.z - 1) !== STARMETAL) return entity;
  if (!tank || tank.fluid !== "fluid.liquid_starlight" || tank.mb < need) return entity;
  const taken = takeFromSlot([...slots], 1, 1);
  const next = [...(taken?.slots ?? slots)];
  next[0] = { item: CELESTIAL, count: 1, inst: { crystal: crystalOf(crystal) } };
  draft.count("crystal", "celestial");
  return {
    ...entity,
    state: {
      ...entity.state,
      container: { slots: next },
      tank: { fluid: tank.mb - need > 0 ? tank.fluid : null, mb: tank.mb - need },
    },
  };
}

/**
 * Attunes a crystal from the bag to a dim constellation at a formed
 * attunement altar in reach (5.3, D-357), by night, while it is up and once
 * the character has traced it. The crystal then works that constellation's
 * night ritual on a ritual pedestal.
 */
export function attuneCrystal(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  slot: number,
  constellation: string,
): Outcome {
  const altar = zone.entity(cell.x, cell.y, cell.z);
  if (altar?.def !== "te.attunement_altar" || !altar.state.formed) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  if (constellationDef(constellation)?.class !== "dim") return "wrong_target";
  if (!isNight(draft)) return "not_night";
  if (!player.stars?.traced.includes(constellation)) return "locked";
  if (!skyTonight(draft.clock.day).up.includes(constellation)) return "not_up";
  const stack = player.inventory[slot];
  if (!isCrystal(draft, stack)) return "wrong_target";
  const crystal = crystalOf(stack);
  if (crystal.constellation === constellation) return "already_claimed";
  const made = { item: stack.item, count: 1, inst: { crystal: { ...crystal, constellation } } };
  const outcome = swapOne(draft, player, slot, made);
  if (!outcome) draft.count("crystal", "attuned");
  return outcome;
}

interface Pedestal {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ritual: NightRitual;
  readonly radius: number;
  readonly fedAt: number;
}

const pedestalCache = new WeakMap<ZoneDraft, readonly Pedestal[]>();

/** The ritual pedestals of a zone with an attuned crystal, read once a step. */
function pedestalsOf(draft: Draft, zone: ZoneDraft): readonly Pedestal[] {
  const kept = pedestalCache.get(zone);
  if (kept) return kept;
  const found: Pedestal[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (entity.def !== "te.ritual_pedestal") continue;
    const stack = entity.state.container?.slots[0];
    const constellation = crystalOf(stack).constellation;
    const ritual = constellation
      ? (NIGHT_RITUALS as Record<string, NightRitual | undefined>)[constellation]
      : undefined;
    const fedAt = entity.state.starlight?.fedAt;
    if (!stack || !ritual || fedAt === undefined) continue;
    found.push({
      x: entity.x,
      y: entity.y,
      z: entity.z,
      ritual,
      radius: draft.balance.starlight.ritualRadius + crystalOf(stack).collectivity,
      fedAt,
    });
  }
  pedestalCache.set(zone, found);
  return found;
}

/**
 * Whether a night ritual works at a cell (5.3, D-357): a ritual pedestal
 * within its reach holds a crystal attuned to that dim constellation and was
 * fed by a beam within the last hour, by night, with the constellation up.
 * `lastNight` reads the night that just ended, for the morning's products.
 */
export function nightRitualAt(
  draft: Draft,
  zone: ZoneDraft,
  at: Cell,
  ritual: NightRitual,
  lastNight = false,
): boolean {
  const pedestals = pedestalsOf(draft, zone);
  if (pedestals.length === 0) return false;
  const hour = draft.balance.time.ticksPerHour;
  if (!lastNight && !isNight(draft)) return false;
  const day = lastNight ? draft.clock.day - 1 : draft.clock.day;
  const window = lastNight ? hour * 4 : hour + 20;
  const up = skyTonight(day).up;
  for (const one of pedestals) {
    if (one.ritual !== ritual || draft.tick - one.fedAt > window) continue;
    const constellation = Object.entries(NIGHT_RITUALS).find(([, r]) => r === ritual)?.[0];
    if (!constellation || !up.includes(constellation)) continue;
    if (Math.hypot(one.x - at.x, one.y - at.y) <= one.radius) return true;
  }
  return false;
}

/** A pedestal fed by night with its constellation up counts a night ritual. */
function pedestalFed(draft: Draft, entity: TileEntity): void {
  const constellation = crystalOf(entity.state.container?.slots[0]).constellation;
  if (!constellation || !(constellation in NIGHT_RITUALS)) return;
  if (!skyTonight(draft.clock.day).up.includes(constellation)) return;
  draft.count("night_rituals", constellation);
}

/**
 * Reads a star chart from the bag (5.3, D-357): the constellation Astra
 * copied onto it is traced for the reader, and the chart is kept.
 */
export function readStarChart(draft: Draft, player: Player, slot: number): Outcome {
  const stack = player.inventory[slot];
  const chart = stack?.inst && "chart" in stack.inst ? stack.inst.chart : undefined;
  if (stack?.item !== "item.star_chart" || !chart) return "wrong_target";
  const stars = player.stars ?? { traced: [], xp: 0, perks: [] };
  if (stars.traced.includes(chart)) return "already_known";
  draft.setPlayer({ ...player, stars: { ...stars, traced: [...stars.traced, chart] } });
  draft.out.push({ type: "stars", profileId: player.profileId });
  draft.count("traced", chart);
  return undefined;
}

/**
 * The Starbeam Lens at home (v0.9, 5.8): by night, its beam on a lightwell
 * grows the crystal in its pool a size, once a night for that lightwell.
 * Returns false when it did nothing.
 */
export function lensGrow(draft: Draft, zone: ZoneDraft, entity: TileEntity): boolean {
  if (!tagged(zone, entity, LIGHTWELL) || !isNight(draft)) return false;
  const key = `lens_grew:${zone.id}:${entity.x},${entity.y},${entity.z}`;
  if ((draft.daily[key] ?? 0) > 0) return false;
  const slots = [...(entity.state.container?.slots ?? [null, null])];
  const growing = slots[0];
  if (!isCrystal(draft, growing)) return false;
  const crystal = crystalOf(growing);
  if (crystal.size >= maxOf(draft, growing)) return false;
  slots[0] = { ...growing, inst: { crystal: { ...crystal, size: crystal.size + 1 } } };
  const container = entity.state.container;
  if (!container) return false;
  zone.putEntity({ ...entity, state: { ...entity.state, container: { ...container, slots } } });
  draft.daily = { ...draft.daily, [key]: 1 };
  draft.count("crystal", "size");
  return true;
}
