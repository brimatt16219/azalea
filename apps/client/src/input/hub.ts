import type { InputBindings } from "@azalea/protocol";
import type { HeldInput } from "../game/prediction";

/** The device a player is using right now. The HUD shows its glyphs (12). */
export type Device = "keyboard" | "touch" | "gamepad";

/** Things that happen once per press (12). Held things are read as state instead. */
export type InputAction =
  /**
   * The use button. `front` is a key press (E): it uses the cell we face,
   * whatever the mouse rests on (issue 164).
   */
  | { type: "secondary"; front?: true }
  | { type: "layerUp" }
  | { type: "layerDown" }
  | { type: "hotbar"; slot: number }
  | { type: "hotbarNext" }
  | { type: "hotbarPrev" }
  | { type: "openBag" }
  | { type: "openChat" }
  | { type: "openAlmanac" }
  /** Tell me about the thing in hand. */
  | { type: "lookUp" }
  | { type: "menu" }
  /** Build mode (v0.3 spec, 6.12): on and off, take back, turn, pick what is aimed at. */
  | { type: "buildMode" }
  | { type: "undo" }
  | { type: "rotate" }
  | { type: "pickBlock" }
  /** On touch a drawn stroke waits for a tick or a cross (11.2). */
  | { type: "strokeConfirm" }
  /** A dodge roll the way the player moves, or faces (v0.4, 6.8). */
  | { type: "dodge" }
  /** Manual combat: weapons out or away (D-151). */
  | { type: "draw" }
  /** The network overlay on or off (v0.6, 11.1). */
  | { type: "overlay" }
  /** The view turned a quarter, clockwise (1) or back (-1) (issue #233). */
  | { type: "turnView"; way: 1 | -1 }
  /** The active calling's capstone (v0.7, 12): C, the HUD button, or the bag's button held on a pad. */
  | { type: "capstone" }
  | { type: "strokeCancel" };

/** How a build stroke lays blocks: one at a time, a line, or a filled rectangle. */
/** `swap` is the Mason's trowel taking a block for the held one (D-245), shown while it is carried. */
export type BuildTool = "single" | "line" | "rect" | "blueprint" | "swap";
/** Which way build mode turns a block it places (R, RB, or the toolbar). */
export type BuildFacing = "n" | "e" | "s" | "w";

export interface BuildState {
  on: boolean;
  tool: BuildTool;
  facing: BuildFacing;
}

export const FACINGS: readonly BuildFacing[] = ["s", "w", "n", "e"];

/**
 * Manual combat (D-151): whether the character aims by hand, and whether its
 * weapons are out, so the button that breaks attacks instead.
 */
export interface CombatState {
  manual: boolean;
  drawn: boolean;
}

/**
 * Where the player points. A point on the screen (mouse, a finger on the
 * world), a direction away from the character (the right stick), or nothing,
 * which means "whatever is in front of me".
 */
export type Aim =
  | { kind: "point"; x: number; y: number }
  | { kind: "stick"; dx: number; dy: number }
  | { kind: "front" };

interface Held {
  dx: number;
  dy: number;
  leap: boolean;
  primary: boolean;
}

const REST: Held = { dx: 0, dy: 0, leap: false, primary: false };
/** What opens a screen, and so closes it again while one is open (issue #248). */
export function isToggle(action: InputAction): boolean {
  return action.type === "openBag" || action.type === "openAlmanac" || action.type === "menu";
}

const sign = (value: number): -1 | 0 | 1 => (value < 0 ? -1 : value > 0 ? 1 : 0);

/**
 * The action layer (docs/20-milestone-v0.1-spec.md, 12). Devices write what
 * the player is doing in here, and the game and the screens read it from
 * here. Nothing else ever reads a device.
 */
export interface InputHub {
  /** Movement and leap, summed over the devices. */
  held(): HeldInput;
  /** True while the break button is down. */
  primary(): boolean;
  aim(): Aim;
  /** Where the aim was when the break button went down: a build stroke starts there (11.2). */
  pressAim(): Aim;
  device(): Device;
  /** False while a menu or a screen covers the world: everything rests. */
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;

  /** For devices. Only the fields given change. */
  hold(device: Device, state: Partial<Held>): void;
  point(device: Device, aim: Aim): void;
  press(device: Device, action: InputAction): void;

  onAction(listener: (action: InputAction) => void): () => void;
  /**
   * A press of what opens a screen, made while a screen is open (issue #248):
   * the same key closes it. Only `openBag`, `openAlmanac` and `menu` come here.
   */
  onToggle(listener: (action: InputAction) => void): () => void;
  onDevice(listener: (device: Device) => void): () => void;

  /** Build mode, read by the scene and shown by the toolbar. Breaking is off while it is on. */
  build(): BuildState;
  setBuild(state: Partial<BuildState>): void;
  onBuild(listener: (state: BuildState) => void): () => void;

  /** The character's remapped keys and buttons (12). Devices read them on every input. */
  bindings(): InputBindings;
  setBindings(bindings: InputBindings): void;

  /** Manual combat and drawn weapons (D-151), read by the scene and shown by the HUD. */
  combat(): CombatState;
  setCombat(state: Partial<CombatState>): void;
  onCombat(listener: (state: CombatState) => void): () => void;
}

export function createInputHub(first: Device = "keyboard"): InputHub {
  const held = new Map<Device, Held>();
  let aim: Aim = { kind: "front" };
  let pressAim: Aim = aim;
  let device = first;
  let enabled = false;
  const actionListeners = new Set<(action: InputAction) => void>();
  const toggleListeners = new Set<(action: InputAction) => void>();
  const deviceListeners = new Set<(device: Device) => void>();
  const buildListeners = new Set<(state: BuildState) => void>();
  let build: BuildState = { on: false, tool: "single", facing: "s" };
  let bindings: InputBindings = {};
  let combat: CombatState = { manual: false, drawn: false };
  const combatListeners = new Set<(state: CombatState) => void>();

  const used = (next: Device) => {
    if (next === device) return;
    device = next;
    for (const listener of [...deviceListeners]) listener(device);
  };

  return {
    held() {
      let dx = 0;
      let dy = 0;
      let leap = false;
      if (enabled) {
        for (const state of held.values()) {
          dx += state.dx;
          dy += state.dy;
          // A build stroke drags with the button held: no leaping off the island mid-line.
          leap ||= state.leap && !build.on;
        }
      }
      return { dx: sign(dx), dy: sign(dy), leap };
    },
    primary: () => enabled && [...held.values()].some((state) => state.primary),
    aim: () => aim,
    pressAim: () => pressAim,
    device: () => device,
    get enabled() {
      return enabled;
    },
    setEnabled(next) {
      enabled = next;
      // A key let go while a menu was open never tells us. Start from rest.
      if (!next) held.clear();
    },

    hold(from, state) {
      if (!enabled) return;
      const before = held.get(from) ?? REST;
      const next = { ...before, ...state };
      if (next.primary && !before.primary) pressAim = aim;
      held.set(from, next);
      if (next.dx !== 0 || next.dy !== 0 || next.leap || next.primary) used(from);
    },
    point(from, next) {
      aim = next;
      if (next.kind !== "front") used(from);
    },
    press(from, action) {
      used(from);
      if (!enabled) {
        if (isToggle(action)) for (const listener of [...toggleListeners]) listener(action);
        return;
      }
      for (const listener of [...actionListeners]) listener(action);
    },
    onToggle(listener) {
      toggleListeners.add(listener);
      return () => {
        toggleListeners.delete(listener);
      };
    },

    onAction(listener) {
      actionListeners.add(listener);
      return () => {
        actionListeners.delete(listener);
      };
    },
    onDevice(listener) {
      deviceListeners.add(listener);
      return () => {
        deviceListeners.delete(listener);
      };
    },

    build: () => build,
    setBuild(state) {
      const next = { ...build, ...state };
      if (next.on === build.on && next.tool === build.tool && next.facing === build.facing) return;
      build = next;
      for (const listener of [...buildListeners]) listener(build);
    },
    onBuild(listener) {
      buildListeners.add(listener);
      return () => {
        buildListeners.delete(listener);
      };
    },

    bindings: () => bindings,
    setBindings(next) {
      bindings = next;
    },

    combat: () => combat,
    setCombat(state) {
      const next = { ...combat, ...state };
      // Only manual combat draws weapons.
      if (!next.manual) next.drawn = false;
      if (next.manual === combat.manual && next.drawn === combat.drawn) return;
      combat = next;
      for (const listener of [...combatListeners]) listener(combat);
    },
    onCombat(listener) {
      combatListeners.add(listener);
      return () => {
        combatListeners.delete(listener);
      };
    },
  };
}
