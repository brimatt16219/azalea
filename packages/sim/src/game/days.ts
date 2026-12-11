import { ritesHour, ritesMorning } from "./rites";
import { workshopsMorning } from "./workshops";
import { hivesMorning } from "./bees";
import { budsMorning } from "./buds";
import { sailMorning } from "./sailing";
import { gentleRainHour, ritualsMorning } from "./rituals";
import { lampsMorning } from "./sling";
import { dockEddy } from "./eddy";
import { fillPurses } from "./services";
import {
  caravanMorning,
  festivalHour,
  festivalsMorning,
  huntTick,
  ratingMorning,
} from "./festivals";
import { forEachBlock } from "../world/grid";
import { growCrop } from "./actions";
import { componentOf, ticks, type Draft, type ZoneDraft } from "./draft";
import { dockIslands } from "./dungeons";
import { driftMorning } from "./sky";
import { payoutMorning } from "./economy";
import { fieldsMorning } from "./growing";
import { morningHelpers } from "./helpers";
import { animalsMorning } from "./ranch";
import { petsMorning } from "./pets";
import { rainFall, weatherMachines } from "./machines";
import { seasonOf } from "./skills";
import { solveAllSpark } from "./spark";
import { fernMorning, solveAllNectar, thunderHour } from "./nectar";
import { solveAllTorque, windFor } from "./torque";
import { HOME_ZONE } from "@azalea/content";
import type { CatchUpSummary, Cell, Player } from "./state";
import { runEvent } from "./tick";
import { openProjects, ordersMorning } from "./projects";
import { villagersDay, villagersMorning } from "./villagers";

/**
 * Days (docs/23-milestone-v0.2-spec.md, 3.2, 6.1, 6.3 and 6.10): the clock,
 * the morning, the weather, beds and sleeping through the night, and the one
 * catch-up that serves both sleep and banked time (D-053, D-057).
 */

const NO_SUMMARY: CatchUpSummary = { grown: {}, trees: 0, made: {}, caught: {}, rainMb: 0 };

/** Ticks in one day. */
export function dayTicks(draft: Draft): number {
  const { hoursPerDay, ticksPerHour } = draft.balance.time;
  return hoursPerDay * ticksPerHour;
}

// Weather

/**
 * Rain on a zone: farmland under open sky is wet, and a crop that was waiting
 * for water drinks.
 */
export function rainWets(draft: Draft, zone: ZoneDraft): void {
  const table = draft.lookups.blockTable;
  const changes: { x: number; y: number; z: number; block: string }[] = [];
  forEachBlock(zone.grid, (x, y, z, block) => {
    const wet = table.defOf(block)?.becomes?.water;
    if (wet && zone.openSky(x, y, z)) changes.push({ x, y, z, block: wet });
  });
  zone.setBlocks(changes);
  for (const entity of [...zone.tileEntities.values()]) {
    if (!entity.state.growable?.thirsty) continue;
    if (zone.openSky(entity.x, entity.y, entity.z)) growCrop(draft, zone, entity);
  }
}

/** The zones that are not frozen (D-110): rain and banked time pass a frozen zone by. */
function eachZone(draft: Draft): ZoneDraft[] {
  const zones: ZoneDraft[] = [];
  for (const id of draft.liveZoneIds()) {
    const zone = draft.zone(id);
    if (zone) zones.push(zone);
  }
  return zones;
}

/** One step of rain: tanks fill a little and the ground is wet. */
export function rainStep(draft: Draft): void {
  for (const zone of eachZone(draft)) {
    rainFall(draft, zone);
    rainWets(draft, zone);
  }
}

/** A day's weather from its season's table, with the world's dice. */
function rollWeather(draft: Draft, day: number): string {
  const season = seasonOf(draft, day);
  let today = draft.weather.today;
  if (!season) return today;
  // Home's region leans the season's table (v0.5, 5.11): the Storm Belt is wild.
  const lean = draft.lookups.region(draft.sky.region)?.weather ?? {};
  const weightOf = (entry: { id: string; weight: number }): number =>
    entry.weight * ((lean as Record<string, number | undefined>)[entry.id] ?? 1);
  const total = season.weather.reduce((sum, entry) => sum + weightOf(entry), 0);
  let roll = draft.rng.next() * total;
  for (const entry of season.weather) {
    today = entry.id;
    roll -= weightOf(entry);
    if (roll < 0) break;
  }
  return today;
}

/** True while a weather vane stands on the home island (5.2). */
function vaneStands(draft: Draft): boolean {
  const home = draft.zone(HOME_ZONE);
  if (!home) return false;
  for (const entity of home.tileEntities.values()) {
    if (componentOf(home.entityDef(entity), "weatherVane")) return true;
  }
  return false;
}

/**
 * Rolls the forecast up to its length (`balance.forecast.days`): when a
 * weather vane is first set down, and each morning after.
 */
export function fillForecast(draft: Draft): void {
  const forecast = [...(draft.weather.forecast ?? [])];
  const days = draft.balance.forecast.days;
  while (forecast.length < days) {
    const day = draft.clock.day + forecast.length + 1;
    const weather = rollWeather(draft, day);
    forecast.push({ weather, wind: windFor(draft, day, weather) });
  }
  if (forecast.length === (draft.weather.forecast?.length ?? -1)) return;
  draft.weather = { ...draft.weather, forecast };
  draft.out.push({ type: "forecast" });
}

/** The weather turns. Rain wets the ground the moment it starts. */
export function setWeather(draft: Draft, today: string, current = draft.weather.current): void {
  if (!draft.lookups.weather(today)) return;
  draft.weather = {
    ...draft.weather,
    today,
    current,
    wind: windFor(draft, draft.clock.day, today),
  };
  draft.almanacDirty = true;
  if (draft.raining) for (const zone of eachZone(draft)) rainWets(draft, zone);
  for (const zone of eachZone(draft)) weatherMachines(draft, zone);
}

// Modifiers a character holds for a while

function without(draft: Draft, player: Player, id: string): Player {
  if (!player.modifiers.some((held) => held.id === id)) return player;
  draft.out.push({ type: "modifiers", profileId: player.profileId, added: [], removed: [id] });
  return { ...player, modifiers: player.modifiers.filter((held) => held.id !== id) };
}

export function hold(draft: Draft, player: Player, id: string, untilTick: number): void {
  if (!draft.lookups.modifier(id)) return;
  const others = player.modifiers.filter((held) => held.id !== id);
  draft.setPlayer({ ...player, modifiers: [...others, { id, untilTick }] });
  draft.out.push({ type: "modifiers", profileId: player.profileId, added: [id], removed: [] });
}

// The clock (6.1)

/**
 * A new day: the calendar turns, the daily counts start again and the weather
 * is rolled from the season's table. After a night nobody skipped, whoever
 * was up and has slept in a bed before starts the day woozy (D-053).
 */
export function morning(draft: Draft, woozy: boolean): void {
  const { time } = draft.balance;
  const day = draft.clock.day + 1;
  draft.clock = { day, tickOfDay: 0 };
  draft.daily = {};
  // A voyage of home whose day has come arrives before the day's weather (6.6).
  sailMorning(draft);

  const season = seasonOf(draft, day);
  // With a weather vane the forecast's first day comes true, and one more day
  // is rolled at its end: one roll a morning either way (5.2, acceptance 219).
  const ahead = draft.weather.forecast ?? [];
  const told = ahead[0];
  const rolled = rollWeather(draft, told ? day + ahead.length : day);
  const today = told ? told.weather : rolled;
  setWeather(draft, today, draft.rng.int(0, 3));
  // The Rite of Fair Weather turns the day clear (v0.9, 5.2).
  if (ritesMorning(draft) && today !== "weather.clear") setWeather(draft, "weather.clear", 0);
  if (vaneStands(draft)) {
    const kept = told
      ? [...ahead.slice(1), { weather: rolled, wind: windFor(draft, day + ahead.length, rolled) }]
      : [];
    draft.weather = { ...draft.weather, forecast: kept };
    fillForecast(draft);
  } else if (draft.weather.forecast) {
    const { forecast, ...rest } = draft.weather;
    void forecast;
    draft.weather = rest;
  }
  // Windmills turn with the new day's wind (6.1).
  solveAllTorque(draft, (node) => node.drive === "sails");
  // Solar panels and the Storm Engine see the new day's weather (v0.6, 6.1, 5.6).
  solveAllSpark(draft, (node) => node.drive === "sun" || node.drive === "storm");
  // Magic flowers see the new day's weather and wind, and a Thunderbell the rain (v0.7, 6.2).
  thunderHour(draft);
  solveAllNectar(draft);
  // Sprinklers, seasons and fruit, at 6:00 (v0.3, 6.4).
  fieldsMorning(draft);
  // Gentle Rain ends, and so do the Rite of Seasons' areas whose days are done (v0.7, 5.5).
  ritualsMorning(draft);
  // The lamps shots of Light left go out (v0.7, 5.10, D-268).
  lampsMorning(draft);
  // The crates sell, and the dip starts again (6.9).
  payoutMorning(draft);

  if (woozy) {
    const untilTick = draft.tick + time.woozyHours * time.ticksPerHour;
    for (const player of draft.sortedPlayers()) {
      if (!player.lying && player.hasSlept) hold(draft, player, time.woozy, untilTick);
    }
  }
  morningHelpers(draft);
  // Each workshop's tally becomes its ledger (v0.8, 5.7).
  workshopsMorning(draft);
  // Barn animals: products, affection and breakfast (5.9).
  animalsMorning(draft);
  // The Feeding Fern feeds whoever did not eat from the feeder (v0.7, 6.3).
  fernMorning(draft);
  petsMorning(draft);
  // A full project opens, and the notice board's orders close and post (5.4, 5.6).
  openProjects(draft);
  ordersMorning(draft);
  // A dungeon island whose quests are done drifts in at dawn (6.9).
  dockIslands(draft);
  // So does the Eddy, once a biome Keeper is soothed (v0.5, 5.10).
  dockEddy(draft);
  // A drifting island leaves after its days, and one may come by the wind (v0.5, 6.7).
  driftMorning(draft);
  // The rating, then the caravan it sets the stock of, then today's festival (5.4, 5.14, 6.14).
  ratingMorning(draft);
  caravanMorning(draft);
  festivalsMorning(draft);
  villagersMorning(draft);
  villagersDay(draft);
  // Canopy's bud opens once enough of its chapters are closed (v0.7, 6.10).
  budsMorning(draft);
  // Wild hives grow back where they were scooped (v0.8, 5.3).
  hivesMorning(draft);
  draft.out.push({ type: "morning", day, season: season?.id ?? "", weather: today });
  draft.almanacDirty = true;
}

/** One tick of the calendar. At the end of the day the morning comes. */
export function advanceClock(draft: Draft): void {
  const tickOfDay = draft.clock.tickOfDay + 1;
  const hour = tickOfDay % draft.balance.time.ticksPerHour === 0;
  // An hour that passes fills Tally's purses (5.18).
  if (hour) fillPurses(draft, 1);
  // Lasting rites take their upkeep at each hour of play (v0.9, 6.2).
  if (hour) ritesHour(draft);
  huntTick(draft);
  if (tickOfDay >= dayTicks(draft)) {
    morning(draft, true);
    return;
  }
  draft.clock = { ...draft.clock, tickOfDay };
  // A festival moves on with the hours of play (6.12).
  if (hour) festivalHour(draft);
  // Gentle Rain stops at 18:00 (v0.7, 5.5).
  if (hour) gentleRainHour(draft);
  // Solar panels follow the hour (v0.6, 6.1).
  if (hour) solveAllSpark(draft, (node) => node.drive === "sun");
  // And magic flowers, by day and by night, and a Thunderbell in rain (v0.7, 6.2).
  if (hour) {
    thunderHour(draft);
    solveAllNectar(draft);
  }
}

// Catch-up (6.3)

/**
 * Lets `count` ticks pass at once. Growth and machines go on, each event at
 * its own time, and whatever they schedule inside the window runs too. Every
 * other timer starts again where it was when the catch-up is over, so nothing
 * decays, dries or fades meanwhile. The calendar moves only when asked to
 * (sleep), never for banked time.
 */
export function catchUpDraft(draft: Draft, count: number, calendar: boolean): CatchUpSummary {
  if (!Number.isInteger(count) || count <= 0) return NO_SUMMARY;
  const end = draft.tick + count;
  const summary = { grown: {}, trees: 0, made: {}, caught: {}, rainMb: 0 };
  draft.catchUpEnd = end;
  draft.catchUpFrom = draft.tick;
  draft.summary = summary;

  const zones = eachZone(draft);
  for (const zone of zones) zone.pushLater(count);
  // What a character holds or is busy with waits too.
  for (const player of draft.sortedPlayers()) {
    if (player.modifiers.length === 0 && !player.activity) continue;
    draft.setPlayer({
      ...player,
      // An elixir is for good, so it is never pushed past the largest tick (v0.7, 5.4).
      modifiers: player.modifiers.map((held) =>
        held.from === "elixir" ? held : { ...held, untilTick: held.untilTick + count },
      ),
      activity: player.activity
        ? { ...player.activity, endsAtTick: player.activity.endsAtTick + count }
        : null,
    });
  }

  const rainEvery = ticks(draft.balance.machines.rainEverySec);
  let nextRain = draft.raining ? (Math.floor(draft.tick / rainEvery) + 1) * rainEvery : Infinity;
  if (draft.raining) for (const zone of zones) rainWets(draft, zone);

  for (;;) {
    let first: ZoneDraft | undefined;
    let firstAt = Infinity;
    for (const zone of zones) {
      const at = zone.nextLiveTick();
      if (at !== undefined && at < firstAt) {
        first = zone;
        firstAt = at;
      }
    }
    if (Math.min(firstAt, nextRain) > end) break;
    if (nextRain <= firstAt) {
      draft.tick = Math.max(draft.tick, nextRain);
      rainStep(draft);
      nextRain += rainEvery;
      continue;
    }
    draft.tick = Math.max(draft.tick, firstAt);
    const event = first?.takeLiveEvent(end);
    if (first && event) runEvent(draft, first, event);
  }

  draft.tick = end;
  draft.catchUpEnd = null;
  draft.catchUpFrom = null;
  draft.summary = null;
  if (calendar) {
    // The hours a night skip passes fill Tally's purses; banked time never does (5.18).
    const perHour = draft.balance.time.ticksPerHour;
    const from = draft.clock.tickOfDay;
    const hours = Math.floor((from + count) / perHour) - Math.floor(from / perHour);
    fillPurses(draft, hours);
    // A night skip passes hours of play, so rites take their upkeep for each (v0.9, 6.2).
    for (let i = 0; i < hours; i++) ritesHour(draft);
    draft.clock = { ...draft.clock, tickOfDay: from + count };
  }
  return summary;
}

/**
 * A frozen island catches up when someone walks in (v0.5, 6.5): its growth
 * and machines run for the time it was frozen, at most the banked time cap,
 * each event at its own time, ending now. Every other timer of the zone
 * waits out the whole gap, as a frozen zone's always did (D-110).
 */
export function catchUpZone(draft: Draft, zone: ZoneDraft, gap: number): void {
  if (gap <= 0) return;
  const cap = ticks(draft.balance.bankedTime.baseCapSec);
  const count = Math.min(gap, cap);
  const now = draft.tick;
  const from = now - count;
  // As if frozen until `count` ticks ago: then the live timers run up to now.
  zone.pushLater(gap - count, true);
  zone.pushLater(count);
  draft.catchUpEnd = now;
  draft.catchUpFrom = from;
  for (;;) {
    const at = zone.nextLiveTick();
    if (at === undefined || at > now) break;
    draft.tick = Math.max(from, at);
    const event = zone.takeLiveEvent(now);
    if (event) runEvent(draft, zone, event);
  }
  draft.tick = now;
  draft.catchUpEnd = null;
  draft.catchUpFrom = null;
}

// Beds and sleeping (6.10)

const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z;

/** True when a bed stands in the cell. */
export function bedAt(zone: ZoneDraft, cell: Cell): boolean {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity !== undefined && componentOf(zone.entityDef(entity), "bed") !== undefined;
}

/** True when someone else lies in the bed. */
export function bedTaken(draft: Draft, zone: ZoneDraft, cell: Cell, profileId: string): boolean {
  return draft
    .sortedPlayers(zone.id)
    .some((other) => other.profileId !== profileId && other.lying && sameCell(other.lying, cell));
}

/** Gets a character out of bed. */
export function getUp(draft: Draft, player: Player): Player {
  if (!player.lying) return player;
  const next = { ...player, lying: null };
  draft.setPlayer(next);
  return next;
}

/**
 * Where a fall brings a character back: beside their bed while it stands and
 * has free ground next to it, otherwise the zone's own spawn (the Azalea).
 */
export function respawnOf(zone: ZoneDraft, player: Player): ZoneDraft["spawn"] {
  const bed = player.bed;
  if (!bed || !bedAt(zone, bed)) return zone.spawn;
  const sides = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const;
  for (const [dx, dy] of sides) {
    const x = bed.x + dx;
    const y = bed.y + dy;
    const top = zone.view.walkableTop(x, y, bed.z - 1);
    if (top !== 2 * bed.z) continue;
    if (!zone.isEmpty(x, y, bed.z) || !zone.isEmpty(x, y, bed.z + 1)) continue;
    return { x: x + 0.5, y: y + 0.5, h: top };
  }
  return zone.spawn;
}

function tellVote(draft: Draft, secondsLeft: number, sleepers: readonly Player[]): void {
  draft.out.push({
    type: "sleepVote",
    secondsLeft,
    sleepers: sleepers.map((player) => player.profileId),
  });
}

/** "Stay up": the vote ends, and no new one starts until someone lies down again. */
export function stayUp(draft: Draft, player: Player): boolean {
  if (player.lying || !draft.sleep.vote) return false;
  draft.sleep = { vote: null, stayUp: true };
  tellVote(draft, 0, []);
  return true;
}

/** The night passes at once: catch-up to 6:00 with the calendar, then the morning. */
function skipNight(draft: Draft, sleepers: readonly Player[]): void {
  const { time } = draft.balance;
  catchUpDraft(draft, dayTicks(draft) - draft.clock.tickOfDay, true);
  draft.out.push({ type: "nightSkipped" });
  // Nobody is woozy after a night that was skipped, in a bed or not.
  morning(draft, false);
  for (const sleeper of sleepers) {
    const current = draft.player(sleeper.profileId);
    if (!current) continue;
    draft.setPlayer({ ...without(draft, current, time.woozy), lying: null, hasSlept: true });
  }
  draft.sleep = { vote: null, stayUp: false };
  draft.count("slept", "night");
}

/**
 * Beds, once a tick. Lying a moment at any hour is a rest. From the evening
 * on, the night is skipped when everyone online is in bed, or when a vote
 * runs out with nobody saying "Stay up".
 */
export function sleepTick(draft: Draft): void {
  const { sleep: rules, time } = draft.balance;
  const everyone = draft.sortedPlayers();
  const sleepers: Player[] = [];
  for (const listed of everyone) {
    if (!listed.lying) continue;
    const zone = draft.zone(listed.zoneId);
    if (!zone || !bedAt(zone, listed.lying)) {
      getUp(draft, listed);
      continue;
    }
    const player = listed;
    const lain = draft.tick - listed.lying.sinceTick;
    const woozy = player.modifiers.some((held) => held.id === time.woozy);
    if (lain >= ticks(rules.restSec) && (woozy || !player.hasSlept)) {
      const rested = { ...without(draft, player, time.woozy), hasSlept: true };
      draft.setPlayer(rested);
      sleepers.push(rested);
      continue;
    }
    sleepers.push(player);
  }

  const vote = draft.sleep.vote;
  const night = draft.clock.tickOfDay >= (rules.fromHour - time.dayStartHour) * time.ticksPerHour;
  if (!night || sleepers.length === 0) {
    if (vote) tellVote(draft, 0, []);
    if (vote || (!night && draft.sleep.stayUp)) {
      draft.sleep = { vote: null, stayUp: night && draft.sleep.stayUp };
    }
    return;
  }

  const settled = ticks(rules.settleSec);
  if (sleepers.length === everyone.length) {
    const all = sleepers.every(
      (player) => player.lying && draft.tick - player.lying.sinceTick >= settled,
    );
    if (all) return skipNight(draft, sleepers);
    if (!vote) return;
  } else if (draft.sleep.stayUp) {
    return;
  }

  if (!vote) {
    draft.sleep = {
      vote: { endsAtTick: draft.tick + ticks(rules.voteSec), sleepers: sleepers.length },
      stayUp: false,
    };
    tellVote(draft, rules.voteSec, sleepers);
  } else if (draft.tick >= vote.endsAtTick) {
    skipNight(draft, sleepers);
  } else if (vote.sleepers !== sleepers.length) {
    draft.sleep = { vote: { ...vote, sleepers: sleepers.length }, stayUp: false };
    tellVote(draft, Math.ceil((vote.endsAtTick - draft.tick) / ticks(1)), sleepers);
  }
}
