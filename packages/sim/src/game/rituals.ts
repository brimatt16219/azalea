import type { RecipeDef } from "@azalea/content";
import type { ItemStack } from "../world/tileEntities";
import { setWeather } from "./days";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { showerAt } from "./growing";
import { addStack } from "./inventory";
import {
  infusionXp,
  instabilityOf,
  mendTools,
  phialsLacking,
  takePhials,
  takeSteady,
  wobble,
} from "./infusion";
import { drawNectar, nectarHeld } from "./nectar";
import { bindFamiliar, canBind } from "./familiars";
import { addXp, conditionHolds, itemMatcher, reaches, statOf } from "./skills";
import type { Cell, GameReject, Player } from "./state";

/**
 * Rituals (docs/28-milestone-v0.7-spec.md, 5.5 and 6.6, D-237, D-253). A
 * ritual altar and the pedestals within `ritual.pedestalTiles` of it on its
 * layer are a circle. A ritual is a recipe at the altar's station: its
 * catalyst on the altar, its other inputs on the pedestals in any order and
 * its Nectar in the pools near the altar. Begun, it takes all of them at
 * once and runs one second at a time; a pedestal it took from that is
 * broken pauses it, and putting one back resumes it. At its end it leaves
 * its outputs on the altar or does its effect. It never fails.
 */

type Outcome = GameReject | undefined;

const FONT_KEY = "item.font_key";
const SCRYING_LENS = "item.scrying_lens";
const RAIN = "weather.rain";
const LIVING_POOL = "te.living_pool";
const SEC = 20;

const riteKey = (cell: Cell) => `rite:${cell.x},${cell.y},${cell.z}`;
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** What a ritual lacks, as the client lists it: an item id, or one of these words. */
export type Lack = string;

/** The altar in a cell, and its station, if one stands there. */
function altarAt(zone: ZoneDraft, cell: Cell) {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const altar = componentOf(entity ? zone.entityDef(entity) : undefined, "altar");
  return entity && altar ? { entity, station: altar.station } : undefined;
}

/** The pedestals of an altar's circle, nearest first, up to `ritual.pedestals`. */
export function pedestalsOf(draft: Draft, zone: ZoneDraft, altar: Cell): Cell[] {
  const reach = draft.balance.ritual.pedestalTiles;
  const found: Cell[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (dx === 0 && dy === 0) continue;
      const cell = { x: altar.x + dx, y: altar.y + dy, z: altar.z };
      const entity = zone.entity(cell.x, cell.y, cell.z);
      if (entity && componentOf(zone.entityDef(entity), "pedestal")) found.push(cell);
    }
  }
  const away = (cell: Cell) => Math.hypot(cell.x - altar.x, cell.y - altar.y);
  return found
    .sort((a, b) => away(a) - away(b) || a.y - b.y || a.x - b.x)
    .slice(0, draft.balance.ritual.pedestals);
}

/**
 * The pools a ritual draws from: every pool within `ritual.poolTiles` of the
 * altar on its layer, nearest first. A pool is a network's only store (pools
 * do not bind to each other), so their Nectar adds up.
 */
export function poolsOf(
  draft: Draft,
  zone: ZoneDraft,
  altar: Cell,
  reach = draft.balance.ritual.poolTiles,
): Cell[] {
  const found: { cell: Cell; away: number }[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (entity.z !== altar.z) continue;
    if (!zone.entityDef(entity)?.tags.includes("pool")) continue;
    const away = Math.hypot(entity.x - altar.x, entity.y - altar.y);
    if (away <= reach) found.push({ cell: { x: entity.x, y: entity.y, z: entity.z }, away });
  }
  return found
    .sort((a, b) => a.away - b.away || a.cell.y - b.cell.y || a.cell.x - b.cell.x)
    .map((one) => one.cell);
}

const slotOf = (zone: ZoneDraft, cell: Cell) =>
  zone.entity(cell.x, cell.y, cell.z)?.state.container?.slots[0] ?? null;

/** The rituals of an altar's station. */
function ritualsAt(draft: Draft, station: string): RecipeDef[] {
  return draft.lookups.recipesAt(station).filter((recipe) => recipe.ritual);
}

/**
 * What a ritual still lacks at an altar (5.5): its catalyst, each pedestal
 * input it is short of, `nectar`, `livingstone` under the altar, a
 * `living_pool`, `once_a_day` (Gentle Rain) or `too_late` (rain after 18:00).
 */
export function lacksOf(draft: Draft, zone: ZoneDraft, altar: Cell, recipe: RecipeDef): Lack[] {
  const lacks: Lack[] = [];
  const named = (ref: RecipeDef["inputs"][number]["ref"]) =>
    "item" in ref ? ref.item : `tag:${ref.tag}`;
  const [catalyst, ...rest] = recipe.inputs;
  const onAltar = slotOf(zone, altar);
  if (catalyst) {
    const fits = itemMatcher(draft, catalyst.ref);
    if (!onAltar || !fits(onAltar.item) || onAltar.count < catalyst.count)
      lacks.push(named(catalyst.ref));
  }
  // Each pedestal's stack counts once toward the first input it fits.
  const left = pedestalsOf(draft, zone, altar).map((cell) => slotOf(zone, cell));
  const counts = left.map((stack) => stack?.count ?? 0);
  for (const input of rest) {
    const fits = itemMatcher(draft, input.ref);
    let need = input.count;
    left.forEach((stack, at) => {
      if (need <= 0 || !stack || !fits(stack.item)) return;
      const take = Math.min(need, counts[at] ?? 0);
      counts[at] = (counts[at] ?? 0) - take;
      need -= take;
    });
    if (need > 0) lacks.push(named(input.ref));
  }
  const pools = poolsOf(draft, zone, altar);
  const nectar = recipe.nectar ?? 0;
  const held = pools.reduce((sum, pool) => sum + nectarHeld(draft, zone, pool), 0);
  if (nectar > 0 && held + 1e-9 < nectar) lacks.push("nectar");
  const ritual = recipe.ritual;
  if (ritual?.livingPool) {
    const living = pools.some((pool) => zone.entity(pool.x, pool.y, pool.z)?.def === LIVING_POOL);
    if (!living) lacks.push("living_pool");
  }
  if (ritual?.livingstone) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const block = zone.blockDef(altar.x + dx, altar.y + dy, altar.z - 1);
        if (block?.tags.includes("living") && block.tags.includes("stone")) continue;
        if (!lacks.includes("livingstone")) lacks.push("livingstone");
      }
    }
  }
  // An infusion's phials wait in the jars near the altar (5.6).
  for (const phial of phialsLacking(draft, zone, altar, recipe)) lacks.push(phial);
  if (ritual?.effect === "gentle_rain") {
    if ((draft.daily[`rite:${recipe.id}`] ?? 0) > 0) lacks.push("once_a_day");
    if (hourNow(draft) >= draft.balance.ritual.rainUntilHour) lacks.push("too_late");
  }
  return lacks;
}

/** The hour of the day now, 6 to 26. */
function hourNow(draft: Draft): number {
  const { dayStartHour, ticksPerHour } = draft.balance.time;
  return dayStartHour + draft.clock.tickOfDay / ticksPerHour;
}

/** Tells a character every ritual of an altar and what each lacks (6.6, on opening). */
export function tellRituals(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): void {
  const altar = altarAt(zone, cell);
  if (!altar) return;
  // The scrying lens shows an infusion's instability before it begins (11.1, D-258).
  const scrying = player.inventory.some((stack) => stack?.item === SCRYING_LENS);
  const pedestals = pedestalsOf(draft, zone, cell);
  const list = ritualsAt(draft, altar.station)
    .filter((recipe) => !recipe.requires || conditionHolds(draft, recipe.requires, player))
    .map((recipe) => {
      const short = vitalityOf(draft, player, recipe) > (player.vitality?.stored ?? 0);
      const lacks = [...lacksOf(draft, zone, cell, recipe), ...(short ? ["vitality"] : [])];
      if (!scrying || (recipe.ritual?.instability ?? 0) <= 0) return { ritual: recipe.id, lacks };
      const wild = player.callings?.steady
        ? 0
        : instabilityOf(draft, zone, cell, pedestals, recipe, player);
      return { ritual: recipe.id, lacks, instability: wild };
    });
  draft.out.push({ type: "rituals", profileId: player.profileId, ...cell, list });
}

/** True when a character holds the Font key (the Heartwright's tool, 5.1). */
function holdsFontKey(player: Player): boolean {
  return player.inventory.some((stack) => stack?.item === FONT_KEY);
}

/**
 * `ritual` with no ritual named (D-254): an altar in reach, or anywhere in
 * the zone while the Font key is carried, says its rituals and what each
 * lacks, as opening it does. Nothing is opened or changed.
 */
export function askRituals(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (!altarAt(zone, cell)) return "wrong_target";
  if (!reaches(draft, player, cell) && !holdsFontKey(player)) return "too_far";
  tellRituals(draft, player, zone, cell);
  return undefined;
}

/**
 * `ritual` (6.6): an altar in reach, or anywhere in the zone with the Font
 * key, begins a ritual that lacks nothing. Refused `missing` (the list is
 * told on opening the altar); `busy` while one runs.
 */
export function beginRitual(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  ritualId: string,
): Outcome {
  const altar = altarAt(zone, cell);
  if (!altar) return "wrong_target";
  if (!reaches(draft, player, cell) && !holdsFontKey(player)) return "too_far";
  if (altar.entity.state.ritual) return "busy";
  const recipe = draft.lookups.recipe(ritualId);
  if (!recipe?.ritual || recipe.station !== altar.station) return "wrong_target";
  if (recipe.requires && !conditionHolds(draft, recipe.requires, player)) return "locked";
  // A familiar is bound once to each character (v0.9, 5.5).
  const familiar = recipe.ritual.familiar;
  if (familiar && !canBind(draft, player, familiar)) return "already_known";
  // What it lacks was told when the altar was opened; a refusal changes nothing.
  if (lacksOf(draft, zone, cell, recipe).length > 0) return "missing";
  // A Heartcraft ritual takes Vitality from its starter's Wellspring (v0.9, 5.2).
  const vt = vitalityOf(draft, player, recipe);
  if (vt > (player.vitality?.stored ?? 0)) return "no_vitality";
  if (vt > 0) {
    draft.setPlayer({
      ...player,
      vitality: { stored: (player.vitality?.stored ?? 0) - vt, orb: player.vitality?.orb ?? 0 },
    });
    draft.out.push({ type: "vitality", profileId: player.profileId });
  }
  // An infusion's instability is read before anything is taken, so a pair of
  // pedestals emptied by the ritual still counts as mirrored (D-258).
  const pedestals = pedestalsOf(draft, zone, cell);
  const wild = instabilityOf(draft, zone, cell, pedestals, recipe, player);
  // Everything is taken as it begins: the catalyst, the pedestals' share and the Nectar.
  const [catalyst, ...rest] = recipe.inputs;
  takeFrom(zone, cell, catalyst?.count ?? 0);
  const used: Cell[] = [];
  for (const input of rest) {
    const fits = itemMatcher(draft, input.ref);
    let need = input.count;
    for (const at of pedestals) {
      const stack = slotOf(zone, at);
      if (need <= 0 || !stack || !fits(stack.item)) continue;
      const take = Math.min(need, stack.count);
      takeFrom(zone, at, take);
      need -= take;
      if (!used.some((one) => same(one, at))) used.push(at);
    }
  }
  let owed = recipe.nectar ?? 0;
  for (const pool of poolsOf(draft, zone, cell)) {
    if (owed <= 0) break;
    const part = Math.min(owed, nectarHeld(draft, zone, pool));
    if (part > 0 && drawNectar(draft, zone, pool, part)) owed -= part;
  }
  if (recipe.ritual.effect === "gentle_rain") {
    draft.daily = { ...draft.daily, [`rite:${recipe.id}`]: 1 };
  }
  takePhials(draft, zone, cell, recipe);
  // An infusion's instability is set as it begins; Steady hands makes it 0 (5.6).
  const instability =
    wild > 0 && takeSteady(draft, draft.player(player.profileId) ?? player) ? 0 : wild;
  const now = altarAt(zone, cell)?.entity ?? altar.entity;
  zone.putEntity({
    ...now,
    state: {
      ...now.state,
      ritual: {
        recipe: recipe.id,
        left: Math.max(1, ticks(recipe.timeSec)),
        pedestals: used,
        paused: false,
        by: player.profileId,
        ...(recipe.ritual.instability !== undefined ? { instability } : {}),
      },
    },
  });
  zone.schedule({ atTick: draft.tick + SEC, key: riteKey(cell), kind: "rite", ...cell });
  return undefined;
}

/** The Vitality a ritual asks of whoever begins it (the Heartwright's perk lowers it, 5.1). */
function vitalityOf(draft: Draft, player: Player, recipe: RecipeDef): number {
  const vt = recipe.ritual?.vitality ?? 0;
  return vt > 0 ? vt * statOf(draft, player, ["riteCost"]).mul : 0;
}

/** Takes from the one slot of an altar or a pedestal. */
function takeFrom(zone: ZoneDraft, cell: Cell, count: number): void {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  const stack = entity?.state.container?.slots[0];
  if (!entity || !stack || count <= 0) return;
  const left: ItemStack | null =
    stack.count > count ? { ...stack, count: stack.count - count } : null;
  const slots = [left, ...(entity.state.container?.slots.slice(1) ?? [])];
  zone.putEntity({ ...entity, state: { ...entity.state, container: { slots } } });
}

/**
 * A second of a ritual (6.6): with every pedestal it took from standing it
 * goes on, else it waits, paused, for them to come back. At its end it
 * leaves its outputs on the altar or does its effect.
 */
export function riteEvent(draft: Draft, zone: ZoneDraft, cell: Cell): void {
  const altar = altarAt(zone, cell);
  const rite = altar?.entity.state.ritual;
  if (!altar || !rite) return;
  const whole = rite.pedestals.every((at) => {
    const entity = zone.entity(at.x, at.y, at.z);
    return entity !== undefined && componentOf(zone.entityDef(entity), "pedestal") !== undefined;
  });
  // A wild infusion may wobble while it runs; a longer one adds to what is left.
  const extra = whole ? wobble(draft, zone, cell, rite.pedestals, rite.instability ?? 0) : 0;
  const left = whole ? rite.left - SEC + extra : rite.left;
  if (whole && left <= 0) {
    finishRitual(draft, zone, cell, rite.recipe, rite.by, rite.instability);
    return;
  }
  if (whole !== !rite.paused || left !== rite.left) {
    const now = zone.entity(cell.x, cell.y, cell.z) ?? altar.entity;
    zone.putEntity({
      ...now,
      state: { ...now.state, ritual: { ...rite, left, paused: !whole } },
    });
  }
  zone.schedule({ atTick: draft.tick + SEC, key: riteKey(cell), kind: "rite", ...cell });
}

function finishRitual(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  recipeId: string,
  by: string | null,
  instability: number | undefined,
): void {
  const recipe = draft.lookups.recipe(recipeId);
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity) return;
  const { ritual, ...state } = entity.state;
  void ritual;
  let slots = entity.state.container?.slots ?? [null];
  // An orb bound anew is bound to whoever began the ritual (v0.9, 5.2).
  const rebind = recipe?.ritual?.effect === "rebind" && by !== null;
  const made = (recipe?.outputs ?? [])
    .flatMap((output) => draft.stacksOf(output.item, output.count))
    .map((stack) => (rebind && by ? { ...stack, inst: { orb: by } } : stack));
  const spilled: ItemStack[] = [];
  for (const stack of made) {
    const added = addStack(slots, stack, draft.lookups.item);
    slots = added.slots;
    if (added.left > 0) spilled.push({ ...stack, count: added.left });
    draft.count("crafted", stack.item, stack.count);
  }
  zone.putEntity({ ...entity, state: { ...state, container: { slots } } });
  zone.spawnDrops(spilled, cell.x + 0.5, cell.y + 0.5, 2 * cell.z + 2);
  if (recipe?.ritual?.effect === "familiar") {
    if (by && recipe.ritual.familiar) bindFamiliar(draft, by, recipe.ritual.familiar);
  } else if (recipe?.ritual?.effect) doEffect(draft, zone, cell, recipe.ritual.effect, by);
  draft.count("rituals", recipeId);
  if (instability !== undefined) draft.count("infusions", recipeId);
  // An infusion is Aspectry's ritual (D-237): the Arcanist earns it, the Heartwright the rest (D-272).
  if (by) addXp(draft, by, recipe?.xp, 1, instability !== undefined ? "aspectry" : "ritual");
  if (by && instability !== undefined) infusionXp(draft, by, instability);
}

function doEffect(
  draft: Draft,
  zone: ZoneDraft,
  cell: Cell,
  effect: "blossoming" | "gentle_rain" | "seasons" | "mending" | "rebind",
  by: string | null,
): void {
  const rules = draft.balance.ritual;
  switch (effect) {
    case "rebind":
      // Its orb was handed back bound, with the outputs.
      return;
    case "mending":
      // Every tool in the bag of whoever began it is whole again (5.5).
      if (by) mendTools(draft, by);
      return;
    case "blossoming": {
      // Every crop and flower within reach grows a stage, as bone meal does.
      const near: Cell[] = [];
      for (const entity of zone.tileEntities.values()) {
        if (!entity.state.growable) continue;
        if (Math.hypot(entity.x - cell.x, entity.y - cell.y) > rules.blossomTiles) continue;
        near.push({ x: entity.x, y: entity.y, z: entity.z });
      }
      for (const at of near) showerAt(draft, zone, at);
      return;
    }
    case "gentle_rain":
      // Rain until 18:00 today, then the day's own weather again.
      if (!draft.raining) {
        draft.gentleRain = { day: draft.clock.day, before: draft.weather.today };
        setWeather(draft, RAIN);
      }
      return;
    case "seasons": {
      // A square round the altar counts as every season for crops, for some days.
      const area = {
        zone: zone.id,
        x: cell.x,
        y: cell.y,
        half: rules.seasonsHalf,
        untilDay: draft.clock.day + rules.seasonsDays,
      };
      const others = draft.seasonAreas.filter(
        (one) => one.zone !== zone.id || one.x !== cell.x || one.y !== cell.y,
      );
      draft.seasonAreas = [...others, area];
      return;
    }
  }
}

/** Gentle Rain stops at 18:00 of its day, and the day's own weather comes back. */
export function gentleRainHour(draft: Draft): void {
  const rain = draft.gentleRain;
  if (!rain) return;
  if (rain.day !== draft.clock.day) {
    draft.gentleRain = undefined;
    return;
  }
  if (hourNow(draft) < draft.balance.ritual.rainUntilHour) return;
  draft.gentleRain = undefined;
  setWeather(draft, rain.before);
}

/** A morning ends Gentle Rain and the Rite of Seasons' areas whose days are done. */
export function ritualsMorning(draft: Draft): void {
  draft.gentleRain = undefined;
  const day = draft.clock.day;
  const kept = draft.seasonAreas.filter((one) => one.untilDay > day);
  if (kept.length !== draft.seasonAreas.length) draft.seasonAreas = kept;
}

/** True when a cell lies in an area of the Rite of Seasons: every season holds there. */
export function inSeasonArea(draft: Draft, zoneId: string, cell: Cell): boolean {
  return draft.seasonAreas.some(
    (one) =>
      one.zone === zoneId &&
      Math.abs(cell.x - one.x) <= one.half &&
      Math.abs(cell.y - one.y) <= one.half,
  );
}

/** A circle's altar keeps what it holds while a ritual runs, and cannot be broken then. */
export function ritualRunning(zone: ZoneDraft, cell: Cell): boolean {
  return zone.entity(cell.x, cell.y, cell.z)?.state.ritual !== undefined;
}
