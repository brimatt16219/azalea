import {
  KEY_ACTIONS,
  PAD_ACTIONS,
  UNBOUND,
  type InputBindings,
  type KeyAction,
  type PadAction,
} from "@azalea/protocol";
import type { InputAction } from "./hub";

/**
 * Remapping (docs/24-milestone-v0.3-spec.md, 12). A binding names an input:
 * a key code (`KeyE`, with `Ctrl+` in front for a chord) or a pad button of
 * the standard mapping (`b0` to `b16`). An action with no entry in the
 * character's bindings keeps its defaults, less any input another action
 * was given. Escape and Start always open the menu.
 */
export type BindDevice = "key" | "pad";
export type BindAction = KeyAction | PadAction;

/**
 * When an action listens. A shoulder of the pad leaps while playing and
 * takes back in build mode, so the two may share it. `always` shares with
 * nothing.
 */
type Context = "always" | "play" | "build";

const KEY_DEFAULTS: Record<KeyAction, readonly string[]> = {
  moveUp: ["KeyW", "ArrowUp"],
  moveDown: ["KeyS", "ArrowDown"],
  moveLeft: ["KeyA", "ArrowLeft"],
  moveRight: ["KeyD", "ArrowRight"],
  leap: ["ShiftLeft", "ShiftRight"],
  primary: [],
  secondary: ["KeyE"],
  layerUp: ["KeyQ"],
  layerDown: ["KeyZ"],
  hotbarPrev: [],
  hotbarNext: [],
  openBag: ["Tab", "KeyI"],
  openChat: ["Enter"],
  openAlmanac: ["KeyJ"],
  lookUp: ["KeyR"],
  buildMode: ["KeyB"],
  undo: ["Ctrl+KeyZ"],
  rotate: ["KeyR"],
  pickBlock: [],
  dodge: ["Space"],
  draw: ["KeyF"],
  overlay: ["KeyN"],
  turnLeft: ["Comma"],
  turnRight: ["Period"],
  capstone: ["KeyC"],
};

/** Standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Start, 10 LS, 11 RS, 12 to 15 the d-pad. */
const PAD_DEFAULTS: Record<PadAction, readonly string[]> = {
  leap: ["b4"],
  primary: ["b7"],
  secondary: ["b0"],
  layerUp: ["b12"],
  layerDown: ["b13"],
  hotbarPrev: ["b14"],
  hotbarNext: ["b15"],
  openBag: ["b3"],
  openChat: ["b2"],
  openAlmanac: ["b8"],
  lookUp: ["b11"],
  undo: ["b4"],
  rotate: ["b5"],
  pickBlock: ["b11"],
  dodge: ["b1"],
  draw: ["b6"],
  overlay: ["b10"],
  // RB turns blocks in build mode, and the view while playing. Turning right four times goes round.
  turnLeft: [],
  turnRight: ["b5"],
  // The bag's button held (v0.7, 12), wherever that button is. A button of its own can be given too.
  capstone: [],
};

const CONTEXT: Partial<Record<BindAction, Context>> = {
  leap: "play",
  lookUp: "play",
  dodge: "play",
  draw: "play",
  turnLeft: "play",
  turnRight: "play",
  capstone: "play",
  undo: "build",
  rotate: "build",
  pickBlock: "build",
};
// On a keyboard undo and pick have keys of their own, so they work outside build mode too.
const KEY_CONTEXT: Partial<Record<BindAction, Context>> = { undo: "always", pickBlock: "always" };

function contextOf(device: BindDevice, action: BindAction): Context {
  return (device === "key" ? KEY_CONTEXT[action] : undefined) ?? CONTEXT[action] ?? "always";
}

const overlaps = (a: Context, b: Context) => a === "always" || b === "always" || a === b;

export function actionsOf(device: BindDevice): readonly BindAction[] {
  return device === "key" ? KEY_ACTIONS : PAD_ACTIONS;
}

function defaultsOf(device: BindDevice, action: BindAction): readonly string[] {
  const table: Partial<Record<BindAction, readonly string[]>> =
    device === "key" ? KEY_DEFAULTS : PAD_DEFAULTS;
  return table[action] ?? [];
}

const keyOf = (device: BindDevice, action: BindAction) => `${device}.${action}`;

/** The inputs of every action of a device, with the character's bindings applied. */
export type Resolved = ReadonlyMap<BindAction, readonly string[]>;

export function resolve(device: BindDevice, bindings: InputBindings): Resolved {
  const actions = actionsOf(device);
  const bound = new Map<BindAction, string>();
  for (const action of actions) {
    const input = bindings[keyOf(device, action)];
    if (input !== undefined) bound.set(action, input);
  }
  const resolved = new Map<BindAction, readonly string[]>();
  for (const action of actions) {
    const own = bound.get(action);
    if (own !== undefined) {
      resolved.set(action, own === UNBOUND ? [] : [own]);
      continue;
    }
    // A default another action was given in the same context is no longer this one's. An
    // action of one mode keeps it from an action that is always on: it wins in its mode.
    const mine = contextOf(device, action);
    const taken = (input: string) =>
      [...bound].some(([other, given]) => {
        const theirs = contextOf(device, other);
        if (other === action || given !== input || !overlaps(mine, theirs)) return false;
        return !(mine !== "always" && theirs === "always");
      });
    resolved.set(
      action,
      defaultsOf(device, action).filter((input) => !taken(input)),
    );
  }
  return resolved;
}

/**
 * The action an input does right now, or null. An action of the current mode
 * (build or play) comes before one that is always on, so after a swap leaves
 * a button shared, the mode's own action wins in its mode.
 */
export function actionAt(
  device: BindDevice,
  resolved: Resolved,
  input: string,
  building: boolean,
): BindAction | null {
  let always: BindAction | null = null;
  for (const [action, inputs] of resolved) {
    if (!inputs.includes(input)) continue;
    const context = contextOf(device, action);
    if (context === "always") always ??= action;
    else if ((context === "build") === building) return action;
  }
  return always;
}

/**
 * Gives an action one input. Whatever else had that input in the same
 * context takes the action's old input instead, so nothing is left with
 * none that had one (a swap).
 */
export function rebind(
  bindings: InputBindings,
  device: BindDevice,
  action: BindAction,
  input: string,
): InputBindings {
  const before = resolve(device, bindings);
  const old = before.get(action)?.[0] ?? UNBOUND;
  const next: Record<string, string> = { ...bindings, [keyOf(device, action)]: input };
  const after = resolve(device, next);
  for (const other of actionsOf(device)) {
    if (other === action || !overlaps(contextOf(device, action), contextOf(device, other))) {
      continue;
    }
    const explicit = bindings[keyOf(device, other)] === input;
    const lostAll = (before.get(other)?.length ?? 0) > 0 && (after.get(other)?.length ?? 0) === 0;
    if (explicit || lostAll) next[keyOf(device, other)] = old;
  }
  return next;
}

/** Every binding of one device put back to its defaults. */
export function resetDevice(bindings: InputBindings, device: BindDevice): InputBindings {
  return Object.fromEntries(
    Object.entries(bindings).filter(([key]) => !key.startsWith(`${device}.`)),
  );
}

/** The input a key event names: its code, with `Ctrl+` while Ctrl or Cmd is down. */
export function keyInput(event: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey">): string {
  return (event.ctrlKey || event.metaKey ? "Ctrl+" : "") + event.code;
}

/** Keys that hold rather than press, by action. */
export const HOLD_ACTIONS: readonly BindAction[] = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "leap",
  "primary",
];

/** What a press of a bound action does in the action layer. Held actions have none. */
const PRESSES: Partial<Record<BindAction, InputAction>> = {
  secondary: { type: "secondary" },
  layerUp: { type: "layerUp" },
  layerDown: { type: "layerDown" },
  hotbarPrev: { type: "hotbarPrev" },
  hotbarNext: { type: "hotbarNext" },
  openBag: { type: "openBag" },
  openChat: { type: "openChat" },
  openAlmanac: { type: "openAlmanac" },
  lookUp: { type: "lookUp" },
  buildMode: { type: "buildMode" },
  undo: { type: "undo" },
  rotate: { type: "rotate" },
  pickBlock: { type: "pickBlock" },
  dodge: { type: "dodge" },
  draw: { type: "draw" },
  overlay: { type: "overlay" },
  turnLeft: { type: "turnView", way: -1 },
  turnRight: { type: "turnView", way: 1 },
  capstone: { type: "capstone" },
};

export function pressOf(action: BindAction | null): InputAction | null {
  return action === null ? null : (PRESSES[action] ?? null);
}
