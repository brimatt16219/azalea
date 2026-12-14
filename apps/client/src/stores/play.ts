import {
  BUGS,
  balance,
  codex,
  content,
  museum,
  en,
  type Hex,
  type JobKind,
  type Placement,
  type Spell,
  type StringKey,
  type DistrictKind,
  type VillagerId,
  type WorkshopKind,
} from "@azalea/content";
import type {
  SyncedStop,
  GhostView,
  BrewBookView,
  OwnBlueprint,
  Activity,
  Appearance,
  Pet,
  ClientMessage,
  AwaySummary,
  DailyRequest,
  DungeonView,
  ChatLine,
  HeldModifier,
  ItemStack,
  MachineView,
  Merit,
  CaravanView,
  DraughtsView,
  FestivalView,
  IslandRating,
  Order,
  MapPin,
  ProjectState,
  RejectReason,
  SkillState,
  VillagerJob,
  Vitals,
  SkyView,
  VoyageView,
  EddyView,
  Callings,
  Research,
  Mastery,
  Vitality,
  Stars,
  SpellsView,
  Charms,
  Rites,
  DistrictView,
  PublicTileEntity,
} from "@azalea/protocol";
import { PLAYER_ACTIONS } from "@azalea/protocol";
import type { ProgramStep } from "@azalea/content";
import { SIM_TICK_RATE, cellKey, componentOf, plotKey, ticks, trendOn } from "@azalea/sim";
import { createStore, type StoreApi } from "zustand/vanilla";
import { gameBus, type BossView, type Head, type RideView } from "../bus";
import { rejectKey } from "../errors";
import { warmEnough, type Cell, type Prompt } from "../game/aim";
import { nectarPieces, nectarSourceOf, networkHeld } from "../game/nectar";
import type { PhotoFilter, PhotoFrame } from "../game/photo";
import { villagerCell } from "../game/villagers";
import type { BuildState, Device } from "../input/hub";
import type { StickView } from "../input/touch";
import { FIRST_SKY, type Sky, type SyncedCart } from "../net/GameConnection";
import { constellationName } from "../ui/stars";
import { glyphName } from "../ui/spells";
import type { WorldLink } from "../net/WorldLink";
import {
  lookups,
  type CrateView,
  type DevTools,
  type Friendship,
  type KitchenOffer,
  type RitualsOffer,
  type LecternOffers,
  type ResearchPuzzle,
  type LineNews,
  type MinigameNews,
  type OpenContainer,
  type ProbedView,
  type QuestBook,
  type TalkAnswer,
} from "../net/WorldMirror";
import { haptic } from "../haptics";
import { landmarkName, placeName } from "../ui/chart";
import { callingMoments } from "../ui/callings";
import {
  aspectName,
  newlyKnown,
  newlyScanned,
  pressHex,
  scanGives,
  thingName,
} from "../ui/research";
import { wayTo } from "../ui/golems";
import { itemName as itemNameOf } from "../ui/ItemSlot";
import { t } from "../i18n";
import { dungeonNote, islandName } from "../ui/dungeonNotes";
import { attackCooldownMs } from "../ui/weapons";
import { enchantLabel } from "../ui/gear";
import { heartsFrom, sceneLines } from "../game/friends";
import { easyMinigames, keepBindings, lastBindings, setEasyMinigames } from "../settings";

type DevPayload = Extract<ClientMessage, { type: "dev" }>["payload"];
/** What a service is used on (5.17): everything of its message but the counter and the id. */
/** One setting of a signal piece, as `signalSet` carries it (v0.6, 5.5). */
export type SignalChange = Omit<
  Extract<ClientMessage, { type: "signalSet" }>["payload"],
  "seq" | "x" | "y" | "z"
>;

export type ServiceExtra = Omit<
  Extract<ClientMessage, { type: "service" }>["payload"],
  "seq" | "service"
>;
/** One dev tool (D-086), without the seq the store adds. */
export type DevCommand = DevPayload extends infer P
  ? P extends DevPayload
    ? Omit<P, "seq">
    : never
  : never;

/** The `cart` message, and what it asks without the seq the store adds. */
type CartMessage = Extract<ClientMessage, { type: "cart" }>["payload"];
export type CartPayload = CartMessage extends infer P
  ? P extends CartMessage
    ? Omit<P, "seq">
    : never
  : never;

/** The `boat` message, and what it asks without the seq the store adds. */
type BoatMessage = Extract<ClientMessage, { type: "boat" }>["payload"];
type EddyMessage = Extract<ClientMessage, { type: "eddy" }>["payload"];
export type EddyPayload = EddyMessage extends infer P
  ? P extends EddyMessage
    ? Omit<P, "seq">
    : never
  : never;
export type BoatPayload = BoatMessage extends infer P
  ? P extends BoatMessage
    ? Omit<P, "seq">
    : never
  : never;

/** A bag slot, a weapon slot or an accessory slot (7.1). */
export type EquipSlot = Extract<ClientMessage, { type: "equip" }>["payload"]["from"];

/** The screen over the world, if any. The chest opens and closes with the host's word. */
export type PlayPanel =
  | { kind: "bag" }
  | { kind: "chat" }
  | { kind: "chest" }
  /** A cooking station: its slots, the Cook button and its kitchen's recipes (6.7). */
  | { kind: "cook" }
  /** A kiln, a barrel, a crucible. Opens and closes with the host's word, like the chest. */
  | { kind: "machine" }
  /** Any station worked by hand that has a list to craft from (a workbench, a grafting bench). */
  | { kind: "workbench"; cell: Cell; station: string }
  /** The Almanac, on the graph or on one quest's sheet. */
  | { kind: "almanac"; questId?: string }
  /** What the island did while it was empty (11.1). */
  | { kind: "away" }
  /** Someone went to bed: stay up, or let the morning come. */
  | { kind: "sleepVote" }
  /** How a thing is made and what it is used in. `back` is the screen it was asked from. */
  | { kind: "lookup"; item: string; back: PlayPanel | null }
  /** A villager's answer: what they said and what their home lacks. */
  | { kind: "talk"; talk: TalkAnswer }
  /** Their trades, with what is left of each today. */
  | { kind: "trade"; talk: TalkAnswer }
  /** What they buy from the bag, and how many more today (5.10). */
  | { kind: "sell"; talk: TalkAnswer }
  /**
   * The plot picker (11.1), for the Land Seed in `slot` or for Bram's service
   * (5.17), and the plot being looked at.
   */
  | { kind: "plots"; slot: number; at: { px: number; py: number } | null; service?: string }
  /** A villager's services (5.17), from their dialogue. */
  | { kind: "services"; villager: string }
  /** What is in the chest Pip looked into (D-126): pick one to have it brought. */
  | { kind: "fetch"; villager: string; service: string; cell: Cell; items: readonly string[] }
  /** A heart scene in the dialogue box (11.1): its lines, one at a time with Next. */
  | { kind: "scene"; villager: string; scene: string; line: number }
  /** The map of the dungeon floor we are on (D-106). */
  | { kind: "map" }
  /** The island rating and its parts (6.14), from the world menu. */
  | { kind: "island" }
  /** A game table and its game of Petal Draughts (6.13). */
  | { kind: "draughts"; cell: Cell }
  /** The whirl stone (5.10): pick a depth and start a run, or join one gathering. */
  | { kind: "eddy" }
  /** The first boon offer of our Eddy run, as three cards (5.10). */
  | { kind: "boons" }
  /** A notice board (11.1): requests, orders, projects and Merit, on one of its tabs. */
  | { kind: "board"; cell: Cell; tab: BoardTab }
  /** A sign to read and write (call 26). */
  | { kind: "sign"; cell: Cell }
  /** A district banner's kind (v0.8, 5.8). */
  | { kind: "banner"; cell: Cell }
  /** A workshop sign (v0.8, 5.7). */
  | { kind: "workshop"; cell: Cell }
  /** A filter duct or an extractor: its list and priority (v0.6, 11.1). */
  | { kind: "duct"; cell: Cell }
  /** A signal piece's settings (v0.6, 11.1). */
  | { kind: "signal"; cell: Cell }
  /** The probe's reading of a network (5.5). */
  | { kind: "probe"; pieces: ProbedView }
  /** A mirror: skin, eyes, hair, outfit and a dye (call 27). */
  | { kind: "mirror"; cell: Cell }
  /** A pet basket's choice, or our pet to name (call 24): `slot` is the basket, null once adopted. */
  | { kind: "pet"; slot: number | null }
  /** The pup's bag, open like a chest (5.9). */
  | { kind: "pupBag" }
  /** A cart and what can be done with it (v0.5, 5.4). */
  | { kind: "cart"; cart: number }
  /**
   * The sky chart (11.1): regions, islands and their counts. From a boat at a
   * dock the helmsman picks where it goes; from the world menu it only shows.
   */
  | { kind: "chart"; boat: boolean }
  /** The Helm (D-192): where home is, its voyage, and a heading to set. */
  | { kind: "helm"; cell: Cell }
  /** A Master Stone (v0.9, 11.1): its rite as its stones stood when it was used. */
  | { kind: "rite"; cell: Cell; standing: string | null; near: string; missing: number }
  /** A Calling Stone (v0.7, 11.1): the eight callings, and Choose. */
  | { kind: "callingStone"; cell: Cell }
  /** A golem bench (v0.9, 11.1): build a golem, set its flags, chests, recipe and card. */
  | { kind: "golemBench"; cell: Cell }
  /**
   * Tracing tonight's sky (v0.9, 11.1): through the Looking Glass (no cell)
   * or the observatory's telescope at its cell.
   */
  | {
      kind: "stargaze";
      cell: Cell | null;
      contest?: boolean;
      /** A trace plate's painted constellation, or the one a boss has opened (D-371). */
      plate?: string;
      /** The shifting boss traced at (D-370). */
      creature?: number;
    }
  /** The attunement altar (v0.9, 11.1): attuning, a crystal's ritual and the web. */
  | { kind: "starAltar"; cell: Cell }
  /** Crystals cut at a grindstone or merged at the starlight altar (v0.9, 5.3). */
  | { kind: "crystals"; cell: Cell; op: "cut" | "merge" }
  /** A station on home's rails, to name it (v0.6, 11.1). */
  | { kind: "railStation"; cell: Cell }
  /** A Spark engine's schedule (v0.6, 11.1). */
  | { kind: "schedule"; cart: number }
  /** Our blueprints, a code to load and the world's ghosts (v0.6, 11.1). */
  | { kind: "blueprints" }
  /** A box picked with the blueprint tool, to give a height and a name. */
  | { kind: "blueprintSave"; from: Cell; to: Cell }
  /** A cauldron (v0.7, 11.1): its base, four reagents in order, the stirs and the brew book. */
  | { kind: "cauldron" }
  /** The Enchanting Lectern (v0.7, 11.1): the item on it, its shelves and three offers. */
  | { kind: "lectern" }
  /**
   * A ritual altar (v0.7, 11.1): its rituals with what each lacks, and Begin.
   * `far` when asked with the Font key from out of reach, so nothing is open.
   */
  | { kind: "altar"; cell: Cell; far: boolean }
  /** The altars of the zone, to ask one from afar with the Font key (D-254). */
  | { kind: "altars" }
  /**
   * A Research Desk (v0.7, 11.1): the Field Journal, or one entry's puzzle
   * with the aspect picked and the hexes placed so far (D-257).
   */
  | {
      kind: "desk";
      cell: Cell;
      entry: string | null;
      aspect: string | null;
      placements: readonly Placement[];
    };

/** Which screen a container opens as: a kitchen station, a cauldron, an altar or a chest. */
export function containerScreen(
  def: Parameters<typeof componentOf>[0],
): "cook" | "cauldron" | "altar" | "lectern" | "chest" {
  if (componentOf(def, "cooking")) return "cook";
  if (componentOf(def, "lectern")) return "lectern";
  if (componentOf(def, "cauldron")) return "cauldron";
  if (componentOf(def, "altar")) return "altar";
  return "chest";
}

/** A station on the rails of the zone we stand in (v0.6, 5.7). */
/** A blueprint in hand to set down; its size when it is one of our own. */
export interface HeldBlueprint {
  readonly code: string;
  readonly name: string;
  readonly size?: readonly [number, number, number] | undefined;
}

export interface RailStation {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Empty when nobody has named it. */
  readonly name: string;
  readonly charging: boolean;
}

/** A look chosen at the mirror (call 27): what the `wardrobe` message carries. */
export type Wardrobe = Omit<
  Extract<ClientMessage, { type: "wardrobe" }>["payload"],
  "seq" | "x" | "y" | "z"
>;

/** Photo mode (call 28, D-136). */
export interface PhotoMode {
  readonly filter: PhotoFilter;
  readonly frame: PhotoFrame;
  /** The photo taken, waiting to be saved, or null while framing it. */
  readonly taken: { readonly url: string; readonly name: string } | null;
}

/** The tabs of the notice board. */
export type BoardTab = "requests" | "orders" | "projects" | "jobs" | "merit";

/** A cell picked in the world for a service (5.17): a field for Fern, a chest for Pip. */
export interface ServicePick {
  readonly service: string;
  readonly villager: string;
  readonly kind: "soil" | "fetch" | "dye";
  /** Posy's dye (D-135): the dye item she uses on the piece picked. */
  readonly item?: string;
}

/** A job being given at the board (6.7): the villager, the kind, and the site once picked. */
export interface Assigning {
  readonly villager: string;
  readonly kind: JobKind;
  readonly site: Cell | null;
  /** A cafe job's role (v0.8, call 38). */
  readonly role?: "server" | "cook";
}

export interface Toast {
  id: number;
  key: StringKey;
  vars: Record<string, string | number>;
  /** An item to show beside the line: something gained or lost. */
  item: string | null;
  /** How many of that item so far, below zero for a loss: changes of one kind add up in one line. */
  count: number;
}

/** The vote on sleeping through the night, as last heard, and when we heard it. */
export interface SleepVote {
  secondsLeft: number;
  /** Names of whoever is in bed. */
  names: readonly string[];
  atMs: number;
}

export interface Morning {
  day: number;
  season: string;
  weather: string;
  /** True when the night was slept through: the screen opens on the new day. */
  slept: boolean;
  atMs: number;
}

export interface PlayState {
  /** True while a world is attached. */
  active: boolean;
  inventory: readonly (ItemStack | null)[];
  selected: number;
  container: OpenContainer | null;
  /** The tile entity definition of the open container (a chest, a sieve), for its name. */
  containerDef: string | null;
  machine: MachineView | null;
  /** The tile entity definition of the open machine, and whether it is warm enough to work. */
  machineDef: string | null;
  machineWarm: boolean;
  /** The open machine's share of its Torque network, or null for a machine not on Torque. */
  machineShare: number | null;
  /** The open machine's share of its Spark network (v0.6), or null for one not on Spark. */
  machineSpark: number | null;
  /**
   * The Nectar the open station can draw on (v0.7, 5.3): a pool's network, or
   * the nearest pool's for the Runic Table. Null at a station with no Nectar
   * recipes, or with no pool to draw from.
   */
  stationNectar: number | null;
  /** The open machine's upgrade cards and sides, and the way it was placed (v0.6, 6.3). */
  machineCards: readonly (ItemStack | null)[];
  machineSides: readonly SideMode[] | null;
  machineFacing: Facing | null;
  /** The open chest's cards and filter list (v0.6, call 45). */
  containerCards: readonly (ItemStack | null)[];
  containerFilter: { readonly items: readonly string[]; readonly allow: boolean } | null;
  /** A mechanical crafter's set recipe, when the open container is one (v0.6, 5.3). */
  containerRecipe: string | null;
  /** The open apiary's queen at work, and why she waits (v0.8, 5.3). */
  containerHive: {
    readonly species: string;
    readonly cycles: number;
    readonly working: boolean;
    readonly why?: string | undefined;
  } | null;
  /** The open duct end's list, priority and stacks on their way (v0.6, 11.1). */
  duct: {
    readonly filter: { readonly items: readonly string[]; readonly allow: boolean } | null;
    readonly priority: number;
    readonly transit: number;
  } | null;
  /** The open signal piece's value and settings (v0.6, 11.1). */
  signalPiece: {
    readonly value: number;
    readonly settings: NonNullable<PublicTileEntity["state"]["signalSet"]>;
  } | null;
  /** The worn backpack's cards (v0.6, call 45). */
  backpackCards: readonly (ItemStack | null)[];
  activity: Activity | null;
  /** The host tick when the activity began and the latest tick, for the bar. */
  activityFromTick: number;
  tick: number;
  appearance: Appearance | null;
  chat: readonly ChatLine[];
  /** When the last chat line arrived, so the log can fade when idle. */
  chatAtMs: number;
  /** The newest chat line of each player, while it floats over their head. */
  bubbles: Readonly<Record<string, readonly { text: string; id: number }[]>>;
  /** Where each player's head is on the screen, while any bubble shows. */
  heads: Readonly<Record<string, Head>>;
  /** The players whose hearts float over them now, after a change (issue #183). */
  heartsShown: Readonly<Record<string, true>>;
  toasts: readonly Toast[];
  quests: QuestBook;
  skills: Readonly<Record<string, SkillState>>;
  flags: readonly string[];
  sky: Sky;
  /** Up past 4:00: a little slow until rested (D-053). */
  woozy: boolean;
  /** Our own hearts (D-087). */
  vitals: Vitals | null;
  /** The place we just came into (home or a dungeon floor), shown as a banner for a while (7.2). */
  place: { key: StringKey; id: number } | null;
  /** Buffs and other modifiers we hold, with the tick each ends. */
  modifiers: readonly HeldModifier[];
  /** Every distinct dish eaten, in order (6.1). */
  journal: readonly string[];
  /** Every dish cooked, named and plain (6.7). */
  cookbook: readonly string[];
  /** What the kitchen of the open cooking station can make. */
  kitchen: KitchenOffer | null;
  /** The wallet (D-080). */
  pels: number;
  /** The biggest of each fish caught, in centimeters, by fish id (6.8). */
  catches: Readonly<Record<string, number>>;
  /** The character's remapped keys and buttons (12). The input hub follows them. */
  bindings: Readonly<Record<string, string>>;
  /** Our own fishing line while it is out (6.8), with the host tick we had when the news came. */
  line: (LineNews & { heardTick: number }) | null;
  /** Our own craft minigame while it is under way (6.10), with the host tick we had when the news came. */
  minigame: (Extract<MinigameNews, { state: "play" }> & { heardTick: number }) | null;
  /** The open shipping crate: our own slots and the day's sales (6.9). */
  crate: CrateView | null;
  /** Easy minigames, from this device's settings (D-079). */
  easy: boolean;
  /** Auto-attack or aim by hand (D-151), kept with the character. */
  combatMode: "auto" | "manual";
  /** Manual combat: our weapons are out (the scene keeps this in the input hub). */
  drawn: boolean;
  /** The tick the open cooking station's dish is done, while it cooks, and when it began. */
  cooking: { readonly fromTick: number; readonly doneAtTick: number } | null;
  /** True while our own character lies in a bed. */
  lying: boolean;
  vote: SleepVote | null;
  morning: Morning | null;
  away: AwaySummary | null;
  /** Petals the Azalea has opened. */
  blooms: number;
  /** Canopy buds opened (v0.7, 6.10): the plot cap reads it. */
  buds: number;
  /** Our friendship with each villager we met (v0.4). */
  friendship: Readonly<Record<string, Friendship>>;
  /** Steps of each villager's story we claimed. */
  chains: Readonly<Record<string, number>>;
  /** The day's requests (5.4). */
  requests: readonly DailyRequest[];
  /** Our Merit, today's milestones and our licenses (5.5). */
  merit: Merit;
  /** The community projects placed, by project id (5.6). */
  projects: Readonly<Record<string, ProjectState>>;
  /** The orders on the notice board (5.4). */
  orders: readonly Order[];
  /** The world's pins and our own (v0.6, call 44). */
  pins: { readonly shared: readonly MapPin[]; readonly mine: readonly MapPin[] };
  /** Today's festival, the island rating and the caravan docked today (5.4, 5.14, 6.14). */
  festival: FestivalView | null;
  rating: IslandRating;
  caravan: CaravanView | null;
  /** Seed pods this character found in the hunt running now. */
  huntMine: number;
  /**
   * The game at the open table, if one is set up, and which seat is ours
   * (null while we only watch), followed as the table's view changes (6.13).
   */
  draughts: { game: DraughtsView | null; seat: 0 | 1 | null } | null;
  /** Sits at the open table, alone or with a villager; plays a move; or gets up. */
  playDraughts(
    op: "sit" | "move" | "leave",
    more?: { path?: readonly number[]; villager?: string },
  ): void;
  /** The villagers' jobs (6.7). */
  jobs: readonly VillagerJob[];
  /** The community project whose site is being placed, chosen at the notice board (5.6). */
  placing: string | null;
  /** Starts placing a project's site (the screen closes), or stops with null. */
  placeProject(project: string | null): void;
  /** A job being given: its site and then its chest are picked in the world. */
  assigning: Assigning | null;
  /** Starts giving a villager a job of a kind (the screen closes), or stops with null. */
  assignJob(job: { villager: string; kind: JobKind; role?: "server" | "cook" } | null): void;
  /** The site, then the chest, picked in the world for the job being given. */
  pickJobCell(cell: Cell): void;
  /** Takes a villager's job away. */
  endJob(villager: string): void;
  /** A service whose cell is being picked in the world (5.17). */
  servicePick: ServicePick | null;
  /** A golem's flag or chest being picked in the world (v0.9, 11.1), or null. */
  golemPick: { golem: string; list: "flags" | "take" | "put" } | null;
  /** The familiar beside us, or null (v0.9, 5.5). */
  familiar: string | null;
  /** Linden's service while a project's site is being moved (5.17), else null. */
  moving: string | null;
  /** A villager's services, from their dialogue (5.17). */
  openServices(): void;
  /** Uses a service with what it needs (5.17). */
  useService(service: string, use?: ServiceExtra): void;
  /** A heart given at a Font with the Thorn Charm carried (v0.9, 5.2). */
  giveHeart(cell: { x: number; y: number; z: number }): void;
  /** Begins or ends the rite of a Master Stone (v0.9, 5.2). */
  rite(cell: { x: number; y: number; z: number }, start: boolean): void;
  /** A charm into the pouch, out, on, off or used (v0.9, 5.2). */
  charm(op: "put" | "take" | "on" | "off" | "use", slot: number, from?: number): void;
  /** Starts picking the cell a service needs in the world (the screen closes), or stops with null. */
  pickForService(pick: ServicePick | null): void;
  /** Starts moving a project's site with Linden's service, or stops with null. */
  moveSite(service: string, project: string | null): void;
  /** The site's new spot, picked in the world while moving it. */
  placeMovedSite(cell: Cell, rotation: number): void;
  /** Bram's plot picker (5.17): the plot screen, paid in Pels. */
  raiseForService(service: string): void;
  /** Gives the stack in hand to an order on the open notice board (5.4). */
  fillOrder(): void;
  /** Buys a license with Merit (5.5). */
  buyLicense(license: string): void;
  /** The dev presets, when this world's server allows dev tools (D-086). */
  devTools: DevTools | null;
  /** Plots the players raised, by `plotKey`. */
  plots: Readonly<Record<string, { readonly feature?: string }>>;
  /** Features offered for the plots we looked at, by `plotKey`. */
  offers: Readonly<Record<string, readonly string[]>>;
  /** Whether the pinned quests on the HUD are folded away. */
  pinsFolded: boolean;
  panel: PlayPanel | null;
  /** What the secondary button would do right now, from the scene. */
  prompt: Prompt | null;
  /** A line about what is aimed at: "Resting until Spring" (6.4). */
  note: Prompt | null;
  /** What the use key (E) would do on the cell we face, when the mouse aims elsewhere (issue 164). */
  frontPrompt: Prompt | null;
  /** The layer of the cell aimed at, and how far above the ground underfoot it is. */
  aim: { layer: number; rise: number } | null;
  device: Device;
  stick: StickView | null;
  /** The cart we ride, for its HUD (v0.5, 11.1). */
  ride: RideView | null;
  /** The zone's carts, as of the latest patch (5.4). */
  carts: readonly SyncedCart[];
  setRide(ride: RideView | null): void;
  /** Does something with a cart: board, leave, couple, uncouple or push (5.4). */
  cartOp(op: CartPayload): void;
  /** The blueprints we keep and the world's ghosts (v0.6, 6.7). */
  blueprints: readonly OwnBlueprint[];
  ghosts: readonly GhostView[];
  /** The world's brew book (v0.7, 6.4). */
  brewBook: BrewBookView;
  /** Our codex entries (v0.8, 5.10). */
  codex: readonly string[];
  /** Everything the museum shows (5.10). */
  museum: readonly string[];
  /** The rituals the altar last told, and what each lacks (v0.7, 6.6). */
  rituals: RitualsOffer | null;
  /** The synced state of the open cauldron or altar: its stirs and last try, its ritual. */
  pieceState: PublicTileEntity["state"] | null;
  /** The altars of the zone, for the Font key's list (D-254). */
  altars: readonly Cell[];
  /** Opens the Font key's list of the zone's altars (D-254). */
  openAltars(): void;
  /** Stirs the open cauldron once (`work`, v0.7, 6.4). */
  stir(): void;
  /** Begins a ritual at an altar, or with none named asks what its rituals lack (6.6, D-254). */
  ritual(cell: Cell, ritual?: string): void;
  /** Our cooking mastery (v0.8, 5.6). */
  mastery: Mastery;
  /** Our Wellspring, charm pouch and the island's rites (v0.9, 5.2). */
  vitality: Vitality;
  /** Our constellations, attunement and web (v0.9, 5.3). */
  stars: Stars;
  /** Glyphs learned, spells kept and the Aether (v0.9, 5.4). */
  spells: SpellsView;
  charms: Charms;
  rites: Rites["list"];
  /** Names a recipe mastered at three stars; an empty name clears it (5.6). */
  signature(recipe: string, name: string): void;
  /** Home's districts (v0.8, 5.8). */
  districts: readonly DistrictView[];
  /** Sets the kind a district banner plants, or none (5.8). */
  banner(cell: Cell, kind: DistrictKind | null): void;
  /** Gives a villager the tool their job's level 4 asks for, from a bag slot (call 35). */
  jobGive(villager: VillagerId, slot: number): void;
  /** Our research (v0.7, 5.6): points by aspect, entries known, things scanned. */
  research: Research;
  /** The last puzzle the host made for us (v0.7, 6.5). */
  puzzle: ResearchPuzzle | null;
  /** Quill's hints by entry: one hex of a layout that solves it (5.1). */
  hints: Readonly<Record<string, Placement>>;
  /** At the open desk: an entry's puzzle asked for, or back to the journal with null. */
  deskEntry(entry: string | null): void;
  /** At the open desk: the aspect the next hex takes. */
  deskAspect(aspect: string | null): void;
  /** At the open desk: a hex pressed, which takes the aspect picked or is taken back. */
  deskPress(hex: Hex): void;
  /** At the open desk: the last hex placed taken back. False when there was none. */
  deskTakeBack(): boolean;
  /** At the open desk: every hex taken back. */
  deskClear(): void;
  /** At the open desk: the layout sent to be checked and paid for. */
  deskSolve(): void;
  /** At the open desk: a known entry copied into a Shared Note. */
  copyNote(entry: string): void;
  /** The blueprint in hand, placed as a ghost by the next click in build mode. */
  blueprintHeld: HeldBlueprint | null;
  saveBlueprint(height: number, name: string): void;
  holdBlueprint(held: HeldBlueprint | null): void;
  placeBlueprint(cell: Cell, turn: number): void;
  forgetBlueprint(code: string): void;
  removeGhost(id: number): void;
  /** The stations of the zone we stand in, with their names (v0.6, 5.7). */
  railStations(): RailStation[];
  /** Names the open station. */
  nameStation(name: string): void;
  /** Sets a Spark engine's stops. */
  setSchedule(cart: number, stops: readonly SyncedStop[]): void;
  /** The sky chart, the voyage we are on and the boat we sit in (5.5 to 5.7). */
  skyChart: SkyView;
  voyage: VoyageView | null;
  aboard: { x: number; y: number; z: number; helm: boolean } | null;
  /** Home's sail area as the Helm we have open last told it, or null until it answers (D-192). */
  helmSails: number | null;
  /** Sets a heading for home at the Helm we have open (5.11). */
  setHeading(region: string): void;
  /** The Eddy run we are in (5.10), and when its view came, for the seconds left. */
  eddy: EddyView | null;
  eddyAt: number;
  /** Starts or joins a run at a depth, or picks an offered boon (5.10). */
  eddyOp(op: EddyPayload): void;
  /** The zone we stand in. */
  zoneId: string | null;
  /** Gets in or out of a sky-boat, or as its helmsman sets off (5.5). */
  boatOp(op: BoatPayload): void;
  /** A verb at a cart's cell: wind it by hand, put the stack in hand into it, pick it up. */
  cartVerb(verb: "work" | "deposit" | "collect", cell: Cell): void;
  /** Build mode as the action layer has it (11.2), for the toolbar. */
  build: BuildState;
  /** A touch stroke waiting for its tick: how many cells it covers. */
  stroke: number | null;

  attach(link: WorldLink | null): void;
  select(slot: number): void;
  cycle(by: 1 | -1): void;
  open(panel: PlayPanel): void;
  close(): void;
  craft(recipeId: string, count: number): void;
  /** From a villager's talk to their trades. */
  trade(): void;
  /** From a villager's talk to what they buy. */
  sellMenu(): void;
  /** Sells from a bag slot to the villager of the open sell screen. */
  sellTo(slot: number, count: number): void;
  /** Hands the held thing to the villager of the open dialogue: a request or a gift (D-104). */
  give(): void;
  /** Claims the open step of the story of the villager in the dialogue (6.4). */
  claimChain(): void;
  /** Plays a heart scene of the villager in the dialogue again (6.3). */
  playScene(scene: string): void;
  /** The next line of the scene in the dialogue box; past the last, the box closes. */
  sceneNext(): void;
  setEasy(easy: boolean): void;
  /** Auto-attack or aim by hand (D-151). */
  setCombatMode(mode: "auto" | "manual"): void;
  /** What the HUD shows of drawn weapons; the scene sends it to the host. */
  setDrawn(drawn: boolean): void;
  /** Remaps keys and buttons (12): kept with the character and on this device. */
  setBindings(bindings: Readonly<Record<string, string>>): void;
  /** A strike, a press or release of the wheel, or a loom tap, for the minigame under way (6.10). */
  minigameInput(kind: "press" | "release" | "tap"): void;
  /** Ends the minigame under way at once, with base quality. */
  minigameSkip(): void;
  /** The round trip to the host, averaged, in milliseconds (0 before the first pong). */
  rttMs(): number;
  repair(slot: number): void;
  /** At the open Tool Bench: a head, a handle and a binding from the bag make a tool (6.3). */
  buildTool(head: number, handle: number, binding: number): void;
  /** At the open Tool Bench: the modifier item in `item` goes onto the tool in `tool`. */
  modifyTool(tool: number, item: number): void;
  /** Moves a whole stack. Slot -1 on the far side means "wherever it fits". */
  move(from: SlotRef, to: SlotRef): void;
  /** Quick stack: every bag stack the open container already holds goes in (issue 179). */
  stash(): void;
  /** Puts a bag card into the open chest or the worn backpack, or takes card `slot` out (call 45). */
  card(where: "chest" | "backpack", put: boolean, slot: number): void;
  /** Sets the open chest's filter list. */
  chestFilter(items: readonly string[], allow: boolean): void;
  /** Sets the open duct end's list or priority (v0.6, 6.4). */
  ductFilter(items: readonly string[], allow: boolean): void;
  ductPriority(priority: number): void;
  /** Sets the open mechanical crafter's recipe, or clears it (5.3). */
  crafterRecipe(recipeId: string | null): void;
  /** Sets the open machine's four sides, north, east, south and west (call 21). */
  setMachineSides(sides: readonly SideMode[]): void;
  /** Moves a whole stack between the bag and the open machine. */
  machineMove(from: MachineSlot, to: MachineSlot): void;
  drop(slot: number): void;
  /** Cooks what lies in the open cooking station's slots. */
  cook(): void;
  /** Cooks a known recipe at the open station from its kitchen's pantries and counters. */
  kitchenCook(recipeId: string): void;
  /** Uses the thing in a bag slot: opens a satchel or a pod, or a Land Seed's plot picker. */
  useItem(slot: number): void;
  /** Looks at a plot in the picker: its three features come from the host the first time. */
  lookPlot(px: number, py: number): void;
  /** Raises the plot being looked at with one of its features. */
  raisePlot(feature: string): void;
  /** "Stay up": ends the vote on sleeping through the night. */
  stayUp(): void;
  claim(questId: string): void;
  /** Takes every reward waiting, as many as fit in the bag (issue 174). */
  claimAll(): void;
  pin(questId: string, pinned: boolean): void;
  /** Pins these quests, as many as the cap allows (issue 175). */
  pinAll(questIds: readonly string[]): void;
  foldPins(folded: boolean): void;
  /** Opens the recipe lookup for an item, remembering the screen it came from. */
  lookUp(item: string): void;
  setLook(look: Appearance): void;
  /** A sign's lines as everyone sees them (call 26). */
  signLines(cell: Cell): readonly string[];
  /** Every workshop sign on the island we stand on, with its state (v0.8, 5.7). */
  workshopSigns(): { cell: Cell; shop: NonNullable<PublicTileEntity["state"]["workshop"]> }[];
  /** Names the kind of workshop a sign stands for, or none (5.7). */
  workshopSign(cell: Cell, kind: WorkshopKind | null): void;
  /** Sets one setting of the open signal piece (v0.6, 5.5). */
  signalSet(change: SignalChange): void;
  /** The tile entity standing at a cell, by its def id. */
  tileEntityAt(cell: Cell): string | undefined;
  /** Writes a sign in reach. The host cleans and filters the lines. */
  writeSign(cell: Cell, lines: readonly string[]): void;
  /** Takes a pet from the basket in a bag slot, for good (call 24). */
  adoptPet(slot: number, species: string): void;
  /** Names our pet (cut to 16 and filtered by the host). */
  namePet(name: string): void;
  /** Opens the pup's bag. */
  openPupBag(): void;
  /** Blanks a sign: the world's owner only. */
  clearSign(cell: Cell): void;
  /** Turns the profanity filter on or off: the world's owner only. */
  setFilter(on: boolean): void;
  /** A new look at the mirror in reach (call 27). The host answers with our appearance. */
  wardrobe(cell: Cell, look: Wardrobe): void;
  say(text: string): void;
  /** A dev tool (D-086): the host refuses it unless the server allows them. */
  dev(command: DevCommand): void;
  toast(key: StringKey, vars?: Record<string, string | number>): void;
  /** The scene says we came into a new place: its name shows for a while. */
  showPlace(key: StringKey): void;
  /** In a zone of creatures (a dungeon): the touch roll shows (6.8). */
  inDungeon: boolean;
  /** What the group has done in the dungeon we are in: keys, cleared rooms, murals (6.9). */
  dungeon: DungeonView | null;
  /** Weapon slots (three, open or not) and accessory slots (D-071, 7.1). */
  weapons: readonly (ItemStack | null)[];
  accessories: readonly (ItemStack | null)[];
  /** Armor: hat, top and boots (v0.7, 5.8). */
  armor: readonly (ItemStack | null)[];
  /** Sets a gem from the bag into a free socket of gear worn or carried (v0.7, 6.7). */
  socket(slot: number, at: EquipSlot): void;
  /** The offers of the lectern we have open, as it last told them (v0.7, 5.7). */
  lectern: LecternOffers | null;
  /** Takes an offer at the open lectern (6.7). */
  enchant(offer: number): void;
  /** Puts the enchanted page in a bag slot on what rests on the open lectern (D-267). */
  putPage(slot: number): void;
  /** The villager who came along with us, if one did (call 40). */
  companion: string | null;
  /** Assist mode, a world setting anyone may change (D-112). */
  assist: boolean;
  /** The profanity filter, and whether we own the world and may turn it (call 26). */
  filter: boolean;
  owner: boolean;
  /** Our pet and the pup's bag (v0.4, call 24), and whether the bag is open. */
  pet: Pet | null;
  petOpen: boolean;
  /** Our callings (v0.7, 5.1): the one active and each with its rank. */
  callings: Callings;
  /** Takes up a calling at the Calling Stone we have open (6.1). */
  chooseCalling(calling: string): void;
  /** Builds a golem on the open bench from a body and a core in the bag (5.5). */
  golemBuild(body: number, core: number): void;
  /** Changes a golem's flags, chests, recipe or card (5.5, D-363). */
  golemSet(
    golem: string,
    change: {
      flags?: readonly Cell[];
      take?: readonly Cell[];
      put?: readonly Cell[];
      recipe?: string | null;
      card?: number | null;
    },
  ): void;
  /** Starts picking a flag or a chest for a golem in the world, or stops with null. */
  pickForGolem(pick: { golem: string; list: "flags" | "take" | "put" } | null): void;
  golemRecall(golem: string): void;
  /** Writes a program card at a Scribe's Table (call 37). */
  programWrite(table: Cell, slot: number, steps: readonly ProgramStep[]): void;
  /** Sets a familiar beside us at the open Calling Stone, or puts it away (5.5). */
  setFamiliar(familiar: string | null): void;
  /** The familiar's trick, at the ground we face (5.5). */
  familiarTrick(): void;
  /** Sends a trace of tonight's sky: through the glass, or the telescope of the open panel (5.3). */
  trace(constellation: string, pairs: readonly (readonly [number, number])[]): void;
  /** Opens Starfall's trace contest: its list, with no glass (v0.9, 5.10). */
  openContest(): void;
  /** Opens the board for the constellation a shifting boss has opened (D-370, D-371). */
  openBossTrace(creature: number, constellation: string): void;
  /** At the open attunement altar: attunes to a bright constellation (5.3). */
  attuneStars(constellation: string): void;
  /** Takes a perk of the web attuned to (5.3). */
  takePerk(perk: string): void;
  /** At the Scribe's Table open: keep a spell in a place, forget one, or inscribe one on a holder (v0.9, 5.4). */
  keepSpell(index: number, spell: Spell): void;
  forgetSpell(index: number): void;
  inscribeSpell(index: number, slot: number): void;
  /** A spell turret's timer, 0 for its signal alone (v0.9, 5.4). */
  setTurret(cell: Cell, every: number): void;
  /** At the open grindstone, altar or attunement altar: works a crystal from the bag (5.3). */
  crystal(
    op: "cut" | "merge" | "attune",
    slot: number,
    other?: number,
    constellation?: string,
  ): void;
  /** We are down, waiting for a friend or the timer (6.8): when we wake by ourselves. */
  down: { untilMs: number; totalMs: number } | null;
  /** When each of our weapons last fired and when it is ready again, by weapon id (11.1). */
  weaponReady: Readonly<Record<string, { fromMs: number; untilMs: number }>>;
  /** Moves a weapon or an accessory between the bag and its own slots. */
  equip(from: EquipSlot, to: EquipSlot): void;
  /** Asks a friend along, or with null sends our companion home. */
  invite(villager: string | null): void;
  setAssist(on: boolean): void;
  /** The boss of the fight we are in, for its bar over the HUD (6.10). */
  boss: BossView | null;
  /** The dungeon floor we stand on, by index, or null outside a dungeon. */
  floor: number | null;
  /** Photo mode (call 28): its filter and frame, and the photo once taken. Null when not in it. */
  photo: PhotoMode | null;
  /** Starts photo mode: the HUD hides and the camera pans. */
  openPhoto(): void;
  /** Ends photo mode, back to the world. */
  closePhoto(): void;
  /** Picks a filter or a frame, holds the photo taken, or goes back to take another. */
  setPhoto(change: Partial<PhotoMode>): void;
  /** Takes the photo as the world is drawn now. */
  takePhoto(): void;
  showFloor(index: number | null): void;
  /** The scene says which boss is in the fight, or none. */
  showBoss(boss: BossView | null): void;
  setPrompt(prompt: Prompt | null, note?: Prompt | null, front?: Prompt | null): void;
  setAim(aim: { layer: number; rise: number } | null): void;
  setDevice(device: Device): void;
  setBuild(build: BuildState): void;
  setStroke(cells: number | null): void;
  setStick(stick: StickView | null): void;
  setHeads(heads: Record<string, Head>): void;
}

export interface SlotRef {
  c: "inv" | "container";
  slot: number;
}

export type SideMode = "in" | "out" | "both" | "off";
export type Facing = "n" | "e" | "s" | "w";

export interface MachineSlot {
  c: "inv" | "in" | "out" | "cards";
  slot: number;
}

const TOAST_MS = 3000;
/** How long the new day stays on screen. */
/** The cell our character faces, on the layer of their feet: where a trick acts (v0.9, 5.5). */
function facedCell(link: WorldLink): Cell | null {
  const me = link.snapshot()?.players.find((one) => one.sessionId === link.sessionId);
  if (!me) return null;
  // Facings as the protocol counts them: down, up, left, right.
  const step = [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
  ][me.facing] ?? [0, 1];
  return {
    x: Math.floor(me.x) + (step[0] ?? 0),
    y: Math.floor(me.y) + (step[1] ?? 0),
    z: Math.floor(me.h / 2),
  };
}

export const MORNING_MS = 4000;
const MAX_TOASTS = 4;
/** Refusals that say nothing: they are about pace, not about what the player tried (7.4). */
const QUIET: readonly RejectReason[] = ["too_fast", "rate_limited", "bad_message"];

const PLAIN = { item: null, count: 0 } as const;
/** How long the name of a place we came into stays up. */
const PLACE_MS = 3500;

const rest = {
  active: false,
  inventory: [],
  selected: 0,
  container: null,
  containerDef: null,
  machine: null,
  machineDef: null,
  machineWarm: true,
  machineShare: null,
  machineSpark: null,
  stationNectar: null,
  machineCards: [],
  machineSides: null,
  machineFacing: null,
  containerCards: [],
  containerFilter: null,
  containerRecipe: null,
  containerHive: null,
  duct: null,
  signalPiece: null,
  backpackCards: [],
  activity: null,
  activityFromTick: 0,
  tick: 0,
  appearance: null,
  chat: [],
  chatAtMs: 0,
  bubbles: {},
  heads: {},
  heartsShown: {},
  toasts: [],
  quests: { done: [], claimed: [], pins: [], progress: {} },
  skills: {},
  flags: [],
  sky: FIRST_SKY,
  woozy: false,
  vitals: null,
  place: null,
  inDungeon: false,
  dungeon: null,
  floor: null,
  photo: null,
  boss: null,
  weapons: [],
  accessories: [],
  armor: [],
  lectern: null,
  companion: null,
  assist: false,
  filter: true,
  owner: false,
  pet: null,
  petOpen: false,
  callings: { active: null, ranks: [] },
  down: null,
  weaponReady: {},
  modifiers: [],
  journal: [],
  cookbook: [],
  kitchen: null,
  pels: 0,
  easy: easyMinigames(),
  combatMode: "auto",
  drawn: false,
  catches: {},
  bindings: {},
  line: null,
  minigame: null,
  crate: null,
  cooking: null,
  lying: false,
  vote: null,
  morning: null,
  away: null,
  blooms: 0,
  buds: 0,
  friendship: {},
  chains: {},
  requests: [],
  placing: null,
  assigning: null,
  servicePick: null,
  golemPick: null,
  familiar: null,
  moving: null,
  merit: { merit: 0, earned: 0, today: [], lifetime: [], licenses: [] },
  projects: {},
  orders: [],
  pins: { shared: [], mine: [] },
  blueprints: [],
  ghosts: [],
  brewBook: { known: [], hints: [] },
  codex: [],
  museum: [],
  rituals: null,
  pieceState: null,
  research: { points: {}, known: [], scanned: [] },
  mastery: { cooks: {}, signatures: {} },
  vitality: { stored: 0, cap: 0, heartsGiven: 0 },
  stars: { traced: [], xp: 0, perks: [] },
  spells: { aether: 0, max: 0, glyphs: [], kept: [] },
  charms: { slots: [], on: [] },
  rites: [],
  districts: [],
  puzzle: null,
  hints: {},
  altars: [],
  blueprintHeld: null,
  festival: null,
  rating: {
    stars: 0,
    parts: { villagers: 0, happiness: 0, decor: 0, greenery: 0, tidiness: 0, projects: 0 },
  },
  caravan: null,
  skyChart: { region: "region.home_skies", islands: [], drifting: [], voyage: null, song: false },
  voyage: null,
  eddy: null,
  eddyAt: 0,
  aboard: null,
  helmSails: null,
  zoneId: null,
  huntMine: 0,
  draughts: null,
  jobs: [],
  devTools: null,
  plots: {},
  offers: {},
  panel: null,
  prompt: null,
  note: null,
  frontPrompt: null,
  aim: null,
  stick: null,
  ride: null,
  carts: [],
} as const satisfies Partial<PlayState>;

/**
 * Everything the HUD and the screens show, and everything they can ask for
 * (11.1, 11.4). It follows the world mirror and sends intents through the
 * link. Screens read this and nothing else.
 */
/** True when two frames of heads would draw the same, to the pixel. */
function sameHeads(a: Readonly<Record<string, Head>>, b: Readonly<Record<string, Head>>): boolean {
  const keys = Object.keys(b);
  if (Object.keys(a).length !== keys.length) return false;
  return keys.every((key) => {
    const one = a[key];
    const two = b[key];
    return (
      !!one &&
      !!two &&
      Math.round(one.x) === Math.round(two.x) &&
      Math.round(one.y) === Math.round(two.y) &&
      one.name === two.name &&
      one.self === two.self &&
      one.hearts === two.hearts &&
      one.maxHearts === two.maxHearts
    );
  });
}

export function createPlayStore(firstDevice: Device = "keyboard"): StoreApi<PlayState> {
  return createStore<PlayState>((set, get) => {
    let link: WorldLink | null = null;
    let detach: (() => void)[] = [];
    let nextToast = 1;

    /**
     * The character's bindings once the welcome is in. A character with none
     * takes this device's last ones (and tells the host), so a remap follows
     * the player into a new world.
     */
    const adoptBindings = (): Readonly<Record<string, string>> => {
      const own = link?.mirror.bindings ?? null;
      if (own === null) return get().bindings;
      const device = lastBindings();
      if (Object.keys(own).length === 0 && Object.keys(device).length > 0) {
        link?.send({ type: "setBindings", payload: { bindings: { ...device } } });
        return device;
      }
      keepBindings(own);
      return own;
    };

    const expire = (id: number) => {
      setTimeout(() => {
        set({ toasts: get().toasts.filter((toast) => toast.id !== id) });
      }, TOAST_MS);
    };
    // The open table's game as the table's view has it, and our seat at it (6.13).
    const readDraughts = (): PlayState["draughts"] => {
      const { panel } = get();
      if (panel?.kind !== "draughts" || !link) return null;
      const { x, y, z } = panel.cell;
      const game = link.mirror.tileEntities.get(cellKey(x, y, z))?.state.draughts ?? null;
      const session = link.sessionId;
      const self = link.snapshot()?.players.find((one) => one.sessionId === session);
      const at =
        game?.seats.findIndex(
          (one) => one !== null && "profileId" in one && one.profileId === self?.profileId,
        ) ?? -1;
      return { game, seat: at === 0 || at === 1 ? at : null };
    };
    const addToast = (toast: Omit<Toast, "id">) => {
      const id = nextToast++;
      set({ toasts: [...get().toasts, { ...toast, id }].slice(-MAX_TOASTS) });
      expire(id);
    };
    /** The chest Pip was asked to look into, until the host says what is in it (D-126). */
    let fetchFrom: { villager: string; cell: Cell } | null = null;
    /** A service's answer (5.17): what Pip saw, or the seeds, dish or fish it names. */
    const serviceDone = (service: string, items: readonly string[]) => {
      const def = lookups.service(service);
      if (!def) return;
      const villager = en[(lookups.villager(def.villager)?.name ?? "") as StringKey] ?? "";
      const names = items.map((item) => en[(lookups.item(item)?.name ?? "") as StringKey] ?? item);
      if (def.kind === "fetch") {
        const from = fetchFrom;
        fetchFrom = null;
        if (from) set({ panel: { kind: "fetch", service, ...from, items } });
        return;
      }
      if (def.kind === "read_wind") {
        // The wind first, then the region of every drifting island (5.1).
        const [wind, ...regions] = items;
        addToast({
          key: "ui.toast.readWind",
          vars: { name: villager, items: en[`wind.${wind ?? ""}` as StringKey] ?? wind ?? "" },
          item: null,
          count: 0,
        });
        for (const region of regions) {
          addToast({
            key: "ui.toast.readDrift",
            vars: { name: villager, items: en[`${region}.name` as StringKey] ?? region },
            item: null,
            count: 0,
          });
        }
        return;
      }
      // Sorrel's readings (v0.8, 5.14): a crop's genes, or a cross to try.
      const speciesName = (id: string | undefined): string => {
        const species = id ? lookups.species(id) : undefined;
        const produce =
          species && species.kind !== "tree" ? species.harvest.rolls[0]?.item : undefined;
        return en[(lookups.item(produce ?? "")?.name ?? "") as StringKey] ?? id ?? "";
      };
      if (def.kind === "read_crop" || def.kind === "read_stack") {
        const [species, growth, yieldStat, hardiness, ...traits] = items;
        const traitNames = traits.map((trait) => en[`trait.${trait}.name` as StringKey] ?? trait);
        addToast({
          key: "ui.toast.read_crop",
          vars: {
            name: speciesName(species),
            growth: growth ?? "1",
            yield: yieldStat ?? "1",
            hardiness: hardiness ?? "1",
            traits: traitNames.length > 0 ? `, ${traitNames.join(", ")}` : "",
          },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "tonights_sky") {
        const [shower, ...up] = items;
        const names = up.map((id) => en[`${id}.name` as StringKey] ?? id);
        addToast({
          key: names.length > 0 ? "ui.toast.tonights_sky" : "ui.toast.tonights_sky_none",
          vars: { up: names.join(", "), shower: shower ?? "?" },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "read_font") {
        const [tier, lacks] = items;
        addToast({
          key: lacks === "0" ? "ui.toast.read_font_top" : "ui.toast.read_font",
          vars: { tier: tier ?? "1", lacks: lacks ?? "0" },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "read_bee") {
        const [species, speed, life, flower] = items;
        addToast({
          key: "ui.toast.bee_read",
          vars: {
            species: en[`${species ?? ""}.name` as StringKey] ?? species ?? "",
            speed: en[`ui.bee.allele.${speed ?? ""}` as StringKey] ?? speed ?? "",
            life: en[`ui.bee.allele.${life ?? ""}` as StringKey] ?? life ?? "",
            flower: flower ?? "",
          },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "appraise_set") {
        // The Archivist names a museum set and what it lacks (v0.8, 5.14).
        const [setId, ...lacks] = items;
        const set = museum.sets.find((one) => one.id === setId);
        const nameOf = (id: string) => en[(lookups.item(id)?.name ?? "") as StringKey] ?? id;
        addToast({
          key: set ? "ui.toast.appraiseSet" : "ui.toast.appraiseNone",
          vars: {
            set: set ? (en[set.name as StringKey] ?? set.id) : "",
            items: lacks.map(nameOf).join(", "),
          },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "restore_relic") {
        const [relic] = items;
        addToast({
          key: "ui.toast.restoredRelic",
          vars: { item: en[(lookups.item(relic ?? "")?.name ?? "") as StringKey] ?? relic ?? "" },
          item: relic ?? null,
          count: relic ? 1 : 0,
        });
        return;
      }
      if (def.kind === "taste") {
        const [item, days] = items;
        const name = en[(lookups.item(item ?? "")?.name ?? "") as StringKey] ?? item ?? "";
        addToast({
          key:
            days === "none"
              ? "ui.toast.taste_none"
              : days === "top"
                ? "ui.toast.taste_top"
                : "ui.toast.taste",
          vars: { name, days: days ?? "" },
          item: null,
          count: 0,
        });
        return;
      }
      if (def.kind === "calm_hive") {
        addToast({ key: "ui.toast.calmed", vars: {}, item: null, count: 0 });
        return;
      }
      if (def.kind === "cross_hint") {
        const [a, b] = items;
        addToast({
          key: "ui.toast.cross_hint",
          vars: { a: speciesName(a), b: speciesName(b) },
          item: null,
          count: 0,
        });
        return;
      }
      const key =
        def.kind === "soil_reading"
          ? names.length > 0
            ? "ui.toast.soilReading"
            : "ui.toast.soilNothing"
          : def.kind === "recipe_of_day"
            ? "ui.toast.recipeOfDay"
            : def.kind === "fish_of_day"
              ? "ui.toast.fishOfDay"
              : def.kind === "appraise"
                ? "ui.toast.appraised"
                : def.kind === "dig"
                  ? "ui.toast.digMarked"
                  : def.kind === "sailing_song"
                    ? "ui.toast.sailingSong"
                    : undefined;
      if (!key) return;
      const story = def.kind === "appraise" && items[0] ? `${items[0]}.story` : undefined;
      addToast({
        key,
        vars: {
          name: villager,
          items: names.join(", "),
          story: story ? (en[story as StringKey] ?? "") : "",
        },
        // A dish or a fish shows with its sprite and name after the line.
        item:
          def.kind === "soil_reading" || def.kind === "dig" || def.kind === "sailing_song"
            ? null
            : (items[0] ?? null),
        count: 0,
      });
    };
    /** Talks to the villager of the open trade screen again, for fresh counts. */
    const askAgain = () => {
      const { panel } = get();
      if (!link || (panel?.kind !== "trade" && panel?.kind !== "sell")) return;
      const villager = link.snapshot()?.villagers.find((one) => one.id === panel.talk.villager);
      if (!villager) return;
      const cell = villagerCell(villager);
      link.send({ type: "interact", payload: { seq: link.nextSeq(), verb: "talk", ...cell } });
    };
    /** A line for something that came into the bag or left it: "+3 Turnip", "-1 Planks". */
    const changed = (item: string, count: number) => {
      const name = lookups.item(item)?.name as StringKey | undefined;
      if (!name || count === 0) return;
      const key = count > 0 ? "ui.toast.pickup" : "ui.toast.lost";
      const vars = (total: number) => ({ count: Math.abs(total) });
      const same = get().toasts.find(
        (toast) => toast.item === item && Math.sign(toast.count) === Math.sign(count),
      );
      if (!same) {
        addToast({ key, vars: vars(count), item, count });
        return;
      }
      // One line per kind of thing and way: the count grows and the line stays a while longer.
      const id = nextToast++;
      const total = same.count + count;
      set({
        toasts: get().toasts.map((toast) =>
          toast === same ? { ...toast, id, count: total, vars: vars(total) } : toast,
        ),
      });
      expire(id);
    };
    /**
     * Every change to what the bag holds, kind by kind (owner's request,
     * 2026-12-05). Not while a screen is open: the screen shows it, and the
     * lines would wait under it until it closed.
     */
    const bagChanged = (
      before: readonly (ItemStack | null)[],
      after: readonly (ItemStack | null)[],
    ) => {
      if (get().panel || before.length === 0) return;
      const counts = new Map<string, number>();
      for (const stack of before) {
        if (stack) counts.set(stack.item, (counts.get(stack.item) ?? 0) - stack.count);
      }
      for (const stack of after) {
        if (stack) counts.set(stack.item, (counts.get(stack.item) ?? 0) + stack.count);
      }
      for (const [item, count] of counts) changed(item, count);
    };

    /**
     * A chat line floats over its speaker for a while. Quick lines stack, the
     * oldest on top, up to `bubbleStack`, and each fades on its own timer (issue #173).
     */
    let nextBubble = 1;
    const bubble = (profileId: string, text: string) => {
      const id = nextBubble++;
      const { bubbleSec, bubblePerCharSec, bubbleStack } = balance.chat;
      const stack = [...(get().bubbles[profileId] ?? []), { text, id }].slice(-bubbleStack);
      set({ bubbles: { ...get().bubbles, [profileId]: stack } });
      const ms = (bubbleSec + bubblePerCharSec * text.length) * 1000;
      setTimeout(() => {
        const { [profileId]: shown = [], ...rest } = get().bubbles;
        const left = shown.filter((one) => one.id !== id);
        set({ bubbles: left.length > 0 ? { ...rest, [profileId]: left } : rest });
      }, ms);
    };

    /** The hearts last seen over each player, and the timer of each shown, so a change restarts it. */
    const heartsSeen = new Map<string, number>();
    const heartsTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const showHearts = (profileId: string) => {
      clearTimeout(heartsTimers.get(profileId));
      set({ heartsShown: { ...get().heartsShown, [profileId]: true } });
      heartsTimers.set(
        profileId,
        setTimeout(() => {
          heartsTimers.delete(profileId);
          const rest = Object.entries(get().heartsShown).filter(([id]) => id !== profileId);
          set({ heartsShown: Object.fromEntries(rest) });
        }, balance.chat.heartsOverHeadSec * 1000),
      );
    };

    /** When the night was last slept through, to tell that morning from a plain one. */
    let sleptAtMs = 0;
    const showAway = () => {
      const away = link?.mirror.away ?? null;
      set({ away });
      if (away && !get().panel) set({ panel: { kind: "away" } });
    };
    const heardVote = (data: { secondsLeft: number; sleepers: readonly string[] }) => {
      if (data.secondsLeft <= 0) {
        // Over. If no morning follows, somebody chose to stay up.
        const had = get().vote !== null;
        set({ vote: null });
        if (get().panel?.kind === "sleepVote") set({ panel: null });
        if (had) {
          setTimeout(() => {
            if (Date.now() - sleptAtMs > MORNING_MS) get().toast("ui.sleep.stayedUp");
          }, 500);
        }
        return;
      }
      const players = link?.snapshot()?.players ?? [];
      const names = data.sleepers.flatMap(
        (profileId) => players.find((player) => player.profileId === profileId)?.name ?? [],
      );
      const first = get().vote === null;
      set({ vote: { secondsLeft: data.secondsLeft, names, atMs: Date.now() } });
      // Asked once, and only of whoever is still up with nothing else open.
      if (first && !get().lying && !get().panel) set({ panel: { kind: "sleepVote" } });
    };

    const shareAt = (cell: { x: number; y: number; z: number } | null) =>
      (cell &&
        link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.state.torque?.share) ??
      null;
    const sparkAt = (cell: { x: number; y: number; z: number } | null) =>
      (cell &&
        link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.state.spark?.share) ??
      null;

    /** What the open station's pool holds now, for its recipes that cost Nectar (D-251). */
    const syncStationNectar = () => {
      const { panel } = get();
      const wants =
        panel?.kind === "workbench" &&
        content.recipes.some((one) => one.station === panel.station && (one.nectar ?? 0) > 0);
      if (!link || !wants || panel?.kind !== "workbench") {
        if (get().stationNectar !== null) set({ stationNectar: null });
        return;
      }
      const pieces = nectarPieces(link.mirror.tileEntities.values(), (id) =>
        lookups.tileEntityDef(id),
      );
      const source = nectarSourceOf(pieces, panel.cell);
      const tick = link.snapshot()?.tick ?? 0;
      const net = source ? networkHeld(pieces, source, tick, SIM_TICK_RATE) : null;
      set({ stationNectar: net ? Math.floor(net.held) : null });
    };

    /** Whether the brew book has come since we joined: the first one is no news. */
    let bookHeard = false;

    /** The state of the cauldron or altar whose screen is open (v0.7, 11.1). */
    const syncPiece = () => {
      const { panel } = get();
      const cell =
        panel?.kind === "altar" || panel?.kind === "workbench"
          ? panel.cell
          : panel?.kind === "cauldron" || panel?.kind === "chest"
            ? link?.mirror.container
            : null;
      const state = cell
        ? (link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.state ?? null)
        : null;
      if (state !== get().pieceState) set({ pieceState: state });
    };

    const defAt = (cell: { x: number; y: number; z: number } | null) =>
      (cell && link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.def) ?? null;

    const syncPlots = () => {
      if (!link) return;
      const { mirror } = link;
      set({
        blooms: mirror.blooms,
        buds: mirror.buds,
        plots: Object.fromEntries(mirror.plots),
        offers: Object.fromEntries(mirror.offers),
      });
    };

    /** Whether the open cooking station is at work, from what everyone sees of it. */
    const syncCooking = () => {
      const open = link?.mirror.container;
      const entity = open ? link?.mirror.tileEntities.get(cellKey(open.x, open.y, open.z)) : null;
      const doneAtTick = entity?.state.cooking?.doneAtTick ?? null;
      const now = get().cooking;
      if (doneAtTick === null) {
        if (now) set({ cooking: null });
      } else if (now?.doneAtTick !== doneAtTick) {
        // The dish began its station's time before it is done, whenever we heard of it.
        const station = componentOf(
          entity ? lookups.tileEntityDef(entity.def) : undefined,
          "cooking",
        );
        const tick = link?.snapshot()?.tick ?? get().tick;
        set({ tick, cooking: { fromTick: doneAtTick - ticks(station?.sec ?? 0), doneAtTick } });
      }
    };

    const sync = () => {
      if (!link) return;
      const { mirror } = link;
      syncCooking();
      set({
        inventory: mirror.inventory,
        selected: mirror.selected,
        container: mirror.container,
        containerDef: defAt(mirror.container),
        appearance: get().appearance ?? mirror.appearance,
        backpackCards: mirror.backpackCards,
      });
      syncCards();
    };

    /** The cards, sides and filter of the open machine or chest, from the mirror. */
    const syncCards = () => {
      if (!link) return;
      const { mirror } = link;
      const at = (cell: { x: number; y: number; z: number } | null) =>
        cell ? mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.state : undefined;
      const machine = at(get().machine);
      const chest = at(mirror.container);
      const { panel } = get();
      const duct = panel?.kind === "duct" ? at(panel.cell) : undefined;
      const piece = panel?.kind === "signal" ? at(panel.cell) : undefined;
      set({
        signalPiece: piece ? { value: piece.signal ?? 0, settings: piece.signalSet ?? {} } : null,
        containerRecipe: chest?.craftRecipe ?? null,
        containerHive: chest?.hive ?? null,
        duct: duct
          ? {
              filter: duct.filter ?? null,
              priority: duct.priority ?? 0,
              transit: duct.transit ?? 0,
            }
          : null,
        machineCards: machine?.cards ?? [],
        machineSides: machine?.sides ?? null,
        machineFacing: machine?.facing ?? null,
        containerCards: chest?.cards ?? [],
        containerFilter: chest?.filter ?? null,
      });
    };

    return {
      ...rest,
      pinsFolded: false,
      device: firstDevice,
      build: { on: false, tool: "single", facing: "s" },
      stroke: null,

      attach(next) {
        if (next === link) return;
        for (const stop of detach) stop();
        detach = [];
        link = next;
        if (!next) {
          set({ ...rest });
          return;
        }
        const { mirror } = next;
        set({
          ...rest,
          active: true,
          inventory: mirror.inventory,
          selected: mirror.selected,
          appearance: mirror.appearance,
          activity: mirror.activity,
          chat: mirror.chat,
          quests: mirror.quests,
          skills: mirror.skills,
          flags: mirror.flags,
          vitals: mirror.vitals,
          modifiers: mirror.modifiers,
          journal: mirror.journal,
          cookbook: mirror.cookbook,
          pels: mirror.pels,
          catches: mirror.catches,
          bindings: adoptBindings(),
          combatMode: mirror.combatMode,
          drawn: false,
          easy: easyMinigames(),
          blooms: mirror.blooms,
          buds: mirror.buds,
          friendship: mirror.friendship,
          chains: mirror.chains,
          requests: mirror.requests,
          merit: mirror.merit,
          projects: mirror.projects,
          orders: mirror.orders,
          pins: mirror.pins,
          blueprints: mirror.blueprints,
          ghosts: mirror.ghosts,
          brewBook: mirror.brewBook,
          festival: mirror.festival,
          rating: mirror.rating,
          caravan: mirror.caravan,
          skyChart: mirror.skyChart,
          voyage: mirror.voyage,
          eddy: mirror.eddy,
          eddyAt: Date.now(),
          aboard: mirror.aboard,
          zoneId: mirror.zoneId,
          jobs: mirror.jobs,
          devTools: mirror.devTools,
          // The welcome may come before we attach: what it set is read here too.
          inDungeon: mirror.dungeon !== null,
          dungeon: mirror.dungeon,
          weapons: mirror.weapons,
          accessories: mirror.accessories,
          armor: mirror.armor,
          companion: mirror.companion,
          assist: mirror.assist,
          filter: mirror.filter,
          owner: mirror.owner,
          pet: mirror.pet,
          callings: mirror.callings,
          research: mirror.research,
          mastery: mirror.mastery,
          vitality: mirror.vitality,
          stars: mirror.stars,
          spells: mirror.spells,
          charms: mirror.charms,
          rites: mirror.rites,
          districts: mirror.districts,
          puzzle: mirror.researchPuzzle,
          plots: Object.fromEntries(mirror.plots),
          offers: Object.fromEntries(mirror.offers),
          tick: next.snapshot()?.tick ?? 0,
          activityFromTick: next.snapshot()?.tick ?? 0,
          sky: next.snapshot()?.sky ?? FIRST_SKY,
        });
        showAway();
        // The host learns this device's setting each time we come in.
        if (easyMinigames()) next.send({ type: "setEasy", payload: { easy: true } });
        detach.push(
          mirror.onChange((change) => {
            switch (change.kind) {
              case "welcome":
                bookHeard = false;
                set({
                  inDungeon: mirror.dungeon !== null,
                  dungeon: mirror.dungeon,
                  weapons: mirror.weapons,
                  accessories: mirror.accessories,
                  armor: mirror.armor,
                  companion: mirror.companion,
                  assist: mirror.assist,
                  filter: mirror.filter,
                  owner: mirror.owner,
                  pet: mirror.pet,
                  callings: mirror.callings,
                  research: mirror.research,
                  mastery: mirror.mastery,
                  vitality: mirror.vitality,
                  stars: mirror.stars,
                  spells: mirror.spells,
                  charms: mirror.charms,
                  rites: mirror.rites,
                  districts: mirror.districts,
                  puzzle: null,
                  petOpen: false,
                  down: null,
                  weaponReady: {},
                  friendship: mirror.friendship,
                  chains: mirror.chains,
                  requests: mirror.requests,
                  merit: mirror.merit,
                  projects: mirror.projects,
                  orders: mirror.orders,
                  pins: mirror.pins,
                  festival: mirror.festival,
                  rating: mirror.rating,
                  caravan: mirror.caravan,
                  skyChart: mirror.skyChart,
                  voyage: mirror.voyage,
                  eddy: mirror.eddy,
                  eddyAt: Date.now(),
                  aboard: mirror.aboard,
                  zoneId: mirror.zoneId,
                  jobs: mirror.jobs,
                  devTools: mirror.devTools,
                  quests: mirror.quests,
                  skills: mirror.skills,
                  flags: mirror.flags,
                  vitals: mirror.vitals,
                  modifiers: mirror.modifiers,
                  journal: mirror.journal,
                  cookbook: mirror.cookbook,
                  pels: mirror.pels,
                  catches: mirror.catches,
                  bindings: adoptBindings(),
                  combatMode: mirror.combatMode,
                  drawn: false,
                  line: null,
                  minigame: null,
                  crate: null,
                });
                sync();
                syncPlots();
                showAway();
                return;
              case "inventory":
                bagChanged(get().inventory, mirror.inventory);
                sync();
                set({
                  weapons: mirror.weapons,
                  accessories: mirror.accessories,
                  armor: mirror.armor,
                });
                return;
              case "companion": {
                const was = get().companion;
                set({ companion: mirror.companion });
                if (change.worn && was) {
                  const name = lookups.villager(was)?.name as StringKey | undefined;
                  if (name)
                    addToast({ ...PLAIN, key: "ui.toast.companionWorn", vars: { name: en[name] } });
                }
                return;
              }
              case "assist":
                set({ assist: mirror.assist });
                get().toast(mirror.assist ? "ui.toast.assistOn" : "ui.toast.assistOff");
                return;
              case "pet":
                set({ pet: mirror.pet, petOpen: mirror.petOpen });
                // The pup's bag shows when the host opens it, and goes when it closes.
                if (mirror.petOpen && get().panel?.kind !== "pupBag")
                  set({ panel: { kind: "pupBag" } });
                if (!mirror.petOpen && get().panel?.kind === "pupBag") set({ panel: null });
                return;
              case "spells": {
                // A glyph learned says so (v0.9, 5.4).
                const was = get().spells;
                set({ spells: mirror.spells });
                const fresh = mirror.spells.glyphs.find((id) => !was.glyphs.includes(id));
                if (fresh && was.glyphs.length + 1 === mirror.spells.glyphs.length)
                  get().toast("ui.toast.glyph", { name: glyphName(fresh) });
                return;
              }
              case "stars": {
                // A new trace, attunement or perk says so (v0.9, 11.1).
                const was = get().stars;
                const now = mirror.stars;
                set({ stars: now });
                const fresh = now.traced.find((id) => !was.traced.includes(id));
                if (fresh) get().toast("ui.toast.traced", { name: constellationName(fresh) });
                if (now.attuned && now.attuned !== was.attuned)
                  get().toast("ui.toast.starAttuned", { name: constellationName(now.attuned) });
                if (now.perks.length > was.perks.length) get().toast("ui.toast.perk");
                return;
              }
              case "vitality":
                set({ vitality: mirror.vitality });
                break;
              case "charms":
                set({ charms: mirror.charms });
                break;
              case "rites":
                set({ rites: mirror.rites });
                break;
              case "mastery": {
                const before = get().mastery;
                const after = mirror.mastery;
                set({ mastery: after });
                const starsOf = (cooks: number) =>
                  balance.cooking.masteryCooks.filter((at) => cooks >= at).length;
                for (const [recipe, cooks] of Object.entries(after.cooks)) {
                  const now = starsOf(cooks);
                  if (now <= starsOf(before.cooks[recipe] ?? 0)) continue;
                  const dish = lookups.cookRecipe(recipe)?.dish;
                  const key = dish
                    ? (lookups.item(dish)?.name as StringKey | undefined)
                    : undefined;
                  get().toast("ui.toast.mastery", { name: key ? en[key] : recipe, stars: now });
                }
                return;
              }
              case "districts": {
                set({ districts: mirror.districts });
                for (const line of districtNews(change.before, mirror.districts)) {
                  gameBus.emit("world:moment", { x: line.x, y: line.y, z: line.z, ring: "glow" });
                  const name = en[`district.${line.kind}.name` as StringKey];
                  get().toast(line.formed ? "ui.toast.districtFormed" : "ui.toast.districtLevel", {
                    name,
                    level: line.level,
                  });
                }
                return;
              }
              case "research": {
                const before = get().research;
                const after = mirror.research;
                set({ research: after });
                const per = balance.research.pointsPerAspect;
                for (const id of newlyScanned(before, after)) {
                  const points = scanGives(id, per).reduce((sum, one) => sum + one.amount, 0);
                  get().toast("ui.toast.scanned", { name: thingName(id), points });
                }
                for (const id of newlyKnown(before, after)) {
                  const name = lookups.research(id)?.name as StringKey | undefined;
                  get().toast("ui.toast.researched", { name: name ? en[name] : id });
                  haptic("light");
                  // The puzzle solved goes back to the journal.
                  const { panel } = get();
                  if (panel?.kind === "desk" && panel.entry === id) {
                    set({ panel: { ...panel, entry: null, aspect: null, placements: [] } });
                  }
                }
                return;
              }
              case "researchPuzzle": {
                const told = mirror.researchPuzzle;
                if (!told) return;
                set({ puzzle: told });
                if (told.hint) {
                  set({ hints: { ...get().hints, [told.entry]: told.hint } });
                  const name = lookups.research(told.entry)?.name as StringKey | undefined;
                  get().toast("ui.toast.hint", { name: name ? en[name] : told.entry });
                }
                return;
              }
              case "callings": {
                const before = get().callings;
                set({ callings: mirror.callings });
                for (const moment of callingMoments(before, mirror.callings, change.rankUp)) {
                  const def = lookups.calling(moment.calling);
                  if (!def) continue;
                  const name = en[def.name as StringKey];
                  if (moment.kind === "awaken") {
                    addToast({ ...PLAIN, key: "ui.toast.callingTaken", vars: { name } });
                  } else if (moment.kind === "rankUp") {
                    const top = moment.rank >= balance.callings.maxRank;
                    addToast({
                      ...PLAIN,
                      key: top ? "ui.toast.callingTop" : "ui.toast.callingRank",
                      vars: { name, rank: moment.rank, title: en[def.title as StringKey] },
                    });
                    haptic("light");
                  } else {
                    addToast({
                      ...PLAIN,
                      key:
                        moment.kind === "capstone"
                          ? "ui.toast.capstoneUsed"
                          : "ui.toast.capstoneReady",
                      vars: { name: en[def.capstone.name as StringKey] },
                    });
                  }
                }
                return;
              }
              case "filter":
                set({ filter: mirror.filter });
                get().toast(mirror.filter ? "ui.toast.filterOn" : "ui.toast.filterOff");
                return;
              case "appearance":
                set({ appearance: mirror.appearance });
                return;
              case "fight": {
                const { message } = change;
                const session = link?.sessionId;
                const me = link?.snapshot()?.players.find((one) => one.sessionId === session);
                if (!me) return;
                const nowMs = Date.now();
                if (message.type === "fired" && message.payload.profileId === me.profileId) {
                  if (message.payload.villager !== null) return;
                  const ms = attackCooldownMs(message.payload.weapon, message.payload.attack);
                  if (ms <= 0) return;
                  set({
                    weaponReady: {
                      ...get().weaponReady,
                      [message.payload.weapon]: { fromMs: nowMs, untilMs: nowMs + ms },
                    },
                  });
                }
                if (message.type === "down" && message.payload.profileId === me.profileId) {
                  const ms = message.payload.seconds * 1000;
                  set({ down: { untilMs: nowMs + ms, totalMs: ms } });
                }
                if (message.type === "revived" && message.payload.profileId === me.profileId) {
                  set({ down: null });
                }
                return;
              }
              case "almanac":
                set({ quests: mirror.quests });
                return;
              case "skills":
                set({ skills: mirror.skills });
                return;
              case "flags":
                set({ flags: mirror.flags });
                return;
              case "plots":
                syncPlots();
                return;
              case "vitals":
                set({ vitals: mirror.vitals });
                return;
              case "modifiers":
                set({ modifiers: mirror.modifiers });
                return;
              case "food":
                set({ journal: mirror.journal, cookbook: mirror.cookbook });
                return;
              case "kitchen":
                set({ kitchen: mirror.kitchen });
                return;
              case "crate":
                set({ crate: mirror.crate });
                return;
              case "wallet":
                set({ pels: mirror.pels });
                // A sale says what it made. The crate's pay comes with its own line, and a price is seen first.
                if (change.reason === "sale") {
                  addToast({ ...PLAIN, key: "ui.toast.sold", vars: { pels: change.gained } });
                  if (get().panel?.kind === "sell") askAgain();
                }
                if (change.reason === "thanks" && change.gained > 0) {
                  addToast({ ...PLAIN, key: "ui.toast.thanks", vars: { pels: change.gained } });
                }
                if (change.reason === "creature" && change.gained > 0) {
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.creaturePels",
                    vars: { pels: change.gained },
                  });
                }
                if (change.reason === "order" && change.gained > 0) {
                  addToast({ ...PLAIN, key: "ui.toast.orderPaid", vars: { pels: change.gained } });
                }
                return;
              case "minigame": {
                const news = mirror.minigame;
                if (news?.state === "play") {
                  const heardTick = link?.snapshot()?.tick ?? get().tick;
                  // The game takes the place of the craft screen it was started from.
                  const panel = get().panel?.kind === "workbench" ? null : get().panel;
                  set({ minigame: { ...news, heardTick }, panel });
                } else {
                  set({ minigame: null });
                  if (news) get().toast("ui.toast.minigameDone", { stars: news.quality });
                }
                return;
              }
              case "fishing": {
                const news = mirror.line;
                const out = news && news.state !== "caught" && news.state !== "lost";
                const heardTick = link?.snapshot()?.tick ?? get().tick;
                set({ line: out ? { ...news, heardTick } : null, catches: mirror.catches });
                if (news?.state === "caught") {
                  haptic("strong");
                  const name = lookups.item(news.item ?? "")?.name as StringKey | undefined;
                  if (name && news.size !== undefined) {
                    const vars = { name: en[name], size: news.size };
                    addToast({ ...PLAIN, key: "ui.toast.caught", vars });
                  }
                }
                if (news?.state === "lost") get().toast("ui.toast.gotAway");
                return;
              }
              case "plotRaised": {
                const name = lookups.plotFeature(change.feature)?.name as StringKey | undefined;
                if (name)
                  addToast({ ...PLAIN, key: "ui.toast.plotRaised", vars: { name: en[name] } });
                // Whoever raised it sees it rise, not the picker.
                const { panel } = get();
                if (
                  panel?.kind === "plots" &&
                  panel.at?.px === change.px &&
                  panel.at.py === change.py
                )
                  set({ panel: null });
                return;
              }
              case "container": {
                sync();
                const { panel } = get();
                // A cooking station, a cauldron and an altar have their own screens;
                // anything else that holds things is a chest.
                const open = mirror.container;
                const def = defAt(open);
                const kind = containerScreen(def ? lookups.tileEntityDef(def) : undefined);
                set({ kitchen: mirror.kitchen, crate: mirror.crate });
                if (open && kind === "altar") {
                  const cell = { x: open.x, y: open.y, z: open.z };
                  if (panel?.kind !== "altar" || panel.far) {
                    set({ panel: { kind: "altar", cell, far: false } });
                  }
                } else if (open && kind !== "altar" && panel?.kind !== kind) {
                  set({ panel: { kind } });
                }
                syncPiece();
                if (
                  !open &&
                  (panel?.kind === "chest" ||
                    panel?.kind === "cook" ||
                    panel?.kind === "cauldron" ||
                    panel?.kind === "lectern" ||
                    (panel?.kind === "altar" && !panel.far))
                ) {
                  set({ panel: null });
                }
                return;
              }
              case "machine": {
                const { machine } = mirror;
                set({
                  machine,
                  machineDef: defAt(machine),
                  machineWarm: machine ? warmEnough(mirror, lookups, machine) : true,
                  machineShare: shareAt(machine),
                  machineSpark: sparkAt(machine),
                });
                syncCards();
                const { panel } = get();
                if (machine && panel?.kind !== "machine") set({ panel: { kind: "machine" } });
                if (!machine && panel?.kind === "machine") set({ panel: null });
                return;
              }
              case "tileEntities": {
                syncCooking();
                syncPiece();
                syncStationNectar();
                syncCards();
                if (get().panel?.kind === "draughts") set({ draughts: readDraughts() });
                // A campfire lit or put out beside the open machine.
                const { machine } = get();
                if (machine) {
                  set({
                    machineWarm: warmEnough(mirror, lookups, machine),
                    machineShare: shareAt(machine),
                    machineSpark: sparkAt(machine),
                  });
                }
                return;
              }
              case "activity":
                set({ activity: mirror.activity, activityFromTick: get().tick });
                return;
              case "chat":
                set({ chat: mirror.chat, chatAtMs: Date.now() });
                // Coming and going shows in the log only, never over a head.
                if (!change.line.about) bubble(change.line.from.profileId, change.line.text);
                return;
              case "reject": {
                if (!QUIET.includes(change.reason)) get().toast(rejectKey(change.reason));
                // A trade or sale we counted on did not happen: ask again for what is left.
                const open = get().panel?.kind;
                if (open === "trade" || open === "sell") askAgain();
                return;
              }
              case "talk": {
                const { talk } = change;
                const { panel } = get();
                set({ friendship: mirror.friendship });
                // A heart scene began with this talk: the box plays it (6.3).
                if (talk.scene) {
                  const line = 0;
                  set({
                    panel: { kind: "scene", villager: talk.villager, scene: talk.scene, line },
                  });
                  return;
                }
                // Asked again from the trade screen: only the counts change.
                if (panel?.kind === "trade" && panel.talk.villager === talk.villager) {
                  set({ panel: { kind: "trade", talk: { ...panel.talk, trades: talk.trades } } });
                } else if (panel?.kind === "sell" && panel.talk.villager === talk.villager) {
                  set({
                    panel: { kind: "sell", talk: { ...panel.talk, buysLeft: talk.buysLeft } },
                  });
                } else {
                  set({ panel: { kind: "talk", talk } });
                }
                return;
              }
              case "friendship": {
                set({ friendship: mirror.friendship });
                const name = lookups.villager(change.villager)?.name as StringKey | undefined;
                if (change.heartUp && name) {
                  const hearts = heartsFrom(mirror.friendship[change.villager]?.points ?? 0);
                  addToast({ ...PLAIN, key: "ui.toast.heartUp", vars: { name: en[name], hearts } });
                  haptic("strong");
                }
                return;
              }
              case "chain": {
                set({ chains: mirror.chains });
                const { panel } = get();
                // The step is claimed: the box stops offering it until the next talk.
                if (panel?.kind === "talk" && panel.talk.villager === change.villager) {
                  set({ panel: { kind: "talk", talk: { ...panel.talk, chain: null } } });
                }
                const name = lookups.villager(change.villager)?.name as StringKey | undefined;
                if (name)
                  addToast({ ...PLAIN, key: "ui.toast.chainStep", vars: { name: en[name] } });
                return;
              }
              case "scene": {
                const news = mirror.scene;
                set({ friendship: mirror.friendship });
                if (!news) return;
                const { panel } = get();
                const showing = panel?.kind === "scene" && panel.scene === news.scene;
                if (news.state === "play" && !showing) {
                  const { villager, scene } = news;
                  set({ panel: { kind: "scene", villager, scene, line: 0 } });
                }
                if (news.state === "left") {
                  if (showing) set({ panel: null });
                  get().toast("ui.toast.sceneLeft");
                }
                return;
              }
              case "requests":
                set({ requests: mirror.requests });
                return;
              case "merit":
                set({ merit: mirror.merit });
                for (const { milestone, merit } of change.reached) {
                  const def = content.milestones.find((one) => one.id === milestone);
                  if (!def) continue;
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.milestone",
                    vars: { name: en[def.name as StringKey], merit },
                  });
                }
                return;
              case "projects": {
                set({ projects: mirror.projects });
                // The site went up: placing is done.
                const placing = get().placing;
                if (placing && !get().moving && mirror.projects[placing]) get().placeProject(null);
                const def = content.projects.find((one) => one.id === change.opened);
                if (def)
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.projectOpened",
                    vars: { name: en[def.name as StringKey] },
                  });
                return;
              }
              case "orders":
                set({ orders: mirror.orders });
                return;
              case "pins":
                set({ pins: mirror.pins });
                return;
              case "blueprints":
                set({ blueprints: mirror.blueprints });
                return;
              case "ghosts":
                set({ ghosts: mirror.ghosts });
                return;
              case "codex": {
                set({ codex: mirror.codex });
                for (const id of change.sets) {
                  const found = codex.sets.find((one) => one.id === id);
                  const pels = found?.pels ?? 0;
                  get().toast("ui.toast.codexSet", {
                    name: found ? en[found.name as StringKey] : id,
                    pels,
                  });
                }
                return;
              }
              case "bug": {
                const def = BUGS.find((one) => one.id === change.bug);
                const item = def ? lookups.item(def.item) : undefined;
                const name = item ? en[item.name as StringKey] : change.bug;
                get().toast(change.caught ? "ui.toast.bugCaught" : "ui.toast.bugMissed", { name });
                return;
              }
              case "museum": {
                set({ museum: mirror.museum });
                for (const id of change.sets) {
                  gameBus.emit("world:moment", { x: 0, y: 0, z: 0, ring: "museum" });
                  const found = museum.sets.find((one) => one.id === id);
                  get().toast("ui.toast.museumSet", {
                    name: found ? en[found.name as StringKey] : id,
                  });
                }
                return;
              }
              case "brewBook": {
                // A brew found for the first time, by anyone, is news (v0.7, 6.4).
                const before = get().brewBook.known;
                // The book sent on joining is not news.
                const found = bookHeard
                  ? mirror.brewBook.known.filter((id) => !before.includes(id))
                  : [];
                bookHeard = true;
                set({ brewBook: mirror.brewBook });
                for (const id of found) {
                  const made = lookups.recipe(id)?.outputs[0]?.item;
                  const name = made ? lookups.item(made)?.name : undefined;
                  get().toast("ui.cauldron.newBrew", { name: name ? en[name as StringKey] : id });
                }
                return;
              }
              case "rituals": {
                const told = mirror.rituals;
                set({ rituals: told });
                // Asked from afar with the Font key: the altar's screen opens on its answer.
                if (told && get().panel?.kind === "altars") {
                  set({
                    panel: { kind: "altar", cell: { x: told.x, y: told.y, z: told.z }, far: true },
                  });
                }
                syncPiece();
                return;
              }
              case "blueprint":
                addToast({
                  ...PLAIN,
                  key: "ui.blueprint.saved",
                  vars: { name: change.name, code: change.code },
                });
                return;
              case "festival": {
                const before = get().festival;
                const now = mirror.festival;
                const session = link?.sessionId;
                const self = link?.snapshot()?.players.find((one) => one.sessionId === session);
                const huntMine = (self && now?.hunt?.found[self.profileId]) ?? 0;
                set({ festival: now, huntMine, tick: link?.snapshot()?.tick ?? get().tick });
                const def = content.festivals.find((one) => one.id === now?.id);
                if (def && before?.id !== now?.id)
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.festival",
                    vars: { name: en[def.name as StringKey] },
                  });
                if (now?.hunt && !before?.hunt)
                  addToast({ ...PLAIN, key: "ui.toast.huntStarts", vars: {} });
                return;
              }
              case "festivalResult": {
                const session = link?.sessionId;
                const self = link?.snapshot()?.players.find((one) => one.sessionId === session);
                const place = change.places.findIndex(
                  (one) => one.profileId !== undefined && one.profileId === self?.profileId,
                );
                const def = content.festivals.find((one) => one.id === change.festival);
                const game = def?.games[change.game];
                if (!game) return;
                const name = en[`ui.festival.game.${game.kind}` as StringKey];
                addToast({
                  ...PLAIN,
                  ...(place >= 0
                    ? { key: "ui.toast.festivalPlace", vars: { name, place: place + 1 } }
                    : { key: "ui.toast.festivalJudged", vars: { name } }),
                });
                return;
              }
              case "rating":
                set({ rating: mirror.rating });
                return;
              case "caravan": {
                const docked = mirror.caravan !== null && get().caravan === null;
                set({ caravan: mirror.caravan });
                if (docked) addToast({ ...PLAIN, key: "ui.toast.caravan", vars: {} });
                return;
              }
              case "jobs":
                set({ jobs: mirror.jobs });
                return;
              case "service":
                serviceDone(change.service, change.items);
                return;
              case "lectern":
                set({ lectern: change.offers });
                return;
              case "socketed":
                haptic("light");
                get().toast("ui.toast.socketed");
                return;
              case "enchanted": {
                haptic("strong");
                get().toast("ui.toast.enchanted", {
                  name: enchantLabel(change.enchant, change.level),
                });
                return;
              }
              case "probed":
                set({ panel: { kind: "probe", pieces: change.pieces } });
                return;
              case "familiars": {
                set({ familiar: link?.mirror.familiars.active ?? null });
                // What a trick found, said where it lies from us (v0.9, 5.5).
                const found = change.found;
                if (!found) return;
                const me = link
                  ?.snapshot()
                  ?.players.find((one) => one.sessionId === link?.sessionId);
                if (found.at && me) {
                  const { way, tiles } = wayTo(me, found.at);
                  get().toast(`ui.familiar.found.${found.trick}` as StringKey, {
                    way: t(`ui.way.${way}` as StringKey),
                    tiles,
                  });
                } else if (found.aspect) {
                  get().toast("ui.familiar.found.aspect", {
                    aspect: aspectName(found.aspect),
                  });
                } else {
                  get().toast(`ui.familiar.found.${found.trick}` as StringKey, {
                    item: found.item ? itemNameOf(found.item) : "",
                  });
                }
                return;
              }
              case "helm": {
                const panel = get().panel;
                if (
                  panel?.kind === "helm" &&
                  panel.cell.x === change.x &&
                  panel.cell.y === change.y &&
                  panel.cell.z === change.z
                ) {
                  set({ helmSails: change.sails });
                }
                return;
              }
              case "dungeon":
              case "zone":
                set({
                  inDungeon: mirror.dungeon !== null,
                  dungeon: mirror.dungeon,
                  zoneId: mirror.zoneId,
                });
                // A site is placed at home: going elsewhere stops placing one.
                if (change.kind === "zone" && get().placing) get().placeProject(null);
                if (change.kind === "zone" && get().assigning) get().assignJob(null);
                if (change.kind === "zone" && get().servicePick) get().pickForService(null);
                return;
              case "skyChart": {
                const before = get().skyChart;
                const after = mirror.skyChart;
                set({ skyChart: after });
                // Home's own voyage (5.11): set off, and arrived in a new region.
                const regionName = (id: string) => {
                  const def = content.regions.find((one) => one.id === id);
                  return def ? en[def.name as StringKey] : id;
                };
                if (after.voyage && after.voyage.to !== before.voyage?.to) {
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.heading",
                    vars: { region: regionName(after.voyage.to), day: after.voyage.arriveDay },
                  });
                }
                if (after.region !== before.region) {
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.sailed",
                    vars: { region: regionName(after.region) },
                  });
                }
                return;
              }
              case "aboard": {
                const { aboard } = mirror;
                set({ aboard });
                // In a boat at a dock the chart opens to pick where it goes; out again it closes.
                const panel = get().panel;
                if (aboard && panel?.kind !== "chart")
                  set({ panel: { kind: "chart", boat: true } });
                if (!aboard && panel?.kind === "chart" && panel.boat) set({ panel: null });
                return;
              }
              case "voyage": {
                const panel = get().panel;
                set({
                  voyage: mirror.voyage,
                  aboard: null,
                  ...(panel?.kind === "chart" ? { panel: null } : {}),
                });
                return;
              }
              case "eddy": {
                const before = get().eddy;
                const run = mirror.eddy;
                set({ eddy: run, eddyAt: Date.now() });
                const panel = get().panel;
                if (change.ended) {
                  const { wave, cleared } = change.ended;
                  addToast({
                    ...PLAIN,
                    key: cleared ? "ui.toast.eddyCleared" : "ui.toast.eddyEnded",
                    vars: { wave },
                  });
                }
                if (!run) {
                  if (panel?.kind === "boons") set({ panel: null });
                  return;
                }
                // A new offer, or a new wave with one still waiting, puts the cards up
                // when nothing else is open; put off, they wait for later (D-180).
                const fresh =
                  run.offers.length > (before?.offers.length ?? 0) || run.wave !== before?.wave;
                if (panel?.kind === "eddy") set({ panel: null });
                if (run.offers.length > 0 && fresh && get().panel === null)
                  set({ panel: { kind: "boons" } });
                if (run.offers.length === 0 && panel?.kind === "boons") set({ panel: null });
                return;
              }
              case "pocket":
                set({ voyage: mirror.voyage });
                addToast({ ...PLAIN, key: "ui.toast.pocket", vars: {} });
                return;
              case "landed": {
                set({ voyage: null });
                const name = placeName(change.to, mirror.skyChart);
                if (change.found)
                  addToast({ ...PLAIN, key: "ui.toast.islandFound", vars: { name } });
                else addToast({ ...PLAIN, key: "ui.toast.landed", vars: { name } });
                return;
              }
              case "islandNews": {
                const { news } = change;
                if (news.kind === "waystone") {
                  addToast({ ...PLAIN, key: "ui.toast.waystone", vars: {} });
                } else {
                  const landmark = landmarkName(news.island, news.landmark);
                  addToast({ ...PLAIN, key: "ui.toast.landmark", vars: { name: landmark } });
                }
                return;
              }
              case "docked": {
                const name = islandName(change.dungeon);
                if (name) addToast({ ...PLAIN, key: "ui.toast.docked", vars: { name: en[name] } });
                return;
              }
              case "dungeonEvent": {
                const session = link?.sessionId;
                const self = link?.snapshot()?.players.find((one) => one.sessionId === session);
                const note = dungeonNote(change.event, self?.profileId ?? null);
                // Each line once, but a second wave or mural piece is news too.
                if (note) addToast({ ...PLAIN, ...note });
                return;
              }
              case "event": {
                const { event } = change;
                if (event.kind === "toast" && Object.hasOwn(en, event.data.text)) {
                  get().toast(event.data.text as StringKey);
                }
                if (event.kind === "saveTrouble") {
                  get().toast(event.data.ok ? "ui.toast.saveOk" : "ui.toast.saveTrouble");
                }
                if (event.kind === "gift") get().toast("ui.toast.gift");
                if (event.kind === "petFound") {
                  const name = lookups.item(event.data.item)?.name as StringKey | undefined;
                  if (name)
                    addToast({ ...PLAIN, key: "ui.toast.petFound", vars: { name: en[name] } });
                }
                // A stroke that placed all it covered says nothing more: the blocks are there.
                if (event.kind === "built" && event.data.skipped.length > 0) {
                  get().toast("ui.toast.builtSkipped", {
                    placed: event.data.placed,
                    skipped: event.data.skipped.length,
                  });
                }
                if (event.kind === "lostAndFound") get().toast("ui.toast.lostAndFound");
                if (event.kind === "formed") {
                  get().toast(
                    event.data.formed ? "ui.toast.foundryFormed" : "ui.toast.foundryUnformed",
                  );
                }
                if (event.kind === "pod") {
                  const pod = content.podOutcomes.find((one) => one.id === event.data.outcome);
                  if (pod) {
                    const name = en[pod.name as StringKey];
                    addToast({ ...PLAIN, key: "ui.toast.pod", vars: { name } });
                    gameBus.emit("world:pod", {
                      outcome: pod.id,
                      x: event.data.x,
                      y: event.data.y,
                    });
                  }
                }
                if (event.kind === "away") {
                  set({ away: event.data.summary });
                  if (!get().panel) set({ panel: { kind: "away" } });
                }
                if (event.kind === "sleepVote") heardVote(event.data);
                if (event.kind === "nightSkipped") {
                  sleptAtMs = Date.now();
                  const { morning } = get();
                  if (morning && sleptAtMs - morning.atMs < MORNING_MS) {
                    set({ morning: { ...morning, slept: true } });
                  }
                }
                if (event.kind === "morning") {
                  const atMs = Date.now();
                  const slept = atMs - sleptAtMs < MORNING_MS;
                  set({ morning: { ...event.data, slept, atMs }, vote: null });
                  gameBus.emit("world:morning", {});
                  if (get().panel?.kind === "sleepVote") set({ panel: null });
                  setTimeout(() => {
                    if (get().morning?.atMs === atMs) set({ morning: null });
                  }, MORNING_MS);
                }
                if (event.kind === "arrived") {
                  const name = lookups.villager(event.data.villager)?.name as StringKey | undefined;
                  if (name)
                    addToast({ ...PLAIN, key: "ui.toast.arrived", vars: { name: en[name] } });
                }
                // A harvest came up mutated (6.5): say so, by the mutation's own name.
                if (event.kind === "mutation") {
                  const mutation = lookups.mutation(event.data.mutation);
                  const item = lookups.item(event.data.item);
                  if (mutation && item) {
                    addToast({
                      ...PLAIN,
                      key: "ui.toast.mutation",
                      vars: {
                        mutation: en[mutation.name as StringKey],
                        name: en[item.name as StringKey],
                      },
                    });
                  }
                }
                // A dish new to our cookbook (6.7), and a heart from the food journal (6.1).
                if (event.kind === "dish" && event.data.discovered) {
                  const name = lookups.item(event.data.dish)?.name as StringKey | undefined;
                  if (name)
                    addToast({ ...PLAIN, key: "ui.toast.dishFound", vars: { name: en[name] } });
                }
                if (event.kind === "varietyHeart") get().toast("ui.toast.varietyHeart");
                if (event.kind === "claimed") {
                  const { quests, waiting } = event.data;
                  if (waiting > 0)
                    get().toast("ui.toast.claimedWaiting", { count: quests, waiting });
                  else get().toast("ui.toast.claimed", { count: quests });
                }
                if (event.kind === "cafeOpened") {
                  const n = event.data.menu.length;
                  if (n === 0) addToast({ ...PLAIN, key: "ui.toast.cafeEmpty", vars: {} });
                  else {
                    addToast({
                      ...PLAIN,
                      key: "ui.toast.cafeOpened",
                      vars: { n, stars: event.data.rating },
                    });
                    // This week's trend pays more (v0.8, 5.9).
                    const trend = trendOn(lookups, get().sky.day);
                    if (trend)
                      addToast({
                        ...PLAIN,
                        key: "ui.cafe.trend",
                        vars: { trend: trendName(trend) },
                      });
                  }
                }
                if (event.kind === "served") {
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.served",
                    vars: { pels: event.data.pels, tip: event.data.tip },
                  });
                }
                if (event.kind === "feast") {
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.feast",
                    vars: { n: event.data.dishes.length },
                  });
                }
                // The crates paid at 6:00, or while we were away (6.9).
                if (event.kind === "payout" && event.data.pels > 0) {
                  addToast({
                    ...PLAIN,
                    key: event.data.away ? "ui.toast.payoutAway" : "ui.toast.payout",
                    vars: { pels: event.data.pels },
                  });
                }
                // Crop sticks sprouted (v0.8, 6.1): a new species is worth a line.
                if (event.kind === "bred" && event.data.crossed) {
                  const { x, y, z } = event.data;
                  gameBus.emit("world:moment", { x, y, z, ring: "petal" });
                  const species = lookups.species(event.data.species);
                  const produce =
                    species && species.kind !== "tree" ? species.harvest.rolls[0]?.item : undefined;
                  addToast({
                    ...PLAIN,
                    key: "ui.toast.crossed",
                    vars: {
                      name: en[(lookups.item(produce ?? "")?.name ?? "") as StringKey] ?? "",
                    },
                  });
                }
                if (event.kind === "puff") {
                  gameBus.emit("world:puff", { x: event.data.x, y: event.data.y });
                }
                if (event.kind === "questDone") {
                  const name = lookups.quest(event.data.questId)?.name as StringKey | undefined;
                  if (name)
                    addToast({ ...PLAIN, key: "ui.toast.questDone", vars: { name: en[name] } });
                }
                // A Bloom's capstone: the Azalea is ready to open its next petal (6.12).
                if (
                  event.kind === "questDone" &&
                  content.blooms.some((bloom) => bloom.capstone === event.data.questId)
                ) {
                  get().toast("ui.toast.bloomReady");
                }
                if (event.kind === "ritual") get().toast("ui.toast.ritual");
                if (event.kind === "bloom") {
                  set({ blooms: mirror.blooms });
                  get().toast("ui.toast.bloom");
                  // What this petal brought, when it brought something to see (D-198).
                  const news = `ui.toast.bloomNews.${mirror.blooms}`;
                  if (news in en) get().toast(news as StringKey);
                }
                if (event.kind === "bud") {
                  set({ buds: mirror.buds });
                  get().toast("ui.toast.bud");
                }
                if (event.kind === "levelUp") {
                  const name = lookups.skill(event.data.skill)?.name as StringKey | undefined;
                  if (name) {
                    const vars = { name: en[name], level: event.data.level };
                    addToast({ ...PLAIN, key: "ui.toast.levelUp", vars });
                  }
                }
                return;
              }
              default:
                return;
            }
          }),
          // The bar only moves while something is being made.
          next.onSnapshot((snapshot) => {
            const { sky } = snapshot;
            const now = get().sky;
            if (
              sky.day !== now.day ||
              sky.minute !== now.minute ||
              sky.weather !== now.weather ||
              sky.wind !== now.wind ||
              sky.forecast !== now.forecast
            ) {
              set({ sky });
            }
            // Carts change as they roll: only a screen about one needs them every patch.
            const carts = snapshot.carts ?? [];
            if (get().panel?.kind === "cart" || carts.length !== get().carts.length) set({ carts });
            const me = snapshot.players.find((player) => player.sessionId === next.sessionId);
            const lying = me !== undefined && PLAYER_ACTIONS[me.action] === "sleep";
            const woozy = me?.woozy ?? false;
            if (lying !== get().lying || woozy !== get().woozy) set({ lying, woozy });
            if (lying && get().panel?.kind === "sleepVote") set({ panel: null });
            if (get().activity || get().machine?.recipe || get().cooking || get().festival?.hunt) {
              set({ tick: snapshot.tick });
            } else if (snapshot.tick - get().tick > balance.net.patchHz * 5)
              set({ tick: snapshot.tick });
          }),
        );
      },

      select(slot) {
        if (!link || slot === get().selected) return;
        if (slot < 0 || slot >= balance.inventory.hotbarSlots) return;
        link.mirror.select(slot);
        link.send({ type: "selectSlot", payload: { slot } });
      },
      cycle(by) {
        const slots = balance.inventory.hotbarSlots;
        get().select((get().selected + by + slots) % slots);
      },

      open(panel) {
        if (!get().active) return;
        set({ panel });
        if (panel.kind === "duct" || panel.kind === "signal") syncCards();
        syncStationNectar();
        // A station's own state for its screen (the Font's tank, v0.9 11.1).
        syncPiece();
        if (panel.kind === "draughts") set({ draughts: readDraughts() });
        if (panel.kind === "helm" && link) {
          // The Helm asks the host how much sail home has (D-192).
          set({ helmSails: null });
          link.send({ type: "helm", payload: { seq: link.nextSeq(), ...panel.cell } });
        }
      },
      playDraughts(op, more = {}) {
        const { panel } = get();
        if (!link || panel?.kind !== "draughts") return;
        link.send({
          type: "draughts",
          payload: {
            seq: link.nextSeq(),
            ...panel.cell,
            op,
            ...(more.path ? { path: [...more.path] } : {}),
            ...(more.villager ? { villager: more.villager } : {}),
          },
        });
      },
      close() {
        const { panel } = get();
        if (
          panel?.kind === "chest" ||
          panel?.kind === "cook" ||
          panel?.kind === "machine" ||
          panel?.kind === "pupBag" ||
          panel?.kind === "cauldron" ||
          (panel?.kind === "altar" && !panel.far)
        ) {
          link?.send({ type: "containerClose", payload: {} });
        }
        // A lookup goes back to the screen it was asked from, a quest sheet to the graph.
        if (panel?.kind === "lookup") set({ panel: panel.back });
        else if (panel?.kind === "almanac" && panel.questId) set({ panel: { kind: "almanac" } });
        else set({ panel: null });
      },

      trade() {
        const { panel } = get();
        if (panel?.kind === "talk" || panel?.kind === "sell") {
          set({ panel: { kind: "trade", talk: panel.talk } });
        }
      },
      sellMenu() {
        const { panel } = get();
        if (panel?.kind === "talk" || panel?.kind === "trade") {
          set({ panel: { kind: "sell", talk: panel.talk } });
        }
      },
      give() {
        const { panel } = get();
        if (!link || panel?.kind !== "talk") return;
        const villager = link.snapshot()?.villagers.find((one) => one.id === panel.talk.villager);
        if (!villager) return;
        const cell = villagerCell(villager);
        link.send({ type: "interact", payload: { seq: link.nextSeq(), verb: "gift", ...cell } });
      },
      placeProject(project) {
        set(project ? { placing: project, panel: null } : { placing: null, moving: null });
        gameBus.emit("ui:placing", { project });
      },
      assignJob(job) {
        const assigning = job ? { ...job, site: null } : null;
        set(assigning ? { assigning, panel: null } : { assigning: null });
        gameBus.emit("ui:assigning", {
          assigning: assigning ? { kind: assigning.kind, step: "site" } : null,
        });
      },
      pickJobCell(cell) {
        const golemPick = get().golemPick;
        if (golemPick) {
          get().pickForGolem(null);
          const golem = link?.mirror.golems.find((one) => one.id === golemPick.golem);
          if (!golem) return;
          const list = golem[golemPick.list];
          const same = (one: Cell) => one.x === cell.x && one.y === cell.y && one.z === cell.z;
          // Picking a cell already listed takes it off again.
          const next = list.some(same) ? list.filter((one) => !same(one)) : [...list, cell];
          get().golemSet(golemPick.golem, { [golemPick.list]: next.slice(0, 4) });
          return;
        }
        const pick = get().servicePick;
        if (pick) {
          get().pickForService(null);
          if (pick.kind === "fetch") fetchFrom = { villager: pick.villager, cell };
          get().useService(pick.service, pick.item ? { cell, item: pick.item } : { cell });
          return;
        }
        const { assigning } = get();
        if (!assigning) return;
        if (!assigning.site) {
          set({ assigning: { ...assigning, site: cell } });
          gameBus.emit("ui:assigning", { assigning: { kind: assigning.kind, step: "chest" } });
          return;
        }
        link?.send({
          type: "jobAssign",
          payload: {
            seq: link.nextSeq(),
            villager: assigning.villager,
            kind: assigning.kind,
            site: assigning.site,
            chest: cell,
            ...(assigning.role ? { role: assigning.role } : {}),
          },
        });
        get().assignJob(null);
      },
      openServices() {
        const { panel } = get();
        if (panel?.kind !== "talk") return;
        set({ panel: { kind: "services", villager: panel.talk.villager } });
      },
      rite(cell, start) {
        if (!link) return;
        link.send({ type: "rite", payload: { seq: link.nextSeq(), ...cell, start } });
      },
      giveHeart(cell) {
        if (!link) return;
        link.send({ type: "thorn", payload: { seq: link.nextSeq(), ...cell } });
      },
      charm(op, slot, from) {
        if (!link) return;
        // A charm used from the pouch acts on the ground we face (the host finds it).
        link.send({
          type: "charm",
          payload: { seq: link.nextSeq(), op, slot, ...(from !== undefined ? { from } : {}) },
        });
      },
      useService(service, use = {}) {
        if (!link) return;
        link.send({ type: "service", payload: { seq: link.nextSeq(), service, ...use } });
      },
      pickForService(pick) {
        set(pick ? { servicePick: pick, panel: null } : { servicePick: null });
        gameBus.emit("ui:assigning", {
          assigning: pick
            ? pick.kind === "soil"
              ? { kind: "field", step: "site", prompt: "ui.prompt.soil" }
              : pick.kind === "dye"
                ? { kind: "dye", step: "site", prompt: "ui.prompt.dyePiece" }
                : { kind: "fetch", step: "chest", prompt: "ui.prompt.fetch" }
            : null,
        });
      },
      moveSite(service, project) {
        set({ moving: project ? service : null });
        get().placeProject(project);
      },
      placeMovedSite(cell, rotation) {
        const { moving, placing } = get();
        if (!link || !moving || !placing) return;
        link.send({
          type: "service",
          payload: { seq: link.nextSeq(), service: moving, project: placing, cell, rotation },
        });
        get().moveSite(moving, null);
      },
      raiseForService(service) {
        set({ panel: { kind: "plots", slot: 0, at: null, service } });
      },
      endJob(villager) {
        if (!link) return;
        link.send({ type: "jobAssign", payload: { seq: link.nextSeq(), villager, kind: null } });
      },
      fillOrder() {
        const { panel } = get();
        if (!link || panel?.kind !== "board") return;
        const { x, y, z } = panel.cell;
        link.send({
          type: "interact",
          payload: { seq: link.nextSeq(), verb: "fill_order", x, y, z },
        });
      },
      buyLicense(license) {
        if (!link) return;
        link.send({ type: "licenseBuy", payload: { seq: link.nextSeq(), license } });
      },
      claimChain() {
        const { panel } = get();
        if (!link || panel?.kind !== "talk") return;
        const { villager } = panel.talk;
        link.send({ type: "claimChain", payload: { seq: link.nextSeq(), villager } });
      },
      playScene(scene) {
        const { panel } = get();
        if (!link || panel?.kind !== "talk") return;
        const { villager } = panel.talk;
        link.send({ type: "playScene", payload: { seq: link.nextSeq(), villager, scene } });
      },
      sceneNext() {
        const { panel } = get();
        if (panel?.kind !== "scene") return;
        const lines = sceneLines(panel.villager, panel.scene);
        if (panel.line + 1 >= lines.length) set({ panel: null });
        else set({ panel: { ...panel, line: panel.line + 1 } });
      },
      sellTo(slot, count) {
        const { panel } = get();
        if (!link || panel?.kind !== "sell") return;
        const { villager } = panel.talk;
        link.send({ type: "sellTo", payload: { seq: link.nextSeq(), villager, slot, count } });
      },
      rttMs() {
        return link?.rttMs() ?? 0;
      },
      minigameInput(kind) {
        const game = get().minigame;
        if (!link || !game) return;
        const clientTick = link.snapshot()?.tick;
        link.send({
          type: "minigameInput",
          payload: { session: game.session, kind, ...(clientTick ? { clientTick } : {}) },
        });
      },
      minigameSkip() {
        const game = get().minigame;
        if (!link || !game) return;
        link.send({ type: "minigameSkip", payload: { session: game.session } });
      },
      setBindings(bindings) {
        keepBindings(bindings);
        set({ bindings });
        link?.send({ type: "setBindings", payload: { bindings: { ...bindings } } });
      },
      setCombatMode(combatMode) {
        set({ combatMode, drawn: false });
        link?.send({ type: "setCombatMode", payload: { mode: combatMode } });
      },
      setDrawn(drawn) {
        if (drawn !== get().drawn) set({ drawn });
      },
      setEasy(easy) {
        setEasyMinigames(easy);
        set({ easy });
        link?.send({ type: "setEasy", payload: { easy } });
      },
      craft(recipeId, count) {
        const { panel } = get();
        if (!link) return;
        if (panel?.kind === "trade") {
          const { villager } = panel.talk;
          link.send({
            type: "craft",
            payload: { seq: link.nextSeq(), recipeId, count, villager },
          });
          // Counted down here at once; a refusal asks the villager again.
          const trades = panel.talk.trades.map((trade) =>
            trade.recipeId === recipeId
              ? { ...trade, left: Math.max(0, trade.left - count) }
              : trade,
          );
          set({ panel: { kind: "trade", talk: { ...panel.talk, trades } } });
          return;
        }
        const station = panel?.kind === "workbench" ? panel.cell : {};
        link.send({
          type: "craft",
          payload: { seq: link.nextSeq(), recipeId, count, ...station },
        });
      },
      repair(slot) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({ type: "repair", payload: { seq: link.nextSeq(), slot, ...panel.cell } });
      },
      buildTool(head, handle, binding) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({
          type: "toolBuild",
          payload: { seq: link.nextSeq(), ...panel.cell, head, handle, binding },
        });
      },
      modifyTool(tool, item) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({
          type: "toolModify",
          payload: { seq: link.nextSeq(), ...panel.cell, tool, item },
        });
      },
      equip(from, to) {
        if (!link) return;
        link.send({ type: "equip", payload: { seq: link.nextSeq(), from, to } });
      },
      enchant(offer) {
        const open = get().container;
        if (!link || !open) return;
        const { x, y, z } = open;
        link.send({ type: "enchant", payload: { seq: link.nextSeq(), x, y, z, offer } });
      },
      putPage(slot) {
        const open = get().container;
        if (!link || !open) return;
        const { x, y, z } = open;
        link.send({ type: "enchant", payload: { seq: link.nextSeq(), x, y, z, page: slot } });
      },
      socket(slot, at) {
        if (!link) return;
        link.send({ type: "socket", payload: { seq: link.nextSeq(), slot, at } });
      },
      invite(villager) {
        if (!link) return;
        link.send({ type: "companionInvite", payload: { seq: link.nextSeq(), villager } });
      },
      setAssist(on) {
        if (!link) return;
        link.send({ type: "setAssist", payload: { seq: link.nextSeq(), on } });
      },
      move(from, to) {
        if (!link) return;
        const chest = get().panel?.kind === "pupBag" ? get().pet?.bag : get().container?.slots;
        const slots = from.c === "inv" ? get().inventory : (chest ?? []);
        const stack = slots[from.slot];
        if (!stack) return;
        link.send({
          type: "moveItem",
          payload: { seq: link.nextSeq(), from, to, count: Math.min(stack.count, 99) },
        });
      },
      stash() {
        if (!link) return;
        link.send({ type: "stash", payload: { seq: link.nextSeq() } });
      },
      card(where, put, slot) {
        if (!link) return;
        const chest = where === "chest" ? get().container : null;
        if (where === "chest" && !chest) return;
        const cell = chest ? { x: chest.x, y: chest.y, z: chest.z } : {};
        link.send({ type: "card", payload: { seq: link.nextSeq(), put, slot, ...cell } });
      },
      ductFilter(items, allow) {
        const { panel } = get();
        if (!link || panel?.kind !== "duct") return;
        link.send({
          type: "filter",
          payload: { seq: link.nextSeq(), ...panel.cell, items: [...items], allow },
        });
      },
      ductPriority(priority) {
        const { panel } = get();
        if (!link || panel?.kind !== "duct") return;
        link.send({
          type: "ductPriority",
          payload: { seq: link.nextSeq(), ...panel.cell, priority },
        });
      },
      crafterRecipe(recipeId) {
        const chest = get().container;
        if (!link || !chest) return;
        const { x, y, z } = chest;
        link.send({
          type: "crafterSet",
          payload: { seq: link.nextSeq(), x, y, z, recipeId },
        });
      },
      chestFilter(items, allow) {
        const chest = get().container;
        if (!link || !chest) return;
        const { x, y, z } = chest;
        link.send({
          type: "filter",
          payload: { seq: link.nextSeq(), x, y, z, items: [...items], allow },
        });
      },
      setMachineSides(sides) {
        const { machine } = get();
        if (!link || !machine) return;
        const { x, y, z } = machine;
        link.send({ type: "sides", payload: { seq: link.nextSeq(), x, y, z, sides: [...sides] } });
      },
      machineMove(from, to) {
        const { machine } = get();
        if (!link || !machine) return;
        const slots =
          from.c === "inv"
            ? get().inventory
            : from.c === "cards"
              ? get().machineCards
              : machine[from.c];
        const stack = slots[from.slot];
        if (!stack) return;
        const { x, y, z } = machine;
        link.send({
          type: "machineMove",
          payload: { seq: link.nextSeq(), x, y, z, from, to, count: Math.min(stack.count, 99) },
        });
      },
      drop(slot) {
        const stack = get().inventory[slot];
        if (!link || !stack) return;
        link.send({
          type: "dropItem",
          payload: { seq: link.nextSeq(), slot, count: Math.min(stack.count, 99) },
        });
      },
      cook() {
        const { container } = get();
        if (!link || !container) return;
        const { x, y, z } = container;
        link.send({ type: "cook", payload: { seq: link.nextSeq(), x, y, z } });
      },
      openAltars() {
        if (!link) return;
        const altars: Cell[] = [];
        for (const entity of link.mirror.tileEntities.values()) {
          if (!componentOf(lookups.tileEntityDef(entity.def), "altar")) continue;
          altars.push({ x: entity.x, y: entity.y, z: entity.z });
        }
        altars.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
        set({ altars, panel: { kind: "altars" } });
      },
      stir() {
        const { container } = get();
        if (!link || !container) return;
        const { x, y, z } = container;
        link.send({ type: "interact", payload: { seq: link.nextSeq(), verb: "work", x, y, z } });
      },
      banner(cell, kind) {
        if (!link) return;
        link.send({ type: "banner", payload: { seq: link.nextSeq(), ...cell, kind } });
      },
      jobGive(villager, slot) {
        if (!link) return;
        link.send({ type: "jobGive", payload: { seq: link.nextSeq(), villager, slot } });
      },
      signature(recipe, name) {
        if (!link) return;
        link.send({ type: "signature", payload: { seq: link.nextSeq(), recipe, name } });
      },
      ritual(cell, ritual) {
        if (!link) return;
        const payload = { seq: link.nextSeq(), ...cell, ...(ritual ? { ritual } : {}) };
        link.send({ type: "ritual", payload });
      },
      deskEntry(entry) {
        const { panel } = get();
        if (panel?.kind !== "desk") return;
        set({ panel: { ...panel, entry, aspect: null, placements: [] } });
        if (!link || !entry) return;
        link.send({ type: "research", payload: { seq: link.nextSeq(), ...panel.cell, entry } });
      },
      deskAspect(aspect) {
        const { panel } = get();
        if (panel?.kind === "desk") set({ panel: { ...panel, aspect } });
      },
      deskPress(hex) {
        const { panel, puzzle } = get();
        if (panel?.kind !== "desk" || !puzzle || puzzle.entry !== panel.entry) return;
        set({
          panel: { ...panel, placements: pressHex(puzzle, panel.placements, hex, panel.aspect) },
        });
      },
      deskTakeBack() {
        const { panel } = get();
        if (panel?.kind !== "desk" || panel.placements.length === 0) return false;
        set({ panel: { ...panel, placements: panel.placements.slice(0, -1) } });
        return true;
      },
      deskClear() {
        const { panel } = get();
        if (panel?.kind === "desk") set({ panel: { ...panel, placements: [] } });
      },
      deskSolve() {
        const { panel } = get();
        if (!link || panel?.kind !== "desk" || !panel.entry) return;
        link.send({
          type: "research",
          payload: {
            seq: link.nextSeq(),
            ...panel.cell,
            entry: panel.entry,
            placements: panel.placements.map((one) => ({ q: one.q, r: one.r, aspect: one.aspect })),
          },
        });
      },
      copyNote(entry) {
        const { panel } = get();
        if (!link || panel?.kind !== "desk") return;
        link.send({
          type: "research",
          payload: { seq: link.nextSeq(), ...panel.cell, entry, note: true },
        });
      },
      kitchenCook(recipeId) {
        const { container } = get();
        if (!link || !container) return;
        const { x, y, z } = container;
        link.send({ type: "kitchenCook", payload: { seq: link.nextSeq(), x, y, z, recipeId } });
      },
      useItem(slot) {
        const stack = get().inventory[slot];
        if (!link || !stack) return;
        if (lookups.item(stack.item)?.use?.kind === "plot") {
          set({ panel: { kind: "plots", slot, at: null } });
          return;
        }
        // A pet basket asks which pet first (call 24).
        if (lookups.item(stack.item)?.use?.kind === "pet") {
          set({ panel: { kind: "pet", slot } });
          return;
        }
        link.send({ type: "interact", payload: { seq: link.nextSeq(), verb: "use", slot } });
        // A brew drunk or thrown from the bag shows at once, as from the hand (D-258).
        const brew = lookups.item(stack.item)?.use;
        if (brew?.kind === "brew") gameBus.emit("ui:brewUsed", { splash: brew.brew === "splash" });
      },
      lookPlot(px, py) {
        const { panel } = get();
        if (!link || panel?.kind !== "plots") return;
        set({ panel: { ...panel, at: { px, py } } });
        // Looking is free, and an offer never changes, so once is enough.
        if (!get().offers[plotKey(px, py)]) {
          link.send({ type: "plotLook", payload: { seq: link.nextSeq(), px, py } });
        }
      },
      raisePlot(feature) {
        const { panel } = get();
        if (!link || panel?.kind !== "plots" || !panel.at) return;
        if (panel.service) {
          get().useService(panel.service, { plot: { ...panel.at, feature } });
          return;
        }
        link.send({
          type: "plotRaise",
          payload: { seq: link.nextSeq(), slot: panel.slot, ...panel.at, feature },
        });
      },
      stayUp() {
        if (!link) return;
        link.send({ type: "sleepVote", payload: { stayUp: true } });
        if (get().panel?.kind === "sleepVote") set({ panel: null });
      },
      claim(questId) {
        if (!link) return;
        link.send({ type: "claimQuest", payload: { seq: link.nextSeq(), questId } });
      },
      claimAll() {
        if (!link) return;
        link.send({ type: "claimAll", payload: { seq: link.nextSeq() } });
      },
      pin(questId, pinned) {
        if (!link) return;
        link.send({ type: "pinQuest", payload: { questId, pinned } });
      },
      pinAll(questIds) {
        if (!link || questIds.length === 0) return;
        link.send({ type: "pinQuests", payload: { questIds: questIds.slice(0, 64) } });
      },
      foldPins: (pinsFolded) => set({ pinsFolded }),
      lookUp(item) {
        if (!get().active || !lookups.item(item)) return;
        const { panel } = get();
        // One lookup from another keeps the first way back.
        set({
          panel: { kind: "lookup", item, back: panel?.kind === "lookup" ? panel.back : panel },
        });
      },
      signalSet(change) {
        const { panel } = get();
        if (!link || panel?.kind !== "signal") return;
        link.send({
          type: "signalSet",
          payload: { seq: link.nextSeq(), ...panel.cell, ...change },
        });
      },
      tileEntityAt(cell) {
        return link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.def;
      },
      workshopSigns() {
        const out: { cell: Cell; shop: NonNullable<PublicTileEntity["state"]["workshop"]> }[] = [];
        for (const entity of link?.mirror.tileEntities.values() ?? []) {
          const shop = entity.state.workshop;
          if (shop) out.push({ cell: { x: entity.x, y: entity.y, z: entity.z }, shop });
        }
        return out;
      },
      workshopSign(cell, kind) {
        if (!link) return;
        link.send({ type: "workshopSign", payload: { seq: link.nextSeq(), ...cell, kind } });
      },
      signLines(cell) {
        return (
          link?.mirror.tileEntities.get(cellKey(cell.x, cell.y, cell.z))?.state.sign?.lines ?? []
        );
      },
      adoptPet(slot, species) {
        if (!link) return;
        link.send({ type: "petAdopt", payload: { seq: link.nextSeq(), slot, pet: species } });
        set({ panel: { kind: "pet", slot: null } });
      },
      namePet(name) {
        if (!link) return;
        link.send({ type: "petName", payload: { seq: link.nextSeq(), name } });
      },
      openPupBag() {
        if (!link) return;
        link.send({ type: "petOpen", payload: { seq: link.nextSeq() } });
      },
      writeSign(cell, lines) {
        if (!link) return;
        link.send({
          type: "signWrite",
          payload: { seq: link.nextSeq(), ...cell, lines: [...lines] },
        });
      },
      clearSign(cell) {
        if (!link) return;
        link.send({ type: "signClear", payload: { seq: link.nextSeq(), ...cell } });
      },
      setFilter(on) {
        if (!link) return;
        link.send({ type: "setFilter", payload: { seq: link.nextSeq(), on } });
      },
      wardrobe(cell, look) {
        if (!link) return;
        link.send({ type: "wardrobe", payload: { seq: link.nextSeq(), ...cell, ...look } });
      },
      setLook(look) {
        if (!link) return;
        set({ appearance: look });
        link.send({ type: "setAppearance", payload: look });
      },
      say(text) {
        const trimmed = text.trim();
        if (!link || trimmed === "") return;
        link.send({ type: "chat", payload: { seq: link.nextSeq(), text: trimmed } });
      },
      dev(command) {
        if (!link || !get().devTools) return;
        link.send({ type: "dev", payload: { seq: link.nextSeq(), ...command } });
      },

      openPhoto() {
        if (!link || get().photo) return;
        set({ photo: { filter: "none", frame: "none", taken: null } });
        gameBus.emit("ui:photo", { on: true });
      },
      closePhoto() {
        if (!get().photo) return;
        set({ photo: null });
        gameBus.emit("ui:photo", { on: false });
      },
      setPhoto(change) {
        const photo = get().photo;
        if (photo) set({ photo: { ...photo, ...change } });
      },
      takePhoto() {
        const photo = get().photo;
        if (photo) gameBus.emit("ui:photoTake", { filter: photo.filter, frame: photo.frame });
      },
      showFloor(index) {
        if (get().floor !== index) set({ floor: index });
      },
      showBoss(boss) {
        const was = get().boss;
        if (
          was?.def === boss?.def &&
          was?.health === boss?.health &&
          was?.shield?.cut === boss?.shield?.cut
        )
          return;
        set({ boss });
      },
      showPlace(key) {
        const id = nextToast++;
        set({ place: { key, id } });
        setTimeout(() => {
          if (get().place?.id === id) set({ place: null });
        }, PLACE_MS);
      },

      toast(key, vars = {}) {
        // The same line twice in a row says nothing new.
        if (get().toasts.at(-1)?.key === key && key !== "ui.toast.layer") return;
        addToast({ key, vars, item: null, count: 0 });
      },
      setPrompt: (prompt, note = null, front = null) => set({ prompt, note, frontPrompt: front }),
      setAim: (aim) => set({ aim }),
      setDevice: (device) => set({ device }),
      setBuild: (build) => set({ build }),
      setStroke: (stroke) => set({ stroke }),
      setStick: (stick) => set({ stick }),
      setRide: (ride) => set({ ride }),
      setHeading(region) {
        const { panel } = get();
        if (!link || panel?.kind !== "helm") return;
        link.send({
          type: "setHeading",
          payload: { seq: link.nextSeq(), ...panel.cell, region: region as never },
        });
      },
      boatOp(op) {
        if (!link) return;
        link.send({ type: "boat", payload: { seq: link.nextSeq(), ...op } as BoatMessage });
      },
      openContest() {
        set({ panel: { kind: "stargaze", cell: null, contest: true } });
      },
      openBossTrace(creature, constellation) {
        set({ panel: { kind: "stargaze", cell: null, creature, plate: constellation } });
      },
      trace(constellation, pairs) {
        const { panel } = get();
        if (!link || panel?.kind !== "stargaze") return;
        link.send({
          type: "trace",
          payload: {
            seq: link.nextSeq(),
            constellation: constellation as never,
            pairs: pairs.map(([a, b]) => [a, b] as [number, number]),
            ...(panel.cell ?? {}),
            ...(panel.creature !== undefined ? { creature: panel.creature } : {}),
          },
        });
      },
      attuneStars(constellation) {
        const { panel } = get();
        if (!link || panel?.kind !== "starAltar") return;
        link.send({
          type: "attune",
          payload: { seq: link.nextSeq(), ...panel.cell, constellation: constellation as never },
        });
      },
      keepSpell(index, spell) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({
          type: "spell",
          payload: { seq: link.nextSeq(), ...panel.cell, op: "keep", index, spell },
        });
      },
      forgetSpell(index) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({
          type: "spell",
          payload: { seq: link.nextSeq(), ...panel.cell, op: "forget", index },
        });
      },
      inscribeSpell(index, slot) {
        const { panel } = get();
        if (!link || panel?.kind !== "workbench") return;
        link.send({
          type: "spell",
          payload: { seq: link.nextSeq(), ...panel.cell, op: "inscribe", index, slot },
        });
      },
      setTurret(cell, every) {
        if (!link) return;
        link.send({ type: "turretSet", payload: { seq: link.nextSeq(), ...cell, every } });
      },
      takePerk(perk) {
        if (!link) return;
        link.send({ type: "perk", payload: { seq: link.nextSeq(), perk } });
      },
      crystal(op, slot, other, constellation) {
        const { panel } = get();
        if (!link || (panel?.kind !== "crystals" && panel?.kind !== "starAltar")) return;
        link.send({
          type: "crystal",
          payload: {
            seq: link.nextSeq(),
            ...panel.cell,
            op,
            slot,
            ...(other !== undefined ? { other } : {}),
            ...(constellation ? { constellation } : {}),
          },
        });
      },
      golemBuild(body, core) {
        const { panel } = get();
        if (!link || panel?.kind !== "golemBench") return;
        link.send({
          type: "golemBuild",
          payload: { seq: link.nextSeq(), ...panel.cell, body, core },
        });
      },
      golemSet(golem, change) {
        const now = link?.mirror.golems.find((one) => one.id === golem);
        if (!link || !now) return;
        link.send({
          type: "golemSet",
          payload: {
            seq: link.nextSeq(),
            golem,
            flags: [...(change.flags ?? now.flags)],
            take: [...(change.take ?? now.take)],
            put: [...(change.put ?? now.put)],
            ...(change.recipe !== undefined ? { recipe: change.recipe } : {}),
            ...(change.card !== undefined ? { card: change.card } : {}),
          },
        });
      },
      pickForGolem(pick) {
        set(pick ? { golemPick: pick, panel: null } : { golemPick: null });
        gameBus.emit("ui:assigning", {
          assigning: pick
            ? {
                kind: "golem",
                step: pick.list === "flags" ? "site" : "chest",
                prompt: pick.list === "flags" ? "ui.prompt.golemFlag" : "ui.prompt.golemChest",
              }
            : null,
        });
      },
      golemRecall(golem) {
        if (!link) return;
        link.send({ type: "golemRecall", payload: { seq: link.nextSeq(), golem } });
      },
      programWrite(table, slot, steps) {
        if (!link) return;
        link.send({
          type: "programWrite",
          payload: { seq: link.nextSeq(), ...table, slot, steps: [...steps] },
        });
      },
      setFamiliar(familiar) {
        const { panel } = get();
        if (!link || panel?.kind !== "callingStone") return;
        link.send({
          type: "familiar",
          payload: { seq: link.nextSeq(), ...panel.cell, op: "set", familiar },
        });
      },
      familiarTrick() {
        if (!link) return;
        const cell = facedCell(link);
        if (!cell) return;
        link.send({ type: "familiar", payload: { seq: link.nextSeq(), ...cell, op: "trick" } });
      },
      chooseCalling(calling) {
        const { panel } = get();
        if (!link || panel?.kind !== "callingStone") return;
        link.send({
          type: "calling",
          payload: { seq: link.nextSeq(), ...panel.cell, calling: calling as never },
        });
      },
      eddyOp(op) {
        if (!link) return;
        link.send({ type: "eddy", payload: { seq: link.nextSeq(), ...op } as EddyMessage });
      },
      cartOp(op) {
        if (!link) return;
        link.send({ type: "cart", payload: { seq: link.nextSeq(), ...op } as CartMessage });
      },
      saveBlueprint(height, name) {
        const { panel } = get();
        if (!link || panel?.kind !== "blueprintSave") return;
        const { from, to } = panel;
        link.send({
          type: "blueprintSave",
          payload: { seq: link.nextSeq(), from, to, height, name },
        });
        set({ panel: { kind: "blueprints" } });
      },
      holdBlueprint(held) {
        set(held ? { blueprintHeld: held, panel: null } : { blueprintHeld: null });
        gameBus.emit("ui:blueprint", { code: held?.code ?? null, size: held?.size ?? null });
      },
      placeBlueprint(cell, turn) {
        const held = get().blueprintHeld;
        if (!link || !held) return;
        link.send({
          type: "blueprintPlace",
          payload: { seq: link.nextSeq(), ...cell, code: held.code, rotation: turn },
        });
        get().holdBlueprint(null);
      },
      forgetBlueprint(code) {
        if (!link) return;
        link.send({ type: "blueprintForget", payload: { seq: link.nextSeq(), code } });
      },
      removeGhost(id) {
        if (!link) return;
        link.send({ type: "blueprintRemove", payload: { seq: link.nextSeq(), id } });
      },
      railStations() {
        if (!link) return [];
        const list: RailStation[] = [];
        for (const entity of link.mirror.tileEntities.values()) {
          const track = componentOf(lookups.tileEntityDef(entity.def), "track");
          if (track?.shape !== "station") continue;
          list.push({
            x: entity.x,
            y: entity.y,
            z: entity.z,
            name: entity.state.stationName ?? "",
            charging: entity.def === "te.charging_station",
          });
        }
        return list.sort((a, b) => a.y - b.y || a.x - b.x);
      },
      nameStation(name) {
        const { panel } = get();
        if (!link || panel?.kind !== "railStation") return;
        link.send({
          type: "stationName",
          payload: { seq: link.nextSeq(), ...panel.cell, name },
        });
      },
      setSchedule(cart, stops) {
        if (!link) return;
        link.send({
          type: "schedule",
          payload: {
            seq: link.nextSeq(),
            cart,
            stops: stops.map(({ x, y, z, wait, n }) => ({
              x,
              y,
              z,
              wait,
              ...(n !== undefined ? { n } : {}),
            })),
          },
        });
      },
      cartVerb(verb, cell) {
        if (!link) return;
        link.send({ type: "interact", payload: { seq: link.nextSeq(), verb, ...cell } });
      },
      setHeads(heads) {
        // Every frame the scene says where heads are; a render only when something moved or changed.
        for (const [profileId, head] of Object.entries(heads)) {
          if (head.hearts === undefined) continue;
          const seen = heartsSeen.get(profileId);
          heartsSeen.set(profileId, head.hearts);
          if (seen !== undefined && seen !== head.hearts) showHearts(profileId);
        }
        if (!sameHeads(get().heads, heads)) set({ heads });
      },
    };
  });
}

/** The districts that formed or rose a level between two lists (v0.8, 5.8). */
export function districtNews(
  before: readonly DistrictView[],
  after: readonly DistrictView[],
): { kind: DistrictKind; level: number; formed: boolean; x: number; y: number; z: number }[] {
  const out: {
    kind: DistrictKind;
    level: number;
    formed: boolean;
    x: number;
    y: number;
    z: number;
  }[] = [];
  for (const one of after) {
    const was = before.find(
      (b) => b.x === one.x && b.y === one.y && b.z === one.z && b.kind === one.kind,
    );
    const old = was?.level ?? 0;
    if (one.level > old) {
      out.push({
        kind: one.kind,
        level: one.level,
        formed: old === 0,
        x: one.x,
        y: one.y,
        z: one.z,
      });
    }
  }
  return out;
}

/** A trend by name: a station's or a food group's (v0.8, 5.9). */
function trendName(trend: string): string {
  if (trend.startsWith("group.")) {
    const key = `ui.food.group.${trend.slice(6)}` as StringKey;
    return key in en ? en[key] : trend.slice(6);
  }
  const key = `te.${trend.replace(/^station\./, "")}.name` as StringKey;
  return key in en ? en[key] : trend;
}
