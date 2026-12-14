import {
  HOME_ZONE,
  DISTRICT_KINDS,
  type DistrictKind,
  type WorkshopKind,
  balance,
  content,
  type CookNeed,
  type PlotFeatureId,
  type PodOutcomeId,
  type RecipeId,
  type VillagerId,
  type ItemId,
  type WeatherId,
  type AspectId,
  constellationDef,
  glyphDef,
  familiarDef,
  glyphsOf,
  perkOf,
} from "@azalea/content";
import { isCostume } from "@azalea/content";
import {
  CREATURE_ACTIONS,
  FACINGS,
  lineCode,
  PLAYER_ACTIONS,
  PROTOCOL_VERSION,
  RATE_CLASS,
  codeOf,
  parseClientMessage,
  type Appearance,
  keepKnownBindings,
  type ChatLine,
  type ClientMessage,
  type DailyRequest,
  type DungeonView,
  type SkyView,
  type VoyageView,
  type EddyView,
  type Facing,
  type MachineView,
  type Merit,
  type FestivalView,
  type Order,
  type MapPin,
  type VillagerJob,
  type DistrictView,
  type ProjectState as ProjectStateView,
  type AwaySummary,
  type PlayerPresence,
  type PublicTileEntity,
  type RateClass,
  type RejectReason,
  type ServerMessage,
  type Vitals,
  type BrewBookView,
  type GhostView,
  packStatuses,
} from "@azalea/protocol";
import {
  SIM_TICK_MS,
  SIM_TICK_RATE,
  bodyAt,
  catchUp,
  chunkCoord,
  chunkKey,
  createPlayer,
  createRng,
  districtsView,
  isWorkshopKind,
  jobLevels,
  filterText,
  ghostMissing,
  readBlueprint,
  stateSource,
  turnedSize,
  moveConfig,
  standsAt,
  stepGame,
  ticks,
  viewZone,
  completionOf,
  gameLookups,
  type Cell,
  type DraughtsSeat,
  type FishingNews,
  type GameAction,
  type GameEvent,
  type BlockFacing,
  type ContraptionState,
  type GameState,
  type ItemStack,
  type Player,
  type Rng,
  type TileEntity,
  windOf,
  EDDY_RUN,
  markedSpot,
  type SignalSettings,
  type OwnBlueprint,
  callingsOf,
  researchOf,
  xpToRank,
  isYoung,
} from "@azalea/sim";
import { migrateCharacter, migrateTileEntity, migrateWorldState } from "./migrations/index";
import { cartRecords } from "./cartSync";
import { DEV_KITS, devKit } from "./devKits";
import { TokenBucket } from "./rateLimiter";
import {
  chunkBytes,
  chunksOf,
  entitiesInChunk,
  savedEntity,
  NEW_WORLD_REST,
  gameFromSave,
  newGame,
  restOf,
  worldStateOf,
  type CharacterState,
  type SaveDelta,
  type SavedCharacter,
  type WorldRest,
} from "./save";
import { isBlueprintCode, type Storage } from "./storage";
import type {
  SyncAnimal,
  SyncBug,
  SyncCreature,
  SyncDrop,
  SyncPlayer,
  SyncVillager,
  Transport,
} from "./transport";

/** The way an aim mostly points, as a facing. */
function facingOf(aim: { dx: number; dy: number }): Facing {
  if (Math.abs(aim.dx) > Math.abs(aim.dy)) return aim.dx < 0 ? "left" : "right";
  return aim.dy < 0 ? "up" : "down";
}

/** After a stall, run at most this many catch-up ticks per advance and drop the rest. */
export const MAX_CATCH_UP_TICKS = 10;

const VALUES = { content, balance };
const LOOKUPS = gameLookups(content);
const MOVE = moveConfig(balance);
/** Ticks between two syncs of the shared state. */
const SYNC_EVERY = Math.max(1, Math.round(SIM_TICK_RATE / balance.net.patchHz));
/** A character counts as walking for this many ticks after its last moving input. */
const WALK_TICKS = 3;
/** Where new characters are tried, east and west of the spawn point, until one is free. */
const SPAWN_NUDGES = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1];

export interface WorldHostOptions {
  worldId: string;
  transport: Transport;
  storage: Storage;
  /** Seed for a world that has never been saved. */
  seed: number;
  /** Current time in milliseconds, from whoever drives the host. The host never reads a clock. */
  nowMs: number;
  /** Told about every save that fails. The host retries on its own. */
  onSaveError?: (error: unknown) => void;
  /** Dev tools (D-086): honor `dev` messages. Off unless the server is set to allow them. */
  devTools?: boolean;
}

export interface JoinRequest {
  sessionId: string;
  profileId: string;
  name: string;
  isGuest: boolean;
  /** The world's owner, as the server's members list says (v0.4, call 26). Missing: not the owner. */
  owner?: boolean;
  /** As claimed by the client. Checked, never trusted. */
  protocolVersion: unknown;
}

export type JoinResult = { ok: true } | { ok: false; reason: RejectReason };

interface Session {
  presence: PlayerPresence;
  buckets: Record<RateClass, TokenBucket>;
  /** Chunks this player has asked for, as `zone|cx,cy`. Deltas go only to these. */
  chunks: Set<string>;
  /** Movement time this player may still spend, in milliseconds (7.5). */
  credit: number;
  creditAtMs: number;
  strikes: number[];
  /** The inventory as this player last heard it, to send only what changed. */
  sentInventory: readonly (ItemStack | null)[];
  /** The weapon and accessory slots as this player last heard them (v0.4, 5.11). */
  sentWeapons: readonly (ItemStack | null)[];
  sentAccessories: readonly (ItemStack | null)[];
  sentArmor: readonly (ItemStack | null)[];
  sentCards: readonly (ItemStack | null)[];
  /** True while the thing this player has open is a machine, which has messages of its own. */
  machine: boolean;
  /** Hearts as this player last heard them. */
  sentVitals: Vitals;
  /** The round trips the client last reported, newest last, for the minigame allowance (D-079). */
  rttMs: number[];
}

/** What the host knows about a character in the world that the rules do not need. */
interface CharacterMeta {
  name: string;
  isGuest: boolean;
  appearance: Appearance;
  /** The world's owner, from the last join: may blank signs and turn the filter (call 26). */
  owner: boolean;
  lastSeq: number;
  facing: Facing;
  movedAtTick: number;
  /** Where the character stood in each of the last `reachTrailTicks` ticks (6.12). Never saved. */
  trail: { x: number; y: number; h: number }[];
}

const VITAL_KEYS = ["health", "maxHearts"] as const;

/** Hearts as a player sees them (D-087). */
function vitalsOf(player: Player): Vitals {
  return { health: Math.round(player.health), maxHearts: player.maxHearts };
}

function subscriptionKey(zoneId: string, cx: number, cy: number): string {
  return `${zoneId}|${chunkKey(cx, cy)}`;
}

function keyOfCell(zoneId: string, cell: { x: number; y: number }): string {
  return subscriptionKey(zoneId, chunkCoord(cell.x), chunkCoord(cell.y));
}

/** The way a block put down by a character looking that way faces. */
const BLOCK_FACING: Record<Facing, BlockFacing> = { up: "n", right: "e", down: "s", left: "w" };

/** A machine as the players who have it open see it, or nothing for anything else. */
function machineView(entity: TileEntity | undefined): MachineView | undefined {
  const processor = entity?.state.processor;
  if (!entity || !processor) return undefined;
  const { tank, foundry } = entity.state;
  const def = LOOKUPS.tileEntityDef(entity.def);
  const rules = def?.components.find((one) => one.kind === "foundry");
  return {
    x: entity.x,
    y: entity.y,
    z: entity.z,
    in: [...processor.in],
    out: [...processor.out],
    ...(tank ? { tank } : {}),
    ...(foundry && rules?.kind === "foundry"
      ? {
          foundry: {
            formed: foundry.formed,
            tank: foundry.tank.map((one) => ({ fluid: one.fluid, mb: one.mb })),
            capacityMb: rules.tankMb,
            // Magma burns in thirds of a millibucket: shown in whole ones.
            magmaMb: Math.floor(foundry.magmaMb),
            magmaCapacityMb: rules.magmaMb,
            melting: [...foundry.melting],
          },
        }
      : {}),
    ...(foundry?.doneAtTick != null ? { doneAtTick: foundry.doneAtTick } : {}),
    ...(processor.recipe !== null && processor.doneAtTick !== null
      ? { recipe: processor.recipe, doneAtTick: processor.doneAtTick }
      : {}),
  };
}

const isPlotFeature = (id: string): id is PlotFeatureId =>
  content.plotFeatures.some((def) => def.id === id);
const isPodOutcome = (id: string): id is PodOutcomeId =>
  content.podOutcomes.some((def) => def.id === id);
const isVillager = (id: string): id is VillagerId => content.villagers.some((def) => def.id === id);
const isDungeon = (id: string): id is DungeonView["dungeon"] =>
  content.dungeons.some((def) => def.id === id);
const isRoom = (id: string): id is DungeonView["cleared"][number] =>
  content.rooms.some((def) => def.id === id);
const isCreature = (id: string): id is DungeonView["soothed"][number] =>
  content.creatures.some((def) => def.id === id);
const isRecipe = (id: string): id is RecipeId => content.recipes.some((def) => def.id === id);

/** A record keyed by villager, with any villager the game no longer has left out. */
function byVillager<T>(
  record: Readonly<Record<string, T>> | undefined,
): Partial<Record<VillagerId, T>> {
  const kept: Partial<Record<VillagerId, T>> = {};
  for (const [id, value] of Object.entries(record ?? {})) if (isVillager(id)) kept[id] = value;
  return kept;
}

/** Today's requests as the protocol sends them (5.4). */
function requestsView(list: GameState["requests"]["list"]): DailyRequest[] {
  return list.flatMap((one) =>
    isVillager(one.villager) ? [{ ...one, villager: one.villager }] : [],
  );
}

/** The community projects as the protocol sends them (5.6). */
function projectsView(projects: GameState["projects"]): Record<string, ProjectStateView> {
  const view: Record<string, ProjectStateView> = {};
  for (const [id, one] of Object.entries(projects)) {
    view[id] = {
      ...one.at,
      rotation: one.rotation,
      mul: one.mul,
      given: { ...one.given },
      full: one.full,
      done: one.done,
    };
  }
  return view;
}

/** The villagers' jobs as the protocol sends them (6.7). */
function jobsView(game: GameState, rng: Rng): VillagerJob[] {
  const list: VillagerJob[] = [];
  // Levels, steps and the tool asked for (v0.8, call 35).
  const levels = jobLevels(game, { rng, content, balance });
  for (const [id, villager] of Object.entries(game.villagers)) {
    if (!villager.job || !isVillager(id)) continue;
    const { kind, site, chest, waiting } = villager.job;
    const level = levels[id] ?? { level: 1, steps: 0, asks: null };
    const asks = level.asks && LOOKUPS.item(level.asks) ? (level.asks as ItemId) : null;
    list.push({
      villager: id,
      kind,
      site: { ...site },
      chest: { ...chest },
      waiting,
      level: level.level,
      steps: level.steps,
      asks,
      ...(villager.job.role ? { role: villager.job.role } : {}),
    });
  }
  return list.sort((a, b) => (a.villager < b.villager ? -1 : 1));
}

/** Today's festival as the protocol sends it (6.12). */
function festivalView(festival: GameState["festival"]): FestivalView | null {
  if (!festival) return null;
  return {
    id: festival.id,
    done: [...festival.done],
    hunt: festival.hunt ? { ...festival.hunt, found: { ...festival.hunt.found } } : null,
  };
}

/** The island an `islandNews` message names. */
type IslandNewsIsland = Extract<ServerMessage, { type: "islandNews" }>["payload"]["island"];

/** An island's completion as [done, of] pairs, for the chart (5.6). */
function completionView(game: GameState, id: string): SkyView["islands"][number]["completion"] {
  const counts = completionOf(game, LOOKUPS, id);
  const pair = (part: { done: number; of: number } | undefined): [number, number] => [
    part?.done ?? 0,
    part?.of ?? 0,
  ];
  return {
    landmarks: pair(counts?.landmarks),
    chests: pair(counts?.chests),
    secrets: pair(counts?.secrets),
    camps: pair(counts?.camps),
    relics: pair(counts?.relics),
    boss: pair(counts?.boss),
  };
}

/** Where an island's map marked its chest, while it is still buried (D-186). */
function treasureView(game: GameState, id: string): [number, number] | null {
  const def = content.islands.find((one) => one.id === id);
  const state = game.islands[id];
  return (def && state ? markedSpot(def, state) : undefined) ?? null;
}

/** The sky as the protocol sends it (v0.5, 5.5 to 5.7). */
function skyView(game: GameState): SkyView {
  return {
    region: game.sky.region as SkyView["region"],
    islands: Object.entries(game.islands)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, island]) => ({
        id: id as SkyView["islands"][number]["id"],
        waystone: island.waystone,
        bossSoothed: island.bossSoothed,
        found: [...island.found],
        completion: completionView(game, id),
        treasure: treasureView(game, id),
      })),
    drifting: game.drifting.map((drift) => ({
      id: drift.id,
      kind: drift.kind as SkyView["drifting"][number]["kind"],
      region: drift.region as SkyView["region"],
      leavesDay: drift.leavesDay,
    })),
    voyage: game.sky.voyage
      ? { to: game.sky.voyage.to as SkyView["region"], arriveDay: game.sky.voyage.arriveDay }
      : null,
    song: game.sky.song === true,
  };
}

/** A voyage zone as those aboard see it (6.5), or null for any other zone. */
function voyageView(
  zoneId: string,
  zone: GameState["zones"][string] | undefined,
): VoyageView | null {
  const voyage = zone?.voyage;
  if (!zone || !voyage) return null;
  return {
    zoneId,
    to: voyage.to as VoyageView["to"],
    length: voyage.length,
    width: zone.bounds.maxX + 1,
    riders: [...voyage.riders],
    clouds: voyage.clouds.map((cloud) => ({ ...cloud })),
    pockets: voyage.pockets.map((pocket) => ({ ...pocket })),
    caught: [...voyage.caught],
  };
}

/** An Eddy run as one of its players sees it (5.10), or null for any other zone. */
function eddyView(
  game: GameState,
  zone: GameState["zones"][string] | undefined,
  profileId: string,
): EddyView | null {
  const run = zone?.eddy;
  if (!run) return null;
  return {
    depth: run.depth,
    wave: run.wave,
    waves: balance.eddy.waves,
    sec: Math.max(0, Math.ceil((run.untilTick - game.tick) / SIM_TICK_RATE)),
    tokens: run.tokens[profileId] ?? 0,
    offers: (run.offers[profileId] ?? []).map((offer) => [...offer]),
    picked: boonsHeld(game, run.eddy, profileId),
  };
}

/** The boons a player holds in their run: its modifiers and a borrowed weapon. */
function boonsHeld(game: GameState, eddy: string, profileId: string): string[] {
  const player = game.players.get(profileId);
  const def = content.eddies.find((one) => one.id === eddy);
  if (!player || !def) return [];
  return def.boons
    .filter((boon) =>
      boon.modifier
        ? player.modifiers.some((held) => held.from === "eddy" && held.id === boon.modifier)
        : boon.weapon !== undefined && player.borrowed === boon.weapon,
    )
    .map((boon) => boon.id);
}

/** The caravan docked today as the protocol sends it (5.4). */
function caravanView(caravan: GameState["caravan"]): { id: string; trades: string[] } | null {
  return caravan ? { id: caravan.id, trades: [...caravan.trades] } : null;
}

/** The island rating as the protocol sends it (6.14). */
function ratingView(rating: GameState["rating"]): GameState["rating"] {
  return { stars: rating.stars, parts: { ...rating.parts } };
}

/** Pins as the protocol sends them (call 44). */
function pinsView(pins: readonly MapPin[]): MapPin[] {
  return pins.map((one) => ({ ...one }));
}

/** The orders on the notice board as the protocol sends them (5.4). */
function ordersView(orders: GameState["orders"]): Order[] {
  return orders.map((one) => ({ ...one, given: { ...one.given } }));
}

/**
 * A character's Merit as the protocol sends it (5.5): today's milestones with
 * how far each has come since it was drawn.
 */
function meritView(game: GameState, player: Player): Merit {
  const { milestones } = player;
  return {
    merit: player.merit,
    earned: player.meritEarned,
    today: milestones.ids.flatMap((id, index) => {
      const def = LOOKUPS.milestone(id);
      const objective = def?.objective;
      if (!objective || !("count" in objective) || !("atLeast" in objective)) return [];
      const since = (game.counters[objective.count] ?? 0) - (milestones.base[index] ?? 0);
      const done = milestones.done.includes(id);
      const target = objective.atLeast;
      return [
        {
          milestone: id,
          value: done ? target : Math.max(0, Math.min(since, target)),
          target,
          done,
        },
      ];
    }),
    lifetime: player.lifetime.filter((id) => LOOKUPS.milestone(id) !== undefined),
    licenses: player.licenses.filter((id) => LOOKUPS.license(id) !== undefined),
  };
}

/** A character's callings as they are told of them (v0.7, 5.1). */
function callingsView(game: GameState, player: Player) {
  const state = callingsOf(player);
  const rules = balance.callings;
  return {
    active: state.active && LOOKUPS.calling(state.active) ? state.active : null,
    ranks: Object.entries(state.ranks)
      .filter(([id]) => LOOKUPS.calling(id) !== undefined)
      .map(([calling, one]) => ({
        calling,
        rank: one.rank,
        xp: one.xp,
        next: one.rank >= rules.maxRank ? 0 : xpToRank(one.rank, rules),
        capstoneReady: one.rank >= rules.capstoneRank && one.capstoneDay !== game.clock.day,
      })),
  };
}

/** A character's research as they are told of it (v0.7, 5.6). */
/** A character's Vitality as they are told of it (v0.9, 5.2). */
function vitalityView(player: Player) {
  const orb = player.vitality?.orb ?? 0;
  return {
    stored: Math.floor(player.vitality?.stored ?? 0),
    cap: orb > 0 ? (balance.orbs[orb - 1] ?? 0) : 0,
    heartsGiven: player.heartsGiven ?? 0,
  };
}

/** The world's golems as everyone is told of them (v0.9, 5.5). */
function golemsView(game: GameState) {
  return {
    list: (game.golems ?? []).map((one) => {
      const event = game.zones[one.zone]?.events.find((e) => e.key === `golem:${one.id}`);
      // A guard fighting beside its builder is where it fights (D-363).
      let guard: { zoneId: string; x: number; y: number; h: number; health: number } | undefined;
      for (const [zoneId, zone] of Object.entries(game.zones)) {
        const along = zone.combat?.companions.find((c) => c.villager === one.id);
        if (along) {
          const health = Math.ceil((255 * along.health) / Math.max(1, along.maxHealth));
          guard = { zoneId, x: along.x, y: along.y, h: along.h, health };
        }
      }
      const to = guard ?? one.task?.stand ?? one.at;
      return {
        id: one.id,
        by: one.by,
        body: one.body,
        job: one.job,
        power: one.power,
        zoneId: guard?.zoneId ?? one.zone,
        bench: one.bench,
        flags: [...one.flags],
        take: [...one.take],
        put: [...one.put],
        carry: [...one.carry],
        x: to.x,
        y: to.y,
        h: to.h,
        ...(one.task && event ? { arrive: Math.max(0, event.atTick - game.tick) } : {}),
        steps: one.steps,
        ...(one.why ? { why: one.why } : {}),
        ...(one.recipe ? { recipe: one.recipe } : {}),
        ...(one.card ? { card: one.card } : {}),
        ...(guard ? { health: guard.health } : {}),
        ...((one.wornDay ?? -1) >= game.clock.day ? { worn: true as const } : {}),
      };
    }),
  };
}

/** The lasting rites as everyone is told of them (v0.9, 5.2). */
function ritesView(game: GameState) {
  return {
    list: (game.rites ?? []).map((one) => ({
      zoneId: one.zone,
      x: one.at.x,
      y: one.at.y,
      z: one.at.z,
      rite: one.kind,
      by: one.by,
      paused: one.paused,
    })),
  };
}

/** A character's stargazing as they are told of it (v0.9, 5.3). */
function starsView(player: Player) {
  const stars = player.stars ?? { traced: [], xp: 0, perks: [] };
  return {
    traced: [...stars.traced],
    ...(stars.attuned ? { attuned: stars.attuned } : {}),
    xp: stars.xp,
    perks: [...stars.perks],
  };
}

/** A character's familiars as they are told of them (v0.9, 5.5). */
function familiarsView(
  player: Player,
  daily: Readonly<Record<string, number>>,
  found?: { trick: string; at?: { x: number; y: number }; aspect?: string; item?: string },
) {
  const familiars = player.familiars ?? { bound: [], active: null };
  return {
    bound: [...familiars.bound],
    active: familiars.active,
    trickReady: (daily[`familiar_trick:${player.profileId}`] ?? 0) < 1,
    ...(found ? { found } : {}),
  };
}

/** A character's charm pouch as they are told of it (v0.9, 5.2). */
function spellsView(player: Player) {
  const spells = player.spells ?? { aether: 0, max: 0, glyphs: [], kept: [] };
  return {
    aether: Math.floor(spells.aether),
    max: spells.max,
    glyphs: [...spells.glyphs],
    kept: spells.kept.map((spell) => ({
      ...spell,
      effects: spell.effects.map((one) => ({ ...one, augments: [...one.augments] })),
    })),
  };
}

function charmsView(player: Player) {
  return {
    slots: [...(player.charms?.slots ?? [])],
    on: [...(player.charms?.on ?? [])],
  };
}

/** A character's cooking mastery as they are told of it (v0.8, 5.6). */
function masteryView(player: Player) {
  const known = ([id]: [string, unknown]) => LOOKUPS.cookRecipe(id) !== undefined;
  return {
    cooks: Object.fromEntries(Object.entries(player.mastery ?? {}).filter(known)),
    signatures: Object.fromEntries(Object.entries(player.signatures ?? {}).filter(known)),
  };
}

function researchView(player: Player) {
  const state = researchOf(player);
  return {
    points: Object.fromEntries(
      Object.entries(state.points).filter(([id, n]) => LOOKUPS.aspect(id) !== undefined && n > 0),
    ),
    known: state.known.filter((id) => LOOKUPS.research(id) !== undefined),
    scanned: [...state.scanned],
  };
}

/** A saved character's research, keeping only aspects and entries still in the game. */
function savedResearch(saved: NonNullable<Player["research"]>): NonNullable<Player["research"]> {
  return {
    points: Object.fromEntries(
      Object.entries(saved.points).filter(([id]) => LOOKUPS.aspect(id) !== undefined),
    ),
    known: saved.known.filter((id) => LOOKUPS.research(id) !== undefined),
    scanned: [...saved.scanned],
  };
}

/** A saved character's callings, keeping only those still in the game. */
function savedCallings(saved: NonNullable<Player["callings"]>): NonNullable<Player["callings"]> {
  const ranks = Object.fromEntries(
    Object.entries(saved.ranks).filter(([id]) => LOOKUPS.calling(id) !== undefined),
  );
  const active = saved.active && ranks[saved.active] ? saved.active : null;
  return { ...saved, active, ranks };
}

/** A character's pet as they are told of it (call 24). */
function petView(player: Player) {
  const { pet } = player;
  return pet ? { species: pet.species, name: pet.name, bag: [...pet.bag] } : null;
}

/** A saved pet, if its kind is still in the game, with the pup's bag at its size (5.9). */
function savedPet(saved: Player["pet"] | undefined): Player["pet"] {
  const def = saved ? LOOKUPS.pet(saved.species) : undefined;
  if (!saved || !def) return null;
  const size = def.perk === "carry" ? (def.slots ?? 0) : 0;
  const bag = Array.from({ length: size }, (_, slot) => saved.bag[slot] ?? null);
  return { species: def.id, name: saved.name, bag };
}

/** A seat at a game table as the protocol sends it. */
function seatView(seat: DraughtsSeat | null): { profileId: string } | { villager: string } | null {
  if (!seat) return null;
  return seat.profileId ? { profileId: seat.profileId } : { villager: seat.villager ?? "" };
}

/** A tile entity as everyone may see it: what a container or a machine holds is left out (3.3). */
/** A contraption as clients see it: its glue, and what is moving without its timers or contents. */
function publicContraption(state: ContraptionState) {
  const cells = (list: readonly { x: number; y: number; z: number }[]) =>
    list.map(({ x, y, z }) => ({ x, y, z }));
  const { moving } = state;
  return {
    glued: cells(state.glued),
    out: state.out,
    ...(moving
      ? {
          moving: {
            cells: moving.cells.map((one) => ({
              x: one.x,
              y: one.y,
              z: one.z,
              block: one.block,
              entity: one.entity
                ? {
                    def: one.entity.def,
                    ...(one.entity.state.facing ? { facing: one.entity.state.facing } : {}),
                  }
                : null,
            })),
            dx: moving.dx,
            dy: moving.dy,
            dz: moving.dz,
            turn: moving.turn,
            startTick: moving.startTick,
            endTick: moving.endTick,
          },
        }
      : {}),
  };
}

const isDistrictKind = (kind: string): kind is DistrictKind =>
  (DISTRICT_KINDS as readonly string[]).includes(kind);

/** Item counts the protocol can carry: known item ids only. */
const itemCounts = (counts: Readonly<Record<string, number>>): Record<ItemId, number> =>
  Object.fromEntries(
    Object.entries(counts).filter(([id]) => LOOKUPS.item(id) !== undefined),
  ) as Record<ItemId, number>;

/** A workshop sign as the protocol sends it (v0.8, 5.7). */
function workshopView(shop: NonNullable<TileEntity["state"]["workshop"]>) {
  const kind = shop.kind as WorkshopKind;
  return {
    kind,
    ...(shop.first ? { first: shop.first } : {}),
    ...(shop.ledger
      ? {
          ledger: {
            day: shop.ledger.day,
            made: itemCounts(shop.ledger.made),
            used: itemCounts(shop.ledger.used),
          },
        }
      : {}),
  };
}

export function publicEntity(entity: TileEntity): PublicTileEntity {
  const { accumulator, growable, processor, tank, generator, door, container, planter } =
    entity.state;
  const {
    helper,
    upkeep,
    foundry,
    faucet,
    cooking,
    drawer,
    fixture,
    cafe,
    sign,
    dye,
    draughts,
    hive,
    banner,
    workshop,
  } = entity.state;
  const { facing, branch, torque, store, belt, contraption, spark, wires, cards, sides, filter } =
    entity.state;
  const { priority, transit, valveShut, pumping, craftRecipe, signal, signalSet, played } =
    entity.state;
  return {
    def: entity.def,
    x: entity.x,
    y: entity.y,
    z: entity.z,
    state: {
      ...(accumulator
        ? {
            accumulator: {
              units: accumulator.units,
              working: accumulator.readyAtTick !== null,
              hasOutput: accumulator.output !== null,
            },
          }
        : {}),
      ...(growable ? { growable } : {}),
      ...(processor
        ? {
            processor: {
              working: processor.recipe !== null,
              hasOutput: processor.out.some((stack) => stack !== null),
            },
          }
        : {}),
      ...(tank ? { tank } : {}),
      ...(generator
        ? {
            generator: {
              count: (container?.slots ?? []).reduce((sum, stack) => sum + (stack?.count ?? 0), 0),
            },
          }
        : {}),
      ...(door ? { door } : {}),
      // A dock says how many sky-boats wait at it, so a player can sit in one (5.5).
      ...(entity.state.dock && entity.state.dock.boats.length > 0
        ? { boats: entity.state.dock.boats.length }
        : {}),
      // A dungeon piece shows only its look: its lock and pair stay on the host.
      ...(fixture
        ? {
            fixture: {
              look: fixture.look,
              ...(fixture.opened ? { opened: [...fixture.opened] } : {}),
            },
          }
        : {}),
      ...(helper !== undefined ? { helper: helper ? { id: helper.id } : null } : {}),
      ...(upkeep ? { upkeep: { napping: upkeep.napping } } : {}),
      ...(foundry
        ? { foundry: { formed: foundry.formed, working: foundry.doneAtTick !== null } }
        : {}),
      ...(faucet ? { faucet } : {}),
      ...(cooking ? { cooking: { doneAtTick: cooking.doneAtTick } } : {}),
      ...(drawer ? { drawer: { item: drawer.item, count: drawer.count } } : {}),
      ...(cafe
        ? {
            cafe: {
              open: cafe.openUntil !== null,
              guests: cafe.guests.map((guest) => ({
                ...guest.table,
                villager: guest.villager,
                dish: guest.dish,
                ...(guest.critic ? { critic: true as const } : {}),
              })),
              ...(cafe.plates && cafe.plates.length > 0
                ? { plates: cafe.plates.map((one) => ({ x: one.x, y: one.y, z: one.z })) }
                : {}),
            },
          }
        : {}),
      ...(planter !== undefined
        ? { planter: planter ? { species: planter.species, ready: planter.ready } : null }
        : {}),
      // Who wrote a sign stays on the host.
      ...(sign ? { sign: { lines: [...sign.lines] } } : {}),
      ...(dye ? { dye } : {}),
      ...(banner && isDistrictKind(banner) ? { banner } : {}),
      ...(workshop && isWorkshopKind(workshop.kind) ? { workshop: workshopView(workshop) } : {}),
      ...(hive ? { hive: { ...hive, cycles: Math.max(0, hive.cycles) } } : {}),
      // Torque (v0.5): the way a belt faces, its share, a flywheel's fill and what a belt carries.
      ...(facing ? { facing } : {}),
      ...(branch ? { branch } : {}),
      ...(torque ? { torque: { share: Math.min(1, Math.max(0, torque.share)) } } : {}),
      ...(store
        ? {
            store: {
              stored: Math.max(0, store.stored),
              rate: store.rate,
              ...(store.rate !== 0 && store.at !== undefined ? { at: store.at } : {}),
            },
          }
        : {}),
      ...(belt
        ? { belt: { items: belt.items.map((stack) => ({ item: stack.item, count: stack.count })) } }
        : {}),
      ...(contraption ? { contraption: publicContraption(contraption) } : {}),
      // Spark (v0.6): a piece's share and a connector's wires (6.1, 6.2).
      ...(spark ? { spark: { share: Math.min(1, Math.max(0, spark.share)) } } : {}),
      ...(wires?.length ? { wires: wires.map(({ x, y, z }) => ({ x, y, z })) } : {}),
      // Nectar (v0.7): a piece's share, a flower's output and a spreader's target (6.2).
      ...(entity.state.nectar
        ? {
            nectar: {
              share: Math.min(1, Math.max(0, entity.state.nectar.share)),
              ...(entity.state.nectar.gives !== undefined
                ? { gives: Math.round(Math.max(0, entity.state.nectar.gives) * 100) / 100 }
                : {}),
            },
          }
        : {}),
      ...(entity.state.brew
        ? {
            brew: {
              stirs: entity.state.brew.stirs,
              ...(entity.state.brew.last
                ? {
                    last: {
                      ...entity.state.brew.last,
                      slots: [...entity.state.brew.last.slots],
                      marks: [...entity.state.brew.last.marks],
                    },
                  }
                : {}),
            },
          }
        : {}),
      ...(entity.state.ritual
        ? {
            ritual: {
              recipe: entity.state.ritual.recipe,
              left: Math.ceil(Math.max(0, entity.state.ritual.left) / SIM_TICK_RATE),
              paused: entity.state.ritual.paused,
              ...(entity.state.ritual.instability !== undefined
                ? { instability: entity.state.ritual.instability }
                : {}),
            },
          }
        : {}),
      // A museum display's thing (v0.8, 5.10).
      ...(entity.state.display ? { display: { item: entity.state.display.item as ItemId } } : {}),
      // A Vitality Font (v0.9, 5.2).
      ...(entity.state.font
        ? {
            font: {
              vt: Math.floor(entity.state.font.vt),
              tier: entity.state.font.tier,
              ...(entity.state.font.cap !== undefined ? { cap: entity.state.font.cap } : {}),
              ...(entity.state.font.lacks !== undefined ? { lacks: entity.state.font.lacks } : {}),
            },
          }
        : {}),
      // A spell turret's timer (v0.9, 5.4).
      ...(entity.state.turret ? { turret: entity.state.turret.every } : {}),
      // A starlight store's Starlight (v0.9, 5.3).
      ...(entity.state.starlight &&
      entity.def !== "te.collector_crystal" &&
      entity.def !== "te.star_lens"
        ? { starlight: Math.floor(entity.state.starlight.stored) }
        : {}),
      // An aspect jar (v0.7, 5.6).
      ...(entity.state.jar && entity.state.jar.count > 0
        ? { jar: { aspect: entity.state.jar.aspect as AspectId, count: entity.state.jar.count } }
        : {}),
      ...(entity.state.bound
        ? { bound: { x: entity.state.bound.x, y: entity.state.bound.y, z: entity.state.bound.z } }
        : {}),
      // A multiblock other than the Foundry while it stands (v0.6, 5.6).
      ...(entity.state.formed ? { formed: true as const } : {}),
      // A machine's cards and sides (v0.6, 6.3), for its screen.
      ...(cards
        ? { cards: cards.map((stack) => (stack ? { item: stack.item, count: stack.count } : null)) }
        : {}),
      ...(sides?.length === 4 ? { sides: [...sides] } : {}),
      // A duct end's priority and what an extractor is sending (v0.6, 6.4).
      ...(priority ? { priority } : {}),
      ...(transit?.length ? { transit: transit.length } : {}),
      ...(valveShut ? { valveShut: true as const } : {}),
      ...(pumping ? { pumping: true as const } : {}),
      ...(craftRecipe ? { craftRecipe } : {}),
      ...(signal && signal.value > 0 ? { signal: signal.value } : {}),
      ...(signalSet ? { signalSet: publicSettings(signalSet) } : {}),
      ...(played ? { played } : {}),
      ...(entity.state.switchedOff ? { switchedOff: true as const } : {}),
      ...(entity.state.stationName ? { stationName: entity.state.stationName } : {}),
      ...(entity.state.charging ? { charging: true as const } : {}),
      ...(entity.state.red ? { red: true as const } : {}),
      ...(filter ? { filter: { items: [...filter.items], allow: filter.allow } } : {}),
      ...(draughts
        ? {
            draughts: {
              board: [...draughts.board],
              seats: [seatView(draughts.seats[0]), seatView(draughts.seats[1])],
              turn: draughts.turn,
              quiet: draughts.quiet,
              result: draughts.result,
              last: draughts.last ? [...draughts.last] : null,
            },
          }
        : {}),
    },
  };
}

/** A sensor's or gate's settings as the client sees them (v0.6, 5.5). */
function publicSettings(set: SignalSettings): NonNullable<PublicTileEntity["state"]["signalSet"]> {
  const { hours, item, weather, ...rest } = set;
  return {
    ...rest,
    ...(hours ? { hours: [hours[0], hours[1]] } : {}),
    ...(item ? { item: item as ItemId } : {}),
    ...(weather ? { weather: weather as WeatherId } : {}),
  };
}

/** The weather as the welcome sends it: today, the drift, and the wind and forecast of v0.5. */
function welcomeWeather(weather: GameState["weather"]) {
  const { today, current, wind, forecast } = weather;
  return {
    today,
    current,
    ...(wind ? { wind } : {}),
    ...(forecast
      ? { forecast: forecast.map((day) => ({ weather: day.weather, wind: day.wind })) }
      : {}),
  };
}

/** Trims a chat line and drops control characters (7.6). */
function cleanChat(text: string): string {
  let clean = "";
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 32 && code !== 127) clean += char;
  }
  return clean.trim();
}

/**
 * Runs one world: owns its state, steps the simulation at a fixed rate,
 * validates what players send, tells them what changed, and saves. It knows
 * nothing about Colyseus or Postgres. Those sit behind Transport and Storage,
 * so the same host runs on the server and in an offline worker.
 */
/** A kept blueprint as its owner's list sends it, its size copied out of the readonly state. */
function ownBlueprintView(one: OwnBlueprint): {
  code: string;
  name: string;
  size?: [number, number, number];
} {
  return {
    code: one.code,
    name: one.name,
    ...(one.size ? { size: [one.size[0], one.size[1], one.size[2]] } : {}),
  };
}

/**
 * A boss that shifts (the Fallen Star, v0.9, 5.8): the constellation of its
 * set, then `|` and the one it opened as `id@untilTick`. Empty for any other.
 */
function skyOfCreature(creature: {
  readonly def: string;
  readonly shift?: number;
  readonly open?: { readonly constellation: string; readonly untilTick: number } | null;
}): string {
  if (creature.shift === undefined) return "";
  const def = content.creatures.find((one) => one.id === creature.def);
  const set = def && "shifts" in def ? def.shifts?.sets[creature.shift] : undefined;
  const open = creature.open ? `${creature.open.constellation}@${creature.open.untilTick}` : "";
  return `${set?.constellation ?? ""}|${open}`;
}

export class WorldHost {
  private readonly sessions = new Map<string, Session>();
  /** The session playing each character. A character with none is waiting out a disconnect. */
  private readonly sessionOf = new Map<string, string>();
  /** The districts last sent, to send them again only when they change (v0.8, 5.8). */
  private districtsSent = "";

  /** Home's districts as the protocol sends them. */
  private districtsNow(): DistrictView[] {
    return districtsView(this.game, { rng: this.rng, content, balance }).map((one) => ({ ...one }));
  }
  /** What the last refused step said a kitchen lacks, sent beside a `missing` refusal. */
  private missing: readonly CookNeed[] | undefined;
  private readonly metas = new Map<string, CharacterMeta>();
  /** Characters whose player dropped, and when they give up waiting. */
  private readonly away = new Map<string, number>();
  /** Characters that have left the world and are not saved yet. */
  private readonly parked = new Map<string, CharacterState>();
  private readonly dirtyChunks = new Set<string>();
  private readonly dirtyEntityChunks = new Set<string>();
  private readonly rng: Rng;
  private lastAdvanceMs: number;
  private accumulatorMs = 0;
  private stopped = false;

  private nextSaveAtMs: number;
  private saving: Promise<boolean> | null = null;
  private failingSinceMs: number | null = null;
  private retryDelayMs = 0;
  private troubleTold = false;
  /** What the island did while it was empty, and until when to tell whoever joins. */
  private awayNote: { summary: AwaySummary; untilMs: number } | null = null;
  /** The sky as clients last heard it, so a change is sent once (v0.5, 7.2). */
  private sentSky: Pick<GameState, "islands" | "drifting"> & { sky: GameState["sky"] | null } = {
    sky: null,
    islands: {},
    drifting: [],
  };
  /** The sky view last sent, to send its completion counts only when they change. */
  private sentSkyJson = "";
  /** Where each character was last told they sit in a boat, "" for nowhere (5.5). */
  private sentAboard = new Map<string, string>();

  private constructor(
    private readonly options: WorldHostOptions,
    private game: GameState,
    private readonly seed: number,
    rngState: number,
    private readonly chat: ChatLine[],
    /** What later stages of v0.2 will run. Carried from load to save until then. */
    private rest: WorldRest,
  ) {
    this.rng = createRng(rngState);
    this.lastAdvanceMs = options.nowMs;
    this.nextSaveAtMs = options.nowMs + balance.world.saveIntervalSec * 1000;
    this.sentSky = { sky: game.sky, islands: game.islands, drifting: game.drifting };
    this.sentSkyJson = JSON.stringify(skyView(game));
  }

  /** Loads the world from storage, or starts a new one if it has never been saved. */
  static async create(options: WorldHostOptions): Promise<WorldHost> {
    const saved = await options.storage.loadWorld(options.worldId);
    const chat = await options.storage.loadChat(options.worldId, balance.chat.historyOnJoin);
    if (!saved) {
      const seed = options.seed >>> 0;
      const host = new WorldHost(options, newGame(VALUES), seed, seed, chat, NEW_WORLD_REST);
      host.markAllDirty();
      return host;
    }
    const state = migrateWorldState(saved.state);
    const tileEntities = saved.tileEntities.map(migrateTileEntity);
    const game = gameFromSave({ ...saved, state, tileEntities }, VALUES);
    const host = new WorldHost(options, game, state.seed, state.rngState, chat, restOf(state));
    // Machines find their timers again, and anything from before a rule existed catches up.
    host.apply({ type: "refresh" });
    // An older save had no island: the one just made for it needs writing.
    if (saved.chunks.length === 0) host.markAllDirty();
    return host;
  }

  get worldId(): string {
    return this.options.worldId;
  }

  get tick(): number {
    return this.game.tick;
  }

  /** Connected players. A character waiting out a disconnect does not count. */
  get playerCount(): number {
    return this.sessions.size;
  }

  players(): PlayerPresence[] {
    return [...this.sessions.values()].map((s) => s.presence);
  }

  /** Sets the hour of today. For local tools and the smoke test, never for players. */
  setHour(hour: number): void {
    const { dayStartHour, ticksPerHour } = balance.time;
    this.apply({ type: "setClock", tickOfDay: Math.round((hour - dayStartHour) * ticksPerHour) });
  }

  /** Turns the weather. For local tools and the smoke test, never for players. */
  setWeather(weather: string, current?: number): void {
    this.apply({ type: "setWeather", weather, ...(current !== undefined ? { current } : {}) });
  }

  /**
   * Marks quests done, with every quest they need, as if their objectives had
   * held. For local tools and the smoke test (a prepared island), never for players.
   */
  finishQuests(quests: readonly string[], flags: readonly string[] = []): void {
    this.apply({ type: "finishQuests", quests, flags });
  }

  /** A dev tool (D-086), only on a world whose server allows them. */
  private dev(sessionId: string, profileId: string, payload: ClientPayload<"dev">): void {
    const { seq } = payload;
    const refuse = (reason: RejectReason) => this.refuse(sessionId, reason, seq);
    if (this.options.devTools !== true) return refuse("not_allowed");
    const act = (action: GameAction) => {
      const reject = this.apply(action);
      if (reject) refuse(reject);
    };
    switch (payload.do) {
      case "kit": {
        const kit = devKit(payload.kit);
        if (!kit) return refuse("not_allowed");
        if (kit.quests || kit.flags) this.finishQuests(kit.quests ?? [], kit.flags ?? []);
        if (kit.hour !== undefined) this.setHour(kit.hour);
        if (kit.dawn) {
          const { hoursPerDay, ticksPerHour } = balance.time;
          this.apply({ type: "setClock", tickOfDay: hoursPerDay * ticksPerHour - 1 });
        }
        if (kit.weather !== undefined) this.setWeather(kit.weather);
        if (kit.region !== undefined) this.apply({ type: "setRegion", region: kit.region });
        if (kit.items.length > 0) act({ type: "devGive", profileId, items: kit.items });
        if (kit.callings) act({ type: "devCallings", profileId, ...kit.callings });
        if (kit.research) act({ type: "devResearch", profileId, entries: kit.research });
        if (kit.counts) this.apply({ type: "devCount", counts: kit.counts });
        return;
      }
      case "give":
        if (!LOOKUPS.item(payload.item)) return refuse("not_allowed");
        return act({
          type: "devGive",
          profileId,
          items: [{ item: payload.item, count: payload.count }],
        });
      case "hour":
        return this.setHour(payload.hour);
      case "weather":
        return this.setWeather(payload.weather);
      case "pels":
        return act({ type: "devPels", profileId, pels: payload.pels });
      case "creature": {
        const player = this.game.players.get(profileId);
        if (!player) return refuse("not_allowed");
        const { body, aim } = player;
        return act({
          type: "spawnCreature",
          zoneId: player.zoneId,
          creature: payload.creature,
          x: payload.x ?? body.x + aim.dx * 2,
          y: payload.y ?? body.y + aim.dy * 2,
          h: body.h,
        });
      }
    }
  }

  /** The live game, for tests and tools. Never change it. */
  get state(): GameState {
    return this.game;
  }

  // Joining and leaving (section 8)

  /** A player asks to enter the world. Membership is checked before this, by the server. */
  async join(request: JoinRequest, nowMs: number): Promise<JoinResult> {
    if (this.stopped) return { ok: false, reason: "not_allowed" };
    if (request.protocolVersion !== PROTOCOL_VERSION) {
      return { ok: false, reason: "protocol_mismatch" };
    }
    if (this.sessions.has(request.sessionId)) return { ok: false, reason: "not_allowed" };
    const { profileId } = request;

    let saved: SavedCharacter | null = null;
    if (!this.game.players.has(profileId)) {
      saved =
        this.parked.get(profileId) ??
        (await this.options.storage.loadCharacter(this.options.worldId, profileId));
      if (this.stopped) return { ok: false, reason: "not_allowed" };
      if (this.sessions.has(request.sessionId)) return { ok: false, reason: "not_allowed" };
    }

    // One body per profile: a second tab or device takes over from the first.
    const previous = this.sessionOf.get(profileId);
    // A takeover by another tab is not news. A first arrival or a return is.
    const arriving = previous === undefined;
    if (previous !== undefined) {
      this.options.transport.close(previous, "signed_in_elsewhere");
      this.sessions.delete(previous);
      this.sessionOf.delete(profileId);
    }
    if (this.sessions.size >= balance.world.maxMembers) return { ok: false, reason: "world_full" };

    const wasEmpty = this.sessions.size === 0;
    if (wasEmpty) this.wake(nowMs);
    // Paid by the join below, and told to the player once they have a session.
    const owed = this.game.players.has(profileId) ? undefined : this.game.unpaid[profileId];
    if (!this.game.players.has(profileId)) {
      const meta: CharacterMeta = {
        name: request.name,
        isGuest: request.isGuest,
        // A new character gets a look of its own. It can be changed at any time.
        appearance: saved?.appearance ?? { hair: this.rng.int(0, 2), outfit: this.rng.int(0, 2) },
        owner: request.owner === true,
        lastSeq: 0,
        facing: "down",
        movedAtTick: -WALK_TICKS - 1,
        trail: [],
      };
      this.metas.set(profileId, meta);
      this.parked.delete(profileId);
      // A costume for Hollow Eve's treats is read from the look the host keeps (v0.9, 5.10).
      const joining = this.playerFrom(profileId, saved);
      this.apply({
        type: "join",
        player: { ...joining, costume: isCostume(meta.appearance) },
      });
    }
    const meta = this.metas.get(profileId);
    const player = this.game.players.get(profileId);
    if (!meta || !player) return { ok: false, reason: "not_allowed" };
    meta.name = request.name;
    meta.isGuest = request.isGuest;
    meta.owner = request.owner === true;
    this.away.delete(profileId);

    if (wasEmpty) {
      // The world was asleep. It resumes from the tick it stopped at, owing no time.
      this.lastAdvanceMs = nowMs;
      this.accumulatorMs = 0;
    }

    const presence: PlayerPresence = {
      sessionId: request.sessionId,
      profileId,
      name: request.name,
      isGuest: request.isGuest,
    };
    const rates = balance.net.rates;
    const bucket = (rate: RateClass) =>
      new TokenBucket(rates[rate].burst, rates[rate].perSec, nowMs);
    this.sessions.set(request.sessionId, {
      presence,
      buckets: {
        move: bucket("move"),
        action: bucket("action"),
        chunks: bucket("chunks"),
        chat: bucket("chat"),
        minigame: bucket("minigame"),
        build: bucket("build"),
      },
      chunks: new Set(),
      credit: balance.net.inputCreditCapMs,
      creditAtMs: nowMs,
      strikes: [],
      sentInventory: player.inventory,
      sentWeapons: player.weapons,
      sentAccessories: player.accessories,
      sentArmor: player.armor,
      sentCards: player.backpackCards ?? [],
      sentVitals: vitalsOf(player),
      machine: false,
      rttMs: [],
    });
    this.sessionOf.set(profileId, request.sessionId);
    if (arriving) this.announce(profileId, "join", nowMs);

    const zone = this.game.zones[player.zoneId];
    const away = this.awayNote && nowMs <= this.awayNote.untilMs ? this.awayNote.summary : null;
    this.options.transport.send(request.sessionId, {
      type: "welcome",
      payload: {
        protocolVersion: PROTOCOL_VERSION,
        sessionId: request.sessionId,
        profileId,
        worldId: this.options.worldId,
        zoneId: player.zoneId,
        bounds: zone?.bounds ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 },
        tick: this.game.tick,
        devTools:
          this.options.devTools === true
            ? { kits: DEV_KITS.map(({ id, label }) => ({ id, label })) }
            : null,
        character: {
          inventory: [...player.inventory],
          weapons: [...player.weapons],
          accessories: [...player.accessories],
          armor: [...player.armor],
          selected: player.selected,
          appearance: meta.appearance,
          activity: player.activity,
          ...vitalsOf(player),
          pels: player.pels,
          journal: [...player.journal],
          cookbook: [...player.cookbook],
          backpack: player.backpack,
          backpackCards: [...(player.backpackCards ?? [])],
          catches: { ...player.catches },
          bindings: { ...player.bindings },
          combatMode: player.combatMode,
          friendship: Object.fromEntries(
            Object.entries(byVillager(player.friendship)).map(([id, one]) => [
              id,
              { ...one, scenes: [...one.scenes] },
            ]),
          ),
          chains: byVillager(player.chains),
        },
        requests: requestsView(this.game.requests.list),
        merit: meritView(this.game, player),
        locker: [...player.locker],
        pet: petView(player),
        callings: callingsView(this.game, player),
        research: researchView(player),
        mastery: masteryView(player),
        projects: projectsView(this.game.projects),
        jobs: jobsView(this.game, this.rng),
        districts: this.districtsNow(),
        orders: ordersView(this.game.orders),
        pins: { shared: pinsView(this.game.pins), mine: pinsView(player.mapPins) },
        festival: festivalView(this.game.festival),
        rating: ratingView(this.game.rating),
        caravan: caravanView(this.game.caravan),
        sky: skyView(this.game),
        voyage: voyageView(player.zoneId, zone),
        eddy: eddyView(this.game, zone, player.profileId),
        chat: this.chat.slice(-balance.chat.historyOnJoin),
        flags: Object.keys(this.game.flags).sort(),
        quests: {
          done: Object.keys(this.game.quests),
          claimed: [...player.claimed],
          pins: [...player.pins],
          progress: progressOf(this.game.progress),
        },
        skills: { ...player.skills },
        modifiers: [...player.modifiers],
        clock: this.game.clock,
        weather: welcomeWeather(this.game.weather),
        blooms: this.game.blooms,
        buds: this.game.buds ?? 0,
        assist: this.game.assist,
        filter: this.game.filter,
        owner: meta.owner,
        plots: Object.entries(this.game.plots).flatMap(([key, plot]) => {
          if (!plot.raised) return [];
          const [px = 0, py = 0] = key.split(",").map(Number);
          return [{ px, py, ...(plot.feature ? { feature: plot.feature } : {}) }];
        }),
        ...(away ? { away } : {}),
      },
    });
    // The world's brew book (v0.7, 6.4).
    this.options.transport.send(request.sessionId, {
      type: "brewBook",
      payload: this.brewBookView(),
    });
    // The codex and the museum (v0.8, 5.10).
    const joined = this.game.players.get(request.profileId);
    this.options.transport.send(request.sessionId, {
      type: "codex",
      payload: { entries: [...(joined?.codex ?? [])], sets: [], pels: 0 },
    });
    this.options.transport.send(request.sessionId, {
      type: "museum",
      payload: { items: [...(this.game.museum ?? [])], sets: [] },
    });
    // Heartcraft's Vitality, and the lasting rites (v0.9, 5.2).
    if (this.game.rites?.length) {
      this.options.transport.send(request.sessionId, {
        type: "rites",
        payload: ritesView(this.game),
      });
    }
    if (this.game.golems?.length) {
      this.options.transport.send(request.sessionId, {
        type: "golems",
        payload: golemsView(this.game),
      });
    }
    if (joined) {
      this.options.transport.send(request.sessionId, {
        type: "vitality",
        payload: vitalityView(joined),
      });
      if (joined.familiars) {
        this.options.transport.send(request.sessionId, {
          type: "familiars",
          payload: familiarsView(joined, this.game.daily),
        });
      }
      if (joined.spells) {
        this.options.transport.send(request.sessionId, {
          type: "spells",
          payload: spellsView(joined),
        });
      }
      if (joined.charms) {
        this.options.transport.send(request.sessionId, {
          type: "charms",
          payload: charmsView(joined),
        });
      }
      if (joined.stars) {
        this.options.transport.send(request.sessionId, {
          type: "stars",
          payload: starsView(joined),
        });
      }
    }
    // Blueprints: the world's ghosts and the character's own list (v0.6, 6.7).
    this.options.transport.send(request.sessionId, {
      type: "ghosts",
      payload: { list: this.ghostsView() },
    });
    this.options.transport.send(request.sessionId, {
      type: "blueprints",
      payload: { list: (player.blueprints ?? []).map(ownBlueprintView) },
    });
    // What the crates paid while this character was away, now in their wallet (6.9).
    if (owed) {
      this.options.transport.send(request.sessionId, {
        type: "event",
        payload: {
          kind: "payout",
          data: { pels: owed.pels, lines: owed.lines.map((line) => ({ ...line })), away: true },
        },
      });
    }
    this.sendDungeon(request.sessionId, player.zoneId);
    this.sync();
    return { ok: true };
  }

  /**
   * The world wakes for its first player after being empty: crops and
   * machines get the time it was away, up to the cap, and the calendar stays
   * where it was (banked time, D-007 and D-057).
   */
  private wake(nowMs: number): void {
    const since = this.rest.lastActiveAt;
    if (since === null) return;
    this.rest = { ...this.rest, lastActiveAt: null };
    const awayMs = Math.max(0, nowMs - since);
    const bankedMs = Math.min(awayMs, balance.bankedTime.baseCapSec * 1000);
    const count = Math.floor(bankedMs / SIM_TICK_MS);
    if (count < 1) return;
    const result = catchUp(this.game, count, { rng: this.rng, content, balance });
    this.game = result.state;
    this.route(result.events);
    this.tellAboard();
    const note = balance.away;
    if (awayMs < note.summaryAfterSec * 1000) return;
    const { grown, trees, made, caught, rainMb } = result.summary;
    this.awayNote = {
      summary: {
        awaySec: Math.floor(awayMs / 1000),
        bankedSec: Math.floor(bankedMs / 1000),
        grown: { ...grown },
        trees,
        made: { ...made },
        caught: { ...caught },
        rainMb,
      },
      untilMs: nowMs + note.summaryForSec * 1000,
    };
  }

  /**
   * A player's connection is gone. While others are here the character waits
   * for a while in case they come back. When nobody is left the world goes to
   * sleep at once: everyone still in it leaves, and it saves (rule 5, D-046).
   */
  leave(sessionId: string, nowMs: number): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    const { profileId } = session.presence;
    if (this.sessionOf.get(profileId) === sessionId) this.sessionOf.delete(profileId);

    if (this.sessions.size === 0) {
      for (const id of [...this.game.players.keys()]) this.removeCharacter(id);
      this.rest = { ...this.rest, lastActiveAt: Math.max(0, Math.floor(nowMs)) };
      this.sync();
      this.startSave(nowMs);
      return;
    }
    if (this.game.players.has(profileId) && !this.sessionOf.has(profileId)) {
      this.away.set(profileId, nowMs + balance.player.disconnectGraceSec * 1000);
    }
    if (!this.sessionOf.has(profileId)) this.announce(profileId, "leave", nowMs);
    this.sync();
  }

  /**
   * A chat line for everyone else when someone comes or goes. It is of the
   * moment: never kept in the history or saved.
   */
  private announce(profileId: string, about: "join" | "leave", nowMs: number): void {
    const name = this.metas.get(profileId)?.name;
    if (!name) return;
    const line: ChatLine = {
      from: { profileId, name },
      text: "",
      ts: Math.max(0, Math.floor(nowMs)),
      about,
    };
    for (const [sessionId, session] of this.sessions) {
      if (session.presence.profileId === profileId) continue;
      this.options.transport.send(sessionId, { type: "chat", payload: line });
    }
  }

  private removeCharacter(profileId: string): void {
    this.away.delete(profileId);
    // The rules hand back the character as it left, which `route` parks for saving.
    this.apply({ type: "leave", profileId });
  }

  /** The body and belongings a character enters the world with. */
  private playerFrom(profileId: string, stored: SavedCharacter | null): Player {
    const saved = stored ? migrateCharacter(stored) : null;
    const zoneId = saved && this.game.zones[saved.zoneId] ? saved.zoneId : HOME_ZONE;
    const zone = this.game.zones[zoneId];
    if (!zone) throw new Error(`world ${this.options.worldId} has no ${zoneId} zone`);
    const view = viewZone(zone, LOOKUPS);
    const fresh = createPlayer(profileId, zoneId, zone, balance.inventory);

    const others = [...this.game.players.values()].filter((other) => other.zoneId === zoneId);
    const free = SPAWN_NUDGES.map((dx) =>
      bodyAt(zone.spawn.x + dx, zone.spawn.y, zone.spawn.h),
    ).find(
      (body) =>
        standsAt(body, view, MOVE) &&
        !others.some((other) => Math.hypot(other.body.x - body.x, other.body.y - body.y) < 0.6),
    );
    const spawn = free ?? fresh.body;
    if (!saved) return { ...fresh, body: spawn };

    // Back where it was, unless that spot is no longer somewhere to stand.
    const body = bodyAt(saved.pos.x, saved.pos.y, saved.pos.h);
    // A backpack worn adds its slots for good (6.11).
    const size = fresh.inventory.length + (saved.backpack ? balance.storage.backpackSlots : 0);
    const inventory = Array.from({ length: size }, (_, slot) => saved.inventory[slot] ?? null);
    return {
      ...fresh,
      body: saved.zoneId === zoneId && standsAt(body, view, MOVE) ? body : spawn,
      inventory,
      selected: saved.selected,
      activity: saved.activity,
      skills: saved.skills,
      modifiers: saved.modifiers,
      // A quest that is no longer in the game is forgotten.
      claimed: saved.claimed.filter((id) => LOOKUPS.quest(id)),
      pins: saved.pins.filter((id) => LOOKUPS.quest(id)).slice(0, balance.almanac.pins),
      bed: saved.bed,
      hasSlept: saved.hasSlept,
      // A character who left while down comes back on their feet, at 1 heart (6.8).
      health: Math.max(
        Math.min(saved.health, saved.maxHearts * balance.character.hpPerHeart),
        balance.character.hpPerHeart,
      ),
      weapons: fresh.weapons.map((empty, slot) => saved.weapons[slot] ?? empty),
      accessories: fresh.accessories.map((empty, slot) => saved.accessories[slot] ?? empty),
      armor: fresh.armor.map((empty, slot) => saved.armor?.[slot] ?? empty),
      ...(saved.enchantSeed ? { enchantSeed: saved.enchantSeed } : {}),
      maxHearts: saved.maxHearts,
      pels: saved.pels,
      journal: saved.journal,
      cookbook: saved.cookbook,
      backpack: saved.backpack,
      ...(saved.backpack
        ? {
            backpackCards: Array.from(
              { length: balance.cards.backpack },
              (_, slot) => saved.backpackCards?.[slot] ?? null,
            ),
          }
        : {}),
      catches: saved.catches,
      casts: saved.casts,
      bindings: keepKnownBindings(saved.bindings),
      combatMode: saved.combatMode ?? "auto",
      mapPins: (saved.mapPins ?? []).slice(0, balance.pins.mine),
      ...(saved.blueprints?.length
        ? { blueprints: saved.blueprints.slice(0, balance.blueprints.perCharacter) }
        : {}),
      // A villager who is no longer in the game is forgotten.
      friendship: byVillager(saved.friendship),
      chains: byVillager(saved.chains),
      merit: saved.merit,
      meritEarned: saved.meritEarned,
      // A milestone that is no longer in the game is forgotten (the day's draw keeps its place).
      milestones: saved.milestones,
      lifetime: saved.lifetime.filter((id) => LOOKUPS.milestone(id)),
      licenses: saved.licenses.filter((id) => LOOKUPS.license(id)),
      locker: fresh.locker.map((empty, slot) => saved.locker[slot] ?? empty),
      // A pet that is no longer in the game is forgotten; the pup's bag keeps its size.
      pet: savedPet(saved.pet),
      ...(saved.callings ? { callings: savedCallings(saved.callings) } : {}),
      ...(saved.research ? { research: savedResearch(saved.research) } : {}),
      ...(saved.mastery ? { mastery: saved.mastery } : {}),
      ...(saved.signatures ? { signatures: saved.signatures } : {}),
      ...(saved.codex?.length ? { codex: saved.codex } : {}),
      ...(saved.vitality ? { vitality: saved.vitality } : {}),
      ...(saved.heartsGiven ? { heartsGiven: saved.heartsGiven, heartBackAt: 0 } : {}),
      // A charm no longer in the game is left out; charms come back off (v0.9, 5.2).
      ...(saved.charms
        ? {
            charms: {
              slots: saved.charms.slots.map((stack) =>
                stack && LOOKUPS.item(stack.item)?.charm ? stack : null,
              ),
              on: saved.charms.slots.map(() => false),
            },
          }
        : {}),
      // Spellweaving (v0.9, 5.4): a glyph no longer in the game is left out; the reserve is worked out again.
      ...(saved.spells
        ? {
            spells: {
              aether: saved.spells.aether,
              max: saved.spells.aether,
              glyphs: saved.spells.glyphs.filter((id) => glyphDef(id)),
              kept: saved.spells.kept.filter(
                (spell) => !glyphsOf(spell).some((id) => !glyphDef(id)),
              ),
            },
          }
        : {}),
      // Familiars (v0.9, 5.5): one no longer in the game is left out.
      ...(saved.familiars
        ? {
            familiars: {
              bound: saved.familiars.bound.filter((id) => familiarDef(id)),
              active:
                saved.familiars.active && familiarDef(saved.familiars.active)
                  ? saved.familiars.active
                  : null,
            },
          }
        : {}),
      // Stargazing (v0.9, 5.3): a constellation or perk no longer in the game is left out.
      ...(saved.stars
        ? {
            stars: {
              traced: saved.stars.traced.filter((id) => constellationDef(id)),
              ...(saved.stars.attuned && constellationDef(saved.stars.attuned)
                ? { attuned: saved.stars.attuned }
                : {}),
              xp: saved.stars.xp,
              perks: saved.stars.perks.filter((id) => perkOf(id)?.web === saved.stars?.attuned),
            },
          }
        : {}),
    };
  }

  private characterOf(player: Player, meta: CharacterMeta): CharacterState {
    return {
      profileId: player.profileId,
      name: meta.name,
      appearance: meta.appearance,
      zoneId: player.zoneId,
      // A rider is kept where their contraption sets them down (6.3).
      pos: player.riding
        ? { ...player.riding.to }
        : { x: player.body.x, y: player.body.y, h: player.body.h },
      inventory: player.inventory,
      selected: player.selected,
      activity: player.activity,
      skills: player.skills,
      // An Eddy boon is for its run only (5.10).
      modifiers: player.modifiers.filter((held) => held.from !== "eddy"),
      claimed: player.claimed,
      pins: player.pins,
      bed: player.bed,
      hasSlept: player.hasSlept,
      health: player.health,
      maxHearts: player.maxHearts,
      pels: player.pels,
      journal: player.journal,
      cookbook: player.cookbook,
      backpack: player.backpack,
      catches: player.catches,
      casts: player.casts,
      bindings: player.bindings,
      combatMode: player.combatMode,
      mapPins: player.mapPins,
      ...(player.blueprints?.length ? { blueprints: player.blueprints } : {}),
      ...(player.backpackCards ? { backpackCards: player.backpackCards } : {}),
      friendship: player.friendship,
      chains: player.chains,
      weapons: player.weapons,
      accessories: player.accessories,
      merit: player.merit,
      meritEarned: player.meritEarned,
      milestones: player.milestones,
      lifetime: player.lifetime,
      licenses: player.licenses,
      locker: player.locker,
      pet: player.pet,
      ...(player.callings ? { callings: player.callings } : {}),
      ...(player.research ? { research: player.research } : {}),
      ...(player.mastery ? { mastery: player.mastery } : {}),
      ...(player.signatures ? { signatures: player.signatures } : {}),
      ...(player.codex?.length ? { codex: player.codex } : {}),
      ...(player.vitality ? { vitality: player.vitality } : {}),
      ...(player.heartsGiven ? { heartsGiven: player.heartsGiven } : {}),
      ...(player.charms ? { charms: { slots: player.charms.slots } } : {}),
      ...(player.stars ? { stars: player.stars } : {}),
      ...(player.spells
        ? {
            spells: {
              aether: player.spells.aether,
              glyphs: player.spells.glyphs,
              kept: player.spells.kept,
            },
          }
        : {}),
      ...(player.familiars ? { familiars: player.familiars } : {}),
      ...(player.armor.some((stack) => stack) ? { armor: player.armor } : {}),
      ...(player.enchantSeed ? { enchantSeed: player.enchantSeed } : {}),
    };
  }

  // The rules, and telling players what they did

  private apply(action: GameAction): RejectReason | undefined {
    const result = stepGame(this.game, action, { rng: this.rng, content, balance });
    this.game = result.state;
    this.route(result.events);
    this.tellAboard();
    this.missing = result.missing;
    return result.reject;
  }

  private send(sessionId: string | undefined, message: ServerMessage): void {
    if (sessionId !== undefined && this.sessions.has(sessionId)) {
      this.options.transport.send(sessionId, message);
    }
  }

  private broadcast(message: ServerMessage): void {
    for (const sessionId of this.sessions.keys()) this.options.transport.send(sessionId, message);
  }

  /** The world's brew book as clients see it (v0.7, 6.4). */
  private brewBookView(): BrewBookView {
    const book = this.game.brewBook ?? { known: [], hints: [] };
    return {
      known: [...book.known],
      hints: book.hints.map((hint) => ({
        ...hint,
        slots: [...hint.slots],
        marks: [...hint.marks],
      })),
    };
  }

  /** The world's ghosts as clients see them, with the cells each still needs (v0.6, 6.7). */
  private ghostsView(): GhostView[] {
    return (this.game.ghosts ?? []).map((ghost) => {
      const zone = this.game.zones[ghost.zone];
      const missing = zone ? ghostMissing(stateSource(zone, LOOKUPS.blockTable), ghost) : [];
      const [w, d] = turnedSize(ghost.data, ghost.turn);
      return {
        id: ghost.id,
        name: ghost.name,
        code: ghost.code,
        by: ghost.by,
        x: ghost.at.x,
        y: ghost.at.y,
        z: ghost.at.z,
        turn: ghost.turn,
        size: [w, d, ghost.data.size[2]],
        filled: ghost.filled === true,
        missing: missing.map((cell) => ({
          x: cell.x,
          y: cell.y,
          z: cell.z,
          what: cell.te ?? cell.block ?? "",
        })),
      };
    });
  }

  /** Sends a message to everyone whose player stands in a zone. */
  private toZone(zoneId: string, message: ServerMessage): void {
    for (const [sessionId, session] of this.sessions) {
      const player = this.game.players.get(session.presence.profileId);
      if (player?.zoneId === zoneId) this.options.transport.send(sessionId, message);
    }
  }

  /** What the group has done in a dungeon zone, or nothing for a zone that is not one (6.9). */
  private dungeonView(zoneId: string): DungeonView | undefined {
    const dungeon = this.game.zones[zoneId]?.dungeon;
    if (!dungeon || !isDungeon(dungeon.id)) return undefined;
    return {
      zoneId,
      dungeon: dungeon.id,
      keys: { ...dungeon.keys },
      keeperKey: dungeon.keeperKey,
      cleared: dungeon.cleared.filter(isRoom),
      solved: dungeon.solved.filter(isRoom),
      murals: [...dungeon.murals],
      soothed: dungeon.soothed.filter(isCreature),
      visited: Object.keys(this.game.counters)
        .filter((key) => key.startsWith("entered:"))
        .map((key) => key.slice("entered:".length))
        .filter(isRoom),
      mapFound: (this.game.counters[`mapFound:${dungeon.id}`] ?? 0) > 0,
    };
  }

  private sendDungeon(sessionId: string, zoneId: string): void {
    const view = this.dungeonView(zoneId);
    if (view) this.send(sessionId, { type: "dungeon", payload: view });
  }

  private entityAt(zoneId: string, cell: Cell): TileEntity | undefined {
    return this.game.zones[zoneId]?.tileEntities.get(`${cell.x},${cell.y},${cell.z}`);
  }

  private containerSlots(zoneId: string, cell: Cell): readonly (ItemStack | null)[] {
    return this.entityAt(zoneId, cell)?.state.container?.slots ?? [];
  }

  /** A shipping crate as one player sees it: their own slots and the day's sales (6.9). */
  private crateView(profileId: string, zoneId: string, cell: Cell): ServerPayload<"crate"> | null {
    const entity = this.entityAt(zoneId, cell);
    const def = entity ? LOOKUPS.tileEntityDef(entity.def) : undefined;
    const container = def?.components.find((one) => one.kind === "container");
    if (!entity || container?.kind !== "container" || container.sells !== true) return null;
    const slots = entity.state.container?.slots ?? [];
    const owners = entity.state.container?.owners ?? [];
    return {
      ...cell,
      mine: slots.map((stack, i) => stack !== null && owners[i] === profileId),
      sold: Object.fromEntries(Object.entries(this.game.sold).filter(([, count]) => count > 0)),
    };
  }

  /** Turns what one step of the rules reported into messages and dirty marks. */
  private route(events: readonly GameEvent[]): void {
    if (events.length === 0) return;
    // The last change to a cell in a step is the one that counts.
    const blocks = new Map<
      string,
      Map<string, { x: number; y: number; z: number; block: string | null }>
    >();
    const entities = new Map<string, Map<string, Cell & { entity: TileEntity | null }>>();
    const inventories = new Set<string>();
    const containers = new Map<string, { zoneId: string; cell: Cell }>();
    /** Every tile entity that changed in any way, for the players looking into a machine. */
    const touched = new Set<string>();
    /** Machines opened in this step: they have just been sent whole. */
    const opened = new Set<string>();
    /** The day's requests were drawn or one was done: everyone gets the list once. */
    let requestsChanged = false;
    /** Characters whose Merit changed, with the milestones they reached (5.5). */
    const merits = new Map<string, { milestone: string; merit: number }[]>();
    /** Characters whose locker changed or who opened one (3.1). */
    const lockers = new Set<string>();
    /** Characters whose pet changed (call 24). */
    const pets = new Set<string>();
    /** Characters whose callings changed, with a rank just reached (v0.7, 6.1). */
    const callingsChanged = new Map<string, { calling: string; rank: number } | null>();
    /** Characters whose research changed (v0.7, 5.6). */
    const researchChanged = new Set<string>();
    const masteryChanged = new Set<string>();
    const vitalityChanged = new Set<string>();
    const charmsChanged = new Set<string>();
    const starsChanged = new Set<string>();
    const spellsChanged = new Set<string>();
    let ritesChanged = false;
    let golemsChanged = false;
    let districtsMaybe = false;
    /** The projects or the orders changed: everyone gets them once (5.4, 5.6). */
    let projectsChanged = false;
    let projectOpened: string | null = null;
    let ordersChanged = false;
    let pinsChanged = false;
    let ghostsChanged = false;
    let brewBookChanged = false;
    /** Characters whose own blueprint list changed. */
    const ownBlueprints = new Set<string>();
    /** Characters whose own pins changed. */
    const mapPins = new Set<string>();
    let jobsChanged = false;
    let festivalChanged = false;
    let ratingChanged = false;
    let caravanChanged = false;
    /** Dungeon zones whose progress changed, told once after the events. */
    const dungeons = new Set<string>();
    const cellId = (cell: Cell) => `${cell.x},${cell.y},${cell.z}`;
    const into = <T>(map: Map<string, Map<string, T>>, zoneId: string) => {
      const list = map.get(zoneId) ?? new Map<string, T>();
      map.set(zoneId, list);
      return list;
    };

    for (const event of events) {
      switch (event.type) {
        case "block": {
          const { x, y, z, block } = event;
          into(blocks, event.zoneId).set(cellId(event), { x, y, z, block });
          this.dirtyChunks.add(keyOfCell(event.zoneId, event));
          break;
        }
        case "tileEntity": {
          const { x, y, z, entity } = event;
          into(entities, event.zoneId).set(cellId(event), { x, y, z, entity });
          touched.add(`${event.zoneId}|${cellId(event)}`);
          this.dirtyEntityChunks.add(keyOfCell(event.zoneId, event));
          break;
        }
        case "container": {
          const cell = { x: event.x, y: event.y, z: event.z };
          containers.set(`${event.zoneId}|${cellId(cell)}`, { zoneId: event.zoneId, cell });
          touched.add(`${event.zoneId}|${cellId(cell)}`);
          this.dirtyEntityChunks.add(keyOfCell(event.zoneId, event));
          break;
        }
        case "inventory":
          inventories.add(event.profileId);
          break;
        case "containerOpened": {
          const zoneId = this.game.players.get(event.profileId)?.zoneId ?? HOME_ZONE;
          const cell = { x: event.x, y: event.y, z: event.z };
          const to = this.sessionOf.get(event.profileId);
          const machine = machineView(this.entityAt(zoneId, cell));
          const session = to === undefined ? undefined : this.sessions.get(to);
          if (session) session.machine = machine !== undefined;
          if (machine) {
            opened.add(event.profileId);
            this.send(to, { type: "machineOpen", payload: machine });
          } else {
            this.send(to, {
              type: "containerOpen",
              payload: { ...cell, slots: [...this.containerSlots(zoneId, cell)] },
            });
            const crate = this.crateView(event.profileId, zoneId, cell);
            if (crate) this.send(to, { type: "crate", payload: crate });
          }
          break;
        }
        case "containerClosed": {
          const to = this.sessionOf.get(event.profileId);
          const session = to === undefined ? undefined : this.sessions.get(to);
          this.send(to, {
            type: session?.machine ? "machineClosed" : "containerClosed",
            payload: { x: event.x, y: event.y, z: event.z },
          });
          if (session) session.machine = false;
          break;
        }
        case "pickup":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "pickup", data: { item: event.item, count: event.count } },
          });
          break;
        case "activity":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: {
              kind: "activity",
              data: { activity: this.game.players.get(event.profileId)?.activity ?? null },
            },
          });
          break;
        case "gift":
          this.broadcast({
            type: "event",
            payload: {
              kind: "gift",
              data: { item: event.item, x: event.x, y: event.y, z: event.z },
            },
          });
          break;
        case "quests":
          // The Almanac is the world's: everyone hears of it (v0.2 spec, section 8).
          this.broadcast({
            type: "questDelta",
            payload: { done: [...event.done], progress: progressOf(event.progress) },
          });
          for (const questId of event.done) {
            this.broadcast({ type: "event", payload: { kind: "questDone", data: { questId } } });
          }
          break;
        case "flags":
          this.broadcast({ type: "flagDelta", payload: { set: [...event.set] } });
          break;
        case "plotOffer": {
          const { px, py } = event;
          const features = event.features.filter(isPlotFeature);
          if (features.length === 0) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "plotOffer",
            payload: { px, py, features },
          });
          break;
        }
        case "plotRaised": {
          const { px, py, feature } = event;
          if (!isPlotFeature(feature)) break;
          this.broadcast({ type: "plotRaised", payload: { px, py, feature } });
          break;
        }
        case "pod": {
          const { outcome, x, y } = event;
          if (!isPodOutcome(outcome)) break;
          this.broadcast({ type: "event", payload: { kind: "pod", data: { outcome, x, y } } });
          break;
        }
        case "skill": {
          const { skill, level, xp, gained } = event;
          const to = this.sessionOf.get(event.profileId);
          this.send(to, { type: "skillDelta", payload: { skill, level, xp, gained } });
          if (event.leveled) {
            this.send(to, { type: "event", payload: { kind: "levelUp", data: { skill, level } } });
          }
          break;
        }
        case "almanac": {
          const player = this.game.players.get(event.profileId);
          if (!player) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "questDelta",
            payload: {
              done: [],
              progress: {},
              claimed: [...player.claimed],
              pins: [...player.pins],
            },
          });
          break;
        }
        case "vitals": {
          const player = this.game.players.get(event.profileId);
          const session = this.sessions.get(this.sessionOf.get(event.profileId) ?? "");
          if (!player || !session) break;
          // Only what the player would see change.
          const now = vitalsOf(player);
          const delta: Partial<Vitals> = {};
          for (const key of VITAL_KEYS) {
            if (now[key] !== session.sentVitals[key]) delta[key] = now[key];
          }
          if (Object.keys(delta).length === 0) break;
          session.sentVitals = now;
          this.send(this.sessionOf.get(event.profileId), { type: "vitalsDelta", payload: delta });
          break;
        }
        case "claimed":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "claimed", data: { quests: event.quests, waiting: event.waiting } },
          });
          break;
        case "varietyHeart":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "varietyHeart", data: { hearts: event.hearts } },
          });
          break;
        case "journal":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "journal", data: { dish: event.dish } },
          });
          break;
        case "cafeOpened":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "cafeOpened", data: { rating: event.rating, menu: [...event.menu] } },
          });
          break;
        case "served":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: {
              kind: "served",
              data: { villager: event.villager, pels: event.pels, tip: event.tip },
            },
          });
          break;
        case "feast":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "feast", data: { dishes: [...event.dishes] } },
          });
          break;
        case "wallet":
          this.send(this.sessionOf.get(event.profileId), {
            type: "walletDelta",
            payload: { pels: event.pels, gained: event.gained, reason: event.reason },
          });
          break;
        case "payout":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: {
              kind: "payout",
              data: {
                pels: event.payout.pels,
                lines: event.payout.lines.map((line) => ({ ...line })),
                away: event.away,
              },
            },
          });
          break;
        case "fishing":
          this.send(this.sessionOf.get(event.profileId), {
            type: "fishing",
            payload: fishingPayload(event.news),
          });
          break;
        case "minigame":
          this.send(this.sessionOf.get(event.profileId), {
            type: "minigame",
            payload:
              event.news.state === "play"
                ? { ...event.news, pattern: { ...event.news.pattern } }
                : { ...event.news },
          });
          break;
        case "dish":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "dish", data: { dish: event.dish, discovered: event.discovered } },
          });
          break;
        case "lectern": {
          const { x, y, z, power, cap, offers } = event;
          this.send(this.sessionOf.get(event.profileId), {
            type: "lectern",
            payload: { x, y, z, power, cap, offers: offers.map((offer) => ({ ...offer })) },
          });
          break;
        }
        case "enchanted": {
          const { item, enchant, level } = event;
          this.send(this.sessionOf.get(event.profileId), {
            type: "enchanted",
            payload: { item, enchant, level },
          });
          break;
        }
        case "socketed":
          this.send(this.sessionOf.get(event.profileId), {
            type: "socketed",
            payload: { item: event.item, gem: event.gem },
          });
          break;
        case "rituals": {
          const { x, y, z, list } = event;
          this.send(this.sessionOf.get(event.profileId), {
            type: "rituals",
            payload: {
              x,
              y,
              z,
              list: list.map((one) => ({
                ritual: one.ritual,
                lacks: [...one.lacks],
                ...(one.instability === undefined ? {} : { instability: one.instability }),
              })),
            },
          });
          break;
        }
        case "kitchen": {
          const { x, y, z, can } = event;
          this.send(this.sessionOf.get(event.profileId), {
            type: "kitchen",
            payload: {
              x,
              y,
              z,
              can: can.map((one) => ({ recipeId: one.recipeId, missing: [...one.missing] })),
            },
          });
          break;
        }
        case "mutation":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "mutation", data: { item: event.item, mutation: event.mutation } },
          });
          break;
        case "built":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: {
              kind: "built",
              data: { placed: event.placed, skipped: event.skipped.map((cell) => ({ ...cell })) },
            },
          });
          break;
        case "toolLevel":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "toolLevel", data: { slot: event.slot, level: event.level } },
          });
          break;
        case "modifiers": {
          const held = this.game.players.get(event.profileId)?.modifiers ?? [];
          this.send(this.sessionOf.get(event.profileId), {
            type: "modifierDelta",
            payload: {
              added: held.filter((one) => event.added.includes(one.id)),
              removed: [...event.removed],
            },
          });
          break;
        }
        case "morning": {
          const { day, season, weather } = event;
          // A new day readies every capstone again: each character with one hears so (v0.7, 6.1).
          for (const player of this.game.players.values()) {
            const ranks = Object.values(callingsOf(player).ranks);
            if (!ranks.some((one) => one.rank >= balance.callings.capstoneRank)) continue;
            if (!callingsChanged.has(player.profileId)) callingsChanged.set(player.profileId, null);
          }
          if (!LOOKUPS.weather(weather) || season === "") break;
          this.broadcast({
            type: "event",
            payload: { kind: "morning", data: { day, season, weather } },
          });
          break;
        }
        case "sleepVote":
          this.broadcast({
            type: "event",
            payload: {
              kind: "sleepVote",
              data: { secondsLeft: event.secondsLeft, sleepers: [...event.sleepers] },
            },
          });
          break;
        case "nightSkipped":
          this.broadcast({ type: "event", payload: { kind: "nightSkipped", data: {} } });
          break;
        case "formed": {
          const { x, y, z, formed } = event;
          this.broadcast({ type: "event", payload: { kind: "formed", data: { x, y, z, formed } } });
          break;
        }
        case "lostAndFound":
          this.broadcast({
            type: "event",
            payload: { kind: "lostAndFound", data: { item: event.item, count: event.count } },
          });
          break;
        case "talk": {
          const { villager, line, trades, missing } = event;
          if (!isVillager(villager)) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "talk",
            payload: {
              villager,
              line,
              trades: trades.flatMap(({ recipeId, ...trade }) =>
                isRecipe(recipeId) ? [{ recipeId, ...trade }] : [],
              ),
              missing: [...missing],
              buysLeft: event.buysLeft,
              points: event.points,
              gave: event.gave,
              paid: event.paid,
              chain: event.chain ? { ...event.chain, progress: [...event.chain.progress] } : null,
              scene: event.scene,
            },
          });
          break;
        }
        case "friendship":
          if (!isVillager(event.villager)) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "friendship",
            payload: { villager: event.villager, points: event.points, heartUp: event.heartUp },
          });
          break;
        case "chain":
          if (!isVillager(event.villager)) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "chain",
            payload: { villager: event.villager, step: event.step },
          });
          break;
        case "scene":
          if (!isVillager(event.villager)) break;
          this.send(this.sessionOf.get(event.profileId), {
            type: "scene",
            payload: { villager: event.villager, scene: event.scene, state: event.state },
          });
          break;
        case "requests":
          requestsChanged = true;
          break;
        case "merit":
          if (!merits.has(event.profileId)) merits.set(event.profileId, []);
          break;
        case "milestone": {
          const reached = merits.get(event.profileId) ?? [];
          reached.push({ milestone: event.milestone, merit: event.merit });
          merits.set(event.profileId, reached);
          break;
        }
        case "locker":
          lockers.add(event.profileId);
          break;
        case "pet":
          pets.add(event.profileId);
          break;
        case "compass":
          this.send(this.sessionOf.get(event.profileId), {
            type: "compass",
            payload: { target: event.target },
          });
          break;
        case "vitality":
          vitalityChanged.add(event.profileId);
          break;
        case "charms":
          charmsChanged.add(event.profileId);
          break;
        case "spells":
          spellsChanged.add(event.profileId);
          break;
        case "familiars": {
          const player = this.game.players.get(event.profileId);
          if (!player) break;
          const found = event.found
            ? {
                trick: event.found.trick,
                ...(event.found.at ? { at: { ...event.found.at } } : {}),
                ...(event.found.aspect ? { aspect: event.found.aspect } : {}),
                ...(event.found.item ? { item: event.found.item } : {}),
              }
            : undefined;
          this.send(this.sessionOf.get(event.profileId), {
            type: "familiars",
            payload: familiarsView(player, this.game.daily, found),
          });
          break;
        }
        case "stars":
          starsChanged.add(event.profileId);
          break;
        case "golems":
          golemsChanged = true;
          break;
        case "rites":
          ritesChanged = true;
          break;
        case "mastery":
          masteryChanged.add(event.profileId);
          break;
        case "codex": {
          const player = this.game.players.get(event.profileId);
          this.send(this.sessionOf.get(event.profileId), {
            type: "codex",
            payload: {
              entries: [...(player?.codex ?? [])],
              sets: [...event.sets],
              pels: event.pels,
            },
          });
          break;
        }
        case "bug":
          this.send(this.sessionOf.get(event.profileId), {
            type: "bug",
            payload: { bug: event.bug, caught: event.caught },
          });
          break;
        case "museum":
          this.broadcast({
            type: "museum",
            payload: { items: [...(this.game.museum ?? [])], sets: [...event.sets] },
          });
          break;
        case "districts":
          districtsMaybe = true;
          break;
        case "research":
          researchChanged.add(event.profileId);
          break;
        case "researchPuzzle":
          this.send(this.sessionOf.get(event.profileId), {
            type: "researchPuzzle",
            payload: {
              entry: event.puzzle.entry,
              radius: event.puzzle.radius,
              ends: event.puzzle.ends.map((one) => ({ ...one })),
              blocked: event.puzzle.blocked.map((one) => ({ q: one.q, r: one.r })),
              hint: event.hint ? { ...event.hint } : null,
            },
          });
          break;
        case "callings":
          callingsChanged.set(
            event.profileId,
            event.rankUp ?? callingsChanged.get(event.profileId) ?? null,
          );
          break;
        case "refused":
          this.refuseLater(event.profileId, event.reason);
          break;
        case "petFound":
          this.send(this.sessionOf.get(event.profileId), {
            type: "event",
            payload: { kind: "petFound", data: { item: event.item, count: event.count } },
          });
          break;
        case "projects":
          projectsChanged = true;
          break;
        case "probed":
          this.send(this.sessionOf.get(event.profileId), {
            type: "probed",
            payload: {
              pieces: event.pieces.map((piece) => ({ ...piece, inputs: [...piece.inputs] })),
            },
          });
          break;
        case "helm":
          this.send(this.sessionOf.get(event.profileId), {
            type: "helm",
            payload: { x: event.x, y: event.y, z: event.z, sails: event.sails },
          });
          break;
        case "service":
          this.send(this.sessionOf.get(event.profileId), {
            type: "service",
            payload: { service: event.service, items: [...event.items] },
          });
          break;
        case "projectOpened":
          projectsChanged = true;
          projectOpened = event.project;
          break;
        case "orders":
          ordersChanged = true;
          break;
        case "pins":
          pinsChanged = true;
          break;
        case "ghosts":
          ghostsChanged = true;
          break;
        case "brewBook":
          brewBookChanged = true;
          break;
        case "blueprints":
          ownBlueprints.add(event.profileId);
          break;
        case "mapPins":
          mapPins.add(event.profileId);
          break;
        case "festival":
          festivalChanged = true;
          break;
        case "festivalResult":
          this.broadcast({
            type: "festivalResult",
            payload: {
              festival: event.festival,
              game: event.game,
              places: event.places.map((place) => ({ ...place })),
            },
          });
          break;
        case "rating":
          ratingChanged = true;
          break;
        case "caravan":
          caravanChanged = true;
          break;
        case "villagerJob":
          jobsChanged = true;
          break;
        case "arrived":
          if (!isVillager(event.villager)) break;
          this.broadcast({
            type: "event",
            payload: { kind: "arrived", data: { villager: event.villager } },
          });
          break;
        case "puff": {
          const { villager, x, y } = event;
          if (!isVillager(villager)) break;
          this.broadcast({ type: "event", payload: { kind: "puff", data: { villager, x, y } } });
          break;
        }
        case "ritual":
          this.broadcast({
            type: "event",
            payload: {
              kind: "ritual",
              data: { x: event.x, y: event.y, z: event.z, seconds: event.seconds },
            },
          });
          break;
        case "wobble": {
          const { zone, x, y, z, kind } = event;
          this.toZone(zone, {
            type: "event",
            payload: { kind: "wobble", data: { x, y, z, kind } },
          });
          break;
        }
        case "hive": {
          const { zoneId, x, y, z, done } = event;
          this.toZone(zoneId, {
            type: "event",
            payload: { kind: "hive", data: { x, y, z, done } },
          });
          break;
        }
        case "bred": {
          const { zoneId, x, y, z, species, crossed } = event;
          this.toZone(zoneId, {
            type: "event",
            payload: { kind: "bred", data: { x, y, z, species, crossed } },
          });
          break;
        }
        case "bloom":
          this.broadcast({
            type: "event",
            payload: { kind: "bloom", data: { index: event.index } },
          });
          break;
        case "bud":
          this.broadcast({ type: "event", payload: { kind: "bud", data: { count: event.count } } });
          break;
        case "zoneChanged":
          this.changedZone(event.profileId, event.from, event.to);
          break;
        // Combat (v0.4, 7.2): only those in the zone see it.
        case "fired": {
          const { zoneId, type, ...payload } = event;
          void type;
          this.toZone(zoneId, { type: "fired", payload });
          break;
        }
        case "hit": {
          const { zoneId, type, ...payload } = event;
          void type;
          this.toZone(zoneId, { type: "hit", payload });
          break;
        }
        case "telegraph": {
          const { zoneId, type, ...payload } = event;
          void type;
          this.toZone(zoneId, { type: "telegraph", payload });
          break;
        }
        case "soothed": {
          const { zoneId, type, ...payload } = event;
          void type;
          this.toZone(zoneId, { type: "soothed", payload });
          break;
        }
        case "down":
          this.toZone(event.zoneId, {
            type: "down",
            payload: { profileId: event.profileId, seconds: event.seconds },
          });
          break;
        case "revived":
          this.toZone(event.zoneId, {
            type: "revived",
            payload: { profileId: event.profileId, by: event.by },
          });
          break;
        case "dizzy":
          this.toZone(event.zoneId, {
            type: "dizzy",
            payload: { creature: event.creature, untilTick: event.untilTick },
          });
          break;
        case "companion":
          this.send(this.sessionOf.get(event.profileId), {
            type: "companion",
            payload: { villager: event.villager, worn: event.worn },
          });
          break;
        case "assist":
          this.broadcast({ type: "assist", payload: { on: event.on } });
          break;
        case "filter":
          this.broadcast({ type: "filter", payload: { on: event.on } });
          break;
        case "wardrobe": {
          // The host keeps the look (call 27): it is saved with the character and synced.
          const meta = this.metas.get(event.profileId);
          if (!meta) break;
          const { skin, eyes, hair, outfit, dye } = event.look;
          meta.appearance = { hair, outfit, skin, eyes, ...(dye === undefined ? {} : { dye }) };
          this.broadcast({
            type: "appearance",
            payload: { profileId: event.profileId, appearance: meta.appearance },
          });
          break;
        }
        case "outfitDye": {
          // Posy's dye goes on the look the host keeps, like the mirror's.
          const meta = this.metas.get(event.profileId);
          if (!meta) break;
          meta.appearance = { ...meta.appearance, dye: event.dye };
          this.broadcast({
            type: "appearance",
            payload: { profileId: event.profileId, appearance: meta.appearance },
          });
          break;
        }
        // Dungeons (6.9): the moment, then the group's progress, to those in the zone.
        case "roomFound":
          dungeons.add(event.zoneId);
          break;
        case "roomCleared":
          if (isRoom(event.room)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: { kind: "roomCleared", room: event.room },
            });
          }
          dungeons.add(event.zoneId);
          break;
        case "unlocked": {
          const { x, y, z, by } = event;
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "unlocked", x, y, z, by },
          });
          dungeons.add(event.zoneId);
          break;
        }
        case "chestOpened": {
          const { x, y, z, by, items, key } = event;
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: {
              kind: "chestOpened",
              x,
              y,
              z,
              by,
              items: items.map((one) => ({ ...one })),
              key,
            },
          });
          dungeons.add(event.zoneId);
          break;
        }
        case "rested": {
          const { x, y, z, profileId } = event;
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "rested", x, y, z, profileId },
          });
          break;
        }
        case "mural":
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "mural", fragment: event.fragment },
          });
          dungeons.add(event.zoneId);
          break;
        case "shortcutOpened":
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "shortcutOpened", pair: event.pair },
          });
          break;
        case "puzzleSolved":
          if (isRoom(event.room)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: { kind: "puzzleSolved", room: event.room },
            });
          }
          dungeons.add(event.zoneId);
          break;
        case "carried": {
          const { profileId, x, y } = event;
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "carried", profileId, x, y },
          });
          break;
        }
        case "slung": {
          const { zoneId, type, ...payload } = event;
          void type;
          this.toZone(zoneId, { type: "slung", payload });
          break;
        }
        case "gave":
          if (isCreature(event.creature)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: {
                kind: "gave",
                profileId: event.profileId,
                creature: event.creature,
                items: event.items.map((one) => ({ ...one })),
              },
            });
          }
          dungeons.add(event.zoneId);
          break;
        case "champion":
          if (isCreature(event.creature)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: { kind: "champion", profileId: event.profileId, creature: event.creature },
            });
          }
          break;
        case "treasure":
          this.toZone(event.zoneId, {
            type: "dungeonEvent",
            payload: { kind: "treasure", profileId: event.profileId, what: event.kind },
          });
          break;
        case "freed":
          if (isVillager(event.villager)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: { kind: "freed", villager: event.villager },
            });
          }
          dungeons.add(event.zoneId);
          break;
        case "trialWave":
          if (isRoom(event.room)) {
            this.toZone(event.zoneId, {
              type: "dungeonEvent",
              payload: { kind: "trialWave", room: event.room, wave: event.wave },
            });
          }
          break;
        case "zoneGrew":
          // Every chunk of the zone's new columns is saved with the next save.
          this.markZoneDirty(event.zoneId);
          this.broadcast({
            type: "zoneGrew",
            payload: { zoneId: event.zoneId, bounds: event.bounds, shift: [...event.shift] },
          });
          break;
        case "docked":
          // A new island: all of it is saved with the next save (6.9).
          this.markZoneDirty(event.zoneId);
          if (isDungeon(event.dungeon)) {
            this.broadcast({
              type: "docked",
              payload: { dungeon: event.dungeon, zoneId: event.zoneId },
            });
          }
          break;
        // The Eddy (5.10): each player in a run hears how it stands.
        case "eddyWave":
        case "eddyPaid":
        case "eddyPicked":
        case "eddyOffer": {
          const zone = this.game.zones[event.zoneId];
          const players =
            event.type === "eddyWave"
              ? [...this.game.players.values()].filter((one) => one.zoneId === event.zoneId)
              : [this.game.players.get(event.profileId)].filter((one) => one !== undefined);
          for (const one of players) {
            const run = eddyView(this.game, zone, one.profileId);
            this.send(this.sessionOf.get(one.profileId), { type: "eddy", payload: { run } });
          }
          break;
        }
        case "eddyEnded":
          for (const profileId of event.players) {
            this.send(this.sessionOf.get(profileId), {
              type: "eddy",
              payload: { run: null, ended: { wave: event.wave, cleared: event.cleared } },
            });
          }
          break;
        // The sky (v0.5, 5.5 to 5.7).
        case "voyage": {
          const view = voyageView(event.zoneId, this.game.zones[event.zoneId]);
          if (view) this.toZone(event.zoneId, { type: "voyage", payload: view });
          break;
        }
        case "pocket":
          this.toZone(event.zoneId, {
            type: "pocket",
            payload: { zoneId: event.zoneId, index: event.index },
          });
          break;
        case "landed": {
          // An island or a drift built for this landing is saved whole with the next save.
          if (event.found || event.to.kind === "drift") this.markZoneDirty(event.zoneId);
          const to = event.to as VoyageView["to"];
          for (const rider of event.riders) {
            this.send(this.sessionOf.get(rider), {
              type: "landed",
              payload: { to, found: event.found },
            });
          }
          break;
        }
        case "waystone":
          this.toZone(event.zoneId, {
            type: "islandNews",
            payload: { kind: "waystone", island: (event.island ?? null) as IslandNewsIsland },
          });
          break;
        case "landmark":
          this.toZone(event.zoneId, {
            type: "islandNews",
            payload: {
              kind: "landmark",
              island: event.island as IslandNewsIsland,
              landmark: event.landmark,
            },
          });
          break;
        case "left": {
          const meta = this.metas.get(event.player.profileId);
          if (meta) this.parked.set(event.player.profileId, this.characterOf(event.player, meta));
          this.metas.delete(event.player.profileId);
          this.sentAboard.delete(event.player.profileId);
          break;
        }
      }
    }
    for (const zoneId of dungeons) {
      const view = this.dungeonView(zoneId);
      if (view) this.toZone(zoneId, { type: "dungeon", payload: view });
    }
    if (requestsChanged) {
      this.broadcast({
        type: "requests",
        payload: { list: requestsView(this.game.requests.list) },
      });
    }
    for (const [profileId, reached] of merits) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "merit",
        payload: { ...meritView(this.game, player), reached },
      });
    }
    if (projectsChanged) {
      this.broadcast({
        type: "projects",
        payload: { projects: projectsView(this.game.projects), opened: projectOpened },
      });
    }
    if (jobsChanged) {
      this.broadcast({ type: "jobs", payload: { list: jobsView(this.game, this.rng) } });
    }
    if (ordersChanged) {
      this.broadcast({ type: "orders", payload: { list: ordersView(this.game.orders) } });
    }
    if (pinsChanged)
      this.broadcast({ type: "pins", payload: { shared: pinsView(this.game.pins) } });
    if (ghostsChanged) this.broadcast({ type: "ghosts", payload: { list: this.ghostsView() } });
    if (brewBookChanged) this.broadcast({ type: "brewBook", payload: this.brewBookView() });
    for (const profileId of ownBlueprints) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "blueprints",
        payload: { list: (player.blueprints ?? []).map(ownBlueprintView) },
      });
    }
    for (const profileId of mapPins) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "pins",
        payload: { mine: pinsView(player.mapPins) },
      });
    }
    if (festivalChanged) {
      this.broadcast({ type: "festival", payload: { festival: festivalView(this.game.festival) } });
    }
    if (ratingChanged) this.broadcast({ type: "rating", payload: ratingView(this.game.rating) });
    if (caravanChanged) {
      this.broadcast({ type: "caravan", payload: { caravan: caravanView(this.game.caravan) } });
    }
    // The sky changed: an island found, a waystone woken, a drift come or gone,
    // or something counted for an island's completion (a chest, a room, a camp).
    const { sky, islands, drifting } = this.game;
    if (
      sky !== this.sentSky.sky ||
      islands !== this.sentSky.islands ||
      drifting !== this.sentSky.drifting ||
      dungeons.size > 0
    ) {
      this.sentSky = { sky, islands, drifting };
      const view = skyView(this.game);
      const json = JSON.stringify(view);
      if (json !== this.sentSkyJson) {
        this.sentSkyJson = json;
        this.broadcast({ type: "sky", payload: view });
      }
    }
    if (districtsMaybe) {
      const list = this.districtsNow();
      const text = JSON.stringify(list);
      if (text !== this.districtsSent) {
        this.districtsSent = text;
        this.broadcast({ type: "districts", payload: { list } });
      }
    }
    for (const profileId of vitalityChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "vitality",
        payload: vitalityView(player),
      });
    }
    if (ritesChanged) this.broadcast({ type: "rites", payload: ritesView(this.game) });
    if (golemsChanged) this.broadcast({ type: "golems", payload: golemsView(this.game) });
    for (const profileId of starsChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), { type: "stars", payload: starsView(player) });
    }
    for (const profileId of spellsChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), { type: "spells", payload: spellsView(player) });
    }
    for (const profileId of charmsChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), { type: "charms", payload: charmsView(player) });
    }
    for (const profileId of masteryChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), { type: "mastery", payload: masteryView(player) });
    }
    for (const profileId of researchChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), { type: "research", payload: researchView(player) });
    }
    for (const [profileId, rankUp] of callingsChanged) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "callings",
        payload: { ...callingsView(this.game, player), rankUp },
      });
    }
    for (const profileId of pets) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "pet",
        payload: { pet: petView(player), open: player.petOpen },
      });
    }
    for (const profileId of lockers) {
      const player = this.game.players.get(profileId);
      if (!player) continue;
      this.send(this.sessionOf.get(profileId), {
        type: "locker",
        payload: { slots: [...player.locker] },
      });
    }

    for (const [sessionId, session] of this.sessions) {
      const subscribed = (zoneId: string, cell: { x: number; y: number }) =>
        session.chunks.has(keyOfCell(zoneId, cell));
      for (const [zoneId, cells] of blocks) {
        const changes = [...cells.values()].filter((change) => subscribed(zoneId, change));
        if (changes.length > 0) {
          this.options.transport.send(sessionId, {
            type: "blockDelta",
            payload: { zoneId, changes },
          });
        }
      }
      for (const [zoneId, cells] of entities) {
        const changes = [...cells.values()]
          .filter((change) => subscribed(zoneId, change))
          .map(({ x, y, z, entity }) =>
            entity ? publicEntity(entity) : { x, y, z, removed: true as const },
          );
        if (changes.length > 0) {
          this.options.transport.send(sessionId, {
            type: "tileEntityDelta",
            payload: { zoneId, changes },
          });
        }
      }

      const player = this.game.players.get(session.presence.profileId);
      if (!player) continue;
      // What a container holds goes only to the players who have it open.
      const open = player.open;
      if (open && session.machine && touched.has(`${player.zoneId}|${cellId(open)}`)) {
        const machine = machineView(this.entityAt(player.zoneId, open));
        if (machine && !opened.has(player.profileId)) {
          this.options.transport.send(sessionId, { type: "machineState", payload: machine });
        }
      } else if (open && containers.has(`${player.zoneId}|${cellId(open)}`)) {
        const slots = this.containerSlots(player.zoneId, open).map((stack, slot) => ({
          slot,
          stack,
        }));
        if (slots.length > 0) {
          this.options.transport.send(sessionId, {
            type: "inventoryDelta",
            payload: { container: { x: open.x, y: open.y, z: open.z }, slots },
          });
        }
        const crate = this.crateView(player.profileId, player.zoneId, open);
        if (crate) this.options.transport.send(sessionId, { type: "crate", payload: crate });
      }
      if (inventories.has(player.profileId)) {
        const changed = (now: readonly (ItemStack | null)[], sent: readonly (ItemStack | null)[]) =>
          now
            .map((stack, slot) => ({ slot, stack }))
            .filter(({ stack, slot }) => stack !== sent[slot]);
        const lists = [
          ["inv", changed(player.inventory, session.sentInventory)],
          ["weapon", changed(player.weapons, session.sentWeapons)],
          ["accessory", changed(player.accessories, session.sentAccessories)],
          ["armor", changed(player.armor, session.sentArmor)],
          ["card", changed(player.backpackCards ?? [], session.sentCards)],
        ] as const;
        session.sentInventory = player.inventory;
        session.sentWeapons = player.weapons;
        session.sentAccessories = player.accessories;
        session.sentArmor = player.armor;
        session.sentCards = player.backpackCards ?? [];
        for (const [container, slots] of lists) {
          if (slots.length === 0) continue;
          this.options.transport.send(sessionId, {
            type: "inventoryDelta",
            payload: { container, slots },
          });
        }
      }
    }
  }

  // Messages from players (section 7)

  /** Handles one raw message from a player: validate, rate limit, then act. */
  handleMessage(sessionId: string, type: unknown, payload: unknown, nowMs: number): void {
    const session = this.sessions.get(sessionId);
    if (!session || this.stopped) return;

    const parsed = parseClientMessage(type, payload);
    const rate = parsed.ok ? RATE_CLASS[parsed.message.type] : "action";
    if (!session.buckets[rate].tryTake(nowMs)) {
      this.refuse(sessionId, "rate_limited", parsed.ok ? seqOf(parsed.message) : undefined);
      return;
    }
    if (!parsed.ok) {
      this.refuse(sessionId, "bad_message");
      return;
    }

    const { message } = parsed;
    const { profileId } = session.presence;
    const act = (action: GameAction, seq?: number) => {
      const reject = this.apply(action);
      if (reject) this.refuse(sessionId, reject, seq, this.missing);
    };

    switch (message.type) {
      case "ping":
        if (message.payload.rttMs !== undefined) {
          session.rttMs = [...session.rttMs, message.payload.rttMs].slice(
            -balance.minigame.rttSamples,
          );
        }
        this.options.transport.send(sessionId, {
          type: "pong",
          payload: { seq: message.payload.seq },
        });
        return;
      case "input":
        this.input(session, message.payload, nowMs);
        return;
      case "requestChunks":
        this.sendChunks(session, message.payload);
        return;
      case "selectSlot":
        act({ type: "selectSlot", profileId, slot: message.payload.slot });
        return;
      case "breakStart": {
        const { seq, ...cell } = message.payload;
        act({ type: "breakStart", profileId, ...cell }, seq);
        return;
      }
      case "breakCancel":
        act({ type: "breakCancel", profileId });
        return;
      case "place": {
        const { seq, facing: turned, ...rest } = message.payload;
        // Build mode may turn a block (6.12). Otherwise it faces the way its character does.
        const facing = turned ?? BLOCK_FACING[this.metas.get(profileId)?.facing ?? "down"];
        act({ type: "place", profileId, ...rest, facing }, seq);
        return;
      }
      case "swap": {
        const { seq, facing: turned, ...rest } = message.payload;
        const facing = turned ?? BLOCK_FACING[this.metas.get(profileId)?.facing ?? "down"];
        act({ type: "swap", profileId, ...rest, facing }, seq);
        return;
      }
      case "buildLine": {
        const { seq, facing: turned, ...rest } = message.payload;
        const meta = this.metas.get(profileId);
        const facing = turned ?? BLOCK_FACING[meta?.facing ?? "down"];
        act(
          { type: "buildLine", profileId, ...rest, facing, reachFrom: [...(meta?.trail ?? [])] },
          seq,
        );
        return;
      }
      case "undoPlace":
        act({ type: "undoPlace", profileId }, message.payload.seq);
        return;
      case "interact": {
        const { payload } = message;
        if (payload.verb === "use") {
          act({ type: "useItem", profileId, slot: payload.slot }, payload.seq);
          return;
        }
        const { seq, ...rest } = payload;
        act({ type: "interact", profileId, ...rest }, seq);
        return;
      }
      case "containerClose":
        act({ type: "containerClose", profileId });
        return;
      case "stash":
        act({ type: "stash", profileId }, message.payload.seq);
        return;
      case "craft": {
        const { seq, recipeId, count, x, y, z, villager } = message.payload;
        const station =
          x !== undefined && y !== undefined && z !== undefined ? { x, y, z } : undefined;
        act(
          {
            type: "craft",
            profileId,
            recipeId,
            count,
            ...(station ? { station } : {}),
            ...(villager ? { villager } : {}),
          },
          seq,
        );
        return;
      }
      case "repair": {
        const { seq, ...rest } = message.payload;
        act({ type: "repair", profileId, ...rest }, seq);
        return;
      }
      case "toolBuild": {
        const { seq, ...rest } = message.payload;
        act({ type: "toolBuild", profileId, ...rest }, seq);
        return;
      }
      case "toolModify": {
        const { seq, ...rest } = message.payload;
        act({ type: "toolModify", profileId, ...rest }, seq);
        return;
      }
      case "moveItem": {
        const { seq, ...rest } = message.payload;
        act({ type: "moveItem", profileId, ...rest }, seq);
        return;
      }
      case "machineMove": {
        const { seq, ...rest } = message.payload;
        act({ type: "machineMove", profileId, ...rest }, seq);
        return;
      }
      case "dropItem": {
        const { seq, ...rest } = message.payload;
        act({ type: "dropItem", profileId, ...rest }, seq);
        return;
      }
      case "setAppearance": {
        const meta = this.metas.get(profileId);
        if (meta) meta.appearance = message.payload;
        return;
      }
      case "chat":
        this.say(session, message.payload, nowMs);
        return;
      case "claimQuest":
        act(
          { type: "claimQuest", profileId, questId: message.payload.questId },
          message.payload.seq,
        );
        return;
      case "plotLook": {
        const { seq, px, py } = message.payload;
        act({ type: "plotLook", profileId, px, py }, seq);
        return;
      }
      case "plotRaise": {
        const { seq, ...rest } = message.payload;
        act({ type: "plotRaise", profileId, ...rest }, seq);
        return;
      }
      case "pinQuest": {
        const { questId, pinned } = message.payload;
        act({ type: "pinQuest", profileId, questId, pinned });
        return;
      }
      case "claimAll":
        act({ type: "claimAll", profileId }, message.payload.seq);
        return;
      case "pinQuests":
        act({ type: "pinQuests", profileId, questIds: message.payload.questIds });
        return;
      case "pin":
        act({ type: "pin", profileId, op: message.payload.op }, message.payload.seq);
        return;
      case "wire": {
        const { from, to, seq } = message.payload;
        act({ type: "wire", profileId, from, to }, seq);
        return;
      }
      case "bind": {
        const { from, to, seq } = message.payload;
        act({ type: "bind", profileId, from, to }, seq);
        return;
      }
      case "card": {
        const { seq, put, slot, x, y, z } = message.payload;
        const cell = x !== undefined && y !== undefined && z !== undefined ? { x, y, z } : {};
        act({ type: "card", profileId, put, slot, ...cell }, seq);
        return;
      }
      case "filter": {
        const { seq, ...rest } = message.payload;
        act({ type: "filter", profileId, ...rest }, seq);
        return;
      }
      case "sides": {
        const { seq, ...rest } = message.payload;
        act({ type: "sides", profileId, ...rest }, seq);
        return;
      }
      case "signalSet": {
        const { seq, x, y, z, ...set } = message.payload;
        act({ type: "signalSet", profileId, x, y, z, set }, seq);
        return;
      }
      case "probe": {
        const { seq, ...at } = message.payload;
        act({ type: "probe", profileId, ...at }, seq);
        return;
      }
      case "crafterSet": {
        const { seq, ...rest } = message.payload;
        act({ type: "crafterSet", profileId, ...rest }, seq);
        return;
      }
      case "ductPriority": {
        const { seq, ...rest } = message.payload;
        act({ type: "ductPriority", profileId, ...rest }, seq);
        return;
      }
      case "sleepVote":
        act({ type: "sleepVote", profileId });
        return;
      case "cook": {
        const { seq, ...cell } = message.payload;
        act({ type: "cook", profileId, ...cell }, seq);
        return;
      }
      case "kitchenCook": {
        const { seq, ...rest } = message.payload;
        act({ type: "kitchenCook", profileId, ...rest }, seq);
        return;
      }
      case "cast": {
        const { seq, ...cell } = message.payload;
        act({ type: "cast", profileId, ...cell }, seq);
        return;
      }
      case "fishInput":
        // Judged on the tick it arrives: the client's own tick is never used (D-079).
        act({
          type: "fishInput",
          profileId,
          kind: message.payload.kind,
          slackTicks: slackTicksOf(session.rttMs),
        });
        return;
      case "reelCancel":
        act({ type: "reelCancel", profileId });
        return;
      case "minigameInput":
        // Judged on the tick it arrives, as a reel tap is (D-079).
        act({
          type: "minigameInput",
          profileId,
          session: message.payload.session,
          kind: message.payload.kind,
          slackTicks: slackTicksOf(session.rttMs),
        });
        return;
      case "minigameSkip":
        act({ type: "minigameSkip", profileId, session: message.payload.session });
        return;
      case "setEasy":
        act({ type: "setEasy", profileId, easy: message.payload.easy });
        return;
      case "setBindings":
        act({ type: "setBindings", profileId, bindings: message.payload.bindings });
        return;
      case "setCombatMode":
        act({ type: "setCombatMode", profileId, mode: message.payload.mode });
        return;
      case "draw":
        act({ type: "draw", profileId, on: message.payload.on });
        return;
      case "equip": {
        const { seq, from, to } = message.payload;
        act({ type: "equip", profileId, from, to }, seq);
        return;
      }
      case "companionInvite": {
        const { seq, villager } = message.payload;
        act({ type: "companionInvite", profileId, villager }, seq);
        return;
      }
      case "setAssist": {
        const { seq, on } = message.payload;
        act({ type: "setAssist", profileId, on }, seq);
        return;
      }
      case "licenseBuy": {
        const { seq, license } = message.payload;
        act({ type: "licenseBuy", profileId, license }, seq);
        return;
      }
      case "kitPlace": {
        const { seq, ...rest } = message.payload;
        act({ type: "kitPlace", profileId, ...rest }, seq);
        return;
      }
      case "projectPlace": {
        const { seq, ...rest } = message.payload;
        act({ type: "projectPlace", profileId, ...rest }, seq);
        return;
      }
      case "service": {
        const { seq, ...rest } = message.payload;
        act({ type: "service", profileId, ...rest }, seq);
        return;
      }
      case "ritual": {
        const { seq, ...rest } = message.payload;
        act({ type: "ritual", profileId, ...rest }, seq);
        return;
      }
      case "jobAssign": {
        const { seq, ...rest } = message.payload;
        act({ type: "jobAssign", profileId, ...rest }, seq);
        return;
      }
      case "signWrite": {
        const { seq, ...rest } = message.payload;
        act({ type: "signWrite", profileId, ...rest }, seq);
        return;
      }
      // Only the world's owner blanks a sign or turns the filter (call 26).
      case "signClear": {
        const { seq, ...cell } = message.payload;
        if (!this.metas.get(profileId)?.owner) return this.refuse(sessionId, "not_owner", seq);
        act({ type: "signClear", profileId, ...cell }, seq);
        return;
      }
      case "setFilter": {
        const { seq, on } = message.payload;
        if (!this.metas.get(profileId)?.owner) return this.refuse(sessionId, "not_owner", seq);
        act({ type: "setFilter", profileId, on }, seq);
        return;
      }
      case "jobGive": {
        const { seq, villager, slot } = message.payload;
        act({ type: "jobGive", profileId, villager, slot }, seq);
        return;
      }
      case "workshopSign": {
        const { seq, ...rest } = message.payload;
        act({ type: "workshopSign", profileId, ...rest }, seq);
        return;
      }
      case "banner": {
        const { seq, ...rest } = message.payload;
        act({ type: "banner", profileId, ...rest }, seq);
        return;
      }
      case "thorn": {
        const { seq, ...rest } = message.payload;
        act({ type: "thorn", profileId, ...rest }, seq);
        return;
      }
      case "rite": {
        const { seq, x, y, z, start } = message.payload;
        act({ type: "rite", profileId, x, y, z, start }, seq);
        return;
      }
      case "golemBuild": {
        const { seq, ...rest } = message.payload;
        act({ type: "golemBuild", profileId, ...rest }, seq);
        return;
      }
      case "golemSet": {
        const { seq, ...rest } = message.payload;
        act({ type: "golemSet", profileId, ...rest }, seq);
        return;
      }
      case "programWrite": {
        const { seq, ...rest } = message.payload;
        act({ type: "programWrite", profileId, ...rest }, seq);
        return;
      }
      case "familiar": {
        const { seq, x, y, z, op, familiar } = message.payload;
        act({ type: "familiar", profileId, x, y, z, op, familiar: familiar ?? null }, seq);
        return;
      }
      case "golemRecall": {
        const { seq, golem } = message.payload;
        act({ type: "golemRecall", profileId, golem }, seq);
        return;
      }
      case "trace": {
        const { seq, ...rest } = message.payload;
        act({ type: "trace", profileId, ...rest }, seq);
        return;
      }
      case "attune": {
        const { seq, ...rest } = message.payload;
        act({ type: "attune", profileId, ...rest }, seq);
        return;
      }
      case "spell": {
        const { seq, ...rest } = message.payload;
        act({ type: "spell", profileId, ...rest }, seq);
        return;
      }
      case "turretSet": {
        const { seq, ...rest } = message.payload;
        act({ type: "turretSet", profileId, ...rest }, seq);
        return;
      }
      case "perk": {
        const { seq, perk } = message.payload;
        act({ type: "perk", profileId, perk }, seq);
        return;
      }
      case "crystal": {
        const { seq, ...rest } = message.payload;
        act({ type: "crystal", profileId, ...rest }, seq);
        return;
      }
      case "charm": {
        const { seq, op, slot, from, x, y, z } = message.payload;
        act(
          {
            type: "charm",
            profileId,
            op,
            slot,
            ...(from !== undefined ? { from } : {}),
            ...(x !== undefined && y !== undefined && z !== undefined ? { x, y, z } : {}),
          },
          seq,
        );
        return;
      }
      case "signature": {
        const { seq, recipe, name } = message.payload;
        act({ type: "signature", profileId, recipe, name }, seq);
        return;
      }
      case "petAdopt": {
        const { seq, slot, pet } = message.payload;
        act({ type: "petAdopt", profileId, slot, pet }, seq);
        return;
      }
      case "calling": {
        const { seq, ...rest } = message.payload;
        act({ type: "calling", profileId, ...rest }, seq);
        return;
      }
      case "enchant": {
        const { seq, ...rest } = message.payload;
        act({ type: "enchant", profileId, ...rest }, seq);
        return;
      }
      case "socket": {
        const { seq, slot, at } = message.payload;
        act({ type: "socket", profileId, slot, at }, seq);
        return;
      }
      case "research": {
        const { seq, ...rest } = message.payload;
        act({ type: "research", profileId, ...rest }, seq);
        return;
      }
      case "capstone": {
        const { seq, at } = message.payload;
        act({ type: "capstone", profileId, ...(at ?? {}) }, seq);
        return;
      }
      case "cart": {
        const { seq, ...op } = message.payload;
        act({ type: "cart", profileId, op }, seq);
        return;
      }
      case "schedule": {
        const { seq, cart, stops } = message.payload;
        const plain = stops.map(({ n, ...stop }) => (n === undefined ? stop : { ...stop, n }));
        act({ type: "schedule", profileId, cart, stops: plain }, seq);
        return;
      }
      case "blueprintSave": {
        const { seq, from, to, height, name } = message.payload;
        const player = this.game.players.get(profileId);
        if (!player) return;
        if ((player.blueprints ?? []).length >= balance.blueprints.perCharacter) {
          return this.refuse(sessionId, "blueprint_limit", seq);
        }
        const zone = this.game.zones[player.zoneId];
        if (!zone) return this.refuse(sessionId, "wrong_target", seq);
        const data = readBlueprint(
          stateSource(zone, LOOKUPS.blockTable),
          from,
          to,
          height,
          balance.blueprints,
        );
        if (data === "blueprint_too_big") return this.refuse(sessionId, data, seq);
        const cut = [...cleanChat(name)].slice(0, balance.blueprints.nameLength).join("");
        const named = (this.game.filter ? filterText(cut) : cut) || "Blueprint";
        this.options.storage.saveBlueprint(profileId, named, data).then(
          (code) => {
            act({ type: "blueprintKeep", profileId, code, name: named, size: data.size }, seq);
            this.send(this.sessionOf.get(profileId), {
              type: "blueprint",
              payload: { code, name: named },
            });
          },
          () => this.refuse(sessionId, "busy", seq),
        );
        return;
      }
      case "blueprintPlace": {
        const { seq, code, rotation, ...at } = message.payload;
        const upper = code.trim().toUpperCase();
        if (!isBlueprintCode(upper)) return this.refuse(sessionId, "unknown_code", seq);
        this.options.storage.loadBlueprint(upper).then(
          (found) => {
            if (!found) return this.refuse(sessionId, "unknown_code", seq);
            act(
              {
                type: "ghostPlace",
                profileId,
                code: upper,
                name: found.name,
                at,
                turn: rotation as 0 | 1 | 2 | 3,
                data: found.data,
              },
              seq,
            );
          },
          () => this.refuse(sessionId, "busy", seq),
        );
        return;
      }
      case "blueprintRemove": {
        const { seq, id } = message.payload;
        act({ type: "ghostRemove", profileId, id }, seq);
        return;
      }
      case "blueprintForget": {
        const { seq, code } = message.payload;
        act({ type: "blueprintForget", profileId, code }, seq);
        return;
      }
      case "stationName": {
        const { seq, name, ...at } = message.payload;
        act({ type: "stationName", profileId, ...at, name: cleanChat(name) }, seq);
        return;
      }
      case "boat": {
        const { seq, ...op } = message.payload;
        act({ type: "boat", profileId, op }, seq);
        return;
      }
      case "setHeading": {
        const { seq, region, ...at } = message.payload;
        act({ type: "heading", profileId, ...at, region }, seq);
        return;
      }
      case "helm": {
        const { seq, ...at } = message.payload;
        act({ type: "helmLook", profileId, ...at }, seq);
        return;
      }
      case "eddy": {
        const payload = message.payload;
        const op =
          payload.op === "start"
            ? { kind: "start" as const, depth: payload.depth }
            : { kind: "boon" as const, boon: payload.boon };
        act({ type: "eddy", profileId, op }, payload.seq);
        return;
      }
      case "petName":
        act({ type: "petName", profileId, name: message.payload.name }, message.payload.seq);
        return;
      case "petOpen":
        act({ type: "petOpen", profileId }, message.payload.seq);
        return;
      case "draughts": {
        const { seq, x, y, z, op, path, villager } = message.payload;
        act(
          {
            type: "draughts",
            profileId,
            x,
            y,
            z,
            op,
            ...(path ? { path } : {}),
            ...(villager ? { villager } : {}),
          },
          seq,
        );
        return;
      }
      case "wardrobe": {
        const { seq, x, y, z, dye, ...rest } = message.payload;
        const look = { ...rest, ...(dye === undefined ? {} : { dye }) };
        act({ type: "wardrobe", profileId, x, y, z, look }, seq);
        return;
      }
      case "dev":
        this.dev(sessionId, profileId, message.payload);
        return;
      case "sellTo": {
        const { seq, ...rest } = message.payload;
        act({ type: "sellTo", profileId, ...rest }, seq);
        return;
      }
      case "claimChain":
        act(
          { type: "claimChain", profileId, villager: message.payload.villager },
          message.payload.seq,
        );
        return;
      case "playScene": {
        const { seq, villager, scene } = message.payload;
        act({ type: "playScene", profileId, villager, scene }, seq);
        return;
      }
    }
  }

  /** A refusal that came after the step that asked (a contraption held up too long, 6.3). */
  private refuseLater(profileId: string, reason: RejectReason): void {
    const session = this.sessionOf.get(profileId);
    if (session !== undefined) this.refuse(session, reason);
  }

  private refuse(
    sessionId: string,
    reason: RejectReason,
    seq?: number,
    missing?: readonly CookNeed[],
  ): void {
    this.options.transport.send(sessionId, {
      type: "reject",
      payload: {
        ...(seq === undefined ? {} : { seq }),
        reason,
        ...(reason === "missing" && missing ? { missing: [...missing] } : {}),
      },
    });
  }

  /** Movement, with a check that nobody spends more time than has passed (7.5). */
  private input(
    session: Session,
    input: Extract<ClientMessage, { type: "input" }>["payload"],
    nowMs: number,
  ): void {
    const { profileId, sessionId } = session.presence;
    const meta = this.metas.get(profileId);
    const before = this.game.players.get(profileId);
    if (!meta || !before) return;
    meta.lastSeq = input.seq;

    const { net } = balance;
    session.credit = Math.min(
      net.inputCreditCapMs,
      session.credit + Math.max(0, nowMs - session.creditAtMs),
    );
    session.creditAtMs = Math.max(session.creditAtMs, nowMs);
    if (session.credit < input.dtMs) {
      // Dropped: the player stays where the host has them, at real speed.
      session.strikes = session.strikes.filter(
        (at) => nowMs - at < net.speedStrikeWindowSec * 1000,
      );
      session.strikes.push(nowMs);
      if (session.strikes.length >= net.speedStrikes) {
        session.strikes = [];
        this.refuse(sessionId, "too_fast");
      }
      return;
    }
    session.credit -= input.dtMs;

    const { dx, dy, leap, dtMs } = input;
    const dodge = input.dodge === true ? { dodge: true } : {};
    const attack = input.attack === true ? { attack: true } : {};
    const aim = input.aim ? { aim: input.aim } : {};
    this.apply({
      type: "move",
      profileId,
      input: { dx, dy, leap, dtMs, ...dodge, ...attack, ...aim },
    });
    if (input.dx !== 0 || input.dy !== 0) {
      meta.movedAtTick = this.game.tick;
      meta.facing = input.dx < 0 ? "left" : input.dx > 0 ? "right" : input.dy < 0 ? "up" : "down";
    }
    const after = this.game.players.get(profileId);
    if (before.body.fallMs > 0 && after?.body.fallMs === 0) {
      this.options.transport.send(sessionId, {
        type: "event",
        payload: { kind: "respawn", data: {} },
      });
    }
  }

  private sendChunks(
    session: Session,
    request: Extract<ClientMessage, { type: "requestChunks" }>["payload"],
  ): void {
    const { sessionId, profileId } = session.presence;
    const zoneId = this.game.players.get(profileId)?.zoneId;
    const zone = zoneId === request.zoneId ? this.game.zones[request.zoneId] : undefined;
    if (!zone) {
      this.refuse(sessionId, "not_allowed");
      return;
    }
    for (const { cx, cy } of request.coords) {
      session.chunks.add(subscriptionKey(request.zoneId, cx, cy));
      this.options.transport.send(sessionId, {
        type: "chunk",
        payload: {
          zoneId: request.zoneId,
          cx,
          cy,
          bytes: chunkBytes(zone.grid, cx, cy, content) ?? new Uint8Array(0),
          tileEntities: entitiesInChunk(zone, cx, cy).map(publicEntity),
        },
      });
    }
  }

  private say(
    session: Session,
    chat: Extract<ClientMessage, { type: "chat" }>["payload"],
    nowMs: number,
  ): void {
    const { sessionId, profileId } = session.presence;
    const cleaned = cleanChat(chat.text);
    // The profanity filter, on by default, covers chat as it covers signs (call 26).
    const text = this.game.filter ? filterText(cleaned) : cleaned;
    if (text.length === 0) {
      this.refuse(sessionId, "bad_message", chat.seq);
      return;
    }
    if (text.length > balance.chat.maxLength) {
      this.refuse(sessionId, "chat_too_long", chat.seq);
      return;
    }
    // The host stamps the name and the time. A client never says who it is.
    const line: ChatLine = {
      from: { profileId, name: this.metas.get(profileId)?.name ?? session.presence.name },
      text,
      ts: Math.max(0, Math.floor(nowMs)),
    };
    this.chat.push(line);
    if (this.chat.length > balance.chat.keptLines) {
      this.chat.splice(0, this.chat.length - balance.chat.keptLines);
    }
    this.broadcast({ type: "chat", payload: line });
    // Chat is kept on a best effort: a lost line must never trouble the world.
    this.options.storage.appendChat(this.options.worldId, line).catch(() => undefined);
  }

  // Time

  /**
   * Moves the world forward to `nowMs` in fixed steps. Call this often (the
   * server calls it from the room's timer). Returns the number of ticks run.
   * A world with nobody connected does not move at all (D-046).
   */
  advance(nowMs: number): number {
    if (this.stopped) return 0;
    this.driveSaves(nowMs);
    if (this.sessions.size === 0) {
      this.lastAdvanceMs = Math.max(this.lastAdvanceMs, nowMs);
      this.accumulatorMs = 0;
      return 0;
    }
    this.accumulatorMs += Math.max(0, nowMs - this.lastAdvanceMs);
    this.lastAdvanceMs = Math.max(this.lastAdvanceMs, nowMs);

    let count = 0;
    while (this.accumulatorMs >= SIM_TICK_MS && count < MAX_CATCH_UP_TICKS) {
      this.accumulatorMs -= SIM_TICK_MS;
      for (const [profileId, leaveAtMs] of [...this.away]) {
        if (nowMs >= leaveAtMs) this.removeCharacter(profileId);
      }
      this.apply({ type: "tick" });
      this.followTrails();
      if (this.game.tick % SYNC_EVERY === 0) this.sync();
      count += 1;
    }
    // Time is never owed after a stall: a hiccup must not fast-forward the world.
    if (this.accumulatorMs >= SIM_TICK_MS) this.accumulatorMs = 0;
    return count;
  }

  /** Notes where each character stands this tick, for build mode's reach (6.12). */
  private followTrails(): void {
    const keep = balance.buildMode.reachTrailTicks;
    for (const [profileId, meta] of this.metas) {
      const body = this.game.players.get(profileId)?.body;
      if (!body) continue;
      meta.trail.push({ x: body.x, y: body.y, h: body.h });
      if (meta.trail.length > keep) meta.trail.splice(0, meta.trail.length - keep);
    }
  }

  /** Tells each character in a boat at a dock where, and whether they hold its helm (5.5). */
  private tellAboard(): void {
    const seats = new Map<string, Player[]>();
    for (const player of [...this.game.players.values()].sort((a, b) =>
      a.profileId < b.profileId ? -1 : 1,
    )) {
      const at = player.aboard;
      if (!at) continue;
      const key = `${player.zoneId}|${at.x},${at.y},${at.z}`;
      seats.set(key, [...(seats.get(key) ?? []), player]);
    }
    for (const list of seats.values())
      list.sort((a, b) => (a.aboard?.since ?? 0) - (b.aboard?.since ?? 0));
    for (const player of this.game.players.values()) {
      const at = player.aboard;
      const first = at ? seats.get(`${player.zoneId}|${at.x},${at.y},${at.z}`)?.[0] : undefined;
      const helm = first?.profileId === player.profileId;
      const told = at ? `${at.x},${at.y},${at.z},${helm ? 1 : 0}` : "";
      if ((this.sentAboard.get(player.profileId) ?? "") === told) continue;
      this.sentAboard.set(player.profileId, told);
      this.send(this.sessionOf.get(player.profileId), {
        type: "aboard",
        payload: { at: at ? { x: at.x, y: at.y, z: at.z, helm } : null },
      });
    }
  }

  /**
   * A player went into another zone (v0.4, 3.2): what they had of the old one
   * is dropped, and they are told the new one's bounds so they ask for its
   * chunks. The next sync shows them its players, drops and villagers only.
   */
  private changedZone(profileId: string, from: string, to: string): void {
    const sessionId = this.sessionOf.get(profileId);
    const session = sessionId === undefined ? undefined : this.sessions.get(sessionId);
    const zone = this.game.zones[to];
    if (!session || sessionId === undefined || !zone) return;
    for (const key of [...session.chunks]) {
      if (key.startsWith(`${from}|`)) session.chunks.delete(key);
    }
    session.machine = false;
    this.send(sessionId, { type: "zone", payload: { zoneId: to, bounds: zone.bounds } });
    this.sendDungeon(sessionId, to);
    this.sync();
  }

  /** Hands the transport the state everyone shares (7.3). */
  private sync(): void {
    const players = new Map<string, SyncPlayer>();
    const sorted = [...this.game.players.values()].sort((a, b) =>
      a.profileId < b.profileId ? -1 : 1,
    );
    for (const player of sorted) {
      const meta = this.metas.get(player.profileId);
      if (!meta) continue;
      const walking = this.game.tick - meta.movedAtTick <= WALK_TICKS;
      const action =
        player.body.fallMs > 0
          ? "falling"
          : player.lying
            ? "sleep"
            : player.sitting
              ? "sit"
              : player.breaking
                ? "tool"
                : walking
                  ? "walk"
                  : "idle";
      players.set(this.sessionOf.get(player.profileId) ?? `away:${player.profileId}`, {
        zoneId: player.zoneId,
        profileId: player.profileId,
        name: meta.name,
        isGuest: meta.isGuest,
        x: player.body.x,
        y: player.body.y,
        h: player.body.h,
        facing: codeOf(FACINGS, meta.facing),
        action: codeOf(PLAYER_ACTIONS, action),
        held: player.inventory[player.selected]?.item ?? "",
        hair: meta.appearance.hair,
        outfit: meta.appearance.outfit,
        skin: meta.appearance.skin ?? 0,
        eyes: meta.appearance.eyes ?? 0,
        dye: meta.appearance.dye ?? "",
        // A pet goes with its player: one waiting out a disconnect shows none (acceptance 181).
        pet:
          player.petAt && player.pet && this.sessionOf.has(player.profileId)
            ? player.pet.species
            : "",
        petX: player.petAt?.x ?? 0,
        petY: player.petAt?.y ?? 0,
        petH: player.petAt?.h ?? 0,
        familiar: player.familiars?.active ?? "",
        lastSeq: meta.lastSeq,
        woozy: player.modifiers.some((held) => held.id === balance.time.woozy),
        hearts: Math.ceil(player.health / balance.character.hpPerHeart),
        maxHearts: player.maxHearts,
        line: player.fishing
          ? lineCode(player.fishing.state, player.fishing.at.x, player.fishing.at.y)
          : 0,
        down: player.combat.down !== null,
        statuses: packStatuses(player.statuses),
      });
    }

    const drops = new Map<string, SyncDrop>();
    const blinkTicks = ticks(balance.drops.blinkSec);
    for (const zoneId of Object.keys(this.game.zones).sort()) {
      for (const drop of this.game.zones[zoneId]?.drops ?? []) {
        drops.set(zoneId === HOME_ZONE ? String(drop.id) : `${zoneId}:${drop.id}`, {
          zoneId,
          item: drop.stack.item,
          count: drop.stack.count,
          x: drop.x,
          y: drop.y,
          h: drop.h,
          blink: drop.despawnAtTick - this.game.tick <= blinkTicks,
          owner: drop.for ?? "",
        });
      }
    }
    const villagers = new Map<string, SyncVillager>();
    for (const [id, villager] of Object.entries(this.game.villagers).sort(([a], [b]) =>
      a < b ? -1 : 1,
    )) {
      // Along as a companion: seen in their player's zone (call 40).
      const owner = villager.companionOf ? this.game.players.get(villager.companionOf) : undefined;
      if (owner && owner.zoneId !== HOME_ZONE) {
        const zone = this.game.zones[owner.zoneId];
        const along = zone?.combat?.companions.find((one) => one.villager === id);
        if (along) {
          villagers.set(id, {
            zoneId: owner.zoneId,
            x: along.x,
            y: along.y,
            h: along.h,
            facing: codeOf(FACINGS, facingOf(along.aim)),
            action: codeOf(PLAYER_ACTIONS, "idle"),
            health: Math.ceil((255 * along.health) / Math.max(1, along.maxHealth)),
          });
        }
        continue;
      }
      const walking = villager.path !== null && villager.path.length > 0;
      villagers.set(id, {
        // Villagers live on the home island.
        zoneId: HOME_ZONE,
        x: villager.pos.x,
        y: villager.pos.y,
        h: villager.pos.h,
        facing: codeOf(FACINGS, villager.facing),
        action: codeOf(PLAYER_ACTIONS, villager.asleep ? "sleep" : walking ? "walk" : "idle"),
        health: 255,
      });
    }
    const creatures = new Map<string, SyncCreature>();
    for (const zoneId of Object.keys(this.game.zones).sort()) {
      for (const creature of this.game.zones[zoneId]?.combat?.creatures ?? []) {
        creatures.set(`${zoneId}:${creature.id}`, {
          zoneId,
          id: creature.id,
          def: creature.def,
          x: creature.x,
          y: creature.y,
          h: creature.h,
          facing: codeOf(FACINGS, facingOf(creature.aim)),
          action: codeOf(
            CREATURE_ACTIONS,
            creature.hiding || creature.diving
              ? "hidden"
              : creature.dizzyUntilTick > this.game.tick
                ? "dizzy"
                : creature.windup
                  ? "windup"
                  : "idle",
          ),
          health: Math.ceil((255 * creature.health) / Math.max(1, creature.maxHealth)),
          statuses: packStatuses(creature.statuses),
          strands: (creature.strands ?? [])
            .map((one) => `${one.undone ? "~" : ""}${one.aspect}`)
            .join(","),
          sky: skyOfCreature(creature),
        });
      }
    }
    const { clock, weather } = this.game;
    // Barn animals sleep from 20:00 until the morning (5.9).
    const { dayStartHour, ticksPerHour } = balance.time;
    const hour = (dayStartHour + Math.floor(clock.tickOfDay / ticksPerHour)) % 24;
    const asleep = hour >= balance.animals.sleepHour || hour < dayStartHour;
    const animals = new Map<string, SyncAnimal>();
    for (const animal of Object.values(this.game.animals).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      animals.set(animal.id, {
        zoneId: animal.zoneId,
        def: animal.def,
        x: animal.pos.x,
        y: animal.pos.y,
        h: animal.pos.h,
        asleep,
        ready: animal.ready !== null,
        coat: animal.genes?.coat ?? 0,
        young: isYoung(animal, clock.day),
        genes: animal.genes
          ? `${animal.genes.yield},${animal.genes.speed},${animal.genes.temperament}`
          : "1,1,1",
      });
    }
    // Carts on track, with what a driver's prediction runs from (v0.5, 5.4, D-199).
    const carts = cartRecords(this.game.zones, LOOKUPS);
    // Bugs out near players (v0.8, 5.11), placed to a tenth of a tile.
    const bugs = new Map<string, SyncBug>();
    for (const zoneId of Object.keys(this.game.zones).sort()) {
      for (const bug of this.game.zones[zoneId]?.bugs ?? []) {
        bugs.set(`${zoneId}:${bug.id}`, {
          zoneId,
          def: bug.def,
          x: Math.round(bug.x * 10) / 10,
          y: Math.round(bug.y * 10) / 10,
          h: bug.h,
        });
      }
    }
    this.options.transport.sync({
      creatures,
      animals,
      carts,
      bugs,
      tick: this.game.tick,
      day: clock.day,
      minute: Math.floor((clock.tickOfDay * 60) / balance.time.ticksPerHour),
      weather: weather.today,
      current: weather.current,
      // The day's wind and the vane's forecast, as "weather:wind" days (v0.5, 5.2).
      wind: windOf(this.game, balance),
      forecast: (weather.forecast ?? []).map((day) => `${day.weather}:${day.wind}`).join(","),
      players,
      drops,
      blooms: this.game.blooms,
      villagers,
    });
  }

  // Saving (section 8)

  private markAllDirty(): void {
    for (const zoneId of Object.keys(this.game.zones)) this.markZoneDirty(zoneId);
  }

  private markZoneDirty(zoneId: string): void {
    const zone = this.game.zones[zoneId];
    if (!zone) return;
    for (const { cx, cy } of chunksOf(zone.bounds)) {
      const key = subscriptionKey(zoneId, cx, cy);
      this.dirtyChunks.add(key);
      this.dirtyEntityChunks.add(key);
    }
  }

  /** Everything that changed since the last save that worked. */
  private buildDelta(): SaveDelta {
    const split = (key: string) => {
      const [zoneId = "", coords = ""] = key.split("|");
      const [cx = 0, cy = 0] = coords.split(",").map(Number);
      return { zoneId, cx, cy, zone: this.game.zones[zoneId] };
    };
    const chunks: SaveDelta["chunks"][number][] = [];
    const removedChunks: SaveDelta["removedChunks"][number][] = [];
    // An Eddy run is never saved (3.3): its waves were paid as they ended.
    const kept = (key: string) => !split(key).zoneId.startsWith(EDDY_RUN);
    for (const key of [...this.dirtyChunks].filter(kept)) {
      const { zoneId, cx, cy, zone } = split(key);
      const bytes = zone ? chunkBytes(zone.grid, cx, cy, content) : null;
      if (bytes) chunks.push({ zoneId, cx, cy, bytes });
      else removedChunks.push({ zoneId, cx, cy });
    }
    const tileEntityChunks: SaveDelta["tileEntityChunks"][number][] = [];
    for (const key of [...this.dirtyEntityChunks].filter(kept)) {
      const { zoneId, cx, cy, zone } = split(key);
      tileEntityChunks.push({
        zoneId,
        cx,
        cy,
        entities: zone ? entitiesInChunk(zone, cx, cy).map(savedEntity) : [],
      });
    }
    const characters: CharacterState[] = [...this.parked.values()];
    for (const player of this.game.players.values()) {
      const meta = this.metas.get(player.profileId);
      if (meta) characters.push(this.characterOf(player, meta));
    }
    return {
      state: worldStateOf(this.game, this.seed, this.rng.state, this.rest),
      chunks,
      removedChunks,
      tileEntityChunks,
      characters,
    };
  }

  /**
   * Starts a save unless one is running. A save that fails loses nothing: what
   * it meant to write is marked again and goes out with the next try, which
   * comes sooner and sooner apart (1, 2, 4, up to 30 s).
   */
  private startSave(nowMs: number): Promise<boolean> {
    if (this.saving) return this.saving;
    const delta = this.buildDelta();
    const chunkKeys = [...this.dirtyChunks];
    const entityKeys = [...this.dirtyEntityChunks];
    this.dirtyChunks.clear();
    this.dirtyEntityChunks.clear();
    const { world } = balance;

    const attempt = this.options.storage.saveWorld(this.options.worldId, delta).then(
      () => {
        for (const character of delta.characters) {
          // Saved, unless it changed again while the save was on its way.
          if (this.parked.get(character.profileId) === character)
            this.parked.delete(character.profileId);
        }
        if (this.troubleTold) {
          this.broadcast({ type: "event", payload: { kind: "saveTrouble", data: { ok: true } } });
        }
        this.failingSinceMs = null;
        this.retryDelayMs = 0;
        this.troubleTold = false;
        this.nextSaveAtMs = nowMs + world.saveIntervalSec * 1000;
        return true;
      },
      (error: unknown) => {
        this.options.onSaveError?.(error);
        for (const key of chunkKeys) this.dirtyChunks.add(key);
        for (const key of entityKeys) this.dirtyEntityChunks.add(key);
        this.failingSinceMs ??= nowMs;
        this.retryDelayMs = Math.min(
          world.saveRetryMaxSec * 1000,
          this.retryDelayMs === 0 ? 1000 : this.retryDelayMs * 2,
        );
        this.nextSaveAtMs = nowMs + this.retryDelayMs;
        if (!this.troubleTold && nowMs - this.failingSinceMs >= world.saveTroubleAfterSec * 1000) {
          this.troubleTold = true;
          this.broadcast({ type: "event", payload: { kind: "saveTrouble", data: { ok: false } } });
        }
        return false;
      },
    );
    this.saving = attempt;
    void attempt.then(() => {
      if (this.saving === attempt) this.saving = null;
    });
    return attempt;
  }

  /** Saves on the minute while players are here, and retries after a failure even when not. */
  private driveSaves(nowMs: number): void {
    if (this.saving || nowMs < this.nextSaveAtMs) return;
    if (this.sessions.size === 0 && this.failingSinceMs === null) return;
    void this.startSave(nowMs);
  }

  /** Resolves when no save is on its way. Never rejects. */
  async settled(): Promise<void> {
    while (this.saving) await this.saving;
  }

  /** Saves now. Rejects if the save did not work (it will still be retried). */
  async save(nowMs: number = this.lastAdvanceMs): Promise<void> {
    await this.settled();
    if (!(await this.startSave(nowMs))) throw new Error("world save failed");
  }

  /** Saves and shuts down. The host accepts nothing afterwards. */
  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    for (const sessionId of [...this.sessions.keys()]) {
      const profileId = this.sessions.get(sessionId)?.presence.profileId;
      this.sessions.delete(sessionId);
      if (profileId !== undefined) this.sessionOf.delete(profileId);
    }
    for (const profileId of [...this.game.players.keys()]) this.removeCharacter(profileId);
    this.sync();
    await this.save();
  }
}

/** Quest progress as a message carries it. */
function progressOf(progress: Readonly<Record<string, readonly number[]>>) {
  const copy: Record<string, number[]> = {};
  for (const [questId, numbers] of Object.entries(progress)) copy[questId] = [...numbers];
  return copy;
}

function seqOf(message: ClientMessage): number | undefined {
  return "seq" in message.payload ? message.payload.seq : undefined;
}

/**
 * The slack a hook or a tap is given: half the client's average round trip,
 * never more than half the allowance (D-079). No pings yet means none.
 */
export function slackTicksOf(rttMs: readonly number[]): number {
  if (rttMs.length === 0) return 0;
  const average = rttMs.reduce((sum, ms) => sum + ms, 0) / rttMs.length;
  const forgiven = Math.min(average, balance.minigame.rttAllowanceMs);
  return Math.round((forgiven / 2 / 1000) * SIM_TICK_RATE);
}

type ClientPayload<K extends ClientMessage["type"]> = Extract<
  ClientMessage,
  { type: K }
>["payload"];

type ServerPayload<K extends ServerMessage["type"]> = Extract<
  ServerMessage,
  { type: K }
>["payload"];

/** A line's news as the `fishing` message says it. */
function fishingPayload(news: FishingNews): ServerPayload<"fishing"> {
  switch (news.state) {
    case "waiting":
      return { state: "waiting", at: { ...news.at } };
    case "reeling":
      return { state: "reeling", startTick: news.startTick, pattern: { ...news.pattern } };
    case "caught":
      return {
        state: "caught",
        item: news.item,
        ...(news.fish ? { fish: news.fish } : {}),
        ...(news.size !== undefined ? { size: news.size } : {}),
      };
    default:
      return { state: news.state };
  }
}
