import { z } from "zod";

/**
 * Control remapping (docs/24-milestone-v0.3-spec.md, 12). A character keeps
 * its remapped keys and buttons as one flat record: `key.<action>` to a key
 * code (with `Ctrl+` in front for a chord), `pad.<action>` to a button of the
 * standard mapping (`b0` to `b16`), and `none` to leave an action unbound.
 * An action with no entry keeps its default. Escape and Start always open
 * the menu and can never be bound, so a player can always reach the
 * settings to undo a remap.
 */

/** Keyboard actions that can be remapped. The mouse buttons, digits and Escape stay as they are. */
export const KEY_ACTIONS = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "leap",
  "primary",
  "secondary",
  "layerUp",
  "layerDown",
  "hotbarPrev",
  "hotbarNext",
  "openBag",
  "openChat",
  "openAlmanac",
  "lookUp",
  "buildMode",
  "undo",
  "rotate",
  "pickBlock",
  // v0.4: the dodge roll (6.8)
  "dodge",
  // v0.5: weapons out or away, in manual combat (D-151)
  "draw",
  // v0.6: the network overlay (11.1, D-212)
  "overlay",
  // The view turned a quarter either way (issue #233)
  "turnLeft",
  "turnRight",
  // v0.7: the active calling's capstone (12)
  "capstone",
] as const;

/**
 * Gamepad actions that can be remapped. The sticks stay as they are. Build
 * mode is the Almanac's button held (D-091), wherever that button is.
 */
export const PAD_ACTIONS = [
  "leap",
  "primary",
  "secondary",
  "layerUp",
  "layerDown",
  "hotbarPrev",
  "hotbarNext",
  "openBag",
  "openChat",
  "openAlmanac",
  "lookUp",
  "undo",
  "rotate",
  "pickBlock",
  // v0.4: the dodge roll on B (D-091)
  "dodge",
  // v0.5: weapons out or away, in manual combat (D-151)
  "draw",
  // v0.6: the network overlay (11.1, D-212)
  "overlay",
  // The view turned a quarter either way (issue #233)
  "turnLeft",
  "turnRight",
  // v0.7: the active calling's capstone; by default the bag's button held (12)
  "capstone",
] as const;

export type KeyAction = (typeof KEY_ACTIONS)[number];
export type PadAction = (typeof PAD_ACTIONS)[number];

/** The most entries a character's bindings may hold. */
export const MAX_BINDINGS = 64;
/** Start, button 9 of the standard mapping, always opens the menu. */
export const PAD_MENU_BUTTON = 9;

export const UNBOUND = "none";

const KEY_CODE = /^(Ctrl\+)?[A-Za-z][A-Za-z0-9]{0,23}$/;
const PAD_BUTTON = /^b([0-9]|1[0-6])$/;

/** Whether `input` can be bound to an action of a device. */
export function bindableInput(device: "key" | "pad", input: string): boolean {
  if (input === UNBOUND) return true;
  if (device === "key") return KEY_CODE.test(input) && !/^(Ctrl\+)?Escape$/.test(input);
  return PAD_BUTTON.test(input) && input !== `b${PAD_MENU_BUTTON}`;
}

const knownKey = new Set<string>([
  ...KEY_ACTIONS.map((action) => `key.${action}`),
  ...PAD_ACTIONS.map((action) => `pad.${action}`),
]);

export type InputBindings = Readonly<Record<string, string>>;

export const InputBindingsSchema = z
  .record(z.string().max(32), z.string().max(32))
  .refine((bindings) => Object.keys(bindings).length <= MAX_BINDINGS, {
    message: `at most ${MAX_BINDINGS} bindings`,
  })
  .refine((bindings) => Object.keys(bindings).every((key) => knownKey.has(key)), {
    message: "a binding names an action that is not remappable",
  })
  .refine(
    (bindings) =>
      Object.entries(bindings).every(([key, input]) =>
        bindableInput(key.startsWith("pad.") ? "pad" : "key", input),
      ),
    { message: "a binding names an input that cannot be bound" },
  );

/**
 * The entries of saved bindings that are still valid: an action that was
 * renamed or dropped since is forgotten (its default comes back), rather
 * than a character failing to load.
 */
export function keepKnownBindings(bindings: Readonly<Record<string, string>>): InputBindings {
  const kept = Object.entries(bindings).filter(
    ([key, input]) =>
      knownKey.has(key) && bindableInput(key.startsWith("pad.") ? "pad" : "key", input),
  );
  return Object.fromEntries(kept.slice(0, MAX_BINDINGS));
}
