import { SIM_TICK_RATE, markerAt, needleAt } from "@azalea/sim";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { t } from "../i18n";
import { readPad } from "../input/gamepadFocus";
import { usePlay } from "../services";
import { Button } from "./controls";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";
const TICK_MS = 1000 / SIM_TICK_RATE;
/** How long a loom beat stays lit, in ticks. */
const BEAT_GLOW = 3;

/**
 * A craft minigame under way (6.10): the hammer's marker, the wheel's needle
 * or the loom's beat, one big button and Skip. The button is pressed the
 * same with a finger, a mouse, Space or Enter, and the gamepad's A: a press
 * strikes or taps, and the wheel wants it held and let go. Markers are drawn
 * where the host will find them when an input sent now arrives, as the reel
 * is, so a slow connection still lines up.
 */
export function CraftGame() {
  const game = usePlay((state) => state.minigame);
  const rtt = usePlay((state) => state.rttMs);
  const input = usePlay((state) => state.minigameInput);
  const skip = usePlay((state) => state.minigameSkip);
  const [now, setNow] = useState(() => performance.now());
  /** `performance.now()` when the wheel was pressed, or null while nothing is held. */
  const [pressedAt, setPressedAt] = useState<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const active = game !== null;
  const kind = game?.kind;

  useEffect(() => {
    if (!active) return;
    // A frame later, once the craft screen it came from has closed and let go of the focus.
    const focus = setTimeout(() => button.current?.focus(), 0);
    let frameId = 0;
    const step = () => {
      setNow(performance.now());
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => {
      clearTimeout(focus);
      cancelAnimationFrame(frameId);
    };
  }, [active]);

  const down = () => {
    if (kind === "wheel") {
      if (pressedAt !== null) return;
      setPressedAt(performance.now());
      input("press");
    } else {
      input("tap");
    }
  };
  const up = () => {
    if (kind !== "wheel" || pressedAt === null) return;
    setPressedAt(null);
    input("release");
  };
  // Kept fresh for the gamepad loop, which outlives a render.
  const handlers = useRef({ down, up });
  handlers.current = { down, up };

  // The gamepad's A works the big button while it has the focus. The focus
  // navigation clicks it too, and a click alone does nothing here.
  useEffect(() => {
    if (!active) return;
    let held = false;
    let frameId = 0;
    const poll = () => {
      frameId = requestAnimationFrame(poll);
      const pad = navigator.getGamepads?.().find((p) => p !== null);
      const pressed = pad ? readPad(pad).confirm : false;
      const focused = document.activeElement === button.current;
      if (pressed && !held && focused) handlers.current.down();
      if (!pressed && held) handlers.current.up();
      held = pressed;
    };
    frameId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(frameId);
  }, [active]);

  if (!game) return null;
  const { pattern } = game;
  const since = game.heardTick - game.startTick + (now - game.heardAtMs + rtt()) / TICK_MS;
  const best = game.kind === "loom" ? pattern.rounds / 2 : pattern.rounds;

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, pressed: boolean) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (pressed && event.repeat) return;
    if (pressed) down();
    else up();
  };

  let bar;
  if (game.kind === "loom") {
    // A beat lights the bar; between beats it fills toward the next one.
    const into = ((since % pattern.periodTicks) + pattern.periodTicks) % pattern.periodTicks;
    const lit = into < BEAT_GLOW && since >= pattern.periodTicks - 0.5;
    bar = (
      <div className={`relative mt-1 h-[10px] ${lit ? "bg-leaf-3" : "bg-wood-2"}`}>
        <div
          className="absolute inset-y-0 left-0 bg-wood-4"
          style={{ width: `${(into / pattern.periodTicks) * 100}%` }}
        />
      </div>
    );
  } else {
    const at =
      game.kind === "hammer"
        ? markerAt(pattern, since)
        : pressedAt === null
          ? 0
          : needleAt(pattern, (now - pressedAt) / TICK_MS);
    bar = (
      <div className="relative mt-1 h-[10px] bg-wood-2">
        <div
          className="absolute inset-y-0 bg-leaf-3"
          style={{
            left: `${pattern.zoneFrom * 100}%`,
            width: `${(pattern.zoneTo - pattern.zoneFrom) * 100}%`,
          }}
        />
        <div
          className="absolute inset-y-[-2px] w-[4px] bg-ink-1"
          style={{ left: `calc(${at * 100}% - 2px)` }}
        />
      </div>
    );
  }

  const verb =
    game.kind === "hammer"
      ? "ui.minigame.strike"
      : game.kind === "wheel"
        ? "ui.minigame.hold"
        : "ui.minigame.tap";
  return (
    <div role="status" className={`${frame} pointer-events-auto w-64 px-2 py-2 text-sm`}>
      <p>{t(`ui.minigame.${game.kind}`)}</p>
      {bar}
      <div className="mt-1 flex items-center gap-2">
        {/* One pip a strike, hold or tap, filled once it is in. */}
        <div className="flex gap-[2px]" aria-hidden>
          {Array.from({ length: pattern.rounds }, (_, round) => (
            <span
              key={round}
              className={`h-[6px] w-[6px] ${round < game.done ? "bg-wood-4" : "bg-wood-2"}`}
            />
          ))}
        </div>
        <p>{t("ui.minigame.good", { good: game.good, rounds: best })}</p>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          ref={button}
          type="button"
          className="px-frame px-focus px-lip px-press min-h-11 flex-1 touch-none select-none bg-wood-5 px-4 py-2 text-base font-bold text-ink-1"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            down();
          }}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={(event) => onKey(event, true)}
          onKeyUp={(event) => onKey(event, false)}
        >
          {t(verb)}
        </button>
        <Button quiet onClick={skip}>
          {t("ui.minigame.skip")}
        </Button>
      </div>
    </div>
  );
}
