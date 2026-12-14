import { HOME_TEMPLATE, HOME_ZONE, content, type Spell, type balance } from "@azalea/content";
import type { Appearance, ChatLine } from "@azalea/protocol";
import {
  CHUNK_SIZE,
  EMPTY_WORLD,
  VILLAGER_MOOD,
  chunkCoord,
  chunkKey,
  createZoneState,
  decodeChunk,
  encodeChunk,
  gameLookups,
  type Activity,
  type Cell,
  type DailyRequest,
  type Drop,
  type Friendship,
  type GameContent,
  type GameState,
  type Job,
  type Grid,
  type Cart,
  type DungeonState,
  type HeldModifier,
  type MapPin,
  type OwnBlueprint,
  type ItemStack,
  type Milestones,
  type Payout,
  type PlotState,
  type QuestDone,
  type ScheduledEvent,
  type SkillState,
  type TileEntity,
  type Villager,
  type VillagerGoal,
  type ZoneBounds,
  type ZoneState,
  type PetState,
  type CallingsState,
  type ResearchState,
  type StarsState,
  type Wind,
} from "@azalea/sim";

/**
 * The saved shape of a world (docs/20-milestone-v0.1-spec.md, 3.4, and
 * docs/23-milestone-v0.2-spec.md, 3.1). Bumped when the shape changes:
 * migrations live in `./migrations`.
 */
export const SAVE_VERSION = 6;

/** What M0 saved: a seed and a clock, nothing else. */
export interface WorldStateV1 {
  readonly saveVersion: 1;
  readonly seed: number;
  readonly rngState: number;
  readonly time: { readonly tick: number };
}

/** Everything about a zone that is not a block or a tile entity. */
export interface ZoneMeta {
  readonly template: string;
  readonly bounds: ZoneBounds;
  readonly spawn: { readonly x: number; readonly y: number; readonly h: number };
  readonly events: readonly ScheduledEvent[];
  readonly drops: readonly Drop[];
  readonly nextDropId: number;
  /** The tick a zone with nobody in it froze at (D-110). Never set on home. */
  readonly pausedAt?: number;
  /** What the group has done in a dungeon zone (v0.4, 6.9). Only on a dungeon. */
  readonly dungeon?: DungeonState;
  /** Carts on track (v0.5, 5.4). Riders are never saved: they stand beside their cart on load. */
  readonly carts?: readonly Cart[];
  readonly nextCartId?: number;
  /** The biome island or the drifting island the zone is (v0.5, 3.2). */
  readonly island?: string;
  readonly drift?: string;
  /**
   * A voyage under way (6.5). Kept only so its boat is never lost: it lands
   * on load, before anyone is back.
   */
  readonly voyage?: NonNullable<ZoneState["voyage"]>;
}

/** What v0.1 saved: the island's zones and the pity counts. */
export interface WorldStateV2 {
  readonly saveVersion: 2;
  readonly seed: number;
  readonly rngState: number;
  readonly time: { readonly tick: number };
  readonly zones: Readonly<Record<string, ZoneMeta>>;
  readonly pity: Readonly<Record<string, number>>;
}

export interface VillagerState {
  readonly arrivedOnDay: number | null;
  readonly home: Cell | null;
  readonly pos: { readonly x: number; readonly y: number; readonly h: number };
  readonly goal: VillagerGoal;
  /** v0.4 (save version 6): happiness, the last favorite meal and the last week of a gift. */
  readonly happiness?: number;
  readonly fedDay?: number;
  readonly giftedWeek?: number;
  /** Tally's thanks kept for each character (v0.4, 5.18). Missing for everyone else. */
  readonly purse?: Readonly<Record<string, number>>;
  /** Their job from the job board (v0.4, 6.7). Missing: none. */
  readonly job?: Job | null;
  /** Job steps and the tool given for level 4 (v0.8, call 35). Missing: none. */
  readonly work?: Villager["work"];
}

/**
 * The parts of a world that later stages of v0.2 bring to life (plots and
 * helpers in D, blooms and villagers in E). They are in
 * the save from version 3 on, so those stages need no migration of their own.
 * Until then the host carries them from load to save as they are.
 */
export interface WorldRest {
  /** Real milliseconds, set by the host when the last player leaves. */
  readonly lastActiveAt: number | null;
  readonly villagers: Readonly<Record<string, VillagerState>>;
  /** Helpers at work in the world, for the cap. */
  readonly helpers: number;
  /** Set when an offline world was uploaded (v0.6, call 46): it never lists on the market. */
  readonly uploaded?: { readonly at: string };
}

/** Nothing begun. */
export const NEW_WORLD_REST: WorldRest = {
  lastActiveAt: null,
  villagers: {},
  helpers: 0,
};

export interface WorldState extends WorldRest {
  readonly saveVersion: typeof SAVE_VERSION;
  readonly seed: number;
  /** State of the seeded generator, so randomness resumes exactly after a save. */
  readonly rngState: number;
  /**
   * `tick` advances only while at least one player is connected. Day counts
   * from 1, and `tickOfDay` 0 is 6:00.
   */
  readonly time: { readonly tick: number; readonly day: number; readonly tickOfDay: number };
  /** `today` is a weather id (v0.1 worlds were migrated with a plain "clear"). `current` is the edge the drift comes from. */
  readonly weather: {
    readonly today: string;
    readonly current: number;
    /** Today's wind and a weather vane's days ahead (v0.5, 5.2). Absent before v0.5. */
    readonly wind?: Wind;
    readonly forecast?: readonly { readonly weather: string; readonly wind: Wind }[];
  };
  /** Counts that start again each morning (trade limits). */
  readonly daily: Readonly<Record<string, number>>;
  readonly zones: Readonly<Record<string, ZoneMeta>>;
  /** Misses in a row for loot rolls with a pity count, by "source>item". */
  readonly pity: Readonly<Record<string, number>>;
  readonly flags: Readonly<Record<string, true>>;
  /** By "kind" and "kind:id", as in "crafted:item.rope". */
  readonly counters: Readonly<Record<string, number>>;
  /** "harvested" holds the species that have been harvested ripe. */
  readonly seen: Readonly<Record<string, readonly string[]>>;
  readonly quests: Readonly<Record<string, QuestDone>>;
  /** Petals open, 0 to 5. */
  readonly blooms: number;
  /** Assist mode (v0.4, 6.8). Missing in older saves: off. */
  readonly assist?: boolean;
  /** The profanity filter (v0.4, call 26). Missing in older saves: on. */
  readonly filter?: boolean;
  /** Barn animals (v0.4, 5.9). Missing in older saves: none. */
  readonly animals?: GameState["animals"];
  /** Land plots that were looked at or raised, by "px,py". */
  readonly plots: Readonly<Record<string, PlotState>>;
  /** Stacks of each item the crates sold this morning, for the day's dip (v0.3, 6.9). */
  readonly sold: Readonly<Record<string, number>>;
  /** What the crates paid characters who were away, given when they next come in (6.9). */
  readonly unpaid: Readonly<Record<string, Payout>>;
  /** Today's requests (v0.4, 5.4). */
  readonly requests: { readonly day: number; readonly list: readonly DailyRequest[] };
  /** Community projects placed (v0.4, 5.6). Missing in older saves: none. */
  readonly projects?: GameState["projects"];
  /** Orders on the notice board, and the next order's id (5.4). Missing in older saves: none. */
  readonly orders?: GameState["orders"];
  readonly nextOrder?: number;
  /** Today's festival, the island rating and the caravan docked (5.4, 5.14, 6.14). Missing in older saves: none. */
  readonly festival?: GameState["festival"];
  readonly rating?: GameState["rating"];
  readonly caravan?: GameState["caravan"];
  /** The sky, the biome islands found and the drifting islands about (v0.5, 3.1). Missing in older saves: none. */
  readonly sky?: GameState["sky"];
  readonly islands?: GameState["islands"];
  readonly drifting?: GameState["drifting"];
  /** The world's pins (v0.6, call 44). Missing in older saves: none. */
  readonly pins?: GameState["pins"];
  /** Blueprints placed as ghosts (v0.6, 6.7). Missing: none. */
  readonly ghosts?: GameState["ghosts"];
  /** Lasting rites (v0.9, 5.2). Missing: none. */
  readonly rites?: GameState["rites"];
  /** Golems (v0.9, 5.5). Missing: none. */
  readonly golems?: GameState["golems"];
  /** The world's brew book (v0.7, 6.4). Missing: nothing brewed yet. */
  readonly brewBook?: GameState["brewBook"];
  /** Everything the museum shows (v0.8, 5.10). Missing: nothing yet. */
  readonly museum?: GameState["museum"];
  /** The day the Eclipse Tonic was last drunk (v0.7, 5.4). */
  readonly eclipseDay?: number;
  /** Canopy buds opened (v0.7, 6.10). Missing: none. */
  readonly buds?: number;
  /** The day each wild hive was last scooped (v0.8, 5.3). */
  readonly wildHives?: GameState["wildHives"];
  /** Gentle Rain under way (v0.7, 5.5). */
  readonly gentleRain?: GameState["gentleRain"];
  /** The Rite of Seasons' areas (v0.7, 5.5). Missing: none. */
  readonly seasonAreas?: GameState["seasonAreas"];
}

/** What v0.3 saved: everything but the parts v0.4 adds. */
export type WorldStateV5 = Omit<WorldState, "saveVersion" | "requests"> & {
  readonly saveVersion: 5;
};

/** What v0.2 saved: everything but the parts v0.3 adds. */
export type WorldStateV3 = Omit<WorldState, "saveVersion" | "sold" | "unpaid" | "requests"> & {
  readonly saveVersion: 3;
};

/** What v0.3 saved before fishing and the crate's payout (stage D). */
export type WorldStateV4 = Omit<WorldState, "saveVersion" | "unpaid" | "requests"> & {
  readonly saveVersion: 4;
};

export type SavedWorldState =
  WorldStateV1 | WorldStateV2 | WorldStateV3 | WorldStateV4 | WorldStateV5 | WorldState;

/** The later-stage parts of a saved world, to carry until the next save. */
export function restOf(state: WorldState): WorldRest {
  const { lastActiveAt, villagers, helpers, uploaded } = state;
  return { lastActiveAt, villagers, helpers, ...(uploaded ? { uploaded } : {}) };
}

/** A character as v0.1 saved it. */
export interface CharacterStateV2 {
  readonly profileId: string;
  readonly name: string;
  readonly appearance: Appearance;
  readonly zoneId: string;
  readonly pos: { readonly x: number; readonly y: number; readonly h: number };
  readonly inventory: readonly (ItemStack | null)[];
  readonly selected: number;
  readonly activity: Activity | null;
}

/** One character: a profile's body, belongings and progress in one world. */
export interface CharacterState extends CharacterStateV2, CharacterV3 {
  /** Skills that have been used. One that is missing is at level 1. */
  readonly skills: Readonly<Record<string, SkillState>>;
  readonly bed: Cell | null;
  readonly hasSlept: boolean;
  readonly modifiers: readonly HeldModifier[];
  /** Quests whose rewards this character has taken. */
  readonly claimed: readonly string[];
  /** At most 3. */
  readonly pins: readonly string[];
}

/** What v0.3 adds to a character (docs/24-milestone-v0.3-spec.md, 3.1). */
export interface CharacterV3 {
  /** Health points, `balance.character.hpPerHeart` a heart (D-087). */
  readonly health: number;
  readonly maxHearts: number;
  readonly pels: number;
  readonly journal: readonly string[];
  readonly cookbook: readonly string[];
  readonly backpack: boolean;
  /** v0.6: the cards in the worn backpack (call 45). Absent is none. */
  readonly backpackCards?: readonly (ItemStack | null)[];
  /** The biggest of each fish caught, in centimeters (6.8). */
  readonly catches: Readonly<Record<string, number>>;
  /** Casts today, for the junk-free first casts. */
  readonly casts: { readonly day: number; readonly count: number };
  /** Remapped keys and buttons (12). Empty when nothing is remapped. */
  readonly bindings: Readonly<Record<string, string>>;
  /** v0.5: auto-attack or aim by hand (D-151). Absent is auto. */
  readonly combatMode?: "auto" | "manual";
  /** v0.6: the character's own marks on the map (call 44). Absent is none. */
  readonly mapPins?: readonly MapPin[];
  /** v0.6: the blueprints the character keeps (6.7). Absent is none. */
  readonly blueprints?: readonly OwnBlueprint[];
  /** v0.4: friendship with each villager met, and the steps of each story claimed (5.2, 5.3). */
  readonly friendship: Readonly<Record<string, Friendship>>;
  readonly chains: Readonly<Record<string, number>>;
  /** v0.4: the weapon slots (three, open or not) and the accessory slots (5.11). */
  readonly weapons: readonly (ItemStack | null)[];
  readonly accessories: readonly (ItemStack | null)[];
  /** v0.4 stage C: Merit, milestones and licenses (5.5), and the locker (3.1). */
  readonly merit: number;
  readonly meritEarned: number;
  readonly milestones: Milestones;
  readonly lifetime: readonly string[];
  readonly licenses: readonly string[];
  readonly locker: readonly (ItemStack | null)[];
  /** v0.4 stage E: the character's pet and the pup's bag (call 24). */
  readonly pet: PetState | null;
  /** v0.7: the callings tried, their ranks and the one active (5.1). Absent is none. */
  readonly callings?: CallingsState;
  /** v0.7: research points, entries known and things scanned (5.6). Absent is none. */
  readonly research?: ResearchState;
  /** v0.8: cooks of each named recipe and signature names (5.6). Absent is none. */
  readonly mastery?: Readonly<Record<string, number>>;
  readonly signatures?: Readonly<Record<string, string>>;
  /** v0.8: the codex entries found (5.10). Absent is none. */
  readonly codex?: readonly string[];
  /** v0.9: the Wellspring and hearts still growing back (5.2). Absent is none. */
  readonly vitality?: { readonly stored: number; readonly orb: number };
  readonly heartsGiven?: number;
  /** v0.9: the charm pouch's charms (5.2). Absent is no pouch. Charms come back off. */
  readonly charms?: { readonly slots: readonly (ItemStack | null)[] };
  /** v0.9: constellations traced, the one attuned to, star XP and perks (5.3). Absent is none. */
  readonly stars?: StarsState;
  /** v0.9: glyphs learned, spells kept and the Aether left (5.4). Absent is none. */
  readonly spells?: {
    readonly aether: number;
    readonly glyphs: readonly string[];
    readonly kept: readonly Spell[];
  };
  /** v0.9: the familiars bound and the one beside them (5.5). Absent is none. */
  readonly familiars?: { readonly bound: readonly string[]; readonly active: string | null };
  /** v0.7: armor worn, hat, top and boots (5.8). Absent is none. */
  readonly armor?: readonly (ItemStack | null)[];
  /** v0.7: how many enchants the character has taken, which moves the lectern's seed (5.7). */
  readonly enchantSeed?: number;
}

/** A character as storage hands it back: it may be from before v0.2. */
export type SavedCharacter = CharacterStateV2 &
  Partial<Omit<CharacterState, keyof CharacterStateV2>> & {
    /**
     * Only on a character saved before D-087, when energy was a vital and
     * health counted 2 a heart. `migrateCharacter` scales its health.
     */
    readonly energy?: number;
    readonly maxEnergy?: number;
  };

export interface SavedChunk {
  readonly zoneId: string;
  readonly cx: number;
  readonly cy: number;
  /** The chunk in the sim's chunk format. */
  readonly bytes: Uint8Array;
}

export interface SavedTileEntity extends TileEntity {
  readonly zoneId: string;
}

/** A whole world as storage hands it back. `state` may be from an older version. */
export interface WorldSave {
  readonly state: SavedWorldState;
  readonly chunks: readonly SavedChunk[];
  readonly tileEntities: readonly SavedTileEntity[];
}

/** What changed since the last save. Written as one transaction or not at all (D-046). */
export interface SaveDelta {
  readonly state: WorldState;
  readonly chunks: readonly SavedChunk[];
  /** Chunks that no longer hold any block. */
  readonly removedChunks: readonly { zoneId: string; cx: number; cy: number }[];
  /** For each listed chunk, every tile entity now in it. The list replaces what was saved. */
  readonly tileEntityChunks: readonly {
    zoneId: string;
    cx: number;
    cy: number;
    entities: readonly TileEntity[];
  }[];
  readonly characters: readonly CharacterState[];
}

export type { ChatLine };

type Values = { content: GameContent; balance: typeof balance };

/** A brand new world: the starter island and nothing else. */
export function newGame(values: Values): GameState {
  return {
    tick: 0,
    zones: { [HOME_ZONE]: starterZone(values, 0) },
    players: new Map(),
    ...EMPTY_WORLD,
  };
}

function starterZone(values: Values, tick: number): ZoneState {
  const template = gameLookups(values.content).zoneTemplate(HOME_TEMPLATE);
  if (!template) throw new Error(`content has no ${HOME_TEMPLATE}`);
  return createZoneState(template, values, tick);
}

/**
 * Rebuilds the live game from a save. A world with no chunks for its home
 * zone gets the starter island, which is how an M0 world becomes a v0.1 one.
 */
export function gameFromSave(save: WorldSave & { state: WorldState }, values: Values): GameState {
  const table = gameLookups(values.content).blockTable;
  const tick = save.state.time.tick;
  const zones: Record<string, ZoneState> = {};

  for (const [zoneId, meta] of Object.entries(save.state.zones)) {
    const chunks = new Map<string, { cx: number; cy: number; cells: Uint16Array }>();
    for (const chunk of save.chunks) {
      if (chunk.zoneId !== zoneId) continue;
      const decoded = decodeChunk(chunk.bytes, table);
      if (!decoded.ok) {
        throw new Error(`chunk ${zoneId} ${chunk.cx},${chunk.cy} cannot be read: ${decoded.error}`);
      }
      chunks.set(chunkKey(chunk.cx, chunk.cy), {
        cx: chunk.cx,
        cy: chunk.cy,
        cells: decoded.cells,
      });
    }
    const tileEntities = new Map<string, TileEntity>();
    for (const { zoneId: owner, ...entity } of save.tileEntities) {
      if (owner === zoneId) tileEntities.set(`${entity.x},${entity.y},${entity.z}`, entity);
    }
    zones[zoneId] = { ...meta, grid: { chunks }, tileEntities, breaking: new Map() };
  }

  const home = zones[HOME_ZONE];
  if (!home || home.grid.chunks.size === 0) {
    const fresh = starterZone(values, tick);
    // Anything already waiting in the zone (drops, timers) is kept.
    zones[HOME_ZONE] = home
      ? { ...fresh, events: home.events, drops: home.drops, nextDropId: home.nextDropId }
      : fresh;
  }
  const {
    pity,
    flags,
    counters,
    seen,
    quests,
    time,
    weather,
    daily,
    blooms,
    assist,
    filter,
    animals,
    plots,
    sold,
    unpaid,
    requests,
    projects,
    orders,
    nextOrder,
    festival,
    rating,
    caravan,
    sky,
    islands,
    drifting,
    pins,
    ghosts,
    rites,
    golems,
    brewBook,
    museum,
    eclipseDay,
    buds,
    wildHives,
    gentleRain,
    seasonAreas,
  } = save.state;
  // A villager comes back where they were, and plans their walk again.
  const villagers: Record<string, Villager> = {};
  for (const [id, saved] of Object.entries(save.state.villagers)) {
    if (saved.arrivedOnDay === null) continue;
    villagers[id] = {
      arrivedOnDay: saved.arrivedOnDay,
      home: saved.home,
      pos: saved.pos,
      goal: saved.goal,
      facing: "down",
      path: null,
      asleep: false,
      ...VILLAGER_MOOD,
      happiness: saved.happiness ?? VILLAGER_MOOD.happiness,
      fedDay: saved.fedDay ?? VILLAGER_MOOD.fedDay,
      giftedWeek: saved.giftedWeek ?? VILLAGER_MOOD.giftedWeek,
      purse: saved.purse ?? VILLAGER_MOOD.purse,
      job: saved.job ?? null,
      ...(saved.work ? { work: saved.work } : {}),
    };
  }
  const lookups = gameLookups(values.content);
  // A save from before the weather had definitions names it plainly ("clear").
  const today = [weather.today, `weather.${weather.today}`].find((id) => lookups.weather(id));
  const dayTicks = values.balance.time.hoursPerDay * values.balance.time.ticksPerHour;
  // Quest progress is worked out again by the first check after loading.
  return {
    tick,
    zones,
    players: new Map(),
    pity,
    flags,
    counters,
    seen,
    quests,
    progress: {},
    clock: {
      day: Math.max(1, time.day),
      tickOfDay: Math.min(dayTicks - 1, Math.max(0, time.tickOfDay)),
    },
    weather: {
      today: today ?? EMPTY_WORLD.weather.today,
      current: weather.current,
      ...(weather.wind ? { wind: weather.wind } : {}),
      ...(weather.forecast
        ? { forecast: weather.forecast.filter((day) => lookups.weather(day.weather)) }
        : {}),
    },
    daily,
    blooms,
    assist: assist ?? false,
    filter: filter ?? true,
    animals: animals ?? EMPTY_WORLD.animals,
    plots,
    // A vote does not outlive the world going to sleep.
    sleep: EMPTY_WORLD.sleep,
    villagers,
    sold,
    unpaid,
    requests,
    projects: projects ?? EMPTY_WORLD.projects,
    orders: orders ?? EMPTY_WORLD.orders,
    nextOrder: nextOrder ?? EMPTY_WORLD.nextOrder,
    festival: festival ?? EMPTY_WORLD.festival,
    rating: rating ?? EMPTY_WORLD.rating,
    caravan: caravan ?? EMPTY_WORLD.caravan,
    sky: sky ?? EMPTY_WORLD.sky,
    islands: islands ?? EMPTY_WORLD.islands,
    drifting: drifting ?? EMPTY_WORLD.drifting,
    pins: pins ?? EMPTY_WORLD.pins,
    ...(ghosts?.length ? { ghosts } : {}),
    ...(rites?.length ? { rites } : {}),
    ...(golems?.length ? { golems } : {}),
    ...(brewBook ? { brewBook } : {}),
    ...(museum?.length ? { museum } : {}),
    ...(eclipseDay !== undefined ? { eclipseDay } : {}),
    ...(buds ? { buds } : {}),
    ...(wildHives ? { wildHives } : {}),
    ...(gentleRain ? { gentleRain } : {}),
    ...(seasonAreas?.length ? { seasonAreas } : {}),
  };
}

/** The part of the live game that is saved as world state. */
export function worldStateOf(
  game: GameState,
  seed: number,
  rngState: number,
  rest: WorldRest = NEW_WORLD_REST,
): WorldState {
  const zones: Record<string, ZoneMeta> = {};
  for (const [zoneId, zone] of Object.entries(game.zones)) {
    // An Eddy run is never kept: a restart ends it, its waves already paid (3.3).
    if (zone.eddy) continue;
    zones[zoneId] = {
      template: zone.template,
      bounds: zone.bounds,
      spawn: zone.spawn,
      events: zone.events,
      drops: zone.drops,
      nextDropId: zone.nextDropId,
      ...(zone.pausedAt !== undefined ? { pausedAt: zone.pausedAt } : {}),
      ...(zone.dungeon ? { dungeon: zone.dungeon } : {}),
      ...(zone.carts?.length
        ? { carts: zone.carts.map((cart) => ({ ...cart, riders: [], throttle: 0 })) }
        : {}),
      ...(zone.nextCartId !== undefined ? { nextCartId: zone.nextCartId } : {}),
      ...(zone.island !== undefined ? { island: zone.island } : {}),
      ...(zone.drift !== undefined ? { drift: zone.drift } : {}),
      ...(zone.voyage ? { voyage: zone.voyage } : {}),
    };
  }
  return {
    saveVersion: SAVE_VERSION,
    seed,
    rngState,
    time: { tick: game.tick, ...game.clock },
    weather: game.weather,
    daily: game.daily,
    zones,
    pity: game.pity,
    flags: game.flags,
    counters: game.counters,
    seen: game.seen,
    quests: game.quests,
    blooms: game.blooms,
    assist: game.assist,
    filter: game.filter,
    animals: game.animals,
    plots: game.plots,
    sold: game.sold,
    unpaid: game.unpaid,
    requests: game.requests,
    projects: game.projects,
    orders: game.orders,
    nextOrder: game.nextOrder,
    festival: game.festival,
    rating: game.rating,
    caravan: game.caravan,
    sky: game.sky,
    islands: game.islands,
    drifting: game.drifting,
    pins: game.pins,
    ...(game.ghosts?.length ? { ghosts: game.ghosts } : {}),
    ...(game.rites?.length ? { rites: game.rites } : {}),
    ...(game.golems?.length ? { golems: game.golems } : {}),
    ...(game.brewBook ? { brewBook: game.brewBook } : {}),
    ...(game.museum?.length ? { museum: game.museum } : {}),
    ...(game.eclipseDay !== undefined ? { eclipseDay: game.eclipseDay } : {}),
    ...(game.buds ? { buds: game.buds } : {}),
    ...(game.wildHives ? { wildHives: game.wildHives } : {}),
    ...(game.gentleRain ? { gentleRain: game.gentleRain } : {}),
    ...(game.seasonAreas?.length ? { seasonAreas: game.seasonAreas } : {}),
    ...rest,
    villagers: Object.fromEntries(
      Object.entries(game.villagers).map(([id, villager]) => [
        id,
        {
          arrivedOnDay: villager.arrivedOnDay,
          home: villager.home,
          // A villager saved mid-ride is set down at the station they were heading for (v0.6, 3.3).
          pos:
            villager.ride?.cart !== undefined
              ? {
                  x: villager.ride.off.x + 0.5,
                  y: villager.ride.off.y + 0.5,
                  h: villager.ride.off.h,
                }
              : villager.pos,
          goal: villager.goal,
          happiness: villager.happiness,
          fedDay: villager.fedDay,
          giftedWeek: villager.giftedWeek,
          ...(Object.keys(villager.purse).length > 0 ? { purse: villager.purse } : {}),
          ...(villager.job ? { job: villager.job } : {}),
          ...(villager.work ? { work: villager.work } : {}),
        },
      ]),
    ),
  };
}

/** One chunk's blocks as bytes, or null when the chunk holds nothing. */
export function chunkBytes(
  grid: Grid,
  cx: number,
  cy: number,
  content: GameContent,
): Uint8Array<ArrayBuffer> | null {
  const chunk = grid.chunks.get(chunkKey(cx, cy));
  return chunk ? new Uint8Array(encodeChunk(chunk.cells, gameLookups(content).blockTable)) : null;
}

/** A tile entity as it is saved: a game of draughts at a table is never kept (6.13). */
export function savedEntity(entity: TileEntity): TileEntity {
  if (!entity.state.draughts) return entity;
  const { draughts, ...state } = entity.state;
  void draughts;
  return { ...entity, state };
}

/** Every tile entity whose cell is in a chunk, in a fixed order. */
export function entitiesInChunk(zone: ZoneState, cx: number, cy: number): TileEntity[] {
  const found: TileEntity[] = [];
  for (const entity of zone.tileEntities.values()) {
    if (chunkCoord(entity.x) === cx && chunkCoord(entity.y) === cy) found.push(entity);
  }
  return found.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

/** Every chunk a zone could ever hold, from its bounds. */
export function chunksOf(bounds: ZoneBounds): { cx: number; cy: number }[] {
  const list: { cx: number; cy: number }[] = [];
  for (
    let cy = Math.floor(bounds.minY / CHUNK_SIZE);
    cy <= Math.floor(bounds.maxY / CHUNK_SIZE);
    cy++
  ) {
    for (
      let cx = Math.floor(bounds.minX / CHUNK_SIZE);
      cx <= Math.floor(bounds.maxX / CHUNK_SIZE);
      cx++
    ) {
      list.push({ cx, cy });
    }
  }
  return list;
}

/** A whole game as one save, the way a host writes a world for the first time. */
export function wholeSave(game: GameState, characters: readonly CharacterState[] = []): SaveDelta {
  const chunks: SaveDelta["chunks"][number][] = [];
  const tileEntityChunks: SaveDelta["tileEntityChunks"][number][] = [];
  for (const [zoneId, zone] of Object.entries(game.zones)) {
    for (const { cx, cy } of chunksOf(zone.bounds)) {
      const bytes = chunkBytes(zone.grid, cx, cy, content);
      if (bytes) chunks.push({ zoneId, cx, cy, bytes });
      const entities = entitiesInChunk(zone, cx, cy).map(savedEntity);
      if (entities.length > 0) tileEntityChunks.push({ zoneId, cx, cy, entities });
    }
  }
  return {
    state: worldStateOf(game, 1, 1),
    chunks,
    removedChunks: [],
    tileEntityChunks,
    characters,
  };
}
