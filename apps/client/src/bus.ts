import type { StringKey } from "@azalea/content";
import type { Cell, Prompt } from "./game/aim";
import type { PhotoFilter, PhotoFrame } from "./game/photo";
import type { SkyNow } from "./game/nightSky";

/** A player's head on the screen, with what floats over it (issues #172, #183). */
/**
 * The boss of the fight we are in: its def, its health out of 255 and, for one
 * that is shielded while too few of its pieces are cut (the Overseer, D-224),
 * how many are cut of how many it needs.
 */
export interface BossView {
  id: string;
  def: string;
  health: number;
  shield?: { cut: number; down: number };
  /** Its strands, an undone one marked (the Unraveled, v0.7, 5.10). */
  strands?: { aspect: string; undone: boolean }[];
  /**
   * A shifting boss's constellation (the Fallen Star, D-370), the one it has
   * opened to a trace and the whole seconds the opening has left.
   */
  sky?: { constellation: string; open: string | null; secondsLeft: number };
}

export interface Head {
  x: number;
  y: number;
  name: string;
  /** Our own character. */
  self: boolean;
  /** Whole hearts left and the most they can hold, when the host sends them. */
  hearts?: number;
  maxHearts?: number;
}

/**
 * Typed event bus between the Phaser layer and the React UI.
 * The UI never reads Phaser objects directly: the game emits events here,
 * stores listen, and components read the stores.
 */
export interface Bus<Events extends Record<string, unknown>> {
  on<K extends keyof Events>(type: K, handler: (payload: Events[K]) => void): () => void;
  emit<K extends keyof Events>(type: K, payload: Events[K]): void;
}

export function createBus<Events extends Record<string, unknown>>(): Bus<Events> {
  const handlers = new Map<keyof Events, Set<(payload: never) => void>>();
  return {
    on(type, handler) {
      const set = handlers.get(type) ?? new Set();
      set.add(handler as (payload: never) => void);
      handlers.set(type, set);
      return () => set.delete(handler as (payload: never) => void);
    },
    emit(type, payload) {
      // Copy first, so a handler that unsubscribes during emit does not skip its neighbor.
      for (const handler of [...(handlers.get(type) ?? [])]) {
        (handler as (payload: unknown) => void)(payload);
      }
    },
  };
}

/** Events the game layer sends to the UI. Extended per milestone. */
/** The cart we ride, for its HUD (v0.5, 11.1). */
export interface RideView {
  cart: number;
  item: string;
  /** True while we drive: the lever is ours. */
  driver: boolean;
  /** Tiles a second. */
  speed: number;
  /** An engine's wind left, out of 100. Null for any other cart. */
  wind: number | null;
  /** The way the next junction ahead sends us, or null with none in reach. */
  next: "straight" | "branch" | null;
}

export interface GameEvents extends Record<string, unknown> {
  "game:ready": { renderer: "webgl" | "canvas" };
  /** Sent twice a second while the world is shown in debug mode (the renderer check). */
  "world:stats": { fps: number; drawCalls: number; faces: number };
  /** What the secondary button would do now (11.3), or null for nothing. */
  "world:prompt": { prompt: Prompt | null; note: Prompt | null; front?: Prompt | null };
  /** The layer of the cell aimed at, and how far above the ground underfoot it is (11.2). */
  "world:aim": { aim: { layer: number; rise: number } | null };
  /** A short line to show: why something cannot be done, or which layer is aimed at. */
  "world:toast": { key: StringKey; vars: Record<string, string | number> };
  /** The player used a crafting station. The UI opens its screen. */
  /** Our own predicted position, each time it changes. */
  "world:moved": { x: number; y: number };
  /** Where each player's head is on the screen, in CSS pixels, every frame: chat bubbles float there. */
  "world:heads": { heads: Record<string, Head> };
  "world:station": { cell: Cell; station: string };
  /** The player used a notice board. The UI opens it (11.1). */
  "world:board": { cell: Cell };
  /** A touch stroke drawn and waiting for the tick: how many cells it covers, or null when it is gone. */
  "world:stroke": { cells: number | null };
  /** The pick button found what places the block aimed at. */
  "world:picked": { item: string };
  /** A mystery pod opened here, in world tiles. */
  "world:pod": { outcome: string; x: number; y: number };
  "world:puff": { x: number; y: number };
  /**
   * A v0.8 moment at a cell (10.3): a cross sprouted or a district formed or
   * levelled. Until its set piece is baked, a shockwave and glints stand in.
   */
  /** A set piece's moment (v0.8, 10.3): a cross (petal), a district (glow) or a museum set at our feet. */
  "world:moment": { x: number; y: number; z: number; ring: "petal" | "glow" | "museum" };
  /** We came into a new place (home, or a floor of a dungeon): its name shows for a while (7.2). */
  "world:place": { key: StringKey };
  /** The boss of the fight we are in (its def and health out of 255), or none. */
  /** The dungeon floor we stand on, by index, or null outside a dungeon (D-109). */
  "world:floor": { index: number | null };
  "world:boss": { boss: BossView | null };
  /** 6:00 came: the sprinklers have watered their tiles (6.4). */
  "world:morning": Record<string, never>;
  /** The color of the hour over the world (0xffffff by day) and how many lights glow in view. */
  "world:light": { ambient: number; lights: number };
  /** The sky behind the world (v0.9 row 5): the hour, tonight's sky and the camera; null with no world. */
  "world:sky": SkyNow | null;
  /** A brew was drunk or a splash tonic thrown from the bag (v0.7, 5.4, D-258). */
  "ui:brewUsed": { splash: boolean };
  /** The UI chose a community project to place, or stopped placing one (5.6). */
  "ui:placing": { project: string | null };
  /** A blueprint in hand to place as a ghost, or none (v0.6, 11.1). */
  "ui:blueprint": { code: string | null; size: readonly [number, number, number] | null };
  /** A job is being given at the board (6.7): which kind, and which cell is picked next. */
  "ui:assigning": {
    assigning: { kind: string; step: "site" | "chest"; prompt?: string } | null;
  };
  /** The player picked a job's site or chest in the world. */
  "world:jobPick": { cell: Cell };
  /** The player used a sign or a mirror (v0.4, calls 26 and 27). The UI opens it. */
  "world:sign": { cell: Cell };
  /** The player used a Calling Stone (v0.7, 11.1). The UI opens the callings. */
  "world:callingStone": { cell: Cell };
  /** The player used a golem bench (v0.9, 11.1). The UI opens its screen. */
  "world:golemBench": { cell: Cell };
  /** Stargazing pieces (v0.9, 11.1): the telescope, the attunement altar and the grindstone. */
  "world:stargaze": { cell: Cell };
  "world:starAltar": { cell: Cell };
  "world:grindstone": { cell: Cell };
  /** A Research Desk (v0.7, 11.1): the Field Journal and its puzzles. */
  "world:desk": { cell: Cell };
  "world:duct": { cell: Cell };
  "world:signal": { cell: Cell };
  "world:mirror": { cell: Cell };
  "world:banner": { cell: Cell };
  "world:workshop": { cell: Cell };
  /** The player used a game table (6.13). The UI opens its board. */
  "world:draughts": { cell: Cell };
  "world:helm": { cell: Cell };
  /** A Master Stone used: its rite as its stones stand (v0.9, 11.1). */
  "world:masterStone": { cell: Cell; standing: string | null; near: string; missing: number };
  /** The blueprint tool picked a box (v0.6, 11.1). The UI asks for its height and name. */
  "world:blueprintBox": { from: Cell; to: Cell };
  /** A blueprint in hand set down with its bottom's middle at a cell, turned by `rotation`. */
  "world:blueprintPlace": { cell: Cell; rotation: number };
  /** The player used a station on the rails (v0.6, 11.1). The UI opens its sign. */
  "world:railStation": { cell: Cell };
  /** The player used the Eddy's whirl stone (5.10). The UI opens its depths. */
  "world:eddy": Record<string, never>;
  /** The player used a cart (5.4). The UI opens what can be done with it. */
  "world:cart": { cart: number };
  /** The cart we ride, or null once off (11.1). */
  "world:ride": { ride: RideView | null };
  /** Photo mode began or ended (call 28): the camera pans and the player stands still. */
  "ui:photo": { on: boolean };
  /** Take the photo as it is now, with a filter and a frame. */
  "ui:photoTake": { filter: PhotoFilter; frame: PhotoFrame };
  /** The photo taken, as a PNG data URL, and the file name to save it as. */
  "world:photo": { url: string; name: string };
  /** Capture the world as it is now for a bug report (issue 241): the canvas only, no HUD. */
  "ui:bugShot": Record<string, never>;
  /** That capture as base64 PNG (no data URL prefix), or null when it could not be made small enough. */
  "world:bugShot": { png: string | null };
  /** The new spot of a project's site being moved by Linden's service (5.17). */
  "world:moveSite": { cell: Cell; rotation: number };
  /** Dev builds only: play a baked effect at a cell, so it can be looked at (11.3). */
  "dev:effect": { sprite: string; x: number; y: number; z: number; hold?: number };
}

export const gameBus = createBus<GameEvents>();
