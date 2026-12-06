import { en, type StringKey } from "@azalea/content";
import { UNBOUND } from "@azalea/protocol";
import { t } from "../i18n";
import type { BindAction, BindDevice } from "../input/bindings";

const isKey = (key: string): key is StringKey => key in en;

/** What a key code reads as: `KeyE` is E, `ShiftLeft` is Left Shift, a chord is Ctrl+E. */
export function keyLabel(input: string): string {
  if (input === UNBOUND) return t("ui.controls.none");
  if (input.startsWith("Ctrl+")) return t("ui.controls.ctrl", { key: keyLabel(input.slice(5)) });
  const named = `ui.controls.key.${input}`;
  if (isKey(named)) return t(named);
  const plain = /^(?:Key|Digit)(.+)$/.exec(input);
  if (plain?.[1]) return plain[1];
  const numpad = /^Numpad(.+)$/.exec(input);
  if (numpad?.[1]) return t("ui.controls.numpad", { key: numpad[1] });
  return input;
}

/** What a button of the standard mapping reads as: `b0` is A. */
export function padLabel(input: string): string {
  const named = `ui.controls.pad.${input}`;
  return isKey(named) ? t(named) : t("ui.controls.none");
}

export function inputLabel(device: BindDevice, inputs: readonly string[]): string {
  if (inputs.length === 0) return t("ui.controls.none");
  return inputs.map((input) => (device === "key" ? keyLabel(input) : padLabel(input))).join(" / ");
}

export function actionLabel(action: BindAction): string {
  const key = `ui.controls.action.${action}`;
  return isKey(key) ? t(key) : action;
}
