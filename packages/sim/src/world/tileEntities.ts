import type { DraughtsGame } from "../game/draughts";
import type { ScheduledEvent } from "../game/state";
import type {
  BeeGenes,
  Facing,
  LivingPoints,
  ProgramStep,
  Spell,
  TileEntityDef,
} from "@azalea/content";
import { cellKey } from "./grid";

/**
 * One stack of items. Two stacks merge only when their `inst` is equal
 * (docs/24-milestone-v0.3-spec.md, 3.1).
 */
export interface ItemStack {
  readonly item: string;
  readonly count: number;
  readonly inst?: ItemInstance;
}

/** What a stack carries of its own: wear, charges, a modular tool, quality stars or a dish's numbers. */
/** A scroll of the year (v0.9, 5.10): the world's counters as Starfall closed. */
export interface YearScroll {
  readonly day: number;
  readonly harvested: number;
  readonly fished: number;
  readonly met: number;
  readonly festivals: number;
  readonly blooms: number;
  readonly dish?: string;
}

export type ItemInstance = (
  | { readonly durability: number }
  | { readonly charges: number }
  | { readonly tool: ToolInstance }
  | {
      readonly stars: Stars;
      readonly mutation?: string;
      /** Sliced or minced at the cutting board (v0.8, call 33). */
      readonly prep?: "sliced" | "minced";
    }
  | { readonly dish: DishInstance }
  | { readonly weapon: WeaponInstance }
  /** A Shared Note: the research entry it teaches (v0.7, 5.6). */
  | { readonly note: string }
  /** Gear with nothing else of its own: an accessory or armor (v0.7, 5.7). */
  | { readonly gear: GearInstance }
  /** A machine the Engineer's wrench picked up whole (v0.7, 5.1, D-262). */
  | { readonly machine: MachineInstance }
  /** An enchanted page: the enchant Wick lifted off a piece (v0.7, 5.7, D-267). */
  | { readonly page: HeldEnchant }
  /** The Phial Sling, loaded with an aspect (v0.7, 5.10); the Bellows with pollen or smoke (v0.8). */
  | { readonly loaded: string }
  /** A seed's genes (v0.8, 5.1). */
  | { readonly genome: Genome }
  | { readonly bee: BeeInstance }
  /** An animal lifted back into its basket, as it was (v0.8, D-313). */
  | { readonly animal: CarriedAnimal }
  /** A Vitality orb: the character it is bound to (v0.9, 5.2). */
  | { readonly orb: string }
  /** Living armor: the points a sapsteel piece has learned (v0.9, 5.2, D-353). */
  | { readonly living: LivingPoints }
  /** A crystal's stats, and the dim constellation it is attuned to (v0.9, 5.3). */
  | { readonly crystal: CrystalInstance }
  /** A star chart: the constellation Astra copied onto it (v0.9, 5.7). */
  | { readonly chart: string }
  /** v0.9 (5.4): the spell inscribed on a focus, a spellbook or a parchment. */
  | { readonly spell: Spell }
  /** Starfall's scroll of the year (v0.9, 5.10): what the world counted, as it closed. */
  | { readonly year: YearScroll }
  /** v0.9 (call 37): a program card's steps, which a golem runs in a loop (D-363). */
  | { readonly program: readonly ProgramStep[] }
) & {
  /** What the lectern put on a tool, a weapon, armor or an accessory (v0.7, 5.7). */
  readonly gear?: GearInstance;
};

/** What a machine picked up with the wrench keeps, to be set down as it was (D-262). */
export interface MachineInstance {
  readonly in?: readonly (ItemStack | null)[];
  readonly out?: readonly (ItemStack | null)[];
  readonly cards?: readonly (ItemStack | null)[];
  readonly sides?: readonly ("in" | "out" | "both" | "off")[];
  readonly tank?: { readonly fluid: string | null; readonly mb: number };
  readonly facing?: Facing;
}

/** An enchant on an item, at its level (v0.7, 5.7). */
export interface HeldEnchant {
  readonly id: string;
  readonly level: number;
}

/** What gear carries of its own (v0.7, 5.7 and 5.11). */
export interface GearInstance {
  readonly enchants?: readonly HeldEnchant[];
  /** Found gear's rarity, quirks and sockets (5.11, D-239). Absent: never rolled (made or bought). */
  readonly rarity?: "common" | "fine" | "rare" | "wondrous";
  readonly quirks?: readonly string[];
  /** A gem id in each socket, or null where it is free. */
  readonly sockets?: readonly (string | null)[];
}

/** A weapon's own numbers (v0.4, 5.11): stars from the hammer and Odette's tempering. */
export interface WeaponInstance {
  readonly stars: Stars;
  /** 0 to `balance.temper.maxLevel`. */
  readonly temper: number;
}

export type Stars = 0 | 1 | 2 | 3;

/**
 * A modular tool (docs/24-milestone-v0.3-spec.md, 3.1 and 6.3). Its numbers
 * are worked out from its parts, quality, level and modifiers whenever they
 * are needed. At 0 durability it is worn: it does nothing until repaired, and
 * keeps everything else.
 */
export interface ToolInstance {
  readonly kind: string;
  readonly parts: { readonly head: string; readonly handle: string; readonly binding: string };
  /** 1 to 3, from the forge. */
  readonly quality: number;
  readonly durability: number;
  readonly xp: number;
  /** 1 to `balance.tools.maxLevel`. */
  readonly level: number;
  readonly modifiers: readonly { readonly id: string; readonly level: number }[];
  /** Waterings left in a can. */
  readonly water?: number | undefined;
  /** The flower type an essence attuned it to at the Alchemy Bench (v0.8, 5.1). */
  readonly attuned?: string | undefined;
}

/** A dish's numbers, worked out once when it is cooked. */
export interface DishInstance {
  readonly stars: Stars;
  /** Health it heals when eaten (D-087). */
  readonly heal: number;
  readonly buffs: readonly { readonly modifier: string; readonly sec: number }[];
  /** A plain dish: the items it is named after, strongest first ("Carrot and Bean Soup"). */
  readonly from?: readonly string[];
}

/** Some of one fluid, in millibuckets. */
export interface FluidAmount {
  readonly fluid: string;
  readonly mb: number;
}

/**
 * A Foundry's own state (6.2). What it is given to melt waits in its
 * processor's input slots. Nothing here is lost when it unforms: the tank
 * keeps, and melting picks up where it stopped when it forms again.
 */
export interface FoundryState {
  readonly formed: boolean;
  /** Which of the four turns of its pattern stands. Meaningful while formed. */
  readonly rotation: number;
  /** Molten metals, oldest first. */
  readonly tank: readonly FluidAmount[];
  readonly magmaMb: number;
  /** One thing from each input slot, melting now. */
  readonly melting: readonly ItemStack[];
  /** When what is melting is done. Null while nothing melts or while it waits to form again. */
  readonly doneAtTick: number | null;
  /** Ticks of melting that were left when it unformed part way through. */
  readonly pausedTicks: number | null;
}

/**
 * A crop, flower or sapling (docs/24-milestone-v0.3-spec.md, 3.2 and 6.4).
 * `rest` is set while a crop waits out a season it does not like: the ticks
 * its stage still needs, kept until a season it likes begins. `fed` is speed
 * feed on the tile (used up at harvest), `loam` the season rich loam was put
 * down in (it lapses when that season ends), and `parched` is set once it has
 * gone thirsty, which costs the stars of a tile watered every day.
 */
/** A crystal's size, purity and collectivity, 1 to 10 (12 for a celestial one) (v0.9, 5.3). */
export interface CrystalInstance {
  readonly size: number;
  readonly purity: number;
  readonly collectivity: number;
  readonly constellation?: string;
}

export interface GrowableState {
  readonly stage: number;
  readonly thirsty: boolean;
  readonly rest?: number;
  readonly fed?: boolean;
  readonly loam?: string;
  readonly parched?: boolean;
  /** A flower brushed with the pollen brush rolls its mutation with more points when picked (v0.7, 5.1). */
  readonly brushed?: boolean;
  /** What the plant carries (v0.8, 5.1): none is the plain genome. */
  readonly genome?: Genome;
  /** An Heirloom Charm is on it: a child it parents takes the higher parent's stats (5.1). */
  readonly charmed?: boolean;
  /** The day rich farmland last forgave it a missed watering (v0.8, 5.6, call 34). */
  readonly forgave?: number;
}

/**
 * A seed's or a crop's genes (v0.8, 5.1, call 24): growth, yield and
 * hardiness from 1 to 10 and up to two traits. `known` once the Analyzer has
 * read it. A seed or crop with no genome has the plain one (1, 1, 1, known).
 */
/** An animal in its basket: its genes and how fond of people it is (D-313). */
export interface CarriedAnimal {
  readonly yield: number;
  readonly speed: number;
  readonly temperament: number;
  readonly coat: number;
  readonly affection: number;
}

/** A bee item's genes, its role and, for a queen, her mate and cycles left (v0.8, 5.3). */
export interface BeeInstance {
  readonly role: "princess" | "drone" | "queen";
  readonly genes: BeeGenes;
  readonly mate?: BeeGenes | undefined;
  readonly cycles?: number | undefined;
  /** Read at an Analyzer or by Clover. */
  readonly known?: boolean | undefined;
}

export interface Genome {
  readonly growth: number;
  readonly yield: number;
  readonly hardiness: number;
  readonly traits: readonly string[];
  readonly known?: boolean;
}

/** The far end of a link: a zone and the spot a player arrives at, feet in half layers. */
export interface LinkEnd {
  readonly zoneId: string;
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/** A villager at a cafe table, waiting for a dish (v0.4, 5.7). */
export interface CafeGuest {
  readonly villager: string;
  readonly table: { readonly x: number; readonly y: number; readonly z: number };
  readonly seat: { readonly x: number; readonly y: number; readonly z: number };
  readonly dish: string;
  readonly sinceTick: number;
  /** The week's critic (v0.8, 5.9). */
  readonly critic?: boolean;
}

/** A cafe, kept on its bell (v0.4, 5.7): when it closes, who waits, and the last servings. */
export interface CafeState {
  /** The tick it closes, or null while it is shut. */
  readonly openUntil: number | null;
  readonly guests: readonly CafeGuest[];
  /** The last servings, newest last: the dish's stars and how long the guest waited. */
  readonly servings: readonly { readonly stars: Stars; readonly waitTicks: number }[];
  /** v0.8 (5.9): tables holding a guest's plates until cleared. */
  readonly plates?: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** Who rang it last, paid for what staff serve. */
  readonly ringer?: string;
  /** The week the critic last came, and whether they were served. */
  readonly critic?: { readonly week: number; readonly served: boolean };
  /** A half star a served critic adds until the cafe opens again. */
  readonly bump?: number;
  /** The dishes ordered lately, newest last, that a staffed cook keeps stocked. */
  readonly ordered?: readonly string[];
}

/** One entry per component that keeps state (docs/20-milestone-v0.1-spec.md, 3.3). */
/** A glued cell lifted while its contraption moves (v0.5, 6.3): what it held, and its timers. */
export interface ContraptionCell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly block: string | null;
  readonly entity: TileEntity | null;
  readonly events: readonly ScheduledEvent[];
}

/**
 * A contraption base (v0.5, 5.3, D-158): the cells glued to it where they
 * stand now, and how far its last move took them (a piston's cells out, a
 * pulley's layers up or down, a bearing's quarter turn), 0 at rest.
 */
export interface ContraptionState {
  readonly glued: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  readonly out: number;
  /** A move under way: the lifted cells, where they go and when they are laid down. */
  readonly moving?: {
    readonly cells: readonly ContraptionCell[];
    readonly dx: number;
    readonly dy: number;
    readonly dz: number;
    readonly turn: -1 | 0 | 1;
    /** `out` once the move ends. */
    readonly out: number;
    readonly startTick: number;
    readonly endTick: number;
    readonly riders: readonly string[];
    readonly drops: readonly number[];
    /** Who pulled the handle: their Engineering XP. */
    readonly by: string;
  };
  /** A move held up by a player in the way (6.3): who pulled, and since when. */
  readonly waiting?: { readonly by: string; readonly since: number };
}

/** What a sensor or gate is set to (v0.6, 5.5). Each kind reads only its own. */
export interface SignalSettings {
  /** A compare gate. */
  readonly mode?: "greater" | "equal" | "subtract";
  /** A timer's period, in passes. */
  readonly period?: number;
  /** A counter's target. */
  readonly target?: number;
  /** An item counter's item and count. */
  readonly item?: string;
  readonly count?: number;
  /** A clock sensor's hours, from and until. */
  readonly hours?: readonly [number, number];
  /** A weather sensor's weather. */
  readonly weather?: string;
  /** A note block's note. */
  readonly note?: number;
}

export interface TileEntityState {
  /** v0.9 (5.4): a rune trap's spell, the tick its hour ends and who laid it. */
  readonly rune?: { readonly spell: Spell; readonly until: number; readonly by?: string };
  /** v0.9 (5.4): a spell turret's timer in seconds, 0 for its signal alone. */
  readonly turret?: { readonly every: number };

  /**
   * The sky-boats at a dock (v0.5, 5.5): at home its own, at an island's dock
   * every boat that landed there. Each sails back to the dock it belongs to.
   */
  readonly dock?: {
    readonly boats: readonly {
      readonly home: {
        readonly zoneId: string;
        readonly x: number;
        readonly y: number;
        readonly z: number;
      } | null;
    }[];
  };
  /** The way a piece that `faces` was set down (v0.5, a belt, a funnel, a splitter). */
  readonly facing?: Facing;
  /** A junction's switch: true sends carts down its branch (5.4). */
  readonly branch?: boolean;
  /** A winder turning an engine beside it: it draws Torque only then (5.4). */
  readonly winding?: boolean;
  /**
   * The share of Torque its network gives it, 0 to 1 (v0.5, 6.1): a machine
   * runs at that speed, a belt moves at it. Found again whenever the network changes.
   */
  readonly torque?: { readonly share: number };
  /** A hand crank: what one turn gives, by who turned it. Turning while its event is due. */
  readonly crank?: { readonly tu: number };
  /**
   * A flywheel (6.1): TU-seconds held, and how fast it fills (above 0) or runs
   * out (below 0). While the rate is not 0 its `torque` event is due when it is full or empty.
   */
  readonly store?: {
    readonly stored: number;
    readonly rate: number;
    /** A Nectar store (v0.7, 6.2): the key of the one event its whole network fills or empties by. */
    readonly net?: string;
    /** A Nectar store filling or running out: the tick `stored` was read at (v0.7, row 4). */
    readonly at?: number;
  };
  /**
   * The share of Spark its network gives it, 0 to 1 (v0.6, 6.1): a machine runs
   * at that speed, a generator is 1 while it gives. Found again on every change.
   */
  readonly spark?: { readonly share: number };
  /** The Nectar Dynamo (v0.9, 5.6): which way it turns, and what it moves a second. */
  readonly dynamo?: { readonly toNectar: boolean; readonly flow: number };
  /** Upgrade cards in a machine (v0.6, 6.3), a slot each. */
  readonly cards?: readonly (ItemStack | null)[];
  /** A chest's filter card list (call 45): what it allows, or refuses. */
  readonly filter?: { readonly items: readonly string[]; readonly allow: boolean };
  /** A machine's sides, north, east, south and west (call 21); left out, the default from its facing. */
  readonly sides?: readonly ("in" | "out" | "both" | "off")[];
  /** A wire connector: the connectors its wires run to (6.2), at most four. */
  readonly wires?: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** A contraption base: its glue and its move (v0.5, 6.3). */
  readonly contraption?: ContraptionState;
  /** What rides a belt, front first (6.2). */
  readonly belt?: { readonly items: readonly ItemStack[] };
  /** What an extractor is sending along its ducts (v0.6, 6.4), kept until it arrives. */
  readonly transit?: readonly {
    readonly id: number;
    readonly stack: ItemStack;
    readonly to: { readonly x: number; readonly y: number; readonly z: number };
  }[];
  /** An extractor's next transit id, and its turn among equal targets. */
  readonly nextTransit?: number;
  readonly turn?: number;
  /** A mechanical crafter's set recipe (v0.6, 5.3). */
  readonly craftRecipe?: string;
  /**
   * A signal piece's value (v0.6, 6.5): a sensor's or gate's output, a
   * wire's level, an actuator's input. `mem` is a lever's or a latch's
   * state, a timer's or counter's count, a button's press; `prev` the last
   * input behind a counter or a pulse.
   */
  readonly signal?: { readonly value: number; readonly mem?: number; readonly prev?: number };
  /** A sensor's or gate's settings, from `signalSet` (5.5). */
  readonly signalSet?: SignalSettings;
  /** A machine a machine switch keeps from starting a job (5.5). */
  readonly switchedOff?: boolean;
  /** A charging station asking for Spark for an engine on it, and a station's name (v0.6, 5.7). */
  readonly charging?: boolean;
  readonly stationName?: string;
  /** A rail signal with a cart in a block it starts (v0.6, 11.1). */
  readonly red?: boolean;
  /** The tick a machine the Charge Glove powered runs on its own until (v0.6, 6.11). */
  readonly charged?: number;
  /**
   * A Nectar piece's share (v0.7, 6.2): a spreader's while Nectar flows, a
   * functional flower's, and for a generating flower what it gives now, after crowding.
   */
  readonly nectar?: { readonly share: number; readonly gives?: number };
  /** A spreader's target, set with the Tending Wand (6.2). */
  readonly bound?: { readonly x: number; readonly y: number; readonly z: number };
  /** A Sweet Tooth eating a dish: the Nectar a second it gives until its event (5.3). */
  readonly eating?: number;
  /** A Sweet Tooth's last dishes, newest last (5.3). */
  readonly eaten?: readonly string[];
  /** A Tiller Tulip: farmland in its reach that settled back to dirt while it could not pay (v0.7, 6.3). */
  readonly settled?: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** The tick a machine the Engineer's Overdrive speeds up until (v0.7, 6.1). */
  readonly overdrive?: number;
  /** How many notes a note block has played, for the client to hear. */
  readonly played?: number;
  /** A valve that is shut (6.4); left out, open. */
  readonly valveShut?: boolean;
  /** A pump with room to fill on its network: it asks Spark while it is (6.4). */
  readonly pumping?: boolean;
  /** A duct end's priority, -3 to 3 (6.4); left out, 0. */
  readonly priority?: number;
  /** Which side a splitter sends the next thing to: 0 left, 1 right. */
  readonly split?: 0 | 1;
  /** A cafe's bell (v0.4, 5.7). */
  readonly cafe?: CafeState;
  /** A sign's lines, as written (v0.4, call 26). */
  readonly sign?: { readonly lines: readonly string[]; readonly by: string | null };
  /** The dye a dye-able piece wears, by its look (5.10). */
  readonly dye?: string;
  /** A district banner's kind (v0.8, 5.8). Missing: no district yet. */
  readonly banner?: string;
  /** A workshop sign's kind, its first line, today's tally and yesterday's ledger (v0.8, 5.7). */
  readonly workshop?: {
    readonly kind: string;
    readonly first?: string;
    readonly tally?: WorkshopTally;
    readonly ledger?: WorkshopTally & { readonly day: number };
  };
  /** A game of Petal Draughts at a game table (6.13). Never saved. */
  readonly draughts?: DraughtsGame;
  /** Who set it down, for a piece that belongs to one character (a grange display box, 5.14). */
  readonly owner?: string;
  /** What the item it was placed from carried (a craft's stars), given back when broken (D-132). */
  readonly kept?: ItemInstance;
  /** An apiary's queen at work (v0.8, 5.3): her species, cycles left, and why she waits. */
  readonly hive?: {
    readonly species: string;
    readonly cycles: number;
    readonly working: boolean;
    readonly why?: string | undefined;
  };
  readonly container?: {
    readonly slots: readonly (ItemStack | null)[];
    /** A shipping crate's: who put each stack in, paid at 6:00 (6.9). */
    readonly owners?: readonly (string | null)[];
  };
  readonly accumulator?: {
    readonly units: number;
    readonly readyAtTick: number | null;
    readonly output: ItemStack | null;
  };
  readonly growable?: GrowableState;
  /** A machine's own slots, and what it is making (docs/23-milestone-v0.2-spec.md, 3.1). */
  readonly processor?: {
    readonly in: readonly (ItemStack | null)[];
    readonly out: readonly (ItemStack | null)[];
    readonly recipe: string | null;
    readonly doneAtTick: number | null;
    /** The stars of what went in, kept for what comes out (a fired pot keeps the wheel's, 6.10). */
    readonly stars?: Stars;
    /**
     * A machine on Torque (v0.5, 6.1): ticks of work left at full share, as of
     * the last change of share. While it runs, its done event says the rest.
     */
    readonly left?: number;
    /** More of the first output, for a mutated flower pressed (v0.7, 5.4). */
    readonly bonus?: number;
    /** What an Alembic is distilling into phials (v0.7, 5.6, D-256). */
    readonly distilling?: string;
  };
  readonly tank?: { readonly fluid: string | null; readonly mb: number };
  /** A Foundry (docs/24-milestone-v0.3-spec.md, 6.2). */
  readonly foundry?: FoundryState;
  /**
   * Any other multiblock's controller while its pattern stands (v0.6, 5.6):
   * the turn it stands in. Absent while it does not.
   */
  readonly formed?: { readonly rotation: number };
  /**
   * A cauldron (v0.7, 5.4, D-252): the stirs of the brew under way and who
   * stirred last (absent at rest), and what its last brew came to: a recipe
   * made, or a cloudy try's marks.
   */
  readonly brew?: {
    readonly stirs: number;
    readonly by: string | null;
    readonly last?: {
      readonly made: string | null;
      readonly slots: readonly string[];
      readonly marks: readonly ("right" | "moved" | "none")[];
      readonly stirs: "right" | "more" | "fewer";
    };
  };
  /**
   * A ritual altar mid-ritual (v0.7, 6.6, D-253): the ritual, its ticks
   * left, the pedestals it took from (any of them gone pauses it) and who
   * began it. Absent at rest.
   */
  readonly ritual?: {
    readonly recipe: string;
    readonly left: number;
    readonly pedestals: readonly { readonly x: number; readonly y: number; readonly z: number }[];
    readonly paused: boolean;
    readonly by: string | null;
    /** An infusion's instability, worked out as it began (v0.7, 5.6, D-256). */
    readonly instability?: number;
  };
  /**
   * A Vitality Font (v0.9, 5.2, D-350): the Vitality in its tank, its tier
   * as last read from its rings, and the tick of its last craft, from which
   * charging runes bank.
   */
  /**
   * Starlight (v0.9, 5.3): what a store holds, the tick a beam from this
   * piece first fell on iron ore by night, and for a lightwell the day its
   * crystal last grew and the nights its catalyst has given.
   */
  readonly starlight?: {
    readonly stored: number;
    readonly oreAt?: number;
    readonly grewDay?: number;
    readonly nights?: number;
    readonly nightDay?: number;
    /** The tick a beam last filled it (a ritual pedestal works while fed, D-357). */
    readonly fedAt?: number;
  };
  readonly font?: {
    readonly vt: number;
    readonly tier: number;
    readonly lastCraft?: number;
    /** Its tank and the cells its next tier lacks, as last read, for its screen (v0.9, 11.1). */
    readonly cap?: number;
    readonly lacks?: number;
  };
  /** An aspect jar (v0.7, 5.6, D-256): the aspect it keeps and how many phials. */
  readonly jar?: { readonly aspect: string; readonly count: number };
  /** A museum display's one thing (v0.8, 5.10): its item id, also in the world's museum list. */
  readonly display?: { readonly item: string; readonly inst?: ItemInstance };
  /** A Foundry faucet: whether it pours. */
  readonly faucet?: { readonly open: boolean };
  /** When the next thing appears. Null while it rests on a full buffer. */
  readonly generator?: { readonly nextAtTick: number | null };
  readonly door?: { readonly open: boolean };
  /**
   * A cooking station at work (6.7): the dish it is making, worked out when it
   * began, and when it is done. Its ingredients wait in `container`.
   */
  readonly cooking?: { readonly dish: ItemStack | null; readonly doneAtTick: number | null };
  /**
   * A drawer (6.11): its one item, set by the first one put in, how many it
   * holds, and the instance data every one of them shares. Empty, it forgets.
   */
  readonly drawer?: {
    readonly item: string | null;
    readonly count: number;
    readonly inst?: ItemInstance;
  };
  /**
   * Where a link leads (v0.4, 3.2): a gangplank, stairs or a chute. `travel`
   * puts whoever uses it at this spot in this zone. A link with no `to` goes
   * nowhere yet.
   */
  readonly link?: { readonly to: LinkEnd | null };
  /**
   * A dungeon piece (v0.4, 6.9), laid down by the map. `look` names the look
   * it shows (open, found, pressed); `lock` is what holds a door shut; a link
   * knows its `pair`, and whether it is a `shortcut` that opens from its far side.
   */
  readonly fixture?: {
    readonly look: string | null;
    readonly lock?: "key" | "keeper" | "clear" | "puzzle" | "item" | null;
    readonly pair?: string;
    readonly shortcut?: "out" | "in";
    /** A plate: the block laid on it, which holds it down for good (row 7b). */
    readonly block?: string;
    /** A plate a foot left: it stays down until this tick (a puzzle's `holdSec`); a cut bramble grows back then (row 7c). */
    readonly until?: number;
    /** A trial totem: the wave that is out now, from 0 (row 7c). */
    readonly wave?: number;
    /** A chest: the characters who have opened it, each once (v0.6, call 43). */
    readonly opened?: readonly string[];
    /** An aspect lock: the Phial Sling shots that landed on it lately, for a compound's two parents (v0.7, 5.10). */
    readonly parts?: readonly { readonly aspect: string; readonly atTick: number }[];
  };
  /** The tiny helper living in this thing's slot, or null for an empty slot. */
  readonly helper?: { readonly id: string } | null;
  /** Something that eats: fed until a tick, and napping when that has passed. */
  readonly upkeep?: { readonly fedUntilTick: number; readonly napping: boolean };
  /**
   * What grows in a pot, or null for an empty one. `item` is what was planted,
   * handed back when the pot is emptied. `readyAtTick` is null once it is ready.
   */
  readonly planter?: {
    readonly species: string;
    readonly item: string;
    readonly readyAtTick: number | null;
    readonly ready: boolean;
  } | null;
}

/** A thing standing in one air cell. Its cell is its identity. */
export interface TileEntity {
  readonly def: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly state: TileEntityState;
}

/** The tile entities of one zone, keyed by `cellKey`. Immutable like the grid. */
export type TileEntities = ReadonlyMap<string, TileEntity>;

const empty = (count: number) => Array<null>(count).fill(null);

/** The state a definition's components start with: empty slots, an empty tank, a closed door. */
function freshState(def: TileEntityDef): TileEntityState {
  let state: TileEntityState = {};
  for (const component of def.components) {
    if (component.kind === "container") {
      state = { ...state, container: { slots: empty(component.slots) } };
    } else if (component.kind === "accumulator") {
      state = { ...state, accumulator: { units: 0, readyAtTick: null, output: null } };
    } else if (component.kind === "growable") {
      state = { ...state, growable: { stage: 1, thirsty: false } };
    } else if (component.kind === "processor" && component.auto) {
      const { inSlots, outSlots } = component.auto;
      state = {
        ...state,
        processor: { in: empty(inSlots), out: empty(outSlots), recipe: null, doneAtTick: null },
      };
    } else if (component.kind === "tank") {
      state = { ...state, tank: { fluid: null, mb: 0 } };
    } else if (component.kind === "cardSlots") {
      state = { ...state, cards: empty(component.slots) };
    } else if (component.kind === "generator") {
      state = { ...state, generator: { nextAtTick: null } };
    } else if (component.kind === "helperSlot") {
      state = { ...state, helper: null };
    } else if (component.kind === "upkeep") {
      // Hungry when it arrives: it naps until someone feeds it.
      state = { ...state, upkeep: { fedUntilTick: 0, napping: true } };
    } else if (component.kind === "planter") {
      state = { ...state, planter: null };
    } else if (component.kind === "door") {
      state = { ...state, door: { open: false } };
    } else if (component.kind === "foundry") {
      state = {
        ...state,
        foundry: {
          formed: false,
          rotation: 0,
          tank: [],
          magmaMb: 0,
          melting: [],
          doneAtTick: null,
          pausedTicks: null,
        },
      };
    } else if (component.kind === "cooking") {
      state = {
        ...state,
        container: { slots: empty(component.slots) },
        cooking: { dish: null, doneAtTick: null },
      };
    } else if (component.kind === "drawer") {
      state = { ...state, drawer: { item: null, count: 0 } };
    } else if (component.kind === "belt") {
      state = { ...state, belt: { items: [] } };
    } else if (component.kind === "networkNode" && component.role === "storage") {
      state = { ...state, store: { stored: 0, rate: 0 } };
    } else if (component.kind === "faucet") {
      state = { ...state, faucet: { open: false } };
    } else if (component.kind === "fixture" && component.role === "link") {
      // Where it leads is set when it is laid down: docking, or a dungeon's map.
      state = { ...state, link: { to: null } };
    }
  }
  return state;
}

/** A freshly placed tile entity: empty slots, nothing composted, first growth stage. */
export function createTileEntity(def: TileEntityDef, x: number, y: number, z: number): TileEntity {
  return { def: def.id, x, y, z, state: freshState(def) };
}

/**
 * A tile entity with state for every component its definition has now. One
 * that was saved before a component existed (a kiln from before machines ran)
 * gets that part fresh. Returns the same object when nothing was missing.
 */
export function completeTileEntity(def: TileEntityDef, entity: TileEntity): TileEntity {
  const fresh = freshState(def);
  const missing = (Object.keys(fresh) as (keyof TileEntityState)[]).some(
    (key) => entity.state[key] === undefined,
  );
  return missing ? { ...entity, state: { ...fresh, ...entity.state } } : entity;
}

export function tileEntityAt(
  entities: TileEntities,
  x: number,
  y: number,
  z: number,
): TileEntity | undefined {
  return entities.get(cellKey(x, y, z));
}

export function withTileEntity(entities: TileEntities, entity: TileEntity): TileEntities {
  const next = new Map(entities);
  next.set(cellKey(entity.x, entity.y, entity.z), entity);
  return next;
}

export function withoutTileEntity(
  entities: TileEntities,
  x: number,
  y: number,
  z: number,
): TileEntities {
  const key = cellKey(x, y, z);
  if (!entities.has(key)) return entities;
  const next = new Map(entities);
  next.delete(key);
  return next;
}

/** What a workshop made and used, by item id (v0.8, 5.7). */
export interface WorkshopTally {
  readonly made: Readonly<Record<string, number>>;
  readonly used: Readonly<Record<string, number>>;
}
