import { bindableInput } from "@azalea/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import {
  actionsOf,
  keyInput,
  rebind,
  resetDevice,
  resolve,
  type BindAction,
  type BindDevice,
} from "../input/bindings";
import { setCapturing } from "../input/capture";
import { usePlay } from "../services";
import { actionLabel, inputLabel } from "./controlLabels";
import { Button, Screen } from "./controls";

/** Keys that only change another key: never bound alone. */
const MODIFIERS = /^(Control|Meta|Alt)(Left|Right)$|^OS(Left|Right)$/;
const START = 9;

/**
 * Waits for the key that becomes a binding. Escape cancels, and nothing
 * else on the page hears the key meanwhile (not even a sheet's Escape).
 */
function useKeyCapture(active: boolean, done: (input: string | null) => void) {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === "Escape") return done(null);
      if (MODIFIERS.test(event.code) || event.altKey) return;
      const input = keyInput(event);
      if (bindableInput("key", input)) done(input);
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [active, done]);
}

/**
 * Waits for the button that becomes a binding. Buttons already down when it
 * starts (the A that chose the row) count only once let go. Start cancels.
 */
function usePadCapture(active: boolean, done: (input: string | null) => void) {
  useEffect(() => {
    if (!active) return;
    setCapturing(true);
    let frame = 0;
    let held: Set<number> | null = null;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const pad = navigator.getGamepads?.().find((entry) => entry !== null);
      if (!pad) return;
      const down = new Set(pad.buttons.flatMap((button, index) => (button.pressed ? [index] : [])));
      if (held === null) {
        held = down;
        return;
      }
      for (const index of held) if (!down.has(index)) held.delete(index);
      const fresh = [...down].find((index) => !held?.has(index));
      if (fresh === undefined) return;
      done(fresh === START ? null : `b${fresh}`);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      // The button that was bound is still down: the menu takes over once it comes up.
      setTimeout(() => setCapturing(false), 250);
    };
  }, [active, done]);
}

/**
 * Remapping (docs/24-milestone-v0.3-spec.md, 12): every keyboard and gamepad
 * action, kept with the character. Choose a row, then press the new key or
 * button. Whatever had it before takes the old one, so nothing is lost.
 */
export function ControlsScreen({ onClose }: { onClose: () => void }) {
  const bindings = usePlay((state) => state.bindings);
  const setBindings = usePlay((state) => state.setBindings);
  const device = usePlay((state) => state.device);
  const [tab, setTab] = useState<BindDevice>(device === "gamepad" ? "pad" : "key");
  const [waiting, setWaiting] = useState<BindAction | null>(null);
  const resolved = resolve(tab, bindings);

  // The capture hooks hold one callback for as long as they wait; it reads the latest state.
  const pick = useRef<(input: string | null) => void>(() => undefined);
  pick.current = (input) => {
    if (waiting !== null && input !== null) setBindings(rebind(bindings, tab, waiting, input));
    setWaiting(null);
  };
  const finish = useCallback((input: string | null) => pick.current(input), []);
  useKeyCapture(waiting !== null && tab === "key", finish);
  usePadCapture(waiting !== null && tab === "pad", finish);

  return (
    <Screen>
      <h1 className="text-2xl font-bold">{t("ui.controls.title")}</h1>
      <div role="tablist" className="mt-4 flex gap-2">
        {(["key", "pad"] as const).map((each) => (
          <Button
            key={each}
            role="tab"
            autoFocus={tab === each}
            quiet
            active={tab === each}
            aria-selected={tab === each}
            className="flex-1"
            onClick={() => {
              setWaiting(null);
              setTab(each);
            }}
          >
            {t(each === "key" ? "ui.controls.keyboard" : "ui.controls.gamepad")}
          </Button>
        ))}
      </div>
      <p className="mt-3 text-sm opacity-80">
        {t(tab === "key" ? "ui.controls.keyNote" : "ui.controls.padNote")}
      </p>

      <ul className="mt-3 flex flex-col gap-1" data-testid="bindings">
        {actionsOf(tab).map((action) => {
          const label = actionLabel(action);
          const current = inputLabel(tab, resolved.get(action) ?? []);
          const asking = waiting === action;
          return (
            <li key={action} className="flex items-center justify-between gap-2">
              <span className="font-bold">{label}</span>
              <Button
                quiet={!asking}
                active={asking}
                className="min-w-36 text-right"
                aria-label={t("ui.controls.change", { action: label, input: current })}
                onClick={() => setWaiting(asking ? null : action)}
              >
                {asking
                  ? t(tab === "key" ? "ui.controls.pressKey" : "ui.controls.pressButton")
                  : current}
              </Button>
            </li>
          );
        })}
      </ul>
      {waiting !== null && (
        <p role="status" className="mt-2 text-sm opacity-80">
          {t(tab === "key" ? "ui.controls.cancelKey" : "ui.controls.cancelButton")}
        </p>
      )}

      <p className="mt-4 text-sm opacity-80">{t("ui.controls.savedNote")}</p>
      <div className="mt-3 flex flex-col gap-2">
        <Button quiet onClick={() => setBindings(resetDevice(bindings, tab))}>
          {t("ui.controls.reset")}
        </Button>
        <Button onClick={onClose}>{t("ui.controls.back")}</Button>
      </div>
    </Screen>
  );
}
