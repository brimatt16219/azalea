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
}

export type EventKind =
  | "grow"
  | "leafDecay"
  | "idle"
  | "accumulatorDone"
  | "activityDone"
  | "grassSpread"
  | "sprout"
  | "gift";

/** Something due at a tick. Keys are unique per zone: scheduling a key again replaces it. */
export interface ScheduledEvent {
  readonly atTick: number;
  readonly key: string;
  readonly kind: EventKind;
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly profileId?: string;
}

export interface BreakProgress {
  /** 0 to 1. At 1 the target breaks. */
  readonly progress: number;
  readonly lastTouchedTick: number;
}

/** An item floating in the world. */
export interface Drop {
  readonly id: number;
  readonly stack: ItemStack;
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly despawnAtTick: number;
  /** The player who dropped it cannot take it back until this tick. */
  readonly heldFrom?: { readonly profileId: string; readonly untilTick: number };
}

export type Activity =
  | {
      readonly kind: "craft";
      readonly recipe: string;
      readonly count: number;
      readonly endsAtTick: number;
    }
  | { readonly kind: "fill"; readonly slot: number; readonly endsAtTick: number };

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Player {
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
}

/** One side of an item move: a slot of the player's own inventory or of their open container. */
export interface SlotRef {
  readonly c: "inv" | "container";
  /** -1 on the `to` side means "wherever it fits". */
  readonly slot: number;
}

export type InteractVerb = "open" | "till" | "fill" | "water" | "harvest" | "deposit" | "collect";

/** Everything that can happen to a world. Player intents carry who asked. */
export type GameAction =
  | { readonly type: "tick" }
  /** A character enters the world. The host builds the player from its saved character. */
  | { readonly type: "join"; readonly player: Player }
  /** A character leaves. A craft in progress is delivered first, so nothing is lost. */
  | { readonly type: "leave"; readonly profileId: string }
  | { readonly type: "move"; readonly profileId: string; readonly input: MoveInput }
  | { readonly type: "selectSlot"; readonly profileId: string; readonly slot: number }
  | ({ readonly type: "breakStart"; readonly profileId: string } & Cell)
  | { readonly type: "breakCancel"; readonly profileId: string }
  | ({ readonly type: "place"; readonly profileId: string; readonly slot: number } & Cell)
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
    }
  | ({ readonly type: "repair"; readonly profileId: string; readonly slot: number } & Cell)
  | {
      readonly type: "moveItem";
      readonly profileId: string;
      readonly from: SlotRef;
      readonly to: SlotRef;
      readonly count: number;
    }
  | {
      readonly type: "dropItem";
      readonly profileId: string;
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
  | "wrong_target";

/** What the host needs to tell clients about. Drops and bodies are read from the state itself. */
export type GameEvent =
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
  /** A gift appeared. The cell is the one it appeared beside (the bud), for the sparkle. */
  | ({ readonly type: "gift"; readonly zoneId: string; readonly item: string } & Cell)
  /** The character as it left, for the host to save. */
  | { readonly type: "left"; readonly player: Player };

export interface GameResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  /** Set when the action was refused. The state is then the one passed in. */
  readonly reject?: GameReject;
}
