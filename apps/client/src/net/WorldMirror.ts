import { HOME_TEMPLATE, balance, content, zoneTemplates, type CookNeed } from "@azalea/content";
import type {
  Golems,
  Activity,
  Appearance,
  Pet,
  Callings,
  Research,
  Mastery,
  Vitality,
  Stars,
  SpellsView,
  Charms,
  Rites,
  DistrictView,
  AwaySummary,
  CaravanView,
  FestivalPlace,
  FestivalView,
  IslandRating,
  ChatLine,
  DailyRequest,
  DungeonView,
  GameEventMessage,
  HeldModifier,
  ItemStack,
  MachineView,
  Merit,
  Order,
  MapPin,
  OwnBlueprint,
  GhostView,
  BrewBookView,
  ProjectState,
  PublicTileEntity,
  RejectReason,
  ServerMessage,
  SkillState,
  SkyView,
  VoyageView,
  EddyView,
  VillagerJob,
  Vitals,
} from "@azalea/protocol";
import { MAX_INVENTORY_SLOTS } from "@azalea/protocol";
import {
  CHUNK_SIZE,
  blockAt,
  cellKey,
  chunkCoord,
  chunkKey,
  gameLookups,
  decodeChunk,
  EDDY_RUN,
  plotKey,
  zoneViewOf,
  setBlocks,
  type Chunk,
  type Grid,
  type ZoneBounds,
  type GameLookups,
  type ZoneView,
} from "@azalea/sim";

/** Our familiars as the host tells us of them (v0.9, 5.5). */
export interface FamiliarsView {
  readonly bound: readonly string[];
  readonly active: string | null;
  readonly trickReady: boolean;
}

/** What a familiar's trick found: a spot, an aspect or an item. */
export interface FamiliarFound {
  readonly trick: string;
  readonly at?: { readonly x: number; readonly y: number } | undefined;
  readonly aspect?: string | undefined;
  readonly item?: string | undefined;
}
/** The lookups every client module shares: block numbers and every definition by id. */
/** The probe's reading of a signal network (v0.6, 5.5). */
export type ProbedView = Extract<ServerMessage, { type: "probed" }>["payload"]["pieces"];

export const lookups: GameLookups = gameLookups(content);

export interface CellRef {
  x: number;
  y: number;
  z: number;
}

/** What a message changed in the mirror, so the scene redraws only that. */
export type MirrorChange =
  | { kind: "welcome" }
  /** We went through a link into another zone: its chunks are on their way (v0.4, 3.2). */
  | { kind: "zone" }
  | { kind: "chunk"; cx: number; cy: number }
  | {
      kind: "blocks";
      cells: CellRef[];
      /** For each cell, the block that was there and the one there now (none: air), for effects. */
      swaps?: { was: string | null; now: string | null }[];
    }
  | { kind: "tileEntities"; cells: CellRef[] }
  | { kind: "inventory" }
  | { kind: "container" }
  | { kind: "machine" }
  | { kind: "activity" }
  | { kind: "almanac" }
  | { kind: "skills" }
  | { kind: "flags" }
  | { kind: "modifiers" }
  /** The player's own hearts changed. */
  | { kind: "vitals" }
  /** The plots changed: one rose, or an offer for one came in. */
  | { kind: "plots" }
  /** A plot rose just now. Its blocks come as normal deltas. */
  | { kind: "plotRaised"; px: number; py: number; feature: string }
  | { kind: "chat"; line: ChatLine }
  | { kind: "event"; event: GameEventMessage }
  /** A villager answered us: a line, their trades and what their home lacks. */
  | { kind: "talk"; talk: TalkAnswer }
  | { kind: "reject"; reason: RejectReason; missing?: readonly CookNeed[] }
  /** The food journal or the cookbook grew (6.1, 6.7). */
  | { kind: "food" }
  /** What the kitchen of the open cooking station can make. */
  | { kind: "kitchen" }
  /** The wallet changed (D-080). */
  | {
      kind: "wallet";
      gained: number;
      reason:
        | "crate"
        | "trade"
        | "sale"
        | "dev"
        | "down"
        | "order"
        | "service"
        | "thanks"
        | "cafe"
        | "festival"
        | "creature";
    }
  /** Our own fishing line changed (6.8). */
  | { kind: "fishing" }
  /** Our own craft minigame began, moved on or ended (6.10). */
  | { kind: "minigame" }
  /** The open shipping crate's own slots or the day's sales changed (6.9). */
  | { kind: "crate" }
  /** Our friendship with a villager changed: points, a story step, a scene (v0.4). */
  | { kind: "friendship"; villager: string; heartUp: boolean }
  | { kind: "chain"; villager: string; step: number }
  | { kind: "scene" }
  /** The day's requests were drawn, or one was done. */
  | { kind: "requests" }
  /** What the group has done in the dungeon we are in changed (6.9). */
  | { kind: "dungeon" }
  /** Something happened in the dungeon we are in: a room cleared, a chest opened, a gift (6.9). */
  | { kind: "dungeonEvent"; event: DungeonEvent }
  /** A dungeon island docked at home (row 7c). */
  | { kind: "docked"; dungeon: string; zoneId: string }
  /** A seed flew from a sling in our zone (5.12). */
  | { kind: "slung"; shot: SlingShot }
  /** Something in the fight around us: a weapon fired, a hit, a wind-up, a creature calmed (7.2). */
  | { kind: "fight"; message: FightMessage }
  /** Our companion came along or went home, worn out when `worn` (call 40). */
  | { kind: "companion"; worn: boolean }
  /** Assist mode was turned on or off for the world (6.8). */
  | { kind: "assist" }
  /** The profanity filter was turned on or off (call 26). */
  | { kind: "filter" }
  /** Our pet was adopted or named, or the pup's bag opened or changed (call 24). */
  | { kind: "pet" }
  /** Our callings changed, with a rank just reached (v0.7, 6.1). */
  | { kind: "callings"; rankUp: { calling: string; rank: number } | null }
  /** Our own look changed at a mirror (call 27). */
  | { kind: "appearance" }
  /** Our Merit changed, with the milestones just reached (5.5). */
  | { kind: "merit"; reached: readonly { milestone: string; merit: number }[] }
  /** The community projects changed, and the one that just opened (5.6). */
  | { kind: "projects"; opened: string | null }
  | { kind: "orders" }
  /** The world's pins or our own changed (call 44). */
  | { kind: "pins" }
  /** Our blueprints or the world's ghosts changed, or a blueprint was saved (6.7). */
  | { kind: "blueprints" }
  | { kind: "ghosts" }
  | { kind: "blueprint"; code: string; name: string }
  /** The world's brew book changed (v0.7, 6.4). */
  | { kind: "brewBook" }
  /** Our codex: entries found, and the sets this change made whole (v0.8, 5.10). */
  | { kind: "codex"; sets: readonly string[]; pels: number }
  /** What the museum shows changed, and the sets made whole (5.10). */
  | { kind: "museum"; sets: readonly string[] }
  /** A swing of our bug net (v0.8, 5.11). */
  | { kind: "bug"; bug: string; caught: boolean }
  /** An altar told its rituals and what each lacks (v0.7, 6.6). */
  | { kind: "rituals" }
  /** A lectern told its offers (v0.7, 5.7). */
  | { kind: "lectern"; offers: LecternOffers }
  /** Our research changed: points, entries known, things scanned (v0.7, 5.6). */
  | { kind: "research" }
  /** Our cooking mastery changed: a star or a signature name (v0.8, 5.6). */
  | { kind: "mastery" }
  /** Our Wellspring, our charm pouch or the island's rites changed (v0.9, 5.2). */
  | { kind: "vitality" }
  /** What we traced, attuned to and took of the web (v0.9, 5.3). */
  | { kind: "stars" }
  | { kind: "spells" }
  | { kind: "charms" }
  | { kind: "rites" }
  /** Home's districts changed (v0.8, 5.8). */
  | { kind: "districts"; before: readonly DistrictView[] }
  /** An entry's puzzle came, perhaps with Quill's hint (v0.7, 6.5). */
  | { kind: "researchPuzzle" }
  | { kind: "jobs" }
  /** Today's festival began, moved on or ended (6.12). */
  | { kind: "festival" }
  /** A festival game was judged, with its places (5.14). */
  | { kind: "festivalResult"; festival: string; game: number; places: readonly FestivalPlace[] }
  /** The island rating or the caravan changed (5.4, 6.14). */
  | { kind: "rating" }
  | { kind: "caravan" }
  /** The sky changed: an island found, a drift come or gone, a count on the chart (5.5 to 5.7). */
  | { kind: "skyChart" }
  /** We sat in a boat at a dock, took or lost its helm, or got out (5.5). */
  | { kind: "aboard" }
  /** The compass we carry points somewhere new, or nowhere (D-247). */
  | { kind: "compass" }
  /** The world's golems moved, worked or rested (v0.9, 5.5). */
  | { kind: "golems" }
  /** Our familiars changed, or a trick found something (v0.9, 5.5). */
  | { kind: "familiars"; found?: FamiliarFound }
  /** The Helm we looked at, with home's sail area (D-192). */
  | { kind: "helm"; x: number; y: number; z: number; sails: number }
  /** What the probe read, for us (v0.6, 5.5). */
  | { kind: "probed"; pieces: ProbedView }
  /** A voyage set off with us, or its view changed (6.5). */
  | { kind: "voyage" }
  /** Our Eddy run changed (5.10), or ended for us with the wave it reached. */
  | { kind: "eddy"; ended: { wave: number; cleared: boolean } | null }
  /** The boat caught a drift pocket on the way. */
  | { kind: "pocket"; index: number }
  /** The voyage landed, at an island found for the first time when `found`. */
  | { kind: "landed"; to: VoyageView["to"]; found: boolean }
  /** A waystone woke or a landmark was first reached on the island we are on (5.6). */
  | { kind: "islandNews"; news: Extract<ServerMessage, { type: "islandNews" }>["payload"] }
  /** A villager's service was done for us, with what it names (5.17). */
  | { kind: "service"; service: string; items: readonly string[] }
  /** A gem went into a socket, or an enchant onto a thing, for us (v0.7, 5.7, 5.11). */
  | { kind: "socketed"; item: string; gem: string }
  | { kind: "enchanted"; item: string; enchant: string; level: number };

/** The fight messages, drawn by the scene as they come (v0.4, 7.2). */
export type FightMessage = Extract<
  ServerMessage,
  { type: "fired" | "hit" | "telegraph" | "soothed" | "down" | "revived" | "dizzy" }
>;

export type DungeonEvent = Extract<ServerMessage, { type: "dungeonEvent" }>["payload"];
export type SlingShot = Extract<ServerMessage, { type: "slung" }>["payload"];

export type TalkAnswer = Extract<ServerMessage, { type: "talk" }>["payload"];
/** Our own fishing line as the host last told it, and when we heard (6.8). */
export type LineNews = Extract<ServerMessage, { type: "fishing" }>["payload"] & {
  /** `performance.now()` when the news arrived, for the reel marker. */
  readonly heardAtMs: number;
};
/** Our own craft minigame as the host last told it, and when we heard (6.10). */
export type MinigameNews = Extract<ServerMessage, { type: "minigame" }>["payload"] & {
  /** `performance.now()` when the news arrived, for the marker. */
  readonly heardAtMs: number;
};
/** The open shipping crate as we see it: our own slots and the day's sales. */
export type CrateView = Extract<ServerMessage, { type: "crate" }>["payload"];
/** An altar's rituals and what each lacks, as it last told them (v0.7, 6.6). */
export type RitualsOffer = Extract<ServerMessage, { type: "rituals" }>["payload"];
/** A lectern's offers as it last told them (v0.7, 5.7). */
export type LecternOffers = Extract<ServerMessage, { type: "lectern" }>["payload"];
/** A research entry's puzzle as the host made it, with Quill's hint (v0.7, 6.5). */
export type ResearchPuzzle = Extract<ServerMessage, { type: "researchPuzzle" }>["payload"];

/** What a kitchen can make at a station: each known recipe and what it lacks (6.7). */
export type KitchenOffer = Extract<ServerMessage, { type: "kitchen" }>["payload"];
type Welcome = Extract<ServerMessage, { type: "welcome" }>["payload"];
/** One character's friendship with a villager (v0.4, 5.2). */
export type Friendship = Welcome["character"]["friendship"][string];
/** A heart scene as the host last told it: playing, seen to its end, or left. */
export type SceneNews = Extract<ServerMessage, { type: "scene" }>["payload"];
export type DevTools = NonNullable<
  Extract<ServerMessage, { type: "welcome" }>["payload"]["devTools"]
>;

export interface OpenContainer extends CellRef {
  slots: (ItemStack | null)[];
}

/** The Almanac as one member sees it: what the world did, and what is their own. */
export interface QuestBook {
  /** Quests the world has completed. */
  readonly done: readonly string[];
  /** Completed quests whose rewards this character took. */
  readonly claimed: readonly string[];
  readonly pins: readonly string[];
  /** Open quests: one number for each objective, in order. */
  readonly progress: Readonly<Record<string, readonly number[]>>;
}

/** A new character's hearts, until the welcome says otherwise. */
const NO_VITALS: Vitals = {
  health: balance.character.hearts * balance.character.hpPerHeart,
  maxHearts: balance.character.hearts,
};

const NO_QUESTS: QuestBook = { done: [], claimed: [], pins: [], progress: {} };

const NO_MERIT: Merit = { merit: 0, earned: 0, today: [], lifetime: [], licenses: [] };

/**
 * The client's copy of the world it is in: blocks, tile entities, the
 * player's own inventory and the container they have open. It only ever
 * changes by applying a message from the host (rule 1), and tells its
 * listeners what changed.
 */
export interface WorldMirror {
  readonly zoneId: string | null;
  /** The world we are in, from the welcome. */
  readonly worldId: string | null;
  /** What the group has done in the dungeon we are in, or null outside a dungeon. */
  readonly dungeon: DungeonView | null;
  /** The villager who came along with us, if one did (call 40). */
  readonly companion: string | null;
  /** Assist mode, a world setting (6.8). */
  readonly assist: boolean;
  /** The profanity filter, a world setting, and whether we may turn it (call 26). */
  readonly filter: boolean;
  readonly owner: boolean;
  readonly bounds: ZoneBounds | null;
  readonly grid: Grid;
  readonly tileEntities: ReadonlyMap<string, PublicTileEntity>;
  readonly inventory: readonly (ItemStack | null)[];
  /** The weapon slots (three, open or not) and the accessory slots (v0.4, 5.11). */
  readonly weapons: readonly (ItemStack | null)[];
  readonly accessories: readonly (ItemStack | null)[];
  /** Armor worn: hat, top and boots (v0.7, 5.8). */
  readonly armor: readonly (ItemStack | null)[];
  /** The worn backpack's upgrade cards (v0.6, call 45). */
  readonly backpackCards: readonly (ItemStack | null)[];
  readonly selected: number;
  readonly appearance: Appearance | null;
  readonly activity: Activity | null;
  readonly container: OpenContainer | null;
  /** The machine we have open: its slots, its tank and what it is making. */
  readonly machine: MachineView | null;
  readonly chat: readonly ChatLine[];
  readonly quests: QuestBook;
  /** The character's skills. One that is missing is at level 1. */
  readonly skills: Readonly<Record<string, SkillState>>;
  /** World flags that are set. */
  readonly flags: readonly string[];
  readonly modifiers: readonly HeldModifier[];
  /** The player's own hearts (v0.3). */
  readonly vitals: Vitals;
  /** Every distinct dish eaten, in order (6.1). */
  readonly journal: readonly string[];
  /** Every dish cooked, named and plain, in the order found (6.7). */
  readonly cookbook: readonly string[];
  /** What the kitchen of the open cooking station can make, while one is open. */
  readonly kitchen: KitchenOffer | null;
  /** What the island did while it was empty, when the welcome said so. */
  readonly away: AwaySummary | null;
  /** The wallet (D-080). */
  readonly pels: number;
  /** The biggest of each fish caught, in centimeters, by fish id (6.8). */
  readonly catches: Readonly<Record<string, number>>;
  /** The character's remapped keys and buttons (12), or null before the welcome. */
  readonly bindings: Readonly<Record<string, string>> | null;
  /** Auto-attack or aim by hand (D-151), from the welcome. */
  readonly combatMode: "auto" | "manual";
  /** Our own line while it is out, or its last news (caught or lost). */
  readonly line: LineNews | null;
  /** Our own craft minigame while it is under way, or its last news (done). */
  readonly minigame: MinigameNews | null;
  /** The open shipping crate, while one is open. */
  readonly crate: CrateView | null;
  /** Petals the Azalea has opened. */
  readonly blooms: number;
  /** Canopy buds opened (v0.7, 6.10). */
  readonly buds: number;
  /** Our friendship with each villager we met, by villager id (v0.4). */
  readonly friendship: Readonly<Record<string, Friendship>>;
  /** Steps of each villager's story we claimed, by villager id. */
  readonly chains: Readonly<Record<string, number>>;
  /** The day's requests (5.4). */
  readonly requests: readonly DailyRequest[];
  /** Our own heart scene, while it plays, or its last news. */
  readonly scene: SceneNews | null;
  /** The dev presets, when this world's server allows dev tools (D-086). */
  readonly devTools: DevTools | null;
  /** Our Merit, today's milestones, the lifetime ones and our licenses (5.5). */
  readonly merit: Merit;
  /** Our own locker's slots (3.1). */
  readonly locker: readonly (ItemStack | null)[];
  /** Our pet and the pup's bag (v0.4, call 24), and whether the bag is open. */
  readonly pet: Pet | null;
  readonly petOpen: boolean;
  /** Our callings (v0.7, 5.1): the one active and each with its rank. */
  readonly callings: Callings;
  /** Our research (v0.7, 5.6): points by aspect, entries known, things scanned. */
  readonly research: Research;
  /** Our cooking mastery (v0.8, 5.6): cooks per named recipe and signature names. */
  readonly mastery: Mastery;
  /** Our Wellspring and the hearts we gave still growing back (v0.9, 5.2). */
  readonly vitality: Vitality;
  /** Our constellations traced, attunement, star XP and perks (v0.9, 5.3). */
  readonly stars: Stars;
  readonly spells: SpellsView;
  /** Our charm pouch (v0.9, 5.2): empty until a pouch is used. */
  readonly charms: Charms;
  /** The lasting rites standing in the world (v0.9, 5.2). */
  readonly rites: Rites["list"];
  /** Home's districts (v0.8, 5.8). */
  readonly districts: readonly DistrictView[];
  /** The last puzzle the host made for us (v0.7, 6.5). */
  readonly researchPuzzle: ResearchPuzzle | null;
  /** The community projects placed, by project id (5.6). */
  readonly projects: Readonly<Record<string, ProjectState>>;
  /** The orders on the notice board (5.4). */
  readonly orders: readonly Order[];
  /** The world's pins and our own (v0.6, call 44). */
  readonly pins: { readonly shared: readonly MapPin[]; readonly mine: readonly MapPin[] };
  /** The blueprints we keep, and the world's ghosts with what each still needs (v0.6, 6.7). */
  readonly blueprints: readonly OwnBlueprint[];
  readonly ghosts: readonly GhostView[];
  /** The world's brew book: the brews known and a hint toward each other (v0.7, 6.4). */
  readonly brewBook: BrewBookView;
  /** Our codex entries (v0.8, 5.10). */
  readonly codex: readonly string[];
  /** Everything the museum shows (5.10). */
  readonly museum: readonly string[];
  /** The rituals of the altar we last opened or asked about (v0.7, 6.6). */
  readonly rituals: RitualsOffer | null;
  /** Today's festival, the island rating and the caravan docked (5.4, 5.14, 6.14). */
  readonly festival: FestivalView | null;
  readonly rating: IslandRating;
  readonly caravan: CaravanView | null;
  /** The sky chart: home's region, the islands found and the drifting islands (5.5 to 5.7). */
  readonly skyChart: SkyView;
  /** The voyage we are on, if any (6.5). */
  readonly voyage: VoyageView | null;
  /** The Eddy run we are in, if any (5.10). */
  readonly eddy: EddyView | null;
  /** The boat we sit in at a dock, and whether we hold its helm (5.5). */
  readonly aboard: { x: number; y: number; z: number; helm: boolean } | null;
  /** Where the compass we carry points, a spot in our zone (D-247). */
  readonly compass: { x: number; y: number } | null;
  /** The world's golems, and when (in `performance.now()` time) they were told (v0.9, 5.5). */
  readonly golems: Golems["list"];
  readonly golemsAt: number;
  /** Our familiars: those bound, the one beside us, and whether its trick is ready today. */
  readonly familiars: FamiliarsView;
  /** The villagers' jobs (6.7). */
  readonly jobs: readonly VillagerJob[];
  /** Plots the players raised, by `plotKey`, with the feature each came with. */
  readonly plots: ReadonlyMap<string, { readonly feature?: string }>;
  /** The features offered for plots we looked at, by `plotKey`. */
  readonly offers: ReadonlyMap<string, readonly string[]>;
  /** Every chunk inside the zone bounds. Empty before the welcome. */
  chunkCoords(): { cx: number; cy: number }[];
  /** True once the welcome and every chunk of the zone have arrived. */
  readonly ready: boolean;
  /** The zone as movement sees it. Always reads the latest blocks. */
  readonly view: ZoneView;
  apply(message: ServerMessage): void;
  /**
   * The slot in hand. The host is told and has no answer for it, so this is
   * the one thing set here directly.
   */
  select(slot: number): void;
  onChange(listener: (change: MirrorChange) => void): () => void;
}

export function createWorldMirror(): WorldMirror {
  const { blockTable } = lookups;
  let zoneId: string | null = null;
  let worldId: string | null = null;
  let dungeon: DungeonView | null = null;
  let companion: string | null = null;
  let assist = false;
  let filter = true;
  let owner = false;
  let me: string | null = null;
  let bounds: ZoneBounds | null = null;
  let grid: Grid = { chunks: new Map() };
  const entities = new Map<string, PublicTileEntity>();
  const arrived = new Set<string>();
  let inventory: (ItemStack | null)[] = [];
  let weapons: (ItemStack | null)[] = [];
  let accessories: (ItemStack | null)[] = [];
  let armor: (ItemStack | null)[] = [];
  let backpackCards: (ItemStack | null)[] = [];
  let selected = 0;
  let appearance: Appearance | null = null;
  let activity: Activity | null = null;
  let container: OpenContainer | null = null;
  let machine: MachineView | null = null;
  let chat: ChatLine[] = [];
  let quests: QuestBook = NO_QUESTS;
  let skills: Readonly<Record<string, SkillState>> = {};
  let flags: readonly string[] = [];
  let modifiers: readonly HeldModifier[] = [];
  let vitals: Vitals = NO_VITALS;
  let journal: readonly string[] = [];
  let cookbook: readonly string[] = [];
  let kitchen: KitchenOffer | null = null;
  let away: AwaySummary | null = null;
  let pels = 0;
  let catches: Readonly<Record<string, number>> = {};
  let bindings: Readonly<Record<string, string>> | null = null;
  let combatMode: "auto" | "manual" = "auto";
  let line: LineNews | null = null;
  let minigame: MinigameNews | null = null;
  let crate: CrateView | null = null;
  let blooms = 0;
  let buds = 0;
  let friendship: Readonly<Record<string, Friendship>> = {};
  let chains: Readonly<Record<string, number>> = {};
  let requests: readonly DailyRequest[] = [];
  let scene: SceneNews | null = null;
  let devTools: DevTools | null = null;
  let merit: Merit = NO_MERIT;
  let locker: (ItemStack | null)[] = [];
  let pet: Pet | null = null;
  let petOpen = false;
  let callings: Callings = { active: null, ranks: [] };
  let research: Research = { points: {}, known: [], scanned: [] };
  let mastery: Mastery = { cooks: {}, signatures: {} };
  let vitality: Vitality = { stored: 0, cap: 0, heartsGiven: 0 };
  let stars: Stars = { traced: [], xp: 0, perks: [] };
  let spells: SpellsView = { aether: 0, max: 0, glyphs: [], kept: [] };
  let charms: Charms = { slots: [], on: [] };
  let rites: Rites["list"] = [];
  let districts: readonly DistrictView[] = [];
  let researchPuzzle: ResearchPuzzle | null = null;
  let projects: Readonly<Record<string, ProjectState>> = {};
  let orders: readonly Order[] = [];
  let pins: { shared: readonly MapPin[]; mine: readonly MapPin[] } = { shared: [], mine: [] };
  let blueprints: readonly OwnBlueprint[] = [];
  let ghosts: readonly GhostView[] = [];
  let brewBook: BrewBookView = { known: [], hints: [] };
  let codex: readonly string[] = [];
  let museum: readonly string[] = [];
  let rituals: RitualsOffer | null = null;
  let festival: FestivalView | null = null;
  let rating: IslandRating = {
    stars: 0,
    parts: { villagers: 0, happiness: 0, decor: 0, greenery: 0, tidiness: 1, projects: 0 },
  };
  let caravan: CaravanView | null = null;
  let skyChart: SkyView = {
    region: "region.home_skies",
    islands: [],
    drifting: [],
    voyage: null,
    song: false,
  };
  let voyage: VoyageView | null = null;
  let eddy: EddyView | null = null;
  let aboard: { x: number; y: number; z: number; helm: boolean } | null = null;
  let compass: { x: number; y: number } | null = null;
  let golems: Golems["list"] = [];
  let golemsAt = 0;
  let familiars: FamiliarsView = { bound: [], active: null, trickReady: false };
  let jobs: readonly VillagerJob[] = [];
  const plots = new Map<string, { feature?: string }>();
  const offers = new Map<string, readonly string[]>();
  const listeners = new Set<(change: MirrorChange) => void>();

  const friendshipWith = (villager: string): Friendship =>
    friendship[villager] ?? { points: 0, talkedDay: 0, giftWeek: -1, gifts: 0, scenes: [] };
  /** True when the cell holds a locker block, which opens our own slots (3.1). */
  const isLocker = (cell: CellRef) => {
    const entity = entities.get(cellKey(cell.x, cell.y, cell.z));
    const def = entity ? lookups.tileEntityDef(entity.def) : undefined;
    return def?.components.some((component) => component.kind === "locker") === true;
  };
  const emit = (change: MirrorChange) => {
    for (const listener of [...listeners]) listener(change);
  };

  const chunkCoords = () => {
    if (!bounds) return [];
    const coords: { cx: number; cy: number }[] = [];
    for (let cy = chunkCoord(bounds.minY); cy <= chunkCoord(bounds.maxY); cy++) {
      for (let cx = chunkCoord(bounds.minX); cx <= chunkCoord(bounds.maxX); cx++) {
        coords.push({ cx, cy });
      }
    }
    return coords;
  };

  const defAt = (x: number, y: number, z: number) => blockTable.defOf(blockAt(grid, x, y, z));
  const spawn = zoneTemplates.find((template) => template.id === HOME_TEMPLATE)?.spawn ?? {
    x: 0,
    y: 0,
    h: 0,
  };
  // Same answers as the host's view of the zone (sim/world/zone.ts), read from the mirror.
  const view: ZoneView = zoneViewOf({
    defAt,
    entityAt: (x, y, z) => entities.get(cellKey(x, y, z)),
    tileEntityDef: lookups.tileEntityDef,
    spawn,
  });

  const apply = (message: ServerMessage) => {
    switch (message.type) {
      case "welcome": {
        const { payload } = message;
        zoneId = payload.zoneId;
        worldId = payload.worldId;
        dungeon = null;
        bounds = payload.bounds;
        grid = { chunks: new Map() };
        entities.clear();
        arrived.clear();
        inventory = [...payload.character.inventory];
        weapons = [...payload.character.weapons];
        accessories = [...payload.character.accessories];
        armor = [...payload.character.armor];
        backpackCards = [...payload.character.backpackCards];
        selected = payload.character.selected;
        appearance = payload.character.appearance;
        me = payload.profileId;
        activity = payload.character.activity;
        container = null;
        machine = null;
        chat = [...payload.chat];
        quests = payload.quests;
        skills = payload.skills;
        flags = payload.flags;
        modifiers = payload.modifiers;
        vitals = {
          health: payload.character.health,
          maxHearts: payload.character.maxHearts,
        };
        journal = payload.character.journal;
        cookbook = payload.character.cookbook;
        kitchen = null;
        rituals = null;
        away = payload.away ?? null;
        pels = payload.character.pels;
        catches = payload.character.catches;
        bindings = payload.character.bindings;
        combatMode = payload.character.combatMode;
        line = null;
        minigame = null;
        crate = null;
        blooms = payload.blooms;
        buds = payload.buds;
        assist = payload.assist;
        filter = payload.filter;
        owner = payload.owner;
        companion = null;
        friendship = payload.character.friendship;
        chains = payload.character.chains;
        requests = payload.requests;
        scene = null;
        devTools = payload.devTools;
        merit = payload.merit;
        locker = [...payload.locker];
        pet = payload.pet;
        petOpen = false;
        callings = payload.callings;
        research = payload.research;
        mastery = payload.mastery;
        districts = payload.districts;
        researchPuzzle = null;
        projects = payload.projects;
        orders = payload.orders;
        pins = { shared: payload.pins.shared ?? [], mine: payload.pins.mine ?? [] };
        festival = payload.festival;
        rating = payload.rating;
        caravan = payload.caravan;
        skyChart = payload.sky;
        voyage = payload.voyage;
        eddy = payload.eddy;
        aboard = null;
        compass = null;
        jobs = payload.jobs;
        plots.clear();
        offers.clear();
        for (const plot of payload.plots) {
          plots.set(plotKey(plot.px, plot.py), plot.feature ? { feature: plot.feature } : {});
        }
        emit({ kind: "welcome" });
        return;
      }
      case "zone": {
        // Another zone: what we had of the old one is gone, and its chunks are asked for again.
        zoneId = message.payload.zoneId;
        dungeon = null;
        compass = null;
        bounds = message.payload.bounds;
        grid = { chunks: new Map() };
        entities.clear();
        arrived.clear();
        container = null;
        machine = null;
        crate = null;
        // Out of the arena, the run goes on without us.
        if (eddy && !zoneId.startsWith(EDDY_RUN)) {
          eddy = null;
          emit({ kind: "eddy", ended: null });
        }
        emit({ kind: "zone" });
        return;
      }
      case "chunk": {
        const { cx, cy, bytes } = message.payload;
        if (message.payload.zoneId !== zoneId) return;
        const decoded = decodeChunk(bytes, blockTable);
        // Bytes we cannot read are left out. The chunk stays as it was.
        if (!decoded.ok) return;
        const chunks = new Map<string, Chunk>(grid.chunks);
        if (decoded.cells.some((cell) => cell !== 0)) {
          chunks.set(chunkKey(cx, cy), { cx, cy, cells: decoded.cells });
        } else {
          chunks.delete(chunkKey(cx, cy));
        }
        grid = { chunks };
        for (const [key, entity] of entities) {
          if (chunkCoord(entity.x) === cx && chunkCoord(entity.y) === cy) entities.delete(key);
        }
        for (const entity of message.payload.tileEntities) {
          entities.set(cellKey(entity.x, entity.y, entity.z), asSeen(entity, me));
        }
        arrived.add(chunkKey(cx, cy));
        emit({ kind: "chunk", cx, cy });
        return;
      }
      case "blockDelta": {
        if (message.payload.zoneId !== zoneId) return;
        const { changes } = message.payload;
        const swaps = changes.map(({ x, y, z, block }) => ({
          was: blockTable.idOf(blockAt(grid, x, y, z)) ?? null,
          now: block ?? null,
        }));
        grid = setBlocks(
          grid,
          changes.map(({ x, y, z, block }) => ({
            x,
            y,
            z,
            block: block ? blockTable.numberOf(block) : 0,
          })),
        );
        emit({ kind: "blocks", cells: changes.map(({ x, y, z }) => ({ x, y, z })), swaps });
        return;
      }
      case "tileEntityDelta": {
        if (message.payload.zoneId !== zoneId) return;
        for (const change of message.payload.changes) {
          const key = cellKey(change.x, change.y, change.z);
          if ("removed" in change) entities.delete(key);
          else entities.set(key, asSeen(change, me));
        }
        emit({
          kind: "tileEntities",
          cells: message.payload.changes.map(({ x, y, z }) => ({ x, y, z })),
        });
        return;
      }
      case "inventoryDelta": {
        const { container: where, slots } = message.payload;
        if (where === "inv") {
          // A backpack grows the bag for good (6.11): its slots arrive as new ones.
          const next = [...inventory];
          for (const { slot, stack } of slots) {
            if (slot < MAX_INVENTORY_SLOTS) next[slot] = stack;
          }
          inventory = Array.from(next, (stack) => stack ?? null);
          emit({ kind: "inventory" });
        } else if (where === "weapon" || where === "accessory") {
          const next = where === "weapon" ? [...weapons] : [...accessories];
          for (const { slot, stack } of slots) if (slot < next.length) next[slot] = stack;
          if (where === "weapon") weapons = next;
          else accessories = next;
          emit({ kind: "inventory" });
        } else if (where === "armor") {
          const next = [...armor];
          for (const { slot, stack } of slots) if (slot < next.length) next[slot] = stack;
          armor = next;
          emit({ kind: "inventory" });
        } else if (where === "card") {
          const next = [...backpackCards];
          for (const { slot, stack } of slots) next[slot] = stack;
          backpackCards = Array.from(next, (stack) => stack ?? null);
          emit({ kind: "inventory" });
        } else if (container && container.x === where.x && container.y === where.y) {
          if (container.z !== where.z) return;
          const next = [...container.slots];
          for (const { slot, stack } of slots) if (slot < next.length) next[slot] = stack;
          container = { ...container, slots: next };
          emit({ kind: "container" });
        }
        return;
      }
      case "containerOpen": {
        const { x, y, z, slots } = message.payload;
        container = { x, y, z, slots: isLocker({ x, y, z }) ? [...locker] : [...slots] };
        // A kitchen's offer for this station follows, if it stands in one, and a crate's view.
        kitchen = null;
        crate = null;
        emit({ kind: "container" });
        return;
      }
      case "containerClosed":
        container = null;
        kitchen = null;
        crate = null;
        emit({ kind: "container" });
        return;
      case "machineOpen":
      case "machineState":
        machine = message.payload;
        emit({ kind: "machine" });
        return;
      case "machineClosed":
        machine = null;
        emit({ kind: "machine" });
        return;
      case "questDelta": {
        const { done, progress, claimed, pins } = message.payload;
        // A quest that completed is no longer open, so its progress goes.
        const open = Object.entries({ ...quests.progress, ...progress }).filter(
          ([id]) => !done.includes(id) && !quests.done.includes(id),
        );
        quests = {
          done: [...quests.done, ...done.filter((id) => !quests.done.includes(id))],
          claimed: claimed ?? quests.claimed,
          pins: pins ?? quests.pins,
          progress: Object.fromEntries(open),
        };
        emit({ kind: "almanac" });
        return;
      }
      case "flagDelta":
        flags = [...new Set([...flags, ...message.payload.set])];
        emit({ kind: "flags" });
        return;
      case "skillDelta": {
        const { skill, level, xp } = message.payload;
        skills = { ...skills, [skill]: { level, xp } };
        emit({ kind: "skills" });
        return;
      }
      case "vitalsDelta":
        {
          const { health, maxHearts } = message.payload;
          vitals = {
            health: health ?? vitals.health,
            maxHearts: maxHearts ?? vitals.maxHearts,
          };
        }
        emit({ kind: "vitals" });
        return;
      case "modifierDelta": {
        const { added, removed } = message.payload;
        const gone = new Set([...removed, ...added.map((held) => held.id)]);
        modifiers = [...modifiers.filter((held) => !gone.has(held.id)), ...added];
        emit({ kind: "modifiers" });
        return;
      }
      case "zoneGrew": {
        // The second Blooming: home is larger, and the plots move in the grid (never on the ground).
        const { zoneId: grown, bounds: wider, shift } = message.payload;
        const [dx, dy] = shift;
        const moved = <T>(from: Map<string, T>) => {
          const next = [...from].map(([key, value]): [string, T] => {
            const [px = 0, py = 0] = key.split(",").map(Number);
            return [plotKey(px + dx, py + dy), value];
          });
          from.clear();
          for (const [key, value] of next) from.set(key, value);
        };
        moved(plots);
        moved(offers);
        if (grown === zoneId) bounds = wider;
        emit({ kind: "plots" });
        return;
      }
      case "plotOffer": {
        const { px, py, features } = message.payload;
        offers.set(plotKey(px, py), features);
        emit({ kind: "plots" });
        return;
      }
      case "plotRaised": {
        const { px, py, feature } = message.payload;
        plots.set(plotKey(px, py), { feature });
        offers.delete(plotKey(px, py));
        emit({ kind: "plots" });
        emit({ kind: "plotRaised", px, py, feature });
        return;
      }
      case "event":
        if (message.payload.kind === "activity") {
          activity = message.payload.data.activity;
          emit({ kind: "activity" });
        } else {
          const event = message.payload;
          // A petal opened: the count every later look and quest reads.
          if (event.kind === "bloom") blooms = event.data.index;
          if (event.kind === "bud") buds = event.data.count;
          if (event.kind === "journal" && !journal.includes(event.data.dish)) {
            journal = [...journal, event.data.dish];
            emit({ kind: "food" });
          }
          if (
            event.kind === "dish" &&
            event.data.discovered &&
            !cookbook.includes(event.data.dish)
          ) {
            cookbook = [...cookbook, event.data.dish];
            emit({ kind: "food" });
          }
          emit({ kind: "event", event });
        }
        return;
      case "chat":
        chat = [...chat, message.payload];
        emit({ kind: "chat", line: message.payload });
        return;
      case "reject": {
        const { reason, missing } = message.payload;
        emit({ kind: "reject", reason, ...(missing ? { missing } : {}) });
        return;
      }
      case "kitchen":
        kitchen = message.payload;
        emit({ kind: "kitchen" });
        return;
      case "crate":
        crate = message.payload;
        emit({ kind: "crate" });
        return;
      case "walletDelta":
        pels = message.payload.pels;
        emit({ kind: "wallet", gained: message.payload.gained, reason: message.payload.reason });
        return;
      case "fishing": {
        const news = message.payload;
        // Only the cast says where the line is: later news keeps that cell.
        const at = news.at ?? line?.at;
        line = { ...news, ...(at ? { at } : {}), heardAtMs: performance.now() };
        if (news.state === "caught" && news.fish && news.size !== undefined) {
          const best = catches[news.fish] ?? 0;
          if (news.size > best) catches = { ...catches, [news.fish]: news.size };
        }
        emit({ kind: "fishing" });
        return;
      }
      case "minigame":
        minigame = { ...message.payload, heardAtMs: performance.now() };
        emit({ kind: "minigame" });
        return;
      case "talk": {
        const { villager, points } = message.payload;
        friendship = { ...friendship, [villager]: { ...friendshipWith(villager), points } };
        emit({ kind: "talk", talk: message.payload });
        return;
      }
      case "friendship": {
        const { villager, points, heartUp } = message.payload;
        friendship = { ...friendship, [villager]: { ...friendshipWith(villager), points } };
        emit({ kind: "friendship", villager, heartUp });
        return;
      }
      case "chain": {
        const { villager, step } = message.payload;
        chains = { ...chains, [villager]: Math.max(step, chains[villager] ?? 0) };
        emit({ kind: "chain", villager, step });
        return;
      }
      case "scene": {
        scene = message.payload;
        // A scene seen to its end is kept, so it can be played again.
        if (scene.state === "done") {
          const known = friendshipWith(scene.villager);
          if (!known.scenes.includes(scene.scene)) {
            const scenes = [...known.scenes, scene.scene];
            friendship = { ...friendship, [scene.villager]: { ...known, scenes } };
          }
        }
        emit({ kind: "scene" });
        return;
      }
      case "requests":
        requests = message.payload.list;
        emit({ kind: "requests" });
        return;
      case "merit": {
        const { reached, ...rest } = message.payload;
        merit = rest;
        emit({ kind: "merit", reached });
        return;
      }
      case "callings": {
        const { rankUp, ...rest } = message.payload;
        callings = rest;
        emit({ kind: "callings", rankUp });
        return;
      }
      case "pet":
        pet = message.payload.pet;
        petOpen = message.payload.open;
        emit({ kind: "pet" });
        return;
      case "locker":
        locker = [...message.payload.slots];
        // An open locker shows our own slots, whichever locker block it is.
        if (container && isLocker(container)) {
          container = { ...container, slots: [...locker] };
          emit({ kind: "container" });
        }
        return;
      case "projects":
        projects = message.payload.projects;
        emit({ kind: "projects", opened: message.payload.opened });
        return;
      case "orders":
        orders = message.payload.list;
        emit({ kind: "orders" });
        return;
      case "pins":
        pins = {
          shared: message.payload.shared ?? pins.shared,
          mine: message.payload.mine ?? pins.mine,
        };
        emit({ kind: "pins" });
        return;
      case "blueprints":
        blueprints = message.payload.list;
        emit({ kind: "blueprints" });
        return;
      case "ghosts":
        ghosts = message.payload.list;
        emit({ kind: "ghosts" });
        return;
      case "brewBook":
        brewBook = message.payload;
        emit({ kind: "brewBook" });
        return;
      case "codex":
        codex = message.payload.entries;
        emit({ kind: "codex", sets: message.payload.sets, pels: message.payload.pels });
        return;
      case "bug":
        emit({ kind: "bug", bug: message.payload.bug, caught: message.payload.caught });
        return;
      case "museum":
        museum = message.payload.items;
        emit({ kind: "museum", sets: message.payload.sets });
        return;
      case "rituals":
        rituals = message.payload;
        emit({ kind: "rituals" });
        return;
      case "research":
        research = message.payload;
        emit({ kind: "research" });
        return;
      case "mastery":
        mastery = message.payload;
        emit({ kind: "mastery" });
        return;
      case "vitality":
        vitality = message.payload;
        emit({ kind: "vitality" });
        return;
      case "spells":
        spells = message.payload;
        emit({ kind: "spells" });
        return;
      case "stars":
        stars = message.payload;
        emit({ kind: "stars" });
        return;
      case "charms":
        charms = message.payload;
        emit({ kind: "charms" });
        return;
      case "rites":
        rites = message.payload.list;
        emit({ kind: "rites" });
        return;
      case "districts": {
        const before = districts;
        districts = message.payload.list;
        emit({ kind: "districts", before });
        return;
      }
      case "researchPuzzle":
        researchPuzzle = message.payload;
        emit({ kind: "researchPuzzle" });
        return;
      case "blueprint":
        emit({ kind: "blueprint", code: message.payload.code, name: message.payload.name });
        return;
      case "festival":
        festival = message.payload.festival;
        emit({ kind: "festival" });
        return;
      case "festivalResult":
        emit({ kind: "festivalResult", ...message.payload });
        return;
      case "rating":
        rating = message.payload;
        emit({ kind: "rating" });
        return;
      case "caravan":
        caravan = message.payload.caravan;
        emit({ kind: "caravan" });
        return;
      case "jobs":
        jobs = message.payload.list;
        emit({ kind: "jobs" });
        return;
      case "service":
        emit({ kind: "service", ...message.payload });
        return;
      case "helm":
        emit({ kind: "helm", ...message.payload });
        return;
      case "probed":
        emit({ kind: "probed", pieces: message.payload.pieces });
        return;
      case "dungeon":
        // Only the dungeon we stand in: news of one we just left is stale.
        if (message.payload.zoneId !== zoneId) return;
        dungeon = message.payload;
        emit({ kind: "dungeon" });
        return;
      case "dungeonEvent":
        emit({ kind: "dungeonEvent", event: message.payload });
        return;
      case "docked":
        emit({ kind: "docked", ...message.payload });
        return;
      case "sky":
        skyChart = message.payload;
        emit({ kind: "skyChart" });
        return;
      case "aboard":
        aboard = message.payload.at;
        emit({ kind: "aboard" });
        return;
      case "compass":
        compass = message.payload.target;
        emit({ kind: "compass" });
        return;
      case "golems":
        golems = message.payload.list;
        golemsAt = typeof performance === "undefined" ? 0 : performance.now();
        emit({ kind: "golems" });
        return;
      case "familiars": {
        const { found, ...rest } = message.payload;
        familiars = rest;
        emit(found ? { kind: "familiars", found } : { kind: "familiars" });
        return;
      }
      case "voyage":
        voyage = message.payload;
        aboard = null;
        emit({ kind: "voyage" });
        return;
      case "eddy":
        eddy = message.payload.run;
        emit({ kind: "eddy", ended: message.payload.ended ?? null });
        return;
      case "pocket":
        if (voyage && voyage.zoneId === message.payload.zoneId) {
          voyage = { ...voyage, caught: [...voyage.caught, message.payload.index] };
        }
        emit({ kind: "pocket", index: message.payload.index });
        return;
      case "landed":
        voyage = null;
        emit({ kind: "landed", ...message.payload });
        return;
      case "islandNews":
        emit({ kind: "islandNews", news: message.payload });
        return;
      case "slung":
        emit({ kind: "slung", shot: message.payload });
        return;
      case "fired":
      case "hit":
      case "telegraph":
      case "soothed":
      case "down":
      case "revived":
      case "dizzy":
        emit({ kind: "fight", message });
        return;
      case "companion":
        companion = message.payload.villager;
        emit({ kind: "companion", worn: message.payload.worn });
        return;
      case "assist":
        assist = message.payload.on;
        emit({ kind: "assist" });
        return;
      case "filter":
        filter = message.payload.on;
        emit({ kind: "filter" });
        return;
      case "appearance":
        // Friends' looks arrive with their synced state; only ours is kept here.
        if (message.payload.profileId !== me) return;
        appearance = message.payload.appearance;
        emit({ kind: "appearance" });
        return;
      case "lectern":
        emit({ kind: "lectern", offers: message.payload });
        return;
      case "socketed":
        emit({ kind: "socketed", ...message.payload });
        return;
      case "enchanted":
        emit({ kind: "enchanted", ...message.payload });
        return;
      case "pong":
        return;
    }
  };

  return {
    get worldId() {
      return worldId;
    },
    get zoneId() {
      return zoneId;
    },
    get dungeon() {
      return dungeon;
    },
    get companion() {
      return companion;
    },
    get assist() {
      return assist;
    },
    get filter() {
      return filter;
    },
    get owner() {
      return owner;
    },
    get bounds() {
      return bounds;
    },
    get grid() {
      return grid;
    },
    tileEntities: entities,
    get inventory() {
      return inventory;
    },
    get weapons() {
      return weapons;
    },
    get accessories() {
      return accessories;
    },
    get armor() {
      return armor;
    },
    get backpackCards() {
      return backpackCards;
    },
    get selected() {
      return selected;
    },
    get appearance() {
      return appearance;
    },
    get activity() {
      return activity;
    },
    get container() {
      return container;
    },
    get machine() {
      return machine;
    },
    get chat() {
      return chat;
    },
    get quests() {
      return quests;
    },
    get skills() {
      return skills;
    },
    get flags() {
      return flags;
    },
    get modifiers() {
      return modifiers;
    },
    get vitals() {
      return vitals;
    },
    get journal() {
      return journal;
    },
    get cookbook() {
      return cookbook;
    },
    get kitchen() {
      return kitchen;
    },
    get away() {
      return away;
    },
    get pels() {
      return pels;
    },
    get catches() {
      return catches;
    },
    get bindings() {
      return bindings;
    },
    get combatMode() {
      return combatMode;
    },
    get line() {
      return line;
    },
    get minigame() {
      return minigame;
    },
    get crate() {
      return crate;
    },
    get devTools() {
      return devTools;
    },
    get blooms() {
      return blooms;
    },
    get buds() {
      return buds;
    },
    get friendship() {
      return friendship;
    },
    get chains() {
      return chains;
    },
    get requests() {
      return requests;
    },
    get scene() {
      return scene;
    },
    get merit() {
      return merit;
    },
    get locker() {
      return locker;
    },
    get pet() {
      return pet;
    },
    get petOpen() {
      return petOpen;
    },
    get callings() {
      return callings;
    },
    get districts() {
      return districts;
    },
    get mastery() {
      return mastery;
    },
    get vitality() {
      return vitality;
    },
    get spells() {
      return spells;
    },
    get stars() {
      return stars;
    },
    get charms() {
      return charms;
    },
    get rites() {
      return rites;
    },
    get research() {
      return research;
    },
    get researchPuzzle() {
      return researchPuzzle;
    },
    get projects() {
      return projects;
    },
    get pins() {
      return pins;
    },
    get blueprints() {
      return blueprints;
    },
    get ghosts() {
      return ghosts;
    },
    get brewBook() {
      return brewBook;
    },
    get codex() {
      return codex;
    },
    get museum() {
      return museum;
    },
    get rituals() {
      return rituals;
    },
    get orders() {
      return orders;
    },
    get festival() {
      return festival;
    },
    get rating() {
      return rating;
    },
    get caravan() {
      return caravan;
    },
    get skyChart() {
      return skyChart;
    },
    get voyage() {
      return voyage;
    },
    get eddy() {
      return eddy;
    },
    get aboard() {
      return aboard;
    },
    get compass() {
      return compass;
    },
    get golems() {
      return golems;
    },
    get golemsAt() {
      return golemsAt;
    },
    get familiars() {
      return familiars;
    },
    get jobs() {
      return jobs;
    },
    plots,
    offers,
    chunkCoords,
    get ready() {
      const wanted = chunkCoords();
      return wanted.length > 0 && wanted.every(({ cx, cy }) => arrived.has(chunkKey(cx, cy)));
    },
    view,
    apply,
    select(slot) {
      if (slot === selected || slot < 0 || slot >= inventory.length) return;
      selected = slot;
      emit({ kind: "inventory" });
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The world rows a chunk covers, as cell coordinates. */
export function chunkRows(cy: number): { from: number; to: number } {
  return { from: cy * CHUNK_SIZE, to: cy * CHUNK_SIZE + CHUNK_SIZE - 1 };
}

/**
 * A chest opened by some friends but not others (v0.6, call 43): it looks open
 * only to a character who has opened it, so everyone else still sees a chest to open.
 */
export function asSeen<T extends PublicTileEntity>(entity: T, me: string | null): T {
  const fixture = entity.state.fixture;
  if (!fixture?.opened) return entity;
  const look = me !== null && fixture.opened.includes(me) ? "open" : null;
  return { ...entity, state: { ...entity.state, fixture: { ...fixture, look } } };
}
