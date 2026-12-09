import {
  GROUND_Z,
  HOME_ZONE,
  type DriftKindDef,
  type DungeonDef,
  type IslandDef,
  type LootTable,
  type ZoneTemplateDef,
} from "@azalea/content";
import { createRng, type Rng } from "../rng";
import { EMPTY_GRID, blockAt, cellKey, setBlocks, type BlockChange } from "../world/grid";
import { createTileEntity, type ItemStack, type TileEntity } from "../world/tileEntities";
import type { LinkEnd } from "../world/tileEntities";
import { addStacks, takeFromSlot } from "./inventory";
import { buildDungeonZone, buildsIn, fixtureRole, roomsOf } from "./dungeons";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import type { GameLookups } from "./lookups";
import { addXp, reaches, statOf } from "./skills";
import { keepSafe, ruleEvents } from "./tick";
import { windOf } from "./torque";
import { moveToZone } from "./zones";
import type {
  BoatOp,
  Cell,
  Destination,
  DockSpot,
  Drifting,
  GameReject,
  GameState,
  IslandState,
  Player,
  VoyageState,
  ZoneState,
} from "./state";

/**
 * The sky (docs/26-milestone-v0.5-spec.md, 5.5 to 5.7, 6.5 and 6.7, D-163).
 * A sky-boat waits at its dock; whoever sits in it first is the helmsman and
 * picks where it goes: home, a biome island of this region or a neighboring
 * one (never the Storm Belt), or a drifting island. The voyage is a strip of
 * sky of its own that the boat sails down by itself while the helmsman
 * steers, and it always lands. Islands are built from their maps and the
 * world's seed when first found, and a drifting island comes and goes by the
 * wind at 6:00.
 */

type Outcome = GameReject | undefined;

const VOYAGE_TEMPLATE = "zone.voyage";
const DRIFT_TEMPLATE = "zone.drift";
const DOCK_TE = "te.sky_dock";
const BOAT_ITEM = "item.sky_boat";
const CHEST_TE = "te.wood_chest";
/** Feet on the ground, in half layers. */
const FEET_H = 2 * GROUND_Z + 2;
const DT = 1 / 20;

/** A number from a text, the same each time: where a voyage's clouds lie, whether a drift comes. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickWeighted<T>(
  choices: readonly { of: T; weight: number }[],
  roll: number,
): T | undefined {
  const total = choices.reduce((sum, one) => sum + one.weight, 0);
  if (total <= 0) return undefined;
  let at = roll * total;
  for (const one of choices) {
    at -= one.weight;
    if (at < 0) return one.of;
  }
  return choices[choices.length - 1]?.of;
}

// Where things are on the chart (5.5)

/** The place a zone is, as a voyage would name it. */
export function placeOf(zone: ZoneDraft): Destination {
  if (zone.island) return { kind: "island", id: zone.island };
  if (zone.drift) return { kind: "drift", id: zone.drift };
  return { kind: "home" };
}

/** The region a place lies in, or undefined for an island or drift the world does not know. */
export function regionOf(draft: Draft, place: Destination): string | undefined {
  switch (place.kind) {
    case "home":
      return draft.sky.region;
    case "island":
      return draft.lookups.island(place.id)?.region;
    case "drift":
      return draft.drifting.find((one) => one.id === place.id)?.region;
  }
}

/** Where a place sits on the chart, 0 to 1 across and down. */
export function chartOf(draft: Draft, place: Destination): readonly [number, number] | undefined {
  if (place.kind === "island") return draft.lookups.island(place.id)?.chart;
  const region = regionOf(draft, place);
  const middle = region ? draft.lookups.region(region)?.chart : undefined;
  if (!middle || place.kind === "home") return middle;
  // A drifting island floats a little off its region's middle, by its seed.
  const drift = draft.drifting.find((one) => one.id === place.id);
  const angle = ((drift?.seed ?? 0) % 360) * (Math.PI / 180);
  const off = draft.balance.sky.driftOffset;
  return [middle[0] + Math.cos(angle) * off, middle[1] + Math.sin(angle) * off];
}

/** True when the world can see a region's islands before finding them: home's, or a charted one. */
export function charted(draft: Draft, region: string): boolean {
  return region === draft.sky.region || draft.flags[`charted.${region}`] === true;
}

/** Why a sky-boat cannot sail from one place to another, if it cannot (5.5, call 11). */
export function cannotSail(draft: Draft, from: Destination, to: Destination): Outcome {
  if (from.kind === to.kind && (to.kind === "home" || ("id" in from && from.id === to.id))) {
    return "not_allowed";
  }
  if (to.kind === "home") return undefined;
  const there = regionOf(draft, to);
  const here = regionOf(draft, from);
  const def = there ? draft.lookups.region(there) : undefined;
  if (!there || !here || !def) return "wrong_target";
  // Only a sailing island breaks through the storms (call 11): from inside, a boat goes about.
  if (def.storms && here !== there) return "too_far";
  if (there !== here && !(draft.lookups.region(here)?.neighbors ?? []).includes(there)) {
    return "too_far";
  }
  // An island a villager opens is not on the chart until they live here (D-224);
  // the flag `opened.<island>` opens it too (a dev preset). Once open, it is
  // charted wherever home has sailed (5.6, D-229).
  const opens = to.kind === "island" ? draft.lookups.island(to.id)?.opens : undefined;
  const opened = opens ? !!draft.villagers[opens] || !!draft.flags[`opened.${to.id}`] : false;
  if (opens && !opened) return "not_discovered";
  if (to.kind === "island" && !draft.islands[to.id] && !charted(draft, there) && !opened) {
    return "not_discovered";
  }
  return undefined;
}

// Docks and boats (5.5)

function dockOf(zone: ZoneDraft, cell: Cell): TileEntity | undefined {
  const entity = zone.entity(cell.x, cell.y, cell.z);
  return entity && componentOf(zone.entityDef(entity), "dock") ? entity : undefined;
}

function boatsAt(entity: TileEntity): readonly { home: DockSpot | null }[] {
  return entity.state.dock?.boats ?? [];
}

/** The boat item, set down on an empty dock: the dock is its home (5.5). */
export function setBoat(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  slot: number,
  cell: Cell,
): Outcome {
  const dock = dockOf(zone, cell);
  if (!dock) return "no_dock";
  if (!reaches(draft, player, cell)) return "too_far";
  if (boatsAt(dock).length > 0) return "blocked";
  const taken = takeFromSlot(player.inventory, slot, 1);
  if (!taken) return "missing_items";
  draft.setPlayer({ ...player, inventory: taken.slots });
  draft.out.push({ type: "inventory", profileId: player.profileId });
  const home = { zoneId: zone.id, x: cell.x, y: cell.y, z: cell.z };
  zone.putEntity({ ...dock, state: { ...dock.state, dock: { boats: [{ home }] } } });
  return undefined;
}

/** What a broken dock gives back: a boat item for each boat in it. */
export function dockContents(draft: Draft, entity: TileEntity): ItemStack[] {
  const boats = boatsAt(entity).length;
  return boats > 0 ? draft.stacksOf(BOAT_ITEM, boats) : [];
}

/** Everyone sitting in the boat at this dock, the helmsman (first aboard) first. */
export function aboardAt(draft: Draft, zone: ZoneDraft, cell: Cell): Player[] {
  return draft
    .sortedPlayers(zone.id)
    .filter(
      (one) =>
        one.aboard && one.aboard.x === cell.x && one.aboard.y === cell.y && one.aboard.z === cell.z,
    )
    .sort((a, b) => (a.aboard?.since ?? 0) - (b.aboard?.since ?? 0));
}

/** True while a player sits in a boat that is still at its dock. */
export function sitsAboard(zone: ZoneDraft, player: Player): boolean {
  const at = player.aboard;
  const dock = at ? dockOf(zone, at) : undefined;
  return dock !== undefined && boatsAt(dock).length > 0;
}

function without(player: Player): Player {
  const { aboard, ...rest } = player;
  void aboard;
  return rest;
}

/** What a player does with a sky-boat (7.1): sit in it, get out, or, as its helmsman, set off. */
export function boatAction(draft: Draft, player: Player, zone: ZoneDraft, op: BoatOp): Outcome {
  switch (op.op) {
    case "board": {
      const cell = { x: op.x, y: op.y, z: op.z };
      const dock = dockOf(zone, cell);
      if (!dock || boatsAt(dock).length === 0) return "no_dock";
      if (!reaches(draft, player, cell)) return "too_far";
      if (player.aboard) return "not_allowed";
      if (player.activity || player.fishing || player.craftGame || player.lying || player.riding) {
        return "busy";
      }
      const seats = componentOf(zone.entityDef(dock), "dock")?.riders ?? 0;
      if (aboardAt(draft, zone, cell).length >= seats) return "cart_full";
      draft.setPlayer({ ...player, aboard: { ...cell, since: draft.tick } });
      return undefined;
    }
    case "leave":
      if (!player.aboard) return "not_allowed";
      draft.setPlayer(without(player));
      return undefined;
    case "set": {
      const at = player.aboard;
      const dock = at ? dockOf(zone, at) : undefined;
      if (!at || !dock || boatsAt(dock).length === 0) return "no_dock";
      const riders = aboardAt(draft, zone, at);
      if (riders[0]?.profileId !== player.profileId) return "not_allowed";
      const refused = cannotSail(draft, placeOf(zone), op.to);
      if (refused) return refused;
      setOff(draft, zone, dock, riders, op.to);
      return undefined;
    }
  }
}

// Voyages (5.5, 6.5)

/**
 * The boat leaves its dock with everyone aboard, into a strip of sky as long
 * as the way on the chart: 20 to 60 seconds of sailing, with clouds that slow
 * it and drift pockets that give the region's catch.
 */
function setOff(
  draft: Draft,
  zone: ZoneDraft,
  dock: TileEntity,
  riders: readonly Player[],
  to: Destination,
): void {
  const [boat, ...rest] = boatsAt(dock);
  zone.putEntity({ ...dock, state: { ...dock.state, dock: { boats: rest } } });
  const rules = draft.balance.sky;
  const number = draft.sky.voyages + 1;
  draft.sky = { ...draft.sky, voyages: number };
  const id = `voyage:${number}`;

  const from = chartOf(draft, placeOf(zone)) ?? [0.5, 0.5];
  const there = chartOf(draft, to) ?? from;
  const distance = Math.hypot(there[0] - from[0], there[1] - from[1]);
  const [least, most] = rules.voyageSec;
  const seconds = Math.min(most, Math.max(least, distance * rules.voyageSecPerChart));
  // The Wayfarer's fair winds and the Exploration passive: the quickest rider sets the pace.
  const quick = Math.max(0, ...riders.map((one) => statOf(draft, one, ["voyageSpeed"]).add));
  const length = Math.round((seconds * rules.boatSpeed) / (1 + quick));
  const width = rules.voyageWidth;

  const rng = createRng(hashOf(`${id}:${draft.clock.day}`));
  const across = (margin: number) => margin + rng.next() * (width - 2 * margin);
  const along = () => 6 + rng.next() * Math.max(1, length - 12);
  const clouds = Array.from({ length: Math.floor(length / rules.cloudEvery) }, () => ({
    x: across(3),
    at: along(),
    w: rng.int(3, 6),
    len: rng.int(4, 8),
  }));
  const pockets = Array.from(
    { length: Math.max(1, Math.floor(length / rules.pocketEvery)) },
    () => ({
      x: across(2),
      at: along(),
    }),
  );

  const voyage: VoyageState = {
    to,
    region: regionOf(draft, to) ?? draft.sky.region,
    riders: riders.map((one) => one.profileId),
    x: width / 2,
    at: 0,
    length,
    steer: 0,
    clouds,
    pockets,
    caught: [],
    home: boat?.home ?? null,
  };
  const state: ZoneState = {
    template: VOYAGE_TEMPLATE,
    bounds: { minX: 0, minY: 0, maxX: width - 1, maxY: length + 4 },
    spawn: { x: width / 2, y: 0.5, h: FEET_H },
    grid: EMPTY_GRID,
    tileEntities: new Map(),
    events: [],
    drops: [],
    nextDropId: 1,
    breaking: new Map(),
    voyage,
  };
  draft.addZone(id, state);
  for (const rider of riders) {
    moveToZone(draft, without(rider), { zoneId: id, x: width / 2, y: 0.5, h: FEET_H });
  }
  draft.out.push({ type: "voyage", zoneId: id, to, length });
}

/** The helmsman's stick, from the move input (7.1). */
export function steer(zone: ZoneDraft, player: Player, dx: number): boolean {
  const voyage = zone.voyage;
  if (!voyage?.riders.includes(player.profileId)) return false;
  if (voyage.riders[0] === player.profileId) {
    const value = Math.max(-1, Math.min(1, dx));
    if (value !== voyage.steer) zone.setVoyage({ ...voyage, steer: value });
  }
  return true;
}

/** Where a rider sits in the boat: the helmsman at the back, the others beside and ahead. */
const SEATS: readonly (readonly [number, number])[] = [
  [0, -0.4],
  [-0.5, 0.2],
  [0.5, 0.2],
  [0, 0.6],
];

/** Once a tick: every boat on a voyage sails on, and lands at the end of its strip. */
export function voyagesTick(draft: Draft): void {
  const rules = draft.balance.sky;
  for (const id of draft.liveZoneIds()) {
    const zone = draft.zone(id);
    const voyage = zone?.voyage;
    if (!zone || !voyage) continue;
    const cloudy = voyage.clouds.some(
      (cloud) =>
        Math.abs(voyage.x - cloud.x) <= cloud.w / 2 &&
        voyage.at >= cloud.at &&
        voyage.at <= cloud.at + cloud.len,
    );
    const speed = rules.boatSpeed * (cloudy ? rules.cloudSlow : 1);
    const at = Math.min(voyage.length, voyage.at + speed * DT);
    const width = zone.bounds.maxX + 1;
    const x = Math.max(1, Math.min(width - 1, voyage.x + voyage.steer * rules.steerSpeed * DT));
    const caught = [...voyage.caught];
    const region = draft.lookups.region(voyage.region);
    voyage.pockets.forEach((pocket, index) => {
      if (caught.includes(index)) return;
      if (
        Math.abs(pocket.at - at) > rules.pocketReach ||
        Math.abs(pocket.x - x) > rules.pocketReach
      ) {
        return;
      }
      caught.push(index);
      // Everyone aboard gets the pocket's catch, each their own roll (acceptance 229).
      for (const rider of voyage.riders) {
        const stacks = region ? zone.roll(region.catch, `${region.id}:pocket`) : [];
        draft.give(rider, stacks);
      }
      draft.out.push({ type: "pocket", zoneId: zone.id, index });
    });
    const next = { ...voyage, at, x, caught };
    zone.setVoyage(next);
    voyage.riders.forEach((rider, seat) => {
      const player = draft.player(rider);
      if (!player || player.zoneId !== zone.id) return;
      const [sx, sy] = SEATS[seat % SEATS.length] ?? [0, 0];
      const body = { ...player.body, x: x + sx, y: at + sy };
      draft.setPlayer({ ...player, body });
    });
    if (at >= voyage.length) land(draft, zone, next);
  }
}

/** The boat lands: at its island's dock, at the drift's, or at home at the dock it belongs to. */
function land(draft: Draft, zone: ZoneDraft, voyage: VoyageState): void {
  let arrive: LinkEnd | undefined;
  let boatLanded = false;
  let found = false;
  const aimed = voyage.to;
  // A drift that left while the boat sailed: the boat turns for home.
  const gone = aimed.kind === "drift" && !draft.drifting.some((one) => one.id === aimed.id);
  const to: Destination = gone ? { kind: "home" } : aimed;

  if (to.kind === "island") {
    found = !draft.islands[to.id];
    const there = islandZone(draft, to.id);
    const dock = there ? dockIn(there) : undefined;
    if (there && dock) {
      there.putEntity({
        ...dock,
        state: { ...dock.state, dock: { boats: [...boatsAt(dock), { home: voyage.home }] } },
      });
      boatLanded = true;
      arrive = { zoneId: there.id, x: dock.x + 0.5, y: dock.y + 0.5, h: 2 * dock.z };
    } else if (there) {
      arrive = { zoneId: there.id, ...there.spawn };
    }
  } else if (to.kind === "drift") {
    const there = driftZone(draft, to.id);
    const dock = there ? dockIn(there) : undefined;
    if (there && dock) {
      there.putEntity({
        ...dock,
        state: { ...dock.state, dock: { boats: [...boatsAt(dock), { home: voyage.home }] } },
      });
      boatLanded = true;
      arrive = { zoneId: there.id, x: dock.x + 0.5, y: dock.y + 0.5, h: 2 * dock.z };
    }
    if ((draft.counters[`drift_visits:${to.id}`] ?? 0) === 0) draft.count("drift_visits", to.id);
  }
  if (!arrive) {
    arrive = boatHome(draft, voyage.home);
    boatLanded = true;
  }
  if (!boatLanded) returnBoat(draft, voyage.home);

  // Gone first, so the last rider stepping off does not land it again.
  draft.removeZone(zone.id);
  for (const rider of voyage.riders) {
    const player = draft.player(rider);
    if (!player || player.zoneId !== zone.id) continue;
    moveToZone(draft, player, arrive);
    if (found) {
      addXp(draft, rider, { skill: "skill.exploration", amount: draft.balance.skillXp.newIsland });
    }
  }
  // What fell on the way goes to the lost and found at home.
  const home = draft.zone(HOME_ZONE);
  for (const drop of zone.drops) {
    const left = home ? keepSafe(draft, home, drop.stack) : 0;
    if (home && left > 0) {
      home.spawnDrops([{ ...drop.stack, count: left }], home.spawn.x, home.spawn.y, home.spawn.h);
    }
  }
  draft.tally("voyages");
  if (found && to.kind === "island") draft.tally("islands_found");
  draft.out.push({
    type: "landed",
    from: zone.id,
    to,
    zoneId: arrive.zoneId,
    found,
    riders: [...voyage.riders],
  });
}

/**
 * A voyage whose riders all left the world lands at once, so its boat is
 * never left in the sky (3.3: voyages are not kept). Whoever comes back
 * later starts at home.
 */
export function landEmpty(draft: Draft, zone: ZoneDraft): void {
  if (zone.voyage) land(draft, zone, zone.voyage);
}

/**
 * Voyages are saved only so their boats are never lost: on load, before
 * anyone is back, each one lands at once (3.3).
 */
export function landStranded(draft: Draft): void {
  for (const id of draft.zoneIds()) {
    const zone = draft.zone(id);
    if (zone?.voyage && draft.sortedPlayers(id).length === 0) landEmpty(draft, zone);
  }
}

/** Where a boat coming home lands: at its own dock if it still stands empty, else at home's spawn. */
function boatHome(draft: Draft, home: DockSpot | null): LinkEnd {
  const zone = draft.zone(home?.zoneId ?? HOME_ZONE) ?? draft.zone(HOME_ZONE);
  const dock = home && zone ? dockOf(zone, home) : undefined;
  if (zone && dock && boatsAt(dock).length === 0) {
    zone.putEntity({ ...dock, state: { ...dock.state, dock: { boats: [{ home }] } } });
    return { zoneId: zone.id, x: dock.x + 0.5, y: dock.y + 0.5, h: 2 * dock.z };
  }
  returnBoat(draft, null);
  const spawn = zone?.spawn ?? { x: 0.5, y: 0.5, h: FEET_H };
  return { zoneId: zone?.id ?? HOME_ZONE, ...spawn };
}

/** Sends a boat back to the dock it belongs to, or, with that gone, to the lost and found. */
function returnBoat(draft: Draft, home: DockSpot | null): void {
  const zone = home ? draft.zone(home.zoneId) : undefined;
  const dock = home && zone ? dockOf(zone, home) : undefined;
  if (zone && dock && boatsAt(dock).length === 0) {
    zone.putEntity({ ...dock, state: { ...dock.state, dock: { boats: [{ home }] } } });
    return;
  }
  const basket = draft.zone(HOME_ZONE);
  const [stack] = draft.stacksOf(BOAT_ITEM, 1);
  if (!basket || !stack) return;
  const left = keepSafe(draft, basket, stack);
  if (left > 0) {
    basket.spawnDrops([{ ...stack, count: left }], basket.spawn.x, basket.spawn.y, basket.spawn.h);
  }
}

/** The sky-boat dock of an island or a drift, where boats land. */
function dockIn(zone: ZoneDraft): TileEntity | undefined {
  for (const entity of zone.tileEntities.values()) {
    if (componentOf(zone.entityDef(entity), "dock")) return entity;
  }
  return undefined;
}

// Biome islands (5.6, D-149)

function islandParts(lookups: GameLookups, id: string) {
  const island = lookups.island(id);
  const dungeon = island ? lookups.dungeon(island.dungeon) : undefined;
  const template = dungeon ? lookups.zoneTemplate(dungeon.template) : undefined;
  return island && dungeon && template ? { island, dungeon, template } : undefined;
}

/**
 * An island's zone, built from its map, with its seeded spots picked by the
 * seed: `count` of each group's cells, each with one of its blocks standing
 * on the ground (acceptance 231). It starts frozen, like a dungeon.
 */
export function buildIslandZone(
  island: IslandDef,
  dungeon: DungeonDef,
  template: ZoneTemplateDef,
  lookups: GameLookups,
  seed: number,
  tick: number,
): Omit<ZoneState, "events"> {
  const built = buildDungeonZone(dungeon, template, lookups, null, tick);
  const rng = createRng(seed);
  const changes: BlockChange[] = [];
  for (const group of island.seeded) {
    const cells = [...group.cells];
    for (let i = 0; i < group.count && i < cells.length; i++) {
      const swap = rng.int(i, cells.length - 1);
      const picked = cells[swap];
      const here = cells[i];
      if (!picked || !here) continue;
      cells[swap] = here;
      cells[i] = picked;
      const block = pickWeighted(group.set, rng.next());
      const [x, y] = picked;
      const z = GROUND_Z + 1;
      const number = block ? lookups.blockTable.numberOf(block) : 0;
      if (number === 0 || blockAt(built.grid, x, y, z) !== 0) continue;
      if (built.tileEntities.has(cellKey(x, y, z))) continue;
      changes.push({ x, y, z, block: number });
    }
  }
  return { ...built, grid: setBlocks(built.grid, changes), island: island.id };
}

/** An island's zone, found (and built) the first time a boat lands there. */
export function islandZone(draft: Draft, id: string): ZoneDraft | undefined {
  const parts = islandParts(draft.lookups, id);
  if (!parts) return undefined;
  let entry: IslandState | undefined = draft.islands[id];
  if (!entry) {
    entry = { seed: draft.rng.int(0, 0x7fffffff), waystone: false, bossSoothed: false, found: [] };
    draft.islands = { ...draft.islands, [id]: entry };
  }
  if (!draft.zone(parts.template.id)) {
    const built = buildIslandZone(
      parts.island,
      parts.dungeon,
      parts.template,
      draft.lookups,
      entry.seed,
      draft.tick,
    );
    draft.addZone(parts.template.id, {
      ...built,
      events: ruleEvents(draft.tick, draft.balance.rules),
    });
  }
  return draft.zone(parts.template.id);
}

function setIsland(draft: Draft, id: string, change: Partial<IslandState>): void {
  const entry = draft.islands[id];
  if (!entry) return;
  draft.islands = { ...draft.islands, [id]: { ...entry, ...change } };
}

/** `activate` on an island's waystone: it wakes for the world, once (5.6). */
export function wakeWaystone(
  draft: Draft,
  zone: ZoneDraft,
  player: Player,
  entity: TileEntity,
): Outcome {
  const fixture = entity.state.fixture;
  if (!fixture || fixture.look === "awake") return "not_allowed";
  zone.putEntity({ ...entity, state: { ...entity.state, fixture: { ...fixture, look: "awake" } } });
  const island = zone.island ? draft.islands[zone.island] : undefined;
  if (zone.island && island && !island.waystone) {
    setIsland(draft, zone.island, { waystone: true });
    draft.tally("waystones");
    addXp(draft, player.profileId, {
      skill: "skill.exploration",
      amount: draft.balance.skillXp.waystone,
    });
  }
  draft.out.push({ type: "waystone", zoneId: zone.id, island: zone.island ?? null });
  return undefined;
}

/** An island's Keeper soothed: its completion counts its boss (5.6). */
export function islandBossSoothed(draft: Draft, zone: ZoneDraft): void {
  if (!zone.island) return;
  // The first time this island's boss is soothed counts toward Greta and the Far Islands (5.1).
  if (draft.islands[zone.island] && !draft.islands[zone.island]?.bossSoothed) {
    draft.count("biome_bosses", zone.island);
  }
  setIsland(draft, zone.island, { bossSoothed: true });
}

/** Building on an island only inside its outpost, never on a drift or a voyage (call 27). */
export function buildRefused(draft: Draft, zone: ZoneDraft, cell: Cell): Outcome {
  if (zone.drift || zone.voyage) return "outpost";
  const island = zone.island ? draft.lookups.island(zone.island) : undefined;
  if (!island) return undefined;
  // A room's own build cells: a cable to a socket, a logic room's gates (D-224).
  if (zone.dungeon && buildsIn(draft, zone, cell.x, cell.y)) return undefined;
  const { from, to } = island.outpost;
  const inside = cell.x >= from[0] && cell.x <= to[0] && cell.y >= from[1] && cell.y <= to[1];
  return inside ? undefined : "outpost";
}

/**
 * Once a second on every island with players in it: a landmark reached and a
 * relic held count for the island's completion (acceptance 237).
 */
export function islandsTick(draft: Draft): void {
  if (draft.tick % 20 !== 0) return;
  for (const zoneId of draft.liveZoneIds()) {
    const zone = draft.zone(zoneId);
    const id = zone?.island;
    const def = id ? draft.lookups.island(id) : undefined;
    const entry = id ? draft.islands[id] : undefined;
    if (!zone || !id || !def || !entry) continue;
    const found = new Set(entry.found);
    const before = found.size;
    for (const player of draft.sortedPlayers(zoneId)) {
      for (const mark of def.landmarks) {
        const key = `landmark:${mark.id}`;
        if (found.has(key)) continue;
        const dx = player.body.x - (mark.at[0] + 0.5);
        const dy = player.body.y - (mark.at[1] + 0.5);
        if (Math.hypot(dx, dy) > mark.radius) continue;
        found.add(key);
        draft.count("landmark", id);
        addXp(draft, player.profileId, {
          skill: "skill.exploration",
          amount: draft.balance.skillXp.landmark,
        });
        draft.out.push({ type: "landmark", zoneId, island: id, landmark: mark.id });
      }
      for (const relic of def.relics) {
        const key = `relic:${relic}`;
        if (!found.has(key) && player.inventory.some((stack) => stack?.item === relic)) {
          found.add(key);
          draft.count("relic", id);
        }
      }
    }
    if (found.size !== before) setIsland(draft, id, { found: [...found].sort() });
  }
}

/** One part of an island's completion: how many of how many. */
export interface CompletionPart {
  readonly done: number;
  readonly of: number;
}

/** What is left on an island (5.6): the world's, as the Almanac's counts are. */
export interface Completion {
  readonly landmarks: CompletionPart;
  readonly chests: CompletionPart;
  readonly secrets: CompletionPart;
  readonly camps: CompletionPart;
  readonly relics: CompletionPart;
  readonly boss: CompletionPart;
}

export function islandCompletion(draft: Draft, id: string): Completion | undefined {
  const zones: Record<string, Pick<ZoneState, "tileEntities">> = {};
  const template = islandParts(draft.lookups, id)?.template.id;
  const zone = template ? draft.zone(template) : undefined;
  if (template && zone) zones[template] = zone;
  return completionOf(
    { islands: draft.islands, counters: draft.counters, zones },
    draft.lookups,
    id,
  );
}

/**
 * The same counts from the world's state, for the host's chart (11.1): the
 * landmarks and relics found, chests opened, secret rooms entered, camps once
 * cleared and the boss soothed.
 */
export function completionOf(
  world: {
    readonly islands: GameState["islands"];
    readonly counters: GameState["counters"];
    readonly zones: Readonly<Record<string, Pick<ZoneState, "tileEntities">>>;
  },
  lookups: GameLookups,
  id: string,
): Completion | undefined {
  const parts = islandParts(lookups, id);
  if (!parts) return undefined;
  const { island, dungeon, template } = parts;
  const entry = world.islands[id];
  const found = new Set(entry?.found ?? []);
  const zone = entry ? world.zones[template.id] : undefined;
  const rooms = roomsOf(dungeon, lookups);
  let chests = 0;
  let opened = 0;
  for (const entity of zone?.tileEntities.values() ?? []) {
    if (fixtureRole(lookups, entity.def) !== "chest") continue;
    chests++;
    if (entity.state.fixture?.look === "open") opened++;
  }
  if (!zone) chests = rooms.reduce((sum, room) => sum + (room.def.chests?.length ?? 0), 0);
  const secrets = rooms.filter((room) => room.def.secret);
  const camps = rooms.filter((room) => room.def.camp);
  const counted = (key: string) => (world.counters[key] ?? 0) > 0;
  return {
    landmarks: {
      done: island.landmarks.filter((mark) => found.has(`landmark:${mark.id}`)).length,
      of: island.landmarks.length,
    },
    chests: { done: opened, of: chests },
    secrets: {
      done: secrets.filter((room) => counted(`entered:${room.def.id}`)).length,
      of: secrets.length,
    },
    camps: {
      done: camps.filter((room) => counted(`camp:${room.def.id}`)).length,
      of: camps.length,
    },
    relics: {
      done: island.relics.filter((relic) => found.has(`relic:${relic}`)).length,
      of: island.relics.length,
    },
    boss: { done: entry?.bossSoothed ? 1 : 0, of: 1 },
  };
}

// Drifting islands (5.7, 6.7)

/** A drifting island's zone, built from its kind and seed the first time a boat lands there. */
function driftZone(draft: Draft, id: string): ZoneDraft | undefined {
  const drift = draft.drifting.find((one) => one.id === id);
  const kind = drift ? draft.lookups.driftKind(drift.kind) : undefined;
  if (!drift || !kind) return undefined;
  const zoneId = driftZoneId(id);
  if (!draft.zone(zoneId)) {
    draft.addZone(zoneId, {
      ...buildDriftZone(drift, kind, draft.lookups, draft.tick),
      events: ruleEvents(draft.tick, draft.balance.rules),
    });
  }
  return draft.zone(zoneId);
}

export function driftZoneId(id: string): string {
  return `drift:${id}`;
}

function rollTable(table: LootTable, rng: Rng): { item: string; count: number }[] {
  return table.rolls.flatMap((roll) => {
    if (roll.chance < 1 && rng.next() >= roll.chance) return [];
    return [{ item: roll.item, count: rng.int(roll.min, roll.max) }];
  });
}

/**
 * A drifting island from its kind and seed: a round of ground over stone,
 * some of its ground swapped for the kind's blocks, chests of its finds, and
 * a dock on its west edge where boats land. The same seed makes the same island.
 */
export function buildDriftZone(
  drift: Drifting,
  kind: DriftKindDef,
  lookups: GameLookups,
  tick: number,
): Omit<ZoneState, "events"> {
  const rng = createRng(drift.seed);
  const radius = rng.int(kind.radius[0], kind.radius[1]);
  const middle = radius + 2;
  const size = 2 * middle + 1;
  const ground = lookups.blockTable.numberOf(kind.ground);
  const under = lookups.blockTable.numberOf(kind.under);
  const land: [number, number][] = [];
  const changes: BlockChange[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - middle;
      const dy = y - middle;
      if (dx * dx + dy * dy > radius * radius + radius * 0.5) continue;
      land.push([x, y]);
      changes.push({ x, y, z: GROUND_Z, block: ground });
      if (GROUND_Z > 0) changes.push({ x, y, z: GROUND_Z - 1, block: under });
    }
  }
  const dockX = middle - radius;
  const free = land.filter(([x, y]) => !(x === dockX && y === middle));
  const pick = (): [number, number] | undefined => {
    if (free.length === 0) return undefined;
    const index = rng.int(0, free.length - 1);
    const [cell] = free.splice(index, 1);
    return cell;
  };
  const spots = rng.int(kind.spots[0], kind.spots[1]);
  for (let i = 0; i < spots; i++) {
    const cell = pick();
    const block = pickWeighted(kind.spot, rng.next());
    const number = block ? lookups.blockTable.numberOf(block) : 0;
    if (cell && number !== 0) changes.push({ x: cell[0], y: cell[1], z: GROUND_Z, block: number });
  }

  const tileEntities = new Map<string, TileEntity>();
  const dockDef = lookups.tileEntityDef(DOCK_TE);
  if (dockDef) {
    const dock = createTileEntity(dockDef, dockX, middle, GROUND_Z + 1);
    tileEntities.set(cellKey(dock.x, dock.y, dock.z), dock);
  }
  const chestDef = lookups.tileEntityDef(CHEST_TE);
  const chests = rng.int(kind.chests[0], kind.chests[1]);
  for (let i = 0; i < chests && chestDef; i++) {
    const cell = pick();
    if (!cell) break;
    const chest = createTileEntity(chestDef, cell[0], cell[1], GROUND_Z + 1);
    const slots = chest.state.container?.slots ?? [];
    const filled = addStacks(
      slots,
      rollTable(kind.finds, rng).flatMap(({ item, count }) => {
        const def = lookups.item(item);
        return def && count > 0 ? [{ item, count: Math.min(count, def.maxStack) }] : [];
      }),
      lookups.item,
    ).slots;
    tileEntities.set(cellKey(cell[0], cell[1], GROUND_Z + 1), {
      ...chest,
      state: { ...chest.state, container: { slots: filled } },
    });
  }
  return {
    template: DRIFT_TEMPLATE,
    bounds: { minX: 0, minY: 0, maxX: size - 1, maxY: size - 1 },
    spawn: { x: dockX + 0.5, y: middle + 0.5, h: FEET_H },
    grid: setBlocks(EMPTY_GRID, changes),
    tileEntities,
    drops: [],
    nextDropId: 1,
    breaking: new Map(),
    pausedAt: tick,
    drift: drift.id,
  };
}

/**
 * At 6:00 (6.7): a drifting island whose days are over leaves, setting anyone
 * on it down at home with its loose drops in the lost and found. Then, when no
 * drift is in home's region, one may come by the day's wind, drawn from the
 * day and not the world's dice (as the wind is, D-155).
 */
export function driftMorning(draft: Draft): void {
  const day = draft.clock.day;
  for (const drift of draft.drifting) {
    if (drift.leavesDay <= day) driftLeaves(draft, drift);
  }
  const region = draft.lookups.region(draft.sky.region);
  if (!region || region.drift.length === 0) return;
  if (draft.drifting.some((one) => one.region === region.id)) return;
  const rules = draft.balance.sky;
  const chance = rules.driftChance[windOf(draft, draft.balance)];
  const roll = (salt: string) => (hashOf(`drift:${salt}:${day}:${region.id}`) % 10000) / 10000;
  if (roll("comes") >= chance) return;
  const kind = pickWeighted(region.drift, roll("kind"));
  if (!kind) return;
  const [fewest, most] = rules.driftDays;
  const days = fewest + Math.floor(roll("days") * (most - fewest + 1));
  const drift: Drifting = {
    id: `d${day}`,
    kind,
    seed: hashOf(`drift:seed:${day}:${region.id}`),
    region: region.id,
    leavesDay: day + days,
  };
  draft.drifting = [...draft.drifting, drift];
  draft.out.push({ type: "drifting", id: drift.id, kind, region: region.id });
}

export function driftLeaves(draft: Draft, drift: Drifting): void {
  draft.drifting = draft.drifting.filter((one) => one.id !== drift.id);
  const zone = draft.zone(driftZoneId(drift.id));
  const home = draft.zone(HOME_ZONE);
  if (zone && home) {
    for (const player of draft.sortedPlayers(zone.id)) {
      moveToZone(draft, without(player), { zoneId: HOME_ZONE, ...home.spawn });
    }
    for (const drop of zone.drops) {
      const left = keepSafe(draft, home, drop.stack);
      if (left > 0) {
        home.spawnDrops([{ ...drop.stack, count: left }], home.spawn.x, home.spawn.y, home.spawn.h);
      }
    }
    const dock = dockIn(zone);
    for (const boat of dock ? boatsAt(dock) : []) returnBoat(draft, boat.home);
    draft.removeZone(zone.id);
  }
  draft.out.push({ type: "driftLeft", id: drift.id });
}
