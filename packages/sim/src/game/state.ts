import type { BlueprintData, Ghost, OwnBlueprint } from "./blueprints";
import type { ProbedPiece } from "./signals";
import type { SpellOp } from "./spells";
import type {
  ProgramStep,
  CookNeed,
  ItemRef,
  JobKind,
  LivingTrait,
  Offer,
  Placement as HexPlacement,
  Puzzle,
  Spell,
} from "@azalea/content";
import type { Body, MoveInput } from "../movement";
import type { Grid } from "../world/grid";
import type { ItemStack, TileEntities, TileEntity } from "../world/tileEntities";
import type { ZoneBounds } from "../world/zone";

/**
 * The full live state of one world's simulation
 * (docs/20-milestone-v0.1-spec.md, 3.4). Immutable: every step returns a new
 * state that shares whatever did not change.
 */
export interface GameState {
  readonly tick: number;
  readonly zones: Readonly<Record<string, ZoneState>>;
  /** Characters that are in the world right now, by profile id. */
  readonly players: ReadonlyMap<string, Player>;
  /** Misses in a row for loot rolls that have a pity count, by "source>item". */
  readonly pity: Readonly<Record<string, number>>;
  /** Unlock flags of the world (docs/23-milestone-v0.2-spec.md, 3.1). */
  readonly flags: Readonly<Record<string, true>>;
  /** What the world has counted so far, by "kind" and "kind:id" ("crafted:item.rope"). */
  readonly counters: Readonly<Record<string, number>>;
  /** Different things the world has seen, by list ("harvested" holds species ids). */
  readonly seen: Readonly<Record<string, readonly string[]>>;
  /** Quests the world has completed. */
  readonly quests: Readonly<Record<string, QuestDone>>;
  /**
   * How far along each open quest is, one number for each objective. Worked
   * out from the rest of the state, so it is never saved.
   */
  readonly progress: Readonly<Record<string, readonly number[]>>;
  /** The calendar (v0.2 spec, 3.2). Day counts from 1, `tickOfDay` 0 is 6:00. */
  readonly clock: Clock;
  /** Today's weather, and the edge the drift comes from. */
  readonly weather: Weather;
  /** Counts that start again each morning (trade limits). */
  readonly daily: Readonly<Record<string, number>>;
  /** Petals open, 0 to 5. */
  readonly blooms: number;
  /** Assist mode, a world setting (6.8): bosses hit softer and wind up longer. */
  readonly assist: boolean;
  /** The profanity filter for chat and signs, a world setting the owner turns (call 26). On by default. */
  readonly filter: boolean;
  /** Land plots that were looked at or raised, by "px,py". */
  readonly plots: Readonly<Record<string, PlotState>>;
  /** The vote on sleeping through the night, while one is open (6.10). */
  readonly sleep: SleepState;
  /** Villagers who have moved in, by villager id (6.11). */
  readonly villagers: Readonly<Record<string, Villager>>;
  /** Stacks of each item the crates sold today, for the dip (v0.3, 6.9). Empty each morning. */
  readonly sold: Readonly<Record<string, number>>;
  /** What the crates paid characters who were away, given to them when they next come in. */
  readonly unpaid: Readonly<Record<string, Payout>>;
  /** Today's favors, drawn at 6:00 (docs/25-milestone-v0.4-spec.md, 5.4). */
  readonly requests: Requests;
  /** Community projects placed, by project id (5.6). */
  readonly projects: Readonly<Record<string, ProjectState>>;
  /** Orders open on the notice board (5.4), and the number the next one takes. */
  readonly orders: readonly Order[];
  /** Barn animals, by id (v0.4, 5.9 and 6.11). */
  readonly animals: Readonly<Record<string, Animal>>;
  readonly nextOrder: number;
  /** Today's festival, from 6:00 on its day until its hours end (5.14, 6.12). */
  readonly festival: FestivalState | null;
  /** The island rating, worked out at 6:00 (6.14). */
  readonly rating: IslandRating;
  /** The sky caravan docked today, with its stock (5.4). */
  readonly caravan: CaravanVisit | null;
  /** Where home is on the sky chart, and how many voyages have set off (v0.5, 3.1). */
  readonly sky: SkyState;
  /** Biome islands found, by island id (5.6). */
  readonly islands: Readonly<Record<string, IslandState>>;
  /** Drifting islands in the sky now (5.7). */
  readonly drifting: readonly Drifting[];
  /** Pins anyone in the world sees on the minimap and atlas (v0.6, call 44). */
  readonly pins: readonly MapPin[];
  /** Blueprints placed as ghosts on home (v0.6, 6.7). Missing: none. */
  readonly ghosts?: readonly Ghost[];
  /** Lasting rites that stand (v0.9, 5.2). Missing: none. */
  readonly rites?: readonly Rite[];
  /** Golems of the world (v0.9, 5.5, D-362). Missing: none. */
  readonly golems?: readonly Golem[];
  /** Brews anyone has made, and the hints kept (v0.7, 3.1, call 36). Missing: none yet. */
  readonly brewBook?: BrewBook;
  /** The day the Eclipse Tonic was last drunk (v0.7, 5.4). */
  readonly eclipseDay?: number;
  /** Everything donated to the museum, by item id (v0.8, 3.1, call 40). Missing: nothing yet. */
  readonly museum?: readonly string[];
  /** Canopy buds opened at the Azalea (v0.7, 6.10, D-270). Missing: none. */
  readonly buds?: number;
  /** The day each wild hive was last scooped, by bee species (v0.8, 5.3). */
  readonly wildHives?: Readonly<Record<string, number>>;
  /** The Rite of Gentle Rain under way: its day and the weather it covers (v0.7, 5.5). */
  readonly gentleRain?: GentleRain;
  /** The areas of the Rite of Seasons, where every season holds for crops (v0.7, 5.5). */
  readonly seasonAreas?: readonly SeasonArea[];
}

/** How a reagent of a cloudy brew sat against the recipe it was nearest (call 10). */
export type BrewMark = "right" | "moved" | "none";

/**
 * A cloudy try, kept in the brew book (v0.7, 6.4, D-252): its base, its
 * reagents in order with a mark for each, and whether the recipe it was
 * nearest takes more stirs, fewer or as many. One is kept for each recipe
 * nobody has made, the one with the most right; Juniper's reading of a brew
 * adds to it.
 */
export interface BrewHint {
  readonly recipe: string;
  readonly base: string;
  readonly slots: readonly string[];
  readonly marks: readonly BrewMark[];
  readonly stirs: "right" | "more" | "fewer";
}

export interface GentleRain {
  readonly day: number;
  readonly before: string;
}

export interface SeasonArea {
  readonly zone: string;
  readonly x: number;
  readonly y: number;
  readonly half: number;
  readonly untilDay: number;
}

export interface BrewBook {
  readonly known: readonly string[];
  readonly hints: readonly BrewHint[];
}

/** What a `pin` action does. */
export type PinOp =
  | {
      readonly kind: "add";
      readonly shared: boolean;
      readonly zone: string;
      readonly x: number;
      readonly y: number;
      readonly icon: number;
      readonly label: string;
    }
  | { readonly kind: "edit"; readonly id: string; readonly icon: number; readonly label: string }
  | { readonly kind: "remove"; readonly id: string };

/** A mark on the map: a cell of a zone, one of the pin icons and a label (v0.6, call 44). */
export interface MapPin {
  readonly id: string;
  readonly zone: string;
  readonly x: number;
  readonly y: number;
  /** One of the pin icons, from 0. */
  readonly icon: number;
  readonly label: string;
  /** Who set it down. */
  readonly by: string;
}

/** The world on the sky chart (v0.5, 3.1). Home sails in stage E. */
export interface SkyState {
  readonly region: string;
  /** Voyages ever set off, so each voyage zone has a name of its own. */
  readonly voyages: number;
  /** A voyage of home under way (v0.5, 6.6, D-190): it arrives at 6:00 on that calendar day. */
  readonly voyage?: { readonly to: string; readonly arriveDay: number };
  /** Marlow's sailing song, held for the next heading (5.1). */
  readonly song?: boolean;
}

/** A biome island the world has found (5.6). */
export interface IslandState {
  /** Picks its seeded spots (D-149), drawn once when it is found. */
  readonly seed: number;
  readonly waystone: boolean;
  readonly bossSoothed: boolean;
  /** What it counts that is not kept elsewhere: landmarks reached, relics held ("landmark:id"). */
  readonly found: readonly string[];
}

/** A drifting island (5.7): made from its kind and seed, gone at 6:00 on `leavesDay`. */
export interface Drifting {
  readonly id: string;
  readonly kind: string;
  readonly seed: number;
  readonly region: string;
  readonly leavesDay: number;
}

/** Where a sky-boat goes (5.5). */
export type Destination =
  | { readonly kind: "home" }
  | { readonly kind: "island"; readonly id: string }
  | { readonly kind: "drift"; readonly id: string };

/** A dock a boat belongs to, so it sails back there. */
export interface DockSpot extends Cell {
  readonly zoneId: string;
}

/** A sky-boat voyage under way (5.5, 6.5): the boat sails forward, the helmsman steers. */
export interface VoyageState {
  readonly to: Destination;
  /** The region whose drift pockets it sails through. */
  readonly region: string;
  /** Aboard, the helmsman first. */
  readonly riders: readonly string[];
  /** The boat: across the strip and how far along it, in tiles. */
  readonly x: number;
  readonly at: number;
  readonly length: number;
  /** -1 to 1, from the helmsman's stick. */
  readonly steer: number;
  readonly clouds: readonly {
    readonly x: number;
    readonly at: number;
    readonly w: number;
    readonly len: number;
  }[];
  readonly pockets: readonly { readonly x: number; readonly at: number }[];
  /** Pockets already caught, by index. */
  readonly caught: readonly number[];
  /** The dock the boat belongs to. */
  readonly home: DockSpot | null;
}

/** A festival under way (6.12): who came, which games were played, the hunt while it runs. */
export interface FestivalState {
  readonly id: string;
  /** The day it is on. */
  readonly day: number;
  /** Characters who were on the island during its hours. */
  readonly joined: readonly string[];
  /** The games played, by index. */
  readonly done: readonly number[];
  readonly hunt: HuntState | null;
  /** Hollow Eve's maze while it stands (v0.9, 5.10): the hay laid and its prize chest. */
  readonly maze?: MazeState;
}

/** The hay Hollow Eve laid, only in empty cells, and the chest at its middle (v0.9, 5.10). */
export interface MazeState {
  readonly cells: readonly (readonly [number, number, number])[];
  readonly chest: readonly [number, number, number] | null;
}

/** The seed hunt while it runs (5.14): its game, when it ends and the pods each character found. */
export interface HuntState {
  readonly game: number;
  readonly endsAtTick: number;
  readonly found: Readonly<Record<string, number>>;
}

/** The parts of the island rating (6.14). */
export type RatingPart = "villagers" | "happiness" | "decor" | "greenery" | "tidiness" | "projects";

/** The island rating (6.14): each part from 0 to 1, and the stars, in half stars. */
export interface IslandRating {
  readonly stars: number;
  readonly parts: Readonly<Record<RatingPart, number>>;
}

/** The caravan docked today (5.4): its trades, drawn at 6:00. */
export interface CaravanVisit {
  readonly id: string;
  readonly day: number;
  readonly trades: readonly string[];
}

/** One place of a festival game (5.14): a character or a villager, the score and the prize won (-1 for none). */
export interface FestivalPlace {
  readonly profileId?: string;
  readonly villager?: string;
  readonly score: number;
  readonly prize: number;
}

/**
 * A community project placed as a site (5.6, 6.6). Amounts are its needs times
 * `mul`, fixed when it was placed (acceptance 169). `given` counts items and
 * fluids (in millibuckets) by id. Full, it opens at the next 6:00, and then
 * it is done.
 */
/**
 * A villager's job (6.7): what kind, the cell it works on (a farmland, a
 * machine, water or sky), the chest it works from and into, and whether it
 * waits on that chest (full, or empty of what it needs).
 */
export interface Job {
  readonly kind: JobKind;
  readonly site: Cell;
  readonly chest: Cell;
  readonly waiting: "full" | "empty" | null;
  /** A cafe job's role: serving guests or cooking the menu (v0.8, call 38). */
  readonly role?: CafeRole;
}

/** What a villager staffed at a cafe does (v0.8, call 38). */
export type CafeRole = "server" | "cook";

/** Why a wallet changed (6.9, 5.4, 5.17, 5.18). */
export type WalletReason =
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

/**
 * What a service works on (5.17): a bag slot or a weapon slot, a cell (a
 * farmland, a chest, a new origin), an item wanted, a plot, or a project.
 */
export interface ServiceUse {
  readonly service: string;
  readonly slot?: number | undefined;
  readonly weaponSlot?: number | undefined;
  /** A worn armor slot: hat, top or boots (Rowan's reset, v0.9, 5.2). */
  readonly armorSlot?: number | undefined;
  readonly cell?: Cell | undefined;
  readonly item?: string | undefined;
  readonly plot?:
    { readonly px: number; readonly py: number; readonly feature: string } | undefined;
  readonly project?: string | undefined;
  readonly rotation?: number | undefined;
  /** A research entry, for Quill's hint (v0.7, 5.1). */
  readonly entry?: string | undefined;
  /** Two aspects, for Quill's trade of points (v0.7, 5.1). */
  readonly trade?: { readonly from: string; readonly to: string } | undefined;
  /** An enchant of the piece brought, for Wick to lift (v0.7, 5.1). */
  readonly enchant?: string | undefined;
  /** A workshop line, for Brie's set a ledger (v0.8, 5.7). */
  readonly line?: string | undefined;
  /** A second bag slot: where Sable moves a spell to (v0.9, 5.7). */
  readonly to?: number | undefined;
}

export interface ProjectState {
  readonly at: Cell;
  readonly rotation: number;
  readonly mul: number;
  readonly given: Readonly<Record<string, number>>;
  readonly full: boolean;
  readonly done: boolean;
}

/**
 * An order on the notice board (5.4): so many of an item by the end of
 * `lastDay`. What each character gave is paid for when it closes, full or not.
 */
export interface Order {
  readonly id: number;
  readonly item: string;
  readonly count: number;
  readonly lastDay: number;
  readonly given: Readonly<Record<string, number>>;
}

/** The day's requests. A new day replaces them, done or not, with no penalty (5.4). */
export interface Requests {
  readonly day: number;
  readonly list: readonly DailyRequest[];
}

/** One favor a villager asks of the whole world: hand over what it names in a talk. */
export interface DailyRequest {
  readonly villager: string;
  readonly kind: "bring" | "cook" | "catch" | "craft";
  readonly ref: ItemRef;
  readonly count: number;
  /** Who handed it over, or null while it is open. */
  readonly doneBy: string | null;
}

/** One character's friendship with one villager (5.2). Points never go down. */
export interface Friendship {
  readonly points: number;
  /** The last day this character talked to them. */
  readonly talkedDay: number;
  /** The week of `gifts`, and how many gifts were given in it. */
  readonly giftWeek: number;
  readonly gifts: number;
  /** Heart scenes seen to their end. */
  readonly scenes: readonly string[];
}

/** One line of a crate's payout: what sold, how many, and for how much. */
export interface PayoutLine {
  readonly item: string;
  readonly count: number;
  readonly pels: number;
}

/** What the crates paid one character. */
export interface Payout {
  readonly pels: number;
  readonly lines: readonly PayoutLine[];
  /** Merit an order paid while they were away (5.4), given when they come in. */
  readonly merit?: number;
}

/**
 * Where a line lands: a pond (water) or the clouds past the island's edge
 * (6.8), or the void past it at night with a void lure (v0.8, 5.12).
 */
export type FishPlace = "pond" | "cloud" | "void";

/**
 * A line in the water (6.8). Never saved: leaving, moving away or putting
 * the rod down ends it, and nothing is lost.
 */
export interface FishingState {
  readonly state: "waiting" | "bite" | "reeling";
  /** Where the bobber floats. */
  readonly at: Cell;
  readonly place: FishPlace;
  /** The fish that will bite, or null when the line brings up junk. */
  readonly fish: string | null;
  readonly junk: string | null;
  readonly bait: boolean;
  readonly biteAtTick: number;
  /** While it bites: the last tick a hook counts. */
  readonly hookUntilTick: number;
  /** While reeling: when the marker set off, and the score so far. */
  readonly reelStartTick: number;
  /** Where the reel's zone starts on the bar, 0 to 1, drawn at the hook. */
  readonly zoneFrom: number;
  readonly hits: number;
  readonly misses: number;
  /** Cast with easy minigames on: the hook window, the tap window and the zone are wider. */
  readonly easy: boolean;
}

/** Where a villager is headed: a spot of their schedule (6.2). */
export type VillagerGoal = "home" | "plaza" | "work" | "cafe" | "tavern" | "friend" | "bed";

/** One cell of a villager's walk, with the height of its floor in half layers. */
export interface PathStep {
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/** A villager who lives in the world (docs/23-milestone-v0.2-spec.md, 3.1 and 6.11). */
export interface Villager {
  readonly arrivedOnDay: number;
  /** The bed of their home, or null while they wait for one at the Azalea. */
  readonly home: Cell | null;
  readonly pos: { readonly x: number; readonly y: number; readonly h: number };
  readonly goal: VillagerGoal;
  /** Which way they look. Never saved. */
  readonly facing: "down" | "up" | "left" | "right";
  /** The cells still to walk, or null when there is no plan yet. Never saved. */
  readonly path: readonly PathStep[] | null;
  /** True while they lie in their bed. */
  readonly asleep: boolean;
  /** 0 to 100, worked out each morning (6.2). */
  readonly happiness: number;
  /** The last day someone gave them a favorite dish, 0 for never. */
  readonly fedDay: number;
  /** The last week anyone gave them a gift, -1 for never. */
  readonly giftedWeek: number;
  /** A heart scene playing for one player (6.3). Never saved. */
  readonly scene: ScenePlay | null;
  /** The player they are along with as a companion (call 40). Never saved. */
  readonly companionOf: string | null;
  /** Worn out: they rest at home and can come along again from this day's 6:00. Never saved. */
  readonly restsUntilDay: number;
  /** Their job from the job board (6.7), or null. */
  readonly job: Job | null;
  /**
   * v0.8 (call 35): job steps worked, which level the job, and the tool given
   * for level 4 (kept until the job changes kind). Missing: none yet.
   */
  readonly work?: { readonly steps: number; readonly tool?: ItemStack };
  /** Tally's thanks kept for each character, in Pels with fractions (5.18). Empty for everyone else. */
  readonly purse: Readonly<Record<string, number>>;
  /** A train they are taking toward their goal (v0.6, 6.9). Never saved. */
  readonly ride?: VillagerRide;
  /** The goal they already rode toward (or stopped waiting for), so they walk the rest. Never saved. */
  readonly rode?: VillagerGoal;
}

/** A villager's ride (6.9): the line, where they board and get off, the seat they hold. */
export interface VillagerRide {
  /** The id of the Spark engine whose schedule is the line. */
  readonly line: number;
  readonly at: Cell;
  readonly to: Cell;
  /** Where they wait beside the first station, and stand beside the second. */
  readonly board: PathStep;
  readonly off: PathStep;
  /** The cart they sit in, once aboard. */
  readonly cart?: number;
  /** The tick they began to wait. */
  readonly since: number;
}

/** A character's familiars (v0.9, 5.5, D-364): those bound, and the one beside them. */
export interface FamiliarsState {
  readonly bound: readonly string[];
  readonly active: string | null;
}

/** What a familiar's trick found (5.5): a spot, an aspect or an item, or nothing. */
export interface TrickFound {
  readonly trick: string;
  readonly at?: { readonly x: number; readonly y: number } | undefined;
  readonly aspect?: string | undefined;
  readonly item?: string | undefined;
}

/** A character's pet (5.9): its kind, the name it was given (empty for none) and the pup's bag. */
export interface PetState {
  readonly species: string;
  readonly name: string;
  readonly bag: readonly (ItemStack | null)[];
}

/** A barn animal (5.9): where it lives and stands, how fond it is, and what it has made. */
export interface Animal {
  readonly id: string;
  readonly def: string;
  readonly zoneId: string;
  /** Its barn, named by the feeder's cell. */
  readonly barn: Cell;
  readonly pos: { readonly x: number; readonly y: number; readonly h: number };
  /** 0 to 100: petted days make its products better. */
  readonly affection: number;
  /** The last day it ate, and the last day it was petted. 0 for never. */
  readonly fedDay: number;
  readonly pettedDay: number;
  /** The day it last made its product, or moved in. */
  readonly madeDay: number;
  /** A product waiting to be picked up. */
  readonly ready: ItemStack | null;
  /** The Rancher's capstone: its next 6:00 makes its product with three stars (v0.7, 6.1). */
  readonly golden?: true;
  /** What the last petting does to its affection the next morning: the petter's Husbandry (6.10). */
  readonly pettedMul?: number;
  /** The tick of its next step around the barn. */
  readonly moveAt: number;
  /** Out in its pen: the barn cell it hopped out from, to go back to. Null inside. */
  readonly out: Cell | null;
  /** Its genes (v0.8, 5.4, call 29); none reads as all 1 and the plain coat. */
  readonly genes?: AnimalGenes;
  /** The day it was given its love item, the day it last had a baby, and until when it is young. */
  readonly lovedDay?: number;
  readonly bredDay?: number;
  readonly youngUntil?: number;
  /** The Rancher's Golden morning: its next baby gets one more on every stat (v0.8, call 44). */
  readonly sureTrait?: true;
}

/** An animal's genes (call 29): three stats of 1 to 5 and its coat, an index into its def's coats. */
export interface AnimalGenes {
  readonly yield: number;
  readonly speed: number;
  readonly temperament: number;
  readonly coat: number;
}

/** A heart scene under way: whose, which, the step it is on and when that step ends. */
export interface ScenePlay {
  readonly profileId: string;
  readonly scene: string;
  readonly step: number;
  readonly untilTick: number;
  /** Where the player stood when it began: they may stay there or follow the villager. */
  readonly from: { readonly x: number; readonly y: number };
}

/** A land plot of the home zone (docs/23-milestone-v0.2-spec.md, 3.1). */
export interface PlotState {
  readonly raised: boolean;
  readonly feature?: string;
  /** The features drawn for it the first time someone looked. */
  readonly offer?: readonly string[];
}

export interface Clock {
  readonly day: number;
  readonly tickOfDay: number;
}

/** How hard the wind blows today (v0.5, 5.2): it turns windmills. */
export type Wind = "calm" | "breeze" | "windy" | "gale";

export interface Weather {
  readonly today: string;
  readonly current: number;
  /** Today's wind. Absent in a world from before v0.5, read as the weather's own. */
  readonly wind?: Wind;
  /**
   * The days ahead, tomorrow first, while a weather vane stands (5.2). The
   * morning takes the first as its weather and rolls one more at the end.
   */
  readonly forecast?: readonly { readonly weather: string; readonly wind: Wind }[];
}

export interface SleepState {
  /** The open vote: when it ends, and how many were in bed when everyone was last told. */
  readonly vote: { readonly endsAtTick: number; readonly sleepers: number } | null;
  /** Someone said "Stay up". No new vote until someone lies down again. */
  readonly stayUp: boolean;
}

/** What a catch-up did, for the "while you were away" note (6.3). */
export interface CatchUpSummary {
  /** Growth stages gained, by species. */
  readonly grown: Readonly<Record<string, number>>;
  readonly trees: number;
  /** Items machines made, by item. */
  readonly made: Readonly<Record<string, number>>;
  /** Items generators caught, by item. */
  readonly caught: Readonly<Record<string, number>>;
  readonly rainMb: number;
}

export interface QuestDone {
  readonly doneOnDay: number;
}

export interface SkillState {
  readonly level: number;
  /** XP gathered toward the next level. */
  readonly xp: number;
}

/** A modifier a character holds until a tick (woozy, a meal's buff). */
export interface HeldModifier {
  readonly id: string;
  readonly untilTick: number;
  /** Set on a buff from food: a new meal replaces every meal buff, a drink every drink buff. */
  readonly from?: "meal" | "drink" | "dessert" | "feast" | "eddy" | "potion" | "elixir" | "charm";
}

/**
 * An Eddy run under way (v0.5, 5.10, 6.8), on its arena zone. Never saved:
 * each wave is paid as it ends, so a restart takes nothing (3.3).
 */
export interface EddyRun {
  readonly eddy: string;
  readonly depth: number;
  /** 0 while friends gather at the stone, then the wave being fought. */
  readonly wave: number;
  /** When wave 1 begins (while gathering), or when the wave in play runs out. */
  readonly untilTick: number;
  /** When the wave in play began. */
  readonly sinceTick: number;
  /** Everyone who came in, in order. */
  readonly players: readonly string[];
  /** Boons on offer, by player: picked one at a time, any time in the run. */
  readonly offers: Readonly<Record<string, readonly (readonly string[])[]>>;
  /** Tokens paid so far this run, by player. */
  readonly tokens: Readonly<Record<string, number>>;
  /** The islet zone the run started from, where its players go back to. */
  readonly islet: string;
}

export interface ZoneState {
  readonly template: string;
  readonly bounds: ZoneBounds;
  readonly spawn: { readonly x: number; readonly y: number; readonly h: number };
  readonly grid: Grid;
  readonly tileEntities: TileEntities;
  /** Ordered by `atTick`, then by when they were scheduled. */
  readonly events: readonly ScheduledEvent[];
  readonly drops: readonly Drop[];
  readonly nextDropId: number;
  /** Things that are part-way broken, by cell key. */
  readonly breaking: ReadonlyMap<string, BreakProgress>;
  /**
   * The tick a zone froze at when its last player left it (D-110). Nothing in
   * it runs until someone comes back, and then its timers wait out the gap.
   * The home zone never freezes.
   */
  readonly pausedAt?: number;
  /** Creatures and what weapons left behind (v0.4, 6.8). Never saved. */
  readonly combat?: ZoneCombat;
  /** A dungeon island's progress (6.9): saved, and never reset (D-095). */
  readonly dungeon?: DungeonState;
  /** Carts on the zone's track (5.4, D-160). Saved, riders excepted. */
  readonly carts?: readonly Cart[];
  readonly nextCartId?: number;
  /** Bugs out near its players (v0.8, 5.11). Never saved, gone when it freezes. */
  readonly bugs?: readonly Bug[];
  readonly nextBugId?: number;
  /** Winders turning an engine right now, by cell key: they draw Torque while they wind. */
  readonly winding?: readonly string[];
  /** The biome island this zone is (v0.5, 3.2). */
  readonly island?: string;
  /** The drifting island this zone is, by its id in `drifting`. */
  readonly drift?: string;
  /** The voyage this zone is a strip of sky for. */
  readonly voyage?: VoyageState;
  /** The Eddy run this zone is the arena of. */
  readonly eddy?: EddyRun;
}

/** What a player does with a sky-boat (v0.5, 5.5, 7.1). */
/** What a player does with the Eddy (5.10): start a run at a depth, or pick an offered boon. */
export type EddyOp =
  | { readonly kind: "start"; readonly depth: number }
  | { readonly kind: "boon"; readonly boon: string };

export type BoatOp =
  | { readonly op: "board"; readonly x: number; readonly y: number; readonly z: number }
  | { readonly op: "leave" }
  | { readonly op: "set"; readonly to: Destination };

/** What a player does with a cart (5.4, 7.1). */
export type CartOp =
  | { readonly op: "board"; readonly cart: number }
  | { readonly op: "leave" }
  | { readonly op: "couple"; readonly cart: number; readonly other: number }
  | { readonly op: "uncouple"; readonly cart: number }
  | { readonly op: "drive"; readonly throttle: number }
  | { readonly op: "push"; readonly cart: number };

/**
 * A cart on track (5.4): the cell it is in, the side it came in by and how
 * far along its path through the cell it is (0 at that side, 1 at the side it
 * leaves by). An engine keeps its spring's wind and its driver's throttle.
 */
export interface Cart {
  readonly id: number;
  /** The cart item it was set down from, which names its kind. */
  readonly item: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly from: "n" | "e" | "s" | "w";
  readonly t: number;
  /** Tiles a second. */
  readonly speed: number;
  readonly wind: number;
  /** The cart coupled behind this one, or null. */
  readonly behind: number | null;
  readonly slots: readonly (ItemStack | null)[];
  /** Who rides, the driver first. Never saved: riders stand beside their cart on load. */
  readonly riders: readonly string[];
  /** The driver's lever: 1 forward, -1 back, 0 neither. */
  readonly throttle: number;
  /** A Spark engine's battery, in SP (v0.6, 5.7). */
  readonly charge?: number;
  /** A Spark engine's schedule, the stop it heads for and its wait there (6.8). */
  readonly schedule?: readonly Stop[];
  readonly stop?: number;
  readonly waiting?: { readonly since: number; readonly go?: true };
  /** Why a driverless train stands: at its stop, a red signal, no charge, no way there. */
  readonly why?: "stop" | "signal" | "charge" | "path";
}

/** One stop of a schedule (v0.6, 5.7): a station's cell and what to wait for there. */
export interface Stop {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly wait: "full" | "empty" | "time" | "signal" | "seconds";
  /** The hour for `time`, the seconds for `seconds`. */
  readonly n?: number;
}

/** A spot in a zone, feet in half layers. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/**
 * What a group has done in a dungeon (6.9). Doors, chests and mural stones
 * keep whether they are open in their own state; this holds the rest.
 */
/** What a sling's seed did where it stopped. */
export type SlingHit =
  | "bell"
  | "socket"
  | "pod"
  | "vent"
  | "unplug"
  | "gate"
  | "creature"
  | "planted"
  | "fruit"
  | "brazier"
  | "moss"
  | "bramble"
  | "cap"
  | "pillar"
  // The Charge Glove (6.11): a socket powered, a pylon cut, a machine stunned or powered.
  | "powered"
  | "pylon"
  | "stunned"
  | "machine"
  // The Phial Sling (v0.7, 5.10): a lock, a strand, a crystal cracked; at home a crop grown, farmland watered.
  | "lock"
  | "strand"
  | "cracked"
  | "grew"
  | "watered"
  // A shot of Light at home left a lamp (D-268).
  | "lamp"
  // The Bellows (v0.8, 5.15): pollen on a seed lock, smoke on a comb ward.
  | "pollen"
  | "smoke"
  // The Starbeam Lens (v0.9, 5.8): a star socket charged, a mirror turned, a lightwell's crystal grown.
  | "star"
  | "mirror"
  | "lightwell"
  | null;

export interface DungeonState {
  readonly id: string;
  /** Rooms whose creatures were all soothed: they never come back (D-095). */
  readonly cleared: readonly string[];
  /** Rooms whose puzzle is solved: for good (row 7b, D-095). */
  readonly solved: readonly string[];
  /** Rooms that already handed out what their puzzle gives (blocks for plates, planks for a bridge). */
  readonly given: readonly string[];
  /** Small keys the group holds, by floor: anyone may use them (call 46). */
  readonly keys: Readonly<Record<string, number>>;
  readonly keeperKey: boolean;
  /** Shortcuts opened, by their pair. */
  readonly shortcuts: readonly string[];
  /** Mural fragments found. */
  readonly murals: readonly number[];
  /** The last rest each character touched here: where they wake when down (call 47). */
  readonly rests: Readonly<Record<string, Spot>>;
  /** Where each character came into the room they are in: a fall into a chasm puts them back there. */
  readonly entries: Readonly<Record<string, Spot & { readonly room: string }>>;
  /** Bosses soothed here, by creature: they never come back (D-107). */
  readonly soothed: readonly string[];
  /** Who has had what a soothed boss gives, by creature: each character once (row 7c, D-115). */
  readonly thanked: Readonly<Record<string, readonly string[]>>;
  /** The day the island's creatures last came back, once its Keeper is soothed (D-095). */
  readonly restockDay: number;
}

export type EventKind =
  | "grow"
  | "leafDecay"
  | "idle"
  | "accumulatorDone"
  | "activityDone"
  | "grassSpread"
  | "sprout"
  | "gift"
  | "processDone"
  | "generate"
  | "ripen"
  | "planterDone"
  | "nap"
  | "ritual"
  | "cookDone"
  | "job"
  /** A cafe's next guest, or a guest who has waited long enough (v0.4, 5.7). */
  | "cafe"
  /** A Torque network looks again: a crank stops, a flywheel fills or runs out (v0.5, 6.1). */
  | "torque"
  /** A belt moves the item at its front on (6.2). */
  | "belt"
  /** A funnel out of a container puts a stack on the belt in front of it (6.2). */
  | "funnel"
  /** A contraption's move ends, or a move held up by a player looks again (v0.5, 6.3). */
  | "contraption"
  /** A Spark network looks again: a capacitor full or empty, a stirling's fuel burnt (v0.6, 6.1). */
  | "spark"
  /** An extractor pulls its next stack (v0.6, 6.4). */
  | "extract"
  /** A stack in a duct arrives, or tries again (6.4). */
  | "duct"
  /** A pump puts its next water into its pipes (6.4). */
  | "pump"
  /** A deployer, harvester arm or mechanical crafter works (v0.6, 5.3). */
  | "arm"
  /** A zone's signal pass, once a second (v0.6, 6.5). */
  | "signals"
  /**
   * A Nectar network looks again (v0.7, 6.2): its stores full or empty, an
   * Emberpetal's fuel burnt, a Sweet Tooth's dish eaten; or a Purifying Daisy's turn.
   */
  | "nectar"
  /** A cauldron's brew settles, 2 s after its last stir (v0.7, 6.4). */
  | "brew"
  /** A second of a ritual at its altar (v0.7, 6.6). */
  | "rite"
  /** A warded door looks again whether to shut (v0.7, 5.6, D-262). */
  | "ward"
  /** Crop sticks look at their ripe neighbors (v0.8, 6.1). */
  | "sticks"
  | "phantom"
  | "hive"
  /** A sap tap drips or a Hearth Totem gives, each game hour (v0.9, 5.2). */
  | "vitality"
  /** A Font's orb pours into its binder's Wellspring, each second (5.2). */
  | "font"
  /** A collector crystal sends its hour's Starlight along its beam (v0.9, 5.3). */
  | "starlight"
  | "rune"
  | "turret"
  /** A golem's next step of work, or its rest (v0.9, 6.5). */
  | "golem"
  /** A Nectar Dynamo moves its second of Nectar (v0.9, 5.6). */
  | "dynamo";

/** Something due at a tick. Keys are unique per zone: scheduling a key again replaces it. */
export interface ScheduledEvent {
  readonly atTick: number;
  readonly key: string;
  readonly kind: EventKind;
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly profileId?: string;
  /** The villager a job event is for (6.7). */
  readonly villager?: string;
  /** The golem a golem event is for (v0.9, 6.5). */
  readonly golem?: string;
}

export interface BreakProgress {
  /** 0 to 1. At 1 the target breaks. */
  readonly progress: number;
  readonly lastTouchedTick: number;
}

/** An item floating in the world. */
/** A lasting rite round a Master Stone (v0.9, 5.2): its stone, its kind, its starter, paused or not. */
export interface Rite {
  readonly zone: string;
  readonly at: Cell;
  readonly kind: string;
  readonly by: string;
  readonly paused: boolean;
}

/** Why a golem rests at its bench (5.5, synced). */
export type GolemWhy = "no_path" | "no_power" | "full" | "empty" | "nothing" | "asleep";

/** What a golem walks to do next (6.5). */
export interface GolemTask {
  readonly kind: "work" | "take" | "put" | "go";
  readonly cell: Cell;
  /** A program's take: the item and how many (D-363). */
  readonly item?: string | undefined;
  readonly count?: number | undefined;
  /** Where it stands when it gets there. */
  readonly stand: { readonly x: number; readonly y: number; readonly h: number };
}

/** A golem (v0.9, 5.5, D-362): a body and a core on a bench, working its flags' area. */
export interface Golem {
  readonly id: string;
  /** Who set it on the bench: a Vitality core draws from their Wellspring. */
  readonly by: string;
  readonly body: string;
  readonly job: string;
  readonly power: string;
  readonly zone: string;
  readonly bench: Cell;
  readonly flags: readonly Cell[];
  readonly take: readonly Cell[];
  readonly put: readonly Cell[];
  /** What it carries, one slot a stack its body holds. */
  readonly carry: readonly (ItemStack | null)[];
  /** Where it stands, in half layers. */
  readonly at: { readonly x: number; readonly y: number; readonly h: number };
  readonly task?: GolemTask | undefined;
  /** Steps of work done, for its job level. */
  readonly steps: number;
  readonly why?: GolemWhy | undefined;
  /** A craft golem's workbench recipe (D-363). */
  readonly recipe?: string | undefined;
  /** The program card it holds, and the step it is on (call 37, D-363). */
  readonly card?: ItemStack | undefined;
  readonly pc?: number | undefined;
  /** A guard worn out in a fight rests until the next day (D-363). */
  readonly wornDay?: number | undefined;
  /** Wound by Otis, it works twice as fast until this tick (v0.9, 5.7, D-370). */
  readonly woundUntil?: number | undefined;
}

export interface Drop {
  readonly id: number;
  readonly stack: ItemStack;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly despawnAtTick: number;
  /** The player who dropped it cannot take it back until this tick. */
  readonly heldFrom?: { readonly profileId: string; readonly untilTick: number };
  /** Only this player can take it: a creature's drop is rolled for each player (6.8). */
  readonly for?: string;
}

export type Activity =
  | {
      readonly kind: "craft";
      readonly recipe: string;
      readonly count: number;
      readonly endsAtTick: number;
      /** A magic flower made of petals that all carry one mutation keeps it (v0.7, 5.3). */
      readonly mutation?: string;
    }
  | { readonly kind: "fill"; readonly slot: number; readonly endsAtTick: number }
  /** Working a station by hand (a sieve). What went in is already spent. */
  | ({ readonly kind: "work"; readonly recipe: string; readonly endsAtTick: number } & Cell);

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** How a character fights (D-151). */
export type CombatMode = "auto" | "manual";

export interface Player {
  /** Wearing a costume: an outfit past the starting ones, or a dye (Hollow Eve, v0.9 5.10). */
  readonly costume?: boolean;
  readonly profileId: string;
  readonly zoneId: string;
  readonly body: Body;
  /** 36 slots: 0 to 8 are the hotbar, 9 to 35 the bag. */
  readonly inventory: readonly (ItemStack | null)[];
  /** The held hotbar slot, 0 to 8. */
  readonly selected: number;
  readonly activity: Activity | null;
  /** What this player is breaking right now. */
  readonly breaking: Cell | null;
  /** The container this player has open. */
  readonly open: Cell | null;
  /** Skills that have been used. One that is missing is at level 1. */
  readonly skills: Readonly<Record<string, SkillState>>;
  readonly modifiers: readonly HeldModifier[];
  /** Quests whose rewards this character has taken. */
  readonly claimed: readonly string[];
  /** Quests pinned to the HUD. */
  readonly pins: readonly string[];
  /** This character's own marks on the map (v0.6, call 44). */
  readonly mapPins: readonly MapPin[];
  /** The blueprints this character keeps (v0.6, 6.7). Missing: none. */
  readonly blueprints?: readonly OwnBlueprint[];
  /** Where this character sleeps, and whether it ever has (stage C). */
  readonly bed: Cell | null;
  readonly hasSlept: boolean;
  /** The bed this character lies in right now, and since when. Never saved. */
  readonly lying: (Cell & { readonly sinceTick: number }) | null;
  /** The seat this character sits on right now, and since when. Never saved (6.10). */
  readonly sitting: (Cell & { readonly sinceTick: number }) | null;
  /**
   * A contraption this character rides (v0.5, 6.3): its base, and the move
   * from where they stood to where they get off. Never saved.
   */
  readonly riding?: {
    /** The contraption's base, or null for a zipline, which ends at `endTick`. */
    readonly base: Cell | null;
    readonly from: Spot;
    readonly to: Spot;
    readonly startTick: number;
    readonly endTick: number;
  };
  /**
   * The sky-boat this character sat down in, at its dock (v0.5, 5.5): the
   * first aboard is the helmsman. On a voyage the voyage keeps its riders.
   * Never saved.
   */
  readonly aboard?: Cell & { readonly since: number };
  /** A weapon lent by an Eddy boon (5.10): it fights beside the others until the run ends. Never saved. */
  readonly borrowed?: string;
  /** Where the Wayfarer's compass last pointed for this character (D-247). Never saved. */
  readonly compass?: { readonly x: number; readonly y: number };
  /** The tick the Charge Glove last powered a machine at home (6.11). Never saved. */
  readonly gloveAt?: number;
  /** Throws of the glove that powered a machine since `gloveAt` (the battery belt, 5.9). Never saved. */
  readonly gloveShots?: number;
  /** Health points, `hpPerHeart` a heart. Food heals them, nothing lowers them yet (D-087). */
  readonly health: number;
  readonly maxHearts: number;
  /** The wallet (D-080). */
  readonly pels: number;
  /** Every distinct dish eaten, in order. */
  readonly journal: readonly string[];
  /** Dishes this character has cooked, named and plain, in the order they were found (6.7). */
  readonly cookbook: readonly string[];
  /** True once a backpack is worn: 9 more slots. */
  readonly backpack: boolean;
  /** The upgrade cards in the worn backpack (v0.6, call 45), a slot each. */
  readonly backpackCards?: readonly (ItemStack | null)[];
  /** The best size caught of each fish, in centimeters, by fish id (the catch log, 5.7). */
  readonly catches: Readonly<Record<string, number>>;
  /** Casts made on `castDay`: the first few of a day never bring up junk. */
  readonly casts: { readonly day: number; readonly count: number };
  /** A line in the water, or null. Never saved. */
  readonly fishing: FishingState | null;
  /** Easy minigames: every window and zone `easyMul` times wider (D-079). A client setting, never saved. */
  readonly easy: boolean;
  /**
   * Remapped keys and buttons (12), kept with the character as the client
   * sent them. No rule reads them: the protocol checks their shape.
   */
  readonly bindings: Readonly<Record<string, string>>;
  /** A craft minigame under way (6.10), or null. Never saved. */
  readonly craftGame: CraftGame | null;
  /**
   * The player's own last placements, oldest first, for undo (6.12). At most
   * `buildMode.undoDepth`. Never saved. A cell that changes after it was
   * placed leaves the list.
   */
  readonly placed: readonly Placement[];
  /** Friendship with each villager met (v0.4, 5.2). */
  readonly friendship: Readonly<Record<string, Friendship>>;
  /** Steps of each villager's story this character has claimed (5.3). */
  readonly chains: Readonly<Record<string, number>>;
  /**
   * Where weapons aim: the way the character last walked, or in manual mode
   * where the player points (v0.4, D-151). Never saved.
   */
  readonly aim: Aim;
  /** Auto-attack, or aim and attack by hand (D-151). Saved. */
  readonly combatMode: CombatMode;
  /** Manual mode: weapons are out, so the primary action attacks. Never saved. */
  readonly drawn: boolean;
  /** Manual mode: attack is held on the last input. Never saved. */
  readonly attacking: boolean;
  /** Weapon slots (D-071): how many are open depends on the Blooms. Saved. */
  readonly weapons: readonly (ItemStack | null)[];
  /** Accessory slots (call 10). Saved. */
  readonly accessories: readonly (ItemStack | null)[];
  /** Armor slots (v0.7, 5.8): hat, top, boots. Saved. Never drawn on the character (D-240). */
  readonly armor: readonly (ItemStack | null)[];
  /** v0.7: moves on with every enchant taken, so the lectern's offers change only then (D-238). Saved. */
  readonly enchantSeed?: number;
  /** Statuses a hit left (5.11). Never saved. */
  readonly statuses: readonly HeldStatus[];
  /** Cooldowns, safety after a hit, and being down (6.8). Never saved. */
  readonly combat: CombatState;
  /** Merit to spend on licenses (v0.4, 5.5), and all the Merit ever earned. */
  readonly merit: number;
  readonly meritEarned: number;
  /** Today's three daily milestones (5.5). */
  readonly milestones: Milestones;
  /** Lifetime milestones reached. */
  readonly lifetime: readonly string[];
  /** Licenses bought, by license id. */
  readonly licenses: readonly string[];
  /** The character's own locker, the same from every locker block (3.1). */
  readonly locker: readonly (ItemStack | null)[];
  /** The character's pet (v0.4, call 24), chosen once, with the pup's bag. Saved. */
  readonly pet: PetState | null;
  /** Where the pet stands, or null while it waits (a dungeon). Never saved. */
  readonly petAt: { readonly x: number; readonly y: number; readonly h: number } | null;
  /** True while the pup's bag is open in place of a chest. Never saved. */
  readonly petOpen: boolean;
  /** v0.9: the familiars bound and the one beside them (5.5, D-364). Saved. Absent is none. */
  readonly familiars?: FamiliarsState;
  /** v0.7: the callings tried, each with its rank, and the one active (5.1). Saved. Absent is none. */
  readonly callings?: CallingsState;
  /** v0.8: cooks of each named recipe (5.6), saved. Absent is none. */
  readonly mastery?: Readonly<Record<string, number>>;
  /** The codex entries this character has found (v0.8, 5.10, call 39). Missing: none yet. */
  readonly codex?: readonly string[];
  /** v0.8: a signature name per mastered recipe (5.6), saved. Absent is none. */
  readonly signatures?: Readonly<Record<string, string>>;
  /**
   * v0.9: the Wellspring (5.2), saved: its Vitality and the tier of the best
   * orb that has poured into it, which sets its cap. Absent is empty.
   */
  readonly vitality?: { readonly stored: number; readonly orb: number };
  /** v0.9: hearts given at a Font still growing back, and the tick the next comes back (5.2). */
  readonly heartsGiven?: number;
  /**
   * What a character has done toward their living armor's next points, by
   * trait (v0.9, 5.2, D-353). Never saved: a whole point is kept on the piece.
   */
  readonly livingToward?: Readonly<Partial<Record<LivingTrait, number>>>;
  readonly heartBackAt?: number;
  /** v0.9: the charm pouch, its charms and which are on (5.2). Saved. Absent is no pouch. */
  readonly charms?: {
    readonly slots: readonly (ItemStack | null)[];
    readonly on: readonly boolean[];
  };
  /** v0.9: what is left of the ward charm's shield and when it last took a hit (5.2). Never saved. */
  readonly ward?: { readonly hp: number; readonly hitAt: number };
  /** v0.7: research points by aspect, entries known and things scanned (5.6). Saved. Absent is none. */
  readonly research?: ResearchState;
  /** v0.9: constellations traced, the one attuned to, star XP and perks (5.3). Saved. Absent is none. */
  readonly stars?: StarsState;
  /** v0.9: the tick of the last hit taken, for the Shield's keystone (5.3). Never saved. */
  readonly guardAt?: number;
  /** v0.9: glyphs learned, spells kept and the Aether left (5.4). Saved. Absent is none. */
  readonly spells?: SpellsState;
  /** A Shield mantle's charges left, and the tick they were last counted (never saved, D-357). */
  readonly charges?: { readonly n: number; readonly at: number };
}

/** A character's Spellweaving (v0.9, 5.4, D-359). */
export interface SpellsState {
  /** Aether left in the reserve. */
  readonly aether: number;
  /** The reserve, worked out each second (`aetherMax`). */
  readonly max: number;
  /** Glyphs learned, in the order learned. */
  readonly glyphs: readonly string[];
  /** Spells kept, up to 8. */
  readonly kept: readonly Spell[];
}

/** A character's stargazing (v0.9, 5.3, D-355). */
export interface StarsState {
  /** Constellations traced, each once, in the order found. */
  readonly traced: readonly string[];
  /** The bright constellation attuned to. */
  readonly attuned?: string;
  /** Star XP while attuned: a tenth of all XP earned. */
  readonly xp: number;
  /** Perks of the web taken, the keystone among them. */
  readonly perks: readonly string[];
}

/** A character's research (v0.7, 5.6, 6.5). */
export interface ResearchState {
  /** Research points by aspect. */
  readonly points: Readonly<Record<string, number>>;
  /** Field Journal entries known, in the order learned. */
  readonly known: readonly string[];
  /** Def ids scanned with a lens, each once. */
  readonly scanned: readonly string[];
}

/** A character's callings (v0.7, 5.1, 6.1). */
export interface CallingsState {
  /** The calling that earns XP and whose perks count, or null before the first is chosen. */
  readonly active: string | null;
  /** Every calling ever chosen, by id. */
  readonly ranks: Readonly<Record<string, CallingRank>>;
  /** The Mason's blocks placed at home today, for the day's cap (5.1). */
  readonly placed?: { readonly day: number; readonly blocks: number };
  /** The Arcanist's capstone: the next infusion started has instability 0 (6.1, row 7). */
  readonly steady?: true;
}

/** One calling's rank, the XP toward the next, and the day its capstone was last used. */
export interface CallingRank {
  readonly rank: number;
  readonly xp: number;
  readonly capstoneDay?: number;
}

/**
 * The daily milestones drawn for one character on `day` (5.5). Each counts a
 * world counter from where it stood when it was drawn (`base`, one per id),
 * so whatever the group does that day counts, as stories count (D-103).
 */
export interface Milestones {
  readonly day: number;
  readonly ids: readonly string[];
  readonly base: readonly number[];
  readonly done: readonly string[];
}

/** A direction on the ground, of length 1. */
export interface Aim {
  readonly dx: number;
  readonly dy: number;
}

/** A status held until a tick. Damage over time lands each whole second since `sinceTick`. */
export interface HeldStatus {
  readonly id: string;
  readonly sinceTick: number;
  readonly untilTick: number;
  /** Who left it, for the XP of a creature it soothes. */
  readonly from?: string;
}

/** A player's fight (6.8). */
export interface CombatState {
  /** The tick each attack can fire again, keyed `slot:attack`. */
  readonly ready: Readonly<Record<string, number>>;
  /** How often each slot's first attack fired, for the attacks that come every nth time. */
  readonly fired: Readonly<Record<string, number>>;
  /** No hit lands before this tick (`iframesSec` after one). */
  readonly safeUntilTick: number;
  /** At 0 health: down until a friend revives them or the time is up. */
  readonly down: { readonly untilTick: number; readonly revive: number } | null;
}

/** A creature in a zone (engine 9, 5.11). Never saved: rooms put them back (D-095). */
export interface Creature {
  readonly id: number;
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly aim: Aim;
  readonly health: number;
  /** Health for this many players in the zone (a boss scales, 6.8). */
  readonly maxHealth: number;
  /** Health times this, for an Eddy wave at depth (6.8). */
  readonly mul?: number;
  /** Where it was put: a guard stays near, and it goes back when the zone empties. */
  readonly home: { readonly x: number; readonly y: number; readonly h: number };
  readonly statuses: readonly HeldStatus[];
  /** The tick each of its attacks can start again. */
  readonly ready: readonly number[];
  /** Attacks it has made, for the ones that come every nth time. */
  readonly made: number;
  /** An attack winding up: which one, when it lands and where it aims. */
  readonly windup: {
    readonly attack: number;
    readonly landsAtTick: number;
    readonly x: number;
    readonly y: number;
  } | null;
  /** Where it is ambling to while nobody is near. */
  readonly roam: { readonly x: number; readonly y: number } | null;
  /** Who landed the last hit, for its XP. */
  readonly lastHitBy: string | null;
  /** The dungeon room it belongs to, or null for one put in by hand. */
  readonly room: string | null;
  /** Players in the zone its health was last scaled for (a boss, 6.8). */
  readonly scaledFor: number;
  /** Sitting dizzy until this tick: no attacks, no steps, and hits count `dizzyMul` times. */
  readonly dizzyUntilTick: number;
  readonly dizzyMul: number;
  /** A yawn left it open: the item thrown in leaves it dizzy (the Great Puffbun, 5.12). */
  readonly opening: {
    readonly weakTo: string;
    readonly untilTick: number;
    readonly dizzySec: number;
    readonly mul: number;
  } | null;
  /**
   * Hiding in a piece of its room (the Mycelial Mother, D-182): where, where it
   * came from, until when, when the next puff starts, how many it puffed and
   * the caps whose spores the Lantern burnt (`x,y`). It cannot be hit meanwhile.
   */
  readonly hiding?: {
    readonly cap: { readonly x: number; readonly y: number };
    readonly from: { readonly x: number; readonly y: number };
    readonly untilTick: number;
    readonly puffAtTick: number;
    readonly puffs: number;
    readonly burnt: readonly string[];
  } | null;
  /** When it next hides; unset until it first has a foe. */
  readonly hideAtTick?: number;
  /**
   * Under the ground (the Dune Warden, D-183): it comes up at `at` when its
   * surfacing wind-up lands. It cannot be hit meanwhile.
   */
  readonly diving?: { readonly at: { readonly x: number; readonly y: number } } | null;
  /** When it next dives; unset until it first has a foe. */
  readonly diveAtTick?: number;
  /** The set of attacks it has shifted to (the Fallen Star, D-370), and when it next shifts. */
  readonly shift?: number;
  readonly shiftAtTick?: number;
  /** A constellation opened in the sky at its last shift, to be traced at it until the tick. */
  readonly open?: { readonly constellation: string; readonly untilTick: number } | null;
  /**
   * Strands of escaped aspects (the Unraveled and a thread wisp, v0.7, 5.10):
   * each shows an aspect and is unravelled by a Phial Sling shot of it.
   */
  readonly strands?: readonly { readonly aspect: string; readonly undone: boolean }[];
  /** Phial shots that landed on it lately, each aspect with its tick, for a compound's two parents. */
  readonly strandParts?: readonly { readonly aspect: string; readonly atTick: number }[];
}

/**
 * A villager along as a companion in a zone that fights (call 40): they
 * follow their player and fight with their signature weapon by the same
 * rules. Never saved; their place on the home island waits for them.
 */
export interface Companion {
  readonly villager: string;
  /** The player they came with. */
  readonly owner: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly aim: Aim;
  readonly health: number;
  readonly maxHealth: number;
  /** The tick each attack of their weapon can fire again, by attack index. */
  readonly ready: Readonly<Record<string, number>>;
  /** Times their weapon's first attack fired, for the ones that come every nth time. */
  readonly fired: number;
  /** Nothing hits them again until this tick. */
  readonly safeUntilTick: number;
}

/** Something a weapon left that keeps hitting for a while (5.11): an orbit, a zone, a summon, a shield or a patch of trail. */
export interface Lasting {
  readonly id: number;
  readonly owner: string;
  readonly pattern: "orbit" | "zone" | "summon" | "shield" | "trail";
  /** The weapon slot and attack it came from. */
  readonly slot: number;
  readonly attack: number;
  /** Where it is. An orbit and a shield follow their owner. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly untilTick: number;
  readonly nextHitTick: number;
}

/** A bug out in a zone (v0.8, 5.11): its def, where it sits and when it goes. */
export interface Bug {
  readonly id: number;
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly untilTick: number;
}

/** A zone's fight: its creatures and what weapons left in it. Absent: none. */
export interface ZoneCombat {
  readonly creatures: readonly Creature[];
  readonly nextId: number;
  readonly lasting: readonly Lasting[];
  readonly companions: readonly Companion[];
}

/** One placement a player can take back (6.12): what went where, and what it gives back. */
export interface Placement extends Cell {
  readonly zoneId: string;
  /** The item it was placed from, given back on undo. */
  readonly item: string;
  /** The block placed, with its facing, or null for a tile entity. */
  readonly block: string | null;
  /** The tile entity as placed, as JSON, or null for a block. Undo needs it unchanged. */
  readonly entity: string | null;
  readonly tick: number;
}

/** How a craft minigame moves (6.10): the hammer's sweep, the wheel's rise or the loom's beat. */
export interface CraftPattern {
  readonly periodTicks: number;
  /** The zone or band, as parts of the bar from 0 to 1. Unused by the loom. */
  readonly zoneFrom: number;
  readonly zoneTo: number;
  /** Inputs that end the session. */
  readonly rounds: number;
}

/** A craft minigame session, on the player who plays it (6.10, D-085). Its inputs are spent. */
export interface CraftGame {
  readonly kind: "hammer" | "wheel" | "loom";
  /** Its id: the tick it began. */
  readonly session: number;
  readonly recipe: string;
  readonly count: number;
  /** The station: walking out of reach of it skips the session. */
  readonly at: Cell;
  readonly startTick: number;
  readonly pattern: CraftPattern;
  /** Inputs judged so far, and good results. */
  readonly done: number;
  readonly good: number;
  /** The wheel: the tick a hold began, or null while nothing is held. */
  readonly pressTick: number | null;
  /** The loom: whether the first tap of the pair under way was good. */
  readonly pairHit: boolean | null;
  readonly easy: boolean;
}

/** A craft minigame's news, for the one who plays it. */
export type MinigameNews =
  | {
      readonly state: "play";
      readonly session: number;
      readonly kind: CraftGame["kind"];
      readonly startTick: number;
      readonly pattern: CraftPattern;
      readonly done: number;
      readonly good: number;
      readonly pressTick: number | null;
    }
  | {
      readonly state: "done";
      readonly session: number;
      readonly good: number;
      readonly quality: number;
    };

/** One side of an item move: a slot of the player's own inventory or of their open container. */
export interface SlotRef {
  readonly c: "inv" | "container";
  /** -1 on the `to` side means "wherever it fits". */
  readonly slot: number;
}

export type InteractVerb =
  | "open"
  | "till"
  | "fill"
  | "water"
  | "harvest"
  | "deposit"
  | "collect"
  | "work"
  | "pour"
  | "toggle"
  | "sleep"
  | "wake"
  | "plant"
  | "fertilize"
  | "helper"
  | "feed"
  | "talk"
  | "bloom"
  | "cut"
  | "enrich"
  | "convert"
  /** Puts the held stack into a shipping crate (6.9). */
  | "ship"
  /** Uses the kit in hand on a chest (6.11). */
  | "upgrade"
  /** Puts the held stack into a drawer, or with an empty hand every stack of its item (6.11). */
  | "store"
  /** Takes a stack out of a drawer (6.11). */
  | "take"
  /** Hands the held thing to a villager: a request it fills, or a gift (D-104). */
  | "gift"
  /** Goes through a gangplank or another link to where it leads (v0.4, 3.2). */
  | "travel"
  /** Gives the held stack, or a bucket's fluid, to a project's site (5.6). */
  | "donate"
  /** Hands the held stack in to an order at the notice board (5.4). */
  | "fill_order"
  /** Uses a dungeon piece: a locked door, a chest, a rest bench, a mural stone (6.9). */
  | "activate"
  /** Sits on a seat piece until the character moves (6.10). */
  | "sit"
  /** Puts the dye in hand on a dye-able piece (5.10). */
  | "dye"
  /** Rings a cafe's bell: it opens for its hours (5.7). */
  | "ring"
  /** Gives the dish in hand to the guest at a cafe table (5.7). */
  | "serve"
  /** Pets an animal, and picks up its product (5.9). */
  | "pet"
  // v0.5 stage B: glue on a cell, and a handle pulled (5.3)
  | "glue"
  | "pull"
  /** Takes a zipline from its high post to the low one (5.8). */
  | "ride"
  /** Throws the grappling hook at a block and is pulled to it (5.8). */
  | "grapple"
  /** Digs up a buried chest with a shovel in hand (D-186). */
  | "dig"
  /** Clears a cafe table's plates (v0.8, 5.9). */
  | "clear"
  /** Swings the bug net at a bug (v0.8, 5.11). */
  | "catch"
  /** Turns a piece or a block a quarter with the Engineer's wrench (v0.7, 5.1). */
  | "turn"
  /** Brushes a flower with the Florist's pollen brush (v0.7, 5.1). */
  | "brush"
  | "charm"
  /** Scans a thing with a lens in hand, reaching past the hand (v0.7, 5.6). */
  | "scan"
  /** Picks a machine up whole with the Engineer's wrench (v0.7, 5.1, D-262). */
  | "lift"
  /** v0.9: a spellbook in hand cast at a cell (5.4). */
  | "cast";

/** How a character looks (call 27): body tones and styles by index, and a dye's look. */
export interface Wardrobe {
  readonly skin: number;
  readonly eyes: number;
  readonly hair: number;
  readonly outfit: number;
  readonly dye?: string;
}

/** A slot a weapon or an accessory moves between: the bag, a weapon slot, an accessory slot. */
export interface EquipSlot {
  readonly c: "inv" | "weapon" | "accessory" | "armor";
  readonly slot: number;
}

/** One side of a move at a machine: the player's own slots, or the machine's in or out slots. */
export interface MachineSlotRef {
  /** `cards`: its upgrade card slots (v0.6, 6.3). */
  readonly c: "inv" | "in" | "out" | "cards";
  /** -1 on the `to` side means "wherever it fits". */
  readonly slot: number;
}

export type BlockFacing = "n" | "e" | "s" | "w";

/** What a machine's side does for a funnel or duct (v0.6, call 21). */
export type SideMode = "in" | "out" | "both" | "off";

/** Everything that can happen to a world. Player intents carry who asked. */
export type GameAction =
  | { readonly type: "tick" }
  /** A character enters the world. The host builds the player from its saved character. */
  | { readonly type: "join"; readonly player: Player }
  /** A character leaves. A craft in progress is delivered first, so nothing is lost. */
  | { readonly type: "leave"; readonly profileId: string }
  | { readonly type: "move"; readonly profileId: string; readonly input: MoveInput }
  | { readonly type: "selectSlot"; readonly profileId: string; readonly slot: number }
  | ({
      readonly type: "breakStart";
      readonly profileId: string;
      /** The player said yes to breaking something that holds metal (a Foundry, 6.2). */
      readonly confirm?: boolean | undefined;
    } & Cell)
  | { readonly type: "breakCancel"; readonly profileId: string }
  | ({
      readonly type: "place";
      readonly profileId: string;
      readonly slot: number;
      /** The way the character faces, which a rotating block takes. The host fills it in. */
      readonly facing?: BlockFacing;
      /**
       * Where the player stood lately (build mode, 6.12): a cell in reach of
       * any of them is in reach. The host keeps them.
       */
      readonly reachFrom?: readonly Pick<Body, "x" | "y" | "h">[];
    } & Cell)
  /** Swaps the block in a cell for the held one, with the Mason's trowel (v0.7, 5.1). */
  | ({
      readonly type: "swap";
      readonly profileId: string;
      readonly slot: number;
      readonly facing?: BlockFacing;
    } & Cell)
  /** Places the held block along a line, or over a rectangle on one layer (6.12). */
  | {
      readonly type: "buildLine";
      readonly profileId: string;
      readonly from: Cell;
      readonly to: Cell;
      readonly shape: "line" | "rect";
      readonly slot: number;
      readonly facing?: BlockFacing;
      readonly reachFrom?: readonly Pick<Body, "x" | "y" | "h">[];
    }
  /** Takes back the player's newest placement that is still as they left it (6.12). */
  | { readonly type: "undoPlace"; readonly profileId: string }
  /** Moves a weapon or an accessory between the bag and its slots (v0.4, 7.1). */
  | {
      readonly type: "equip";
      readonly profileId: string;
      readonly from: EquipSlot;
      readonly to: EquipSlot;
    }
  /** Brings a villager along as a companion, or with `villager` null sends them home (call 40). */
  | {
      readonly type: "companionInvite";
      readonly profileId: string;
      readonly villager: string | null;
    }
  /** Turns Assist mode on or off for the world (6.8). */
  | { readonly type: "setAssist"; readonly profileId: string; readonly on: boolean }
  /** Boards, leaves, drives, pushes or couples a cart (5.4). */
  | { readonly type: "cart"; readonly profileId: string; readonly op: CartOp }
  /** Keeps a saved blueprint in a character's list, or forgets one (v0.6, 6.7). */
  | {
      readonly type: "blueprintKeep";
      readonly profileId: string;
      readonly code: string;
      readonly name: string;
      readonly size?: readonly [number, number, number];
    }
  | { readonly type: "blueprintForget"; readonly profileId: string; readonly code: string }
  /** Places a loaded blueprint as a ghost on home, or takes one away. */
  | {
      readonly type: "ghostPlace";
      readonly profileId: string;
      readonly code: string;
      readonly name: string;
      readonly at: Cell;
      readonly turn: 0 | 1 | 2 | 3;
      readonly data: BlueprintData;
    }
  | { readonly type: "ghostRemove"; readonly profileId: string; readonly id: number }
  /** Sets a Spark engine's schedule (v0.6, 5.7). */
  | {
      readonly type: "schedule";
      readonly profileId: string;
      readonly cart: number;
      readonly stops: readonly Stop[];
    }
  /** Names a station (5.7). */
  | ({ readonly type: "stationName"; readonly profileId: string; readonly name: string } & Cell)
  /** Sits in a sky-boat at its dock, gets out, or sets off as its helmsman (v0.5, 5.5). */
  | { readonly type: "boat"; readonly profileId: string; readonly op: BoatOp }
  /** Sets a heading at the Helm for a neighboring region (v0.5, 6.6). */
  | ({ readonly type: "heading"; readonly profileId: string; readonly region: string } & Cell)
  /** Look at the Helm (D-192): home's sail area, to whoever looked. */
  | ({ readonly type: "helmLook"; readonly profileId: string } & Cell)
  /** Starts an Eddy run at the whirl stone, or picks a boon in one (v0.5, 5.10). */
  | { readonly type: "eddy"; readonly profileId: string; readonly op: EddyOp }
  /** Takes the pet chosen from the pet basket in a slot (call 24). */
  | {
      readonly type: "petAdopt";
      readonly profileId: string;
      readonly slot: number;
      readonly pet: string;
    }
  | { readonly type: "petName"; readonly profileId: string; readonly name: string }
  /** Gives a villager the tool their job's level 4 asks for, from a bag slot (v0.8, call 35). */
  | {
      readonly type: "jobGive";
      readonly profileId: string;
      readonly villager: string;
      readonly slot: number;
    }
  /** Names the kind of workshop a sign stands for, or none (v0.8, 5.7). */
  | ({
      readonly type: "workshopSign";
      readonly profileId: string;
      readonly kind: string | null;
    } & Cell)
  /** Sets the kind a district banner plants, or none (v0.8, 5.8). */
  | ({
      readonly type: "banner";
      readonly profileId: string;
      readonly kind: string | null;
    } & Cell)
  /** Sets a spell turret's timer in seconds, 0 for its signal alone (v0.9, 5.4). */
  | ({ readonly type: "turretSet"; readonly profileId: string; readonly every: number } & Cell)
  /** At a Scribe's Table: keep, forget or inscribe a spell (v0.9, 5.4). */
  | ({ readonly type: "spell"; readonly profileId: string } & Cell & SpellOp)
  /** Gives a heart at a Font, with the Thorn Charm in hand (v0.9, 5.2). */
  | ({ readonly type: "thorn"; readonly profileId: string } & Cell)
  /** A Master Stone begins its rite or ends it (v0.9, 5.2). */
  | ({ readonly type: "rite"; readonly profileId: string; readonly start: boolean } & Cell)
  /** A body and a core from the bag set on a golem bench (v0.9, 5.5). */
  | ({
      readonly type: "golemBuild";
      readonly profileId: string;
      readonly body: number;
      readonly core: number;
    } & Cell)
  /** A familiar set beside its character at a Calling Stone, or its trick (v0.9, 5.5). */
  | ({
      readonly type: "familiar";
      readonly profileId: string;
      readonly op: "set" | "trick";
      readonly familiar?: string | null | undefined;
    } & Cell)
  /** A golem's field flags and the chests it takes from and puts into (5.5). */
  | {
      readonly type: "golemSet";
      readonly profileId: string;
      readonly golem: string;
      readonly flags: readonly Cell[];
      readonly take: readonly Cell[];
      readonly put: readonly Cell[];
      /** A craft golem's recipe; null takes it away. */
      readonly recipe?: string | null | undefined;
      /** A program card from the bag for it to hold; null gives its card back. */
      readonly card?: number | null | undefined;
    }
  /** A program card in the bag written with steps, at a Scribe's Table in reach (D-363). */
  | ({
      readonly type: "programWrite";
      readonly profileId: string;
      readonly slot: number;
      readonly steps: readonly ProgramStep[];
    } & Cell)
  /** A golem's body, core and load back into the bag (5.5). */
  | { readonly type: "golemRecall"; readonly profileId: string; readonly golem: string }
  /**
   * A constellation traced: the pairs of its stars joined, with the Looking
   * Glass carried, or at an observatory's telescope at the cell (v0.9, 5.3).
   */
  | {
      readonly type: "trace";
      readonly profileId: string;
      readonly constellation: string;
      readonly pairs: readonly (readonly [number, number])[];
      /** A boss traced against: the constellation it opened (D-370). */
      readonly creature?: number | undefined;
      readonly x?: number | undefined;
      readonly y?: number | undefined;
      readonly z?: number | undefined;
    }
  /** Attuned at an attunement altar to a bright constellation traced (v0.9, 5.3). */
  | ({ readonly type: "attune"; readonly profileId: string; readonly constellation: string } & Cell)
  /** A perk of the web taken (v0.9, 5.3). */
  | { readonly type: "perk"; readonly profileId: string; readonly perk: string }
  /**
   * A crystal from the bag cut at a grindstone, or merged with another at
   * the starlight altar, at the cell (v0.9, 5.3).
   */
  | ({
      readonly type: "crystal";
      readonly profileId: string;
      readonly op: "cut" | "merge" | "attune";
      readonly slot: number;
      readonly other?: number | undefined;
      readonly constellation?: string | undefined;
    } & Cell)
  /** A charm into the pouch or out, on or off, or used, at a cell for some (v0.9, 5.2). */
  | {
      readonly type: "charm";
      readonly profileId: string;
      readonly op: "put" | "take" | "on" | "off" | "use";
      readonly slot: number;
      readonly from?: number;
      readonly x?: number;
      readonly y?: number;
      readonly z?: number;
    }
  /** Names a recipe mastered at three stars, or clears its name (v0.8, 5.6). */
  | {
      readonly type: "signature";
      readonly profileId: string;
      readonly recipe: string;
      readonly name: string;
    }
  /** Opens the pup's bag like a chest. */
  | { readonly type: "petOpen"; readonly profileId: string }
  /** Turns the profanity filter on or off. The host lets only the world's owner (call 26). */
  | { readonly type: "setFilter"; readonly profileId: string; readonly on: boolean }
  /** Writes a sign in reach (call 26). */
  | ({
      readonly type: "signWrite";
      readonly profileId: string;
      readonly lines: readonly string[];
    } & Cell)
  /** Blanks any sign, from anywhere. The host lets only the world's owner (call 26). */
  | ({ readonly type: "signClear"; readonly profileId: string } & Cell)
  /** Sits at a game table, plays a move of Petal Draughts or gets up (6.13). */
  | ({
      readonly type: "draughts";
      readonly profileId: string;
      readonly op: "sit" | "move" | "leave";
      readonly path?: readonly number[];
      readonly villager?: string;
    } & Cell)
  /** Changes how the character looks, at a mirror in reach (call 27, acceptance 184). */
  | ({
      readonly type: "wardrobe";
      readonly profileId: string;
      readonly look: Wardrobe;
    } & Cell)
  /** Places a community project's site, its origin on the ground cell aimed at (5.6). */
  | ({
      readonly type: "projectPlace";
      readonly profileId: string;
      readonly project: string;
      readonly rotation: number;
    } & Cell)
  /** Buys a license with Merit (v0.4, 5.5). */
  | { readonly type: "licenseBuy"; readonly profileId: string; readonly license: string }
  /** Gives a villager a job with its site and chest, or takes it away with `kind` null (6.7). */
  | {
      readonly type: "jobAssign";
      readonly profileId: string;
      readonly villager: string;
      readonly kind: JobKind | null;
      readonly site?: Cell | undefined;
      readonly chest?: Cell | undefined;
      readonly role?: CafeRole | undefined;
    }
  /** Uses a villager's service (5.17). */
  | ({ readonly type: "service"; readonly profileId: string } & ServiceUse)
  /**
   * Begins a ritual at an altar (v0.7, 6.6), or with no ritual named asks
   * what its rituals lack, as opening it does (the Font key from afar, D-254).
   */
  | {
      readonly type: "ritual";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly ritual?: string | undefined;
    }
  /** Puts up the house kit in a slot, its origin on the ground cell aimed at (5.6). */
  | ({
      readonly type: "kitPlace";
      readonly profileId: string;
      readonly slot: number;
      readonly rotation: number;
    } & Cell)
  /** Puts a creature in a zone: a room's spawn (row 7), a test or a dev tool. Not a player's. */
  | {
      readonly type: "spawnCreature";
      readonly zoneId: string;
      readonly creature: string;
      readonly x: number;
      readonly y: number;
      readonly h: number;
    }
  | ({
      readonly type: "machineMove";
      readonly profileId: string;
      readonly from: MachineSlotRef;
      readonly to: MachineSlotRef;
      readonly count: number;
    } & Cell)
  /** The weather turns. From the host or a test, never from a player. */
  | { readonly type: "setWeather"; readonly weather: string; readonly current?: number }
  /** The clock is set (a test, the dev clock). The calendar's rules do not run. */
  | { readonly type: "setClock"; readonly tickOfDay: number; readonly day?: number }
  /** Home arrives in a region at once, as a voyage would at 6:00. A dev tool, never a player. */
  | { readonly type: "setRegion"; readonly region: string }
  /**
   * Quests are done, with every quest they need, as if their objectives had held.
   * For local tools and the smoke test (a prepared island), never from a player.
   */
  | {
      readonly type: "finishQuests";
      readonly quests: readonly string[];
      /** World flags to set as well, such as `bloom.1` for a prepared island. */
      readonly flags?: readonly string[];
    }
  /** "Stay up": ends the vote on sleeping through the night. */
  | { readonly type: "sleepVote"; readonly profileId: string }
  /** After a load: every machine looks at what it holds and starts if it can. */
  | { readonly type: "refresh" }
  | ({
      readonly type: "interact";
      readonly profileId: string;
      readonly verb: InteractVerb;
    } & Cell)
  | { readonly type: "containerClose"; readonly profileId: string }
  | {
      readonly type: "craft";
      readonly profileId: string;
      readonly recipeId: string;
      readonly count: number;
      readonly station?: Cell;
      /** A trade: the villager whose station it is, in place of a cell. */
      readonly villager?: string;
    }
  | ({ readonly type: "repair"; readonly profileId: string; readonly slot: number } & Cell)
  /** Puts a tool together at a Tool Bench from three parts in the bag (6.3). */
  | ({
      readonly type: "toolBuild";
      readonly profileId: string;
      readonly head: number;
      readonly handle: number;
      readonly binding: number;
    } & Cell)
  /** Adds a modifier item from the bag to a tool in the bag, at a Tool Bench (6.3). */
  | ({
      readonly type: "toolModify";
      readonly profileId: string;
      readonly tool: number;
      readonly item: number;
    } & Cell)
  | {
      readonly type: "moveItem";
      readonly profileId: string;
      readonly from: SlotRef;
      readonly to: SlotRef;
      readonly count: number;
    }
  /** Puts every bag stack the open container already holds into it (issue 179). */
  | { readonly type: "stash"; readonly profileId: string }
  | {
      readonly type: "dropItem";
      readonly profileId: string;
      readonly slot: number;
      readonly count: number;
    }
  /** Uses up the thing in a slot (opens a satchel). */
  | { readonly type: "useItem"; readonly profileId: string; readonly slot: number }
  | { readonly type: "claimQuest"; readonly profileId: string; readonly questId: string }
  /** Takes every completed quest's rewards that fit (issue 174). */
  | { readonly type: "claimAll"; readonly profileId: string }
  /**
   * Strings a wire between two connectors with a spool in hand, or cuts the
   * wire already between them (v0.6, 6.2). The client keeps the first cell.
   */
  | {
      readonly type: "wire";
      readonly profileId: string;
      readonly from: Cell;
      readonly to: Cell;
    }
  /**
   * Binds a spreader to a pool, a spreader or a flower that uses Nectar with
   * the Tending Wand in hand, or frees it from the one it is bound to (v0.7, 6.2).
   */
  | {
      readonly type: "bind";
      readonly profileId: string;
      readonly from: Cell;
      readonly to: Cell;
    }
  /**
   * Puts a card from the bag into a chest in reach (with a cell) or the worn
   * backpack, or takes one out (v0.6, call 45).
   */
  | {
      readonly type: "card";
      readonly profileId: string;
      readonly put: boolean;
      readonly slot: number;
      readonly x?: number;
      readonly y?: number;
      readonly z?: number;
    }
  /** Sets what a chest's filter card allows, or refuses (v0.6, call 45). */
  | {
      readonly type: "filter";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly items: readonly string[];
      readonly allow: boolean;
    }
  /** Sets a sensor's or gate's settings (v0.6, 5.5). */
  | {
      readonly type: "signalSet";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly set: Readonly<Record<string, unknown>>;
    }
  /** Uses the probe on a signal piece (5.5). */
  | {
      readonly type: "probe";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
    }
  /** Sets a mechanical crafter's recipe, or clears it with null (v0.6, 5.3). */
  | {
      readonly type: "crafterSet";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly recipeId: string | null;
    }
  /** Sets a duct end's priority, -3 to 3 (v0.6, 6.4). */
  | {
      readonly type: "ductPriority";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly priority: number;
    }
  /** Sets a machine's sides, north, east, south and west (v0.6, call 21). */
  | {
      readonly type: "sides";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly sides: readonly SideMode[];
    }
  /** Adds, renames or takes off a pin on the map, a character's own or the world's (v0.6, call 44). */
  | {
      readonly type: "pin";
      readonly profileId: string;
      readonly op: PinOp;
    }
  /** Pins several quests at once, up to the cap (issue 175). */
  | { readonly type: "pinQuests"; readonly profileId: string; readonly questIds: readonly string[] }
  | {
      readonly type: "plotLook";
      readonly profileId: string;
      readonly px: number;
      readonly py: number;
    }
  | {
      readonly type: "plotRaise";
      readonly profileId: string;
      readonly slot: number;
      readonly px: number;
      readonly py: number;
      readonly feature: string;
    }
  | {
      readonly type: "pinQuest";
      readonly profileId: string;
      readonly questId: string;
      readonly pinned: boolean;
    }
  /** Cooks what lies in a cooking station's slots (6.7). */
  | ({ readonly type: "cook"; readonly profileId: string } & Cell)
  /** Cooks a discovered named recipe at a station from its kitchen's containers (6.7). */
  | ({
      readonly type: "kitchenCook";
      readonly profileId: string;
      readonly recipeId: string;
    } & Cell)
  /** Casts the rod in hand at a cell (6.8). */
  | ({ readonly type: "cast"; readonly profileId: string } & Cell)
  /**
   * A hook or a reel tap, judged on the tick it arrives. `slackTicks` is
   * the half round trip the host forgives, capped by `rttAllowanceMs` (D-079).
   */
  | {
      readonly type: "fishInput";
      readonly profileId: string;
      readonly kind: "hook" | "tap";
      readonly slackTicks: number;
    }
  | { readonly type: "reelCancel"; readonly profileId: string }
  /** A strike, a press or release of the wheel, or a loom tap, judged on arrival (6.10). */
  | {
      readonly type: "minigameInput";
      readonly profileId: string;
      readonly session: number;
      readonly kind: "press" | "release" | "tap";
      readonly slackTicks: number;
    }
  /** Ends a craft minigame at once, with base quality. */
  | { readonly type: "minigameSkip"; readonly profileId: string; readonly session: number }
  /** The player's easy minigames setting, from their device. */
  | { readonly type: "setEasy"; readonly profileId: string; readonly easy: boolean }
  /** Auto-attack or manual (D-151). */
  | { readonly type: "setCombatMode"; readonly profileId: string; readonly mode: CombatMode }
  /** Manual mode: weapons out (`on`) or put away. */
  | { readonly type: "draw"; readonly profileId: string; readonly on: boolean }
  | {
      readonly type: "setBindings";
      readonly profileId: string;
      readonly bindings: Readonly<Record<string, string>>;
    }
  /**
   * Dev tools only (D-086): things put straight into a bag, all or nothing,
   * and Pels straight into a wallet. The host sends these only when its
   * world allows dev tools, never for a player's own message otherwise.
   */
  | { readonly type: "devGive"; readonly profileId: string; readonly items: readonly ItemStack[] }
  | { readonly type: "devPels"; readonly profileId: string; readonly pels: number }
  /** Dev tools only: callings straight to a rank, each given its tool (v0.7, section 8). */
  | {
      readonly type: "devCallings";
      readonly profileId: string;
      readonly callings: readonly string[];
      readonly rank: number;
    }
  /** Dev tools only: the world's counts raised to at least these, by kind and id (v0.9). */
  | {
      readonly type: "devCount";
      readonly counts: readonly {
        readonly kind: string;
        readonly id: string;
        readonly to: number;
      }[];
    }
  /** Dev tools only: Field Journal entries known straight away (v0.7 row 7b, section 8). */
  | {
      readonly type: "devResearch";
      readonly profileId: string;
      readonly entries: readonly string[];
    }
  /**
   * At a Research Desk (v0.7, 6.5): asks for an entry's puzzle, solves it with
   * placements, or copies a known entry into a Shared Note.
   */
  | ({
      readonly type: "research";
      readonly profileId: string;
      readonly entry: string;
      readonly placements?: readonly HexPlacement[] | undefined;
      readonly note?: boolean | undefined;
    } & Cell)
  /**
   * Takes an offer of the Enchanting Lectern for the item on it (v0.7, 6.7),
   * or with no offer named asks for the offers, as opening it does.
   */
  | ({
      readonly type: "enchant";
      readonly profileId: string;
      readonly offer?: number | undefined;
      /** A bag slot holding an enchanted page to put on instead (D-267). */
      readonly page?: number | undefined;
    } & Cell)
  /** Sets a gem from the bag into a free socket of gear worn or carried (v0.7, 6.7). */
  | {
      readonly type: "socket";
      readonly profileId: string;
      readonly slot: number;
      readonly at: EquipSlot;
    }
  /** Takes up a calling at a Calling Stone (v0.7, 6.1). */
  | ({ readonly type: "calling"; readonly profileId: string; readonly calling: string } & Cell)
  /** Uses the active calling's capstone, with a cell for those that act on one (v0.7, 6.1). */
  | {
      readonly type: "capstone";
      readonly profileId: string;
      readonly x?: number;
      readonly y?: number;
      readonly z?: number;
    }
  /** Claims the open step of a villager's story (v0.4, 6.4). */
  | { readonly type: "claimChain"; readonly profileId: string; readonly villager: string }
  /** Plays a villager's heart scene again from the start (6.3). */
  | {
      readonly type: "playScene";
      readonly profileId: string;
      readonly villager: string;
      readonly scene: string;
    }
  /** Sells from a slot to a villager who buys that kind of thing (5.10). */
  | {
      readonly type: "sellTo";
      readonly profileId: string;
      readonly villager: string;
      readonly slot: number;
      readonly count: number;
    };

/** Why the simulation refused an action. Each maps to a friendly line on the client. */
export type GameReject =
  | "not_allowed"
  | "too_far"
  | "blocked"
  | "no_support"
  | "out_of_bounds"
  | "not_empty"
  | "supports_something"
  | "missing_items"
  | "inventory_full"
  | "busy"
  | "wrong_target"
  | "locked"
  | "not_done"
  | "already_claimed"
  | "needs_heat"
  | "wrong_fluid"
  | "tank_full"
  | "tank_empty"
  | "bed_taken"
  | "helper_cap"
  | "needs_open_side"
  | "plot_cap"
  | "not_adjacent"
  | "needs_part"
  | "sold_out"
  | "not_ready"
  | "not_hungry"
  | "wrong_part"
  | "no_slot"
  | "cannot_modify"
  | "worn"
  /** A Foundry that has not come together does nothing (6.2). */
  | "not_formed"
  /** It holds metal: the player is asked before it is broken (6.2). */
  | "confirm_break"
  /** A kitchen lacks what a recipe needs: the list goes beside the refusal (6.7). */
  | "missing"
  | "no_rod"
  /** A cast lands neither on water nor past the island's edge (6.8). */
  | "no_water"
  /** A hook or a tap with no line in the water. */
  | "no_session"
  | "kit_tier"
  | "drawer_other"
  | "drawer_full"
  /** The museum already shows one of these (v0.8, 5.10). */
  | "museum_has"
  | "backpack_worn"
  | "no_pels"
  /** A stack in a crate belongs to whoever put it in (6.9). */
  | "not_yours"
  | "nothing_to_undo"
  | "cannot_sell"
  /** At 0 health: nothing but being revived until they are up (v0.4, 7.4). */
  | "downed"
  /** A weapon slot that is not open yet, or the wrong kind of thing for a slot. */
  | "wrong_slot"
  /** Two gifts a week to each villager (v0.4, 5.2). */
  | "gift_week"
  /** A trade or a story step that needs more hearts (6.4a). */
  | "few_hearts"
  /** A dungeon door or shortcut that is still shut (6.9). */
  | "shut"
  /** Not enough Merit for a license (5.5). */
  | "no_merit"
  /** A license already held. */
  | "licensed"
  /** A locker opens only for a character with a home (3.1). */
  | "no_home"
  /** A project's site cannot go where its function piece would stand (6.6). */
  | "project_blocked"
  /** Someone already sits on that seat (6.10). */
  | "seat_taken"
  /** A bell that is not in a cafe: a closed room, a counter, two tables with seats, a kitchen (5.7). */
  | "cafe_incomplete"
  | "rite_incomplete"
  /** Not the dish this guest ordered (5.7). */
  | "wrong_dish"
  /** A basket set down outside a barn: a closed room with a trough and a feeder and no bed (5.9). */
  | "no_barn"
  /** A barn holds 8 animals (5.9). */
  | "barn_full"
  /** A contraption base with no Torque on its network (v0.5, 6.3). */
  | "no_torque"
  /** More glued cells than a contraption holds (5.3). */
  | "too_many_cells"
  /** A cart set down where there is no track (5.4). */
  | "no_track"
  /** Every seat of a cart is taken, or a train is as long as it may be (5.4). */
  | "cart_full"
  /** Carts that are not coupled the way asked (5.4). */
  | "not_coupled"
  /** No zipline post lower down within reach of the line, or nothing for a grapple to catch (5.8). */
  | "no_line"
  /** A sky-boat needs a dock with a boat in it (v0.5, 7.4). */
  | "no_dock"
  /** An island not found, in a region nobody has charted (5.5). */
  | "not_discovered"
  /** Building on an island outside its outpost, or on a drifting island (call 27). */
  | "outpost"
  /** A heading set with no sails on any mast of home (v0.5, 5.11). */
  | "no_sails"
  // v0.6 stage A, Spark
  | "wrong_tier"
  /** A machine or chest with every card slot taken (v0.6, 6.3). */
  | "card_full"
  /** Not a card, or a card that does not go in this (v0.6, 6.3). */
  | "wrong_card"
  /** Too many pins already, a character's own or the world's (v0.6, call 44). */
  | "pin_limit"
  /** A schedule's stop where no station stands (v0.6, 5.7). */
  | "no_station"
  /** Too many blueprints kept or ghosts placed (v0.6, 6.7). */
  | "blueprint_limit"
  // v0.7 callings (7.4)
  /** The calling chosen is the one already active. */
  | "same"
  /** A pool, or the network of the pool beside a Runic Table, holds too little Nectar (v0.7, 7.4). */
  | "no_nectar"
  /** A capstone already used today (6.1). */
  | "capstone_used"
  /** An elixir of a kind this character has drunk (v0.7, 6.4), or a thing scanned or an entry known (5.6). */
  | "already_known"
  /** Too few research points of an aspect (v0.7, 6.5). */
  | "no_points"
  /** A research layout that does not join every end (v0.7, 6.5). */
  | "wrong"
  /** An item that already holds three enchants (v0.7, 6.7). */
  | "enchant_full"
  | "no_socket"
  /** A Font holds too little Vitality for the craft (v0.9, 7.4). */
  | "no_vitality"
  | "golem_cap"
  | "wrong_body"
  /** A heart would leave its giver below two hearts (v0.9, 7.4). */
  | "min_hearts"
  /** Tracing or attuning by day (v0.9, 7.4). */
  | "not_night"
  /** A constellation that is not up tonight, or one the glass cannot see (v0.9, 7.4). */
  | "not_up"
  /** A trace with a wrong line, or one missing (v0.9, 7.4). */
  | "wrong_trace"
  /** The starlight altar holds too little Starlight for the craft (v0.9, 5.3). */
  | "no_starlight"
  /** A spell longer than its focus, book or parchment holds (v0.9, 5.4). */
  | "too_long"
  /** Too little Aether for the spell (v0.9, 5.4). */
  | "no_aether";

/** What a hit landed on. */
export type CombatTarget =
  | { readonly kind: "creature"; readonly id: number }
  | { readonly kind: "player"; readonly profileId: string }
  | { readonly kind: "companion"; readonly villager: string };

/** What the host needs to tell clients about. Drops and bodies are read from the state itself. */
export type GameEvent =
  /** Something a player asked for was refused later, not at once: a move held up too long (v0.5, 6.3). */
  | { readonly type: "refused"; readonly profileId: string; readonly reason: GameReject }
  /** The weather vane's forecast changed (v0.5, 5.2). */
  | { readonly type: "forecast" }
  /** The Helm set a heading for home (v0.5, 6.6). */
  | { readonly type: "heading"; readonly region: string; readonly arriveDay: number }
  | ({ readonly type: "helm"; readonly profileId: string; readonly sails: number } & Cell)
  /** What the probe read, for whoever used it (v0.6, 5.5). */
  | {
      readonly type: "probed";
      readonly profileId: string;
      readonly pieces: readonly ProbedPiece[];
    }
  /** Home arrived in a new region at 6:00 (6.6). */
  | { readonly type: "sailed"; readonly region: string }
  | ({ readonly type: "block"; readonly zoneId: string; readonly block: string | null } & Cell)
  | ({
      readonly type: "tileEntity";
      readonly zoneId: string;
      readonly entity: TileEntity | null;
    } & Cell)
  | { readonly type: "inventory"; readonly profileId: string }
  | ({ readonly type: "container"; readonly zoneId: string } & Cell)
  | ({ readonly type: "containerOpened"; readonly profileId: string } & Cell)
  | ({ readonly type: "containerClosed"; readonly profileId: string } & Cell)
  | {
      readonly type: "pickup";
      readonly profileId: string;
      readonly item: string;
      readonly count: number;
    }
  | { readonly type: "activity"; readonly profileId: string }
  /** A character's pet changed: adopted, named, its bag opened or changed (5.9). */
  | { readonly type: "pet"; readonly profileId: string }
  /** A kitten brought its character something this morning. */
  | {
      readonly type: "petFound";
      readonly profileId: string;
      readonly item: string;
      readonly count: number;
    }
  /** A zone's barn animals changed (5.9). */
  | { readonly type: "animals"; readonly zoneId: string }
  /** A character petted an animal today. */
  | { readonly type: "petted"; readonly profileId: string; readonly animal: string }
  /** A gift appeared. The cell is the one it appeared beside (the bud), for the sparkle. */
  | ({ readonly type: "gift"; readonly zoneId: string; readonly item: string } & Cell)
  /** The character as it left, for the host to save. */
  | { readonly type: "left"; readonly player: Player }
  /** A weapon fired (6.8): what it was and where it went, for the client to draw. */
  | {
      readonly type: "fired";
      readonly zoneId: string;
      readonly profileId: string;
      /** The villager who fired, for a companion (whose player is `profileId`). */
      readonly villager: string | null;
      readonly weapon: string;
      readonly attack: number;
      readonly x: number;
      readonly y: number;
      readonly tx: number;
      readonly ty: number;
    }
  /** A hit landed on a creature or a player, or a heal (6.8). */
  | {
      readonly type: "hit";
      readonly zoneId: string;
      readonly target: CombatTarget;
      readonly amount: number;
      readonly crit: boolean;
      readonly heal: boolean;
      readonly x: number;
      readonly y: number;
      /** Where what hit stands, for a summon that shoots (issue #242). */
      readonly from?: { readonly x: number; readonly y: number };
      /** The weapon and attack that landed it (D-337). */
      readonly weapon?: string;
      readonly attack?: number;
    }
  /** A creature winds up an attack: it lands at `landsAtTick` (6.8). */
  | {
      readonly type: "telegraph";
      readonly zoneId: string;
      readonly creature: number;
      readonly attack: string;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly landsAtTick: number;
    }
  /** A creature at 0 health calms and goes (D-107). */
  | {
      readonly type: "soothed";
      readonly zoneId: string;
      readonly creature: number;
      readonly def: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: "down";
      readonly zoneId: string;
      readonly profileId: string;
      /** How long until they wake, by the fight they went down in (#184). */
      readonly seconds: number;
    }
  /** Back up: revived by a friend, or woke alone when the time was up (`by` null). */
  | {
      readonly type: "revived";
      readonly zoneId: string;
      readonly profileId: string;
      readonly by: string | null;
    }
  /** A player's companion came along, went home, or was worn out and walks home (call 40). */
  | {
      readonly type: "companion";
      readonly profileId: string;
      readonly villager: string | null;
      readonly worn: boolean;
    }
  /** A creature sits dizzy for a moment (a sneeze, the end of a roll). */
  | {
      readonly type: "dizzy";
      readonly zoneId: string;
      readonly creature: number;
      readonly untilTick: number;
    }
  | { readonly type: "assist"; readonly on: boolean }
  /** The profanity filter was turned on or off. */
  | { readonly type: "filter"; readonly on: boolean }
  /** A sign was written or blanked: its lines as they now stand. */
  | ({ readonly type: "sign"; readonly zoneId: string; readonly lines: readonly string[] } & Cell)
  /** A character changed how they look at a mirror. The host keeps the look. */
  | { readonly type: "wardrobe"; readonly profileId: string; readonly look: Wardrobe }
  /** Posy dyed a character's outfit (5.17): the host puts the dye on their look. */
  | { readonly type: "outfitDye"; readonly profileId: string; readonly dye: string }
  // Dungeons (6.9)
  /** Every creature of a dungeon room was soothed: it stays clear. */
  | { readonly type: "roomCleared"; readonly zoneId: string; readonly room: string }
  /** Someone walked into a room nobody had entered: the map shows it as explored (issue #180). */
  | { readonly type: "roomFound"; readonly zoneId: string; readonly room: string }
  /** A trapped villager was freed; `by` are the players who were there (D-152). */
  /** A treasure map marked its chest, or a buried chest was dug up (D-186). */
  | {
      readonly type: "treasure";
      readonly zoneId: string;
      readonly profileId: string;
      readonly kind: "marked" | "dug";
    }
  | {
      readonly type: "freed";
      readonly zoneId: string;
      readonly villager: string;
      readonly by: readonly string[];
    }
  /** A character soothed a champion for the first time and got its rare drop (5.6). */
  | {
      readonly type: "champion";
      readonly zoneId: string;
      readonly profileId: string;
      readonly creature: string;
    }
  /** A locked door opened with the group's key or the Keeper's key. */
  | {
      readonly type: "unlocked";
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly by: string;
    }
  | {
      readonly type: "chestOpened";
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly by: string;
      readonly items: readonly ItemStack[];
      readonly key: "small" | "keeper" | null;
    }
  /** A player touched a rest bench: they wake here when down. */
  | {
      readonly type: "rested";
      readonly zoneId: string;
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
    }
  | {
      readonly type: "mural";
      readonly zoneId: string;
      readonly dungeon: string;
      readonly fragment: number;
    }
  | { readonly type: "shortcutOpened"; readonly zoneId: string; readonly pair: string }
  /** A room's puzzle was solved, for good: its puzzle doors and gates opened (row 7b). */
  | { readonly type: "puzzleSolved"; readonly zoneId: string; readonly room: string }
  /**
   * A seed from a sling flew from a player to where it stopped, and what it
   * did there: a piece of a dungeon, a creature, a planted seed, fruit (5.12).
   */
  | {
      readonly type: "slung";
      /** What flew: a seed from the sling, the lantern's flame, a phial of an aspect, a puff of the Bellows. */
      readonly tool: "sling" | "lantern" | "phial" | "bellows" | "lens";
      /** The aspect a phial shot carried (v0.7, 5.10). */
      readonly aspect?: string;
      /** What a puff of the Bellows carried: a species' pollen, or smoke (v0.8, 5.15). */
      readonly load?: string;
      readonly zoneId: string;
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly tx: number;
      readonly ty: number;
      readonly hit: SlingHit;
    }
  /** A soothed boss gave a player what it held (row 7c): the dungeon item, the Keystone Seed. */
  | {
      readonly type: "gave";
      readonly zoneId: string;
      readonly profileId: string;
      readonly creature: string;
      readonly items: readonly { readonly item: string; readonly count: number }[];
    }
  /** An Eddy run began a wave (5.10): 0 while friends gather. It runs out at `untilTick`. */
  | {
      readonly type: "eddyWave";
      readonly zoneId: string;
      readonly wave: number;
      readonly depth: number;
      readonly untilTick: number;
    }
  /** A wave done: its tokens for one player, and the boons they may pick from. */
  | {
      readonly type: "eddyPaid";
      readonly zoneId: string;
      readonly profileId: string;
      readonly wave: number;
      readonly tokens: number;
    }
  | {
      readonly type: "eddyOffer";
      readonly zoneId: string;
      readonly profileId: string;
      readonly boons: readonly string[];
    }
  | {
      readonly type: "eddyPicked";
      readonly zoneId: string;
      readonly profileId: string;
      readonly boon: string;
    }
  /** A run ended at `wave` (all ten done when `cleared`); `players` were in it. */
  | {
      readonly type: "eddyEnded";
      readonly zoneId: string;
      readonly wave: number;
      readonly cleared: boolean;
      readonly players: readonly string[];
    }
  /** A trial totem brought out a wave (row 7c), from 0. */
  | {
      readonly type: "trialWave";
      readonly zoneId: string;
      readonly room: string;
      readonly wave: number;
    }
  /** A dungeon island drifted in and docked at the home island's edge (6.9). */
  | { readonly type: "docked"; readonly dungeon: string; readonly zoneId: string }
  /** A sky-boat set off into its strip of sky (v0.5, 6.5). */
  | {
      readonly type: "voyage";
      readonly zoneId: string;
      readonly to: Destination;
      readonly length: number;
    }
  /** A boat sailed through a drift pocket, and everyone aboard caught something. */
  | { readonly type: "pocket"; readonly zoneId: string; readonly index: number }
  /** A voyage ended: its riders stand at `zoneId`, an island found for the first time when `found`. */
  | {
      readonly type: "landed";
      readonly from: string;
      readonly to: Destination;
      readonly zoneId: string;
      readonly found: boolean;
      /** Who was aboard. */
      readonly riders: readonly string[];
    }
  /** A waystone woke (5.6). */
  | { readonly type: "waystone"; readonly zoneId: string; readonly island: string | null }
  /** Someone reached an island's landmark for the first time (5.6). */
  | {
      readonly type: "landmark";
      readonly zoneId: string;
      readonly island: string;
      readonly landmark: string;
    }
  /** A drifting island came into home's region, or left (5.7). */
  | {
      readonly type: "drifting";
      readonly id: string;
      readonly kind: string;
      readonly region: string;
    }
  | { readonly type: "driftLeft"; readonly id: string }
  /** A zone's columns grew (the second Blooming), and the grid of plots moved by `shift`. */
  | {
      readonly type: "zoneGrew";
      readonly zoneId: string;
      readonly bounds: ZoneBounds;
      readonly shift: readonly [number, number];
    }
  /** A wind vent carried a player over a gap (row 7b). */
  | {
      readonly type: "carried";
      readonly zoneId: string;
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
    }
  /** A player went through a link into another zone (v0.4, 3.2). */
  | {
      readonly type: "zoneChanged";
      readonly profileId: string;
      readonly from: string;
      readonly to: string;
    }
  /** Quests that completed, and open quests whose progress changed. */
  | {
      readonly type: "quests";
      readonly done: readonly string[];
      readonly progress: Readonly<Record<string, readonly number[]>>;
    }
  | { readonly type: "flags"; readonly set: readonly string[] }
  /** The features a plot can rise with, to whoever looked. */
  | {
      readonly type: "plotOffer";
      readonly profileId: string;
      readonly px: number;
      readonly py: number;
      readonly features: readonly string[];
    }
  | {
      readonly type: "plotRaised";
      readonly px: number;
      readonly py: number;
      readonly feature: string;
    }
  /** A mystery pod opened, and where. */
  | {
      readonly type: "pod";
      readonly zoneId: string;
      readonly outcome: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: "skill";
      readonly profileId: string;
      readonly skill: string;
      readonly level: number;
      readonly xp: number;
      readonly gained: number;
      readonly leveled: boolean;
    }
  /** What a character has claimed or pinned changed. */
  | { readonly type: "almanac"; readonly profileId: string }
  | {
      readonly type: "modifiers";
      readonly profileId: string;
      readonly added: readonly string[];
      readonly removed: readonly string[];
    }
  /** A new day began. */
  | {
      readonly type: "morning";
      readonly day: number;
      readonly season: string;
      readonly weather: string;
    }
  /** The vote on sleeping through the night: open with time left, or over at 0. */
  | {
      readonly type: "sleepVote";
      readonly secondsLeft: number;
      readonly sleepers: readonly string[];
    }
  | { readonly type: "nightSkipped" }
  /** A drop nobody took went into the lost and found basket. */
  | {
      readonly type: "lostAndFound";
      readonly zoneId: string;
      readonly item: string;
      readonly count: number;
    }
  /** A villager answered: a line, their trades with what is left today, and what their home lacks. */
  | {
      readonly type: "talk";
      readonly profileId: string;
      readonly villager: string;
      readonly line: string;
      readonly trades: readonly TradeOffer[];
      readonly missing: readonly RoomProblem[];
      /** How many more things they buy today (5.10). */
      readonly buysLeft: number;
      /** v0.4: this character's points with them, and what the talk did. */
      readonly points: number;
      /** How a gift was taken, or how a request went, when one was given. */
      readonly gave: "loved" | "liked" | "neutral" | "disliked" | "request" | null;
      /** Pels a request paid. */
      readonly paid: number;
      /** The open step of their story for this character, how far along, and whether it can be claimed. */
      readonly chain: {
        readonly step: string;
        readonly progress: readonly number[];
        readonly ready: boolean;
      } | null;
      /** A heart scene began. */
      readonly scene: string | null;
    }
  /** A villager moved in. */
  | { readonly type: "arrived"; readonly villager: string }
  /** A villager's job was given, taken away, or began or stopped waiting on its chest (6.7). */
  | { readonly type: "villagerJob"; readonly villager: string }
  /** A character's friendship with a villager changed: points, and whether a heart was reached. */
  | {
      readonly type: "friendship";
      readonly profileId: string;
      readonly villager: string;
      readonly points: number;
      readonly hearts: number;
      readonly heartUp: boolean;
    }
  /** A character claimed a step of a villager's story. */
  | {
      readonly type: "chain";
      readonly profileId: string;
      readonly villager: string;
      readonly step: number;
    }
  /** A heart scene began or ended for one player. */
  | {
      readonly type: "scene";
      readonly profileId: string;
      readonly villager: string;
      readonly scene: string;
      readonly state: "play" | "done" | "left";
    }
  /** Today's requests changed: drawn in the morning, or one was done. */
  | { readonly type: "requests" }
  /** A project was placed, given to, filled or opened (5.6): everyone gets the list. */
  | { readonly type: "projects" }
  /** A project opened at 6:00: the structure stands and its perk is the world's. */
  | { readonly type: "projectOpened"; readonly project: string }
  /** The orders on the notice board changed (5.4). */
  | { readonly type: "orders" }
  /** The world's pins changed (v0.6, call 44). */
  | { readonly type: "pins" }
  /** The world's ghosts changed, or one was filled (v0.6, 6.7). */
  | { readonly type: "ghosts" }
  | { readonly type: "brewBook" }
  /**
   * An infusion wobbled (v0.7, 5.6, D-256): sparks, two pedestals swapped, a
   * borrowed hat, a flower sprung up or a little longer. Never a loss.
   */
  | {
      readonly type: "wobble";
      readonly zone: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly kind: "sparks" | "swap" | "hat" | "flower" | "longer";
    }
  /** The rituals of an altar and what each lacks, to whoever opened it or asked (v0.7, 6.6). */
  | {
      readonly type: "rituals";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly list: readonly {
        readonly ritual: string;
        readonly lacks: readonly string[];
        /** An infusion's instability as it would begin, told to a scrying lens (D-258). */
        readonly instability?: number;
      }[];
    }
  /** A character's own blueprint list changed. */
  | { readonly type: "blueprints"; readonly profileId: string }
  /** A character's own pins changed. */
  | { readonly type: "mapPins"; readonly profileId: string }
  /** The festival began, moved on or ended (6.12). */
  | { readonly type: "festival" }
  /** A festival game was judged (5.14). */
  | {
      readonly type: "festivalResult";
      readonly festival: string;
      readonly game: number;
      readonly places: readonly FestivalPlace[];
    }
  /** The island rating was worked out (6.14). */
  | { readonly type: "rating" }
  /** The caravan docked or left (5.4). */
  | { readonly type: "caravan" }
  /** A character's Merit, milestones or licenses changed (5.5): sent to them alone. */
  | { readonly type: "merit"; readonly profileId: string }
  /** A milestone reached, and the Merit it gave (all three of a day give a bonus too). */
  | {
      readonly type: "milestone";
      readonly profileId: string;
      readonly milestone: string;
      readonly merit: number;
    }
  /** The offers of an Enchanting Lectern, to whoever opened or asked (v0.7, 6.7). */
  | {
      readonly type: "lectern";
      readonly profileId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      /** The shelves' power and the highest level it allows. */
      readonly power: number;
      readonly cap: number;
      readonly offers: readonly Offer[];
    }
  /** An item was enchanted (v0.7, 6.7). */
  | {
      readonly type: "enchanted";
      readonly profileId: string;
      readonly item: string;
      readonly enchant: string;
      readonly level: number;
    }
  /** A gem set into a socket (v0.7, 5.11), to whoever set it. */
  | {
      readonly type: "socketed";
      readonly profileId: string;
      readonly item: string;
      readonly gem: string;
    }
  /** A character's research changed (v0.7, 5.6): sent to them alone. */
  | { readonly type: "research"; readonly profileId: string }
  /** An entry's puzzle for a character, with a hint from Quill (v0.7, 6.5). */
  | {
      readonly type: "researchPuzzle";
      readonly profileId: string;
      readonly puzzle: Puzzle;
      readonly hint?: HexPlacement;
    }
  /** A character's callings changed (v0.7, 6.1): sent to them alone, with a rank reached. */
  | {
      readonly type: "callings";
      readonly profileId: string;
      readonly rankUp?: { readonly calling: string; readonly rank: number };
    }
  /** The compass a character carries points somewhere new, or nowhere (D-247): to them alone. */
  | {
      readonly type: "compass";
      readonly profileId: string;
      readonly target: { readonly x: number; readonly y: number } | null;
    }
  /** A character's familiars changed, or a trick found something (v0.9, 5.5): to them alone. */
  | {
      readonly type: "familiars";
      readonly profileId: string;
      readonly found?: TrickFound | undefined;
    }
  /** A character's locker changed, or they opened one (3.1): sent to them alone. */
  | { readonly type: "locker"; readonly profileId: string }
  /** A villager could find no way and took a shortcut: a small puff where they arrive. */
  | { readonly type: "puff"; readonly villager: string; readonly x: number; readonly y: number }
  /** The Blooming ritual began at the Azalea: it ends with `bloom` after `seconds`. */
  | ({ readonly type: "ritual"; readonly seconds: number } & Cell)
  /** The Blooming: a petal opened. */
  | { readonly type: "bloom"; readonly index: number }
  /** A Canopy bud opened at the Azalea (v0.7, 6.10): the count of buds now. */
  | { readonly type: "bud"; readonly count: number }
  /** A character's hearts changed (v0.3, 6.1). */
  | { readonly type: "vitals"; readonly profileId: string }
  /** The food journal gave a character more hearts. */
  | { readonly type: "varietyHeart"; readonly profileId: string; readonly hearts: number }
  /** A claim of every reward took `quests`; `waiting` did not fit in the bag (issue 174). */
  | {
      readonly type: "claimed";
      readonly profileId: string;
      readonly quests: number;
      readonly waiting: number;
    }
  /** A tool in a character's slot reached a new level (6.3). */
  | {
      readonly type: "toolLevel";
      readonly profileId: string;
      readonly slot: number;
      readonly level: number;
    }
  /** A harvest came with a mutation (v0.3, 6.5). */
  | {
      readonly type: "mutation";
      readonly profileId: string;
      readonly item: string;
      readonly mutation: string;
    }
  /** A multiblock came together, or came apart (6.2). */
  | ({ readonly type: "formed"; readonly zoneId: string; readonly formed: boolean } & Cell)
  /** A dish went into a character's food journal for the first time (6.1). */
  | { readonly type: "journal"; readonly profileId: string; readonly dish: string }
  /** Home's districts may have changed (v0.8, 6.5). */
  | { readonly type: "districts" }
  /** A character found codex entries, and sets whole with what they paid (v0.8, 5.10). */
  | {
      /** A swing of the bug net (v0.8, 5.11): caught, or the bug hopped away. */
      readonly type: "bug";
      readonly profileId: string;
      readonly bug: string;
      readonly caught: boolean;
    }
  | {
      readonly type: "codex";
      readonly profileId: string;
      readonly entries: readonly string[];
      readonly sets: readonly string[];
      readonly pels: number;
    }
  /** Something went into the museum or came back out (5.10). */
  | {
      readonly type: "museum";
      readonly profileId: string;
      readonly item: string;
      readonly donated: boolean;
      /** Museum sets this donation made whole. */
      readonly sets: readonly string[];
    }
  /** A character's Vitality changed: the Wellspring or a heart given (v0.9, 5.2). */
  | { readonly type: "vitality"; readonly profileId: string }
  | { readonly type: "charms"; readonly profileId: string }
  /** A character's stargazing changed (v0.9, 5.3): sent to them alone. */
  | { readonly type: "stars"; readonly profileId: string }
  | { readonly type: "spells"; readonly profileId: string }
  | { readonly type: "rites" }
  /** The world's golems changed (v0.9, 5.5). */
  | { readonly type: "golems" }
  /** A character's mastery or signatures changed (v0.8, 5.6). */
  | { readonly type: "mastery"; readonly profileId: string; readonly recipe: string }
  /** A cafe opened on its bell, with its rating and menu (5.7). */
  | {
      readonly type: "cafeOpened";
      readonly profileId: string;
      readonly rating: number;
      readonly menu: readonly string[];
    }
  /** A guest sat down at a cafe and ordered, or left after waiting too long (5.7). */
  | { readonly type: "cafeGuest"; readonly villager: string; readonly dish: string }
  | { readonly type: "cafeLeft"; readonly villager: string }
  /** A guest was served: what it paid, and the tip (5.7). */
  | {
      readonly type: "served";
      readonly profileId: string;
      readonly villager: string;
      readonly pels: number;
      readonly tip: number;
    }
  /** A character sat down at a feast and took its buff (5.7). */
  | { readonly type: "feast"; readonly profileId: string; readonly dishes: readonly string[] }
  /** A character cooked a dish, and whether it was new to their cookbook (6.7). */
  | {
      readonly type: "dish";
      readonly profileId: string;
      readonly dish: string;
      readonly discovered: boolean;
    }
  /** A stroke in build mode was placed (6.12): how many, and which cells were skipped and why. */
  | {
      readonly type: "built";
      readonly profileId: string;
      readonly placed: number;
      readonly skipped: readonly (Cell & { readonly reason: GameReject })[];
    }
  /** A craft minigame began, moved on or ended (6.10). */
  | ({ readonly type: "minigame"; readonly profileId: string } & { readonly news: MinigameNews })
  /** A line changed: cast, bite, reeling, caught or lost (6.8). */
  | ({ readonly type: "fishing"; readonly profileId: string } & { readonly news: FishingNews })
  /** Crop sticks sprouted a child, crossed into a new species or not (v0.8, 6.1). */
  | ({
      readonly type: "bred";
      readonly zoneId: string;
      readonly species: string;
      readonly crossed: boolean;
    } & Cell)
  /** A queen's life ended in an apiary and left her offspring (v0.8, 6.2). */
  | ({ readonly type: "hive"; readonly zoneId: string; readonly done: boolean } & Cell)
  /** A service was done for a character, with what it names (seeds, a dish, a fish). */
  | {
      readonly type: "service";
      readonly profileId: string;
      readonly service: string;
      readonly items: readonly string[];
    }
  /** A character's wallet changed (6.9). */
  | {
      readonly type: "wallet";
      readonly profileId: string;
      readonly pels: number;
      readonly gained: number;
      readonly reason: WalletReason;
    }
  /** The crates paid a character, at 6:00 or, for one who was away, when they came in. */
  | {
      readonly type: "payout";
      readonly profileId: string;
      readonly payout: Payout;
      readonly away: boolean;
    }
  /** What a kitchen can make, to whoever opened one of its stations (6.7). */
  | ({
      readonly type: "kitchen";
      readonly profileId: string;
      readonly can: readonly { readonly recipeId: string; readonly missing: readonly CookNeed[] }[];
    } & Cell);

/** A line's news for the one fishing, and for friends who watch the bobber (6.8, 7.2). */
export type FishingNews =
  | { readonly state: "waiting"; readonly at: Cell }
  | { readonly state: "bite" }
  | {
      readonly state: "reeling";
      readonly startTick: number;
      readonly pattern: ReelPattern;
    }
  | {
      readonly state: "caught";
      readonly item: string;
      readonly fish?: string;
      readonly size?: number;
    }
  | { readonly state: "lost" };

/** How the reel marker moves: there and back in `periodTicks`, and where the zone sits on the bar. */
export interface ReelPattern {
  readonly periodTicks: number;
  /** The zone, as parts of the bar from 0 to 1. */
  readonly zoneFrom: number;
  readonly zoneTo: number;
  readonly hits: number;
  readonly misses: number;
}

/** One trade as a villager shows it: what is left today, its price for this character and the hearts it needs. */
export interface TradeOffer {
  readonly recipeId: string;
  readonly left: number;
  readonly pels: number;
  readonly hearts: number;
}

/** Why a bed is not a home (6.11). */
export type RoomProblem = "open" | "too_small" | "no_door" | "no_roof" | "no_light" | "no_comfort";

export interface GameResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  /** Set when the action was refused. The state is then the one passed in. */
  readonly reject?: GameReject;
  /** With a `missing` refusal: what the kitchen lacks (6.7). */
  readonly missing?: readonly CookNeed[];
}
