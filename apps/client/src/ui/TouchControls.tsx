import type { StringKey } from "@azalea/content";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { t } from "../i18n";
import type { InputAction } from "../input/hub";
import { input, usePlay } from "../services";
import { onTouchHand, touchHand, type TouchHand } from "../settings";
import { Sprite } from "./sprites";

interface RoundButtonProps {
  label: StringKey;
  /** Called with true when the finger goes down and false when it lifts. */
  onHold?: (down: boolean) => void;
  onPress?: () => void;
  /** A small number on the corner: things waiting behind the button. */
  badge?: number;
  /** Read out instead of the label, when the badge has something to say. */
  title?: string | undefined;
  children: ReactNode;
}

/** A round touch button, 48 pixels across. It sinks while a finger is on it. */
export function RoundButton({
  label,
  onHold,
  onPress,
  badge = 0,
  title,
  children,
}: RoundButtonProps) {
  const [down, setDown] = useState(false);
  const set = (next: boolean) => {
    setDown(next);
    onHold?.(next);
  };
  return (
    <button
      type="button"
      aria-label={title ?? t(label)}
      className="px-focus pointer-events-auto relative flex h-12 w-12 touch-none items-center justify-center select-none"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onClick={onPress}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Sprite
        id={down ? "ui.touch.button_pressed" : "ui.touch.button"}
        scale={2}
        className="absolute"
      />
      <span className={`relative font-bold text-ink-1 ${down ? "translate-y-[2px]" : ""}`}>
        {children}
      </span>
      {badge > 0 && <Badge count={badge} />}
    </button>
  );
}

/** The number waiting, on the corner of a button. */
export function Badge({ count }: { count: number }) {
  return (
    <span
      aria-hidden
      className="px-frame absolute -top-1 -right-1 min-w-5 bg-petal-4 px-1 text-center text-sm leading-5 font-bold text-ink-1 [--frame:var(--color-petal-1)]"
    >
      {count}
    </span>
  );
}

const press = (action: InputAction) => () => input.press("touch", action);

/** The touch layout of this device (12), following the setting as it changes. */
export function useTouchHand(): TouchHand {
  return useSyncExternalStore(onTouchHand, touchHand);
}

/**
 * The buttons a phone needs (12): break, place or use, leap, layer up and
 * down, bag and chat. The Almanac's book sits at the top, beside the menu.
 * The stick is not here: it appears under the thumb wherever it lands on its
 * half of the world. With the left-handed layout the buttons stand in the
 * bottom left corner, mirrored so the use button is still at the outer edge.
 */
export function TouchControls() {
  const stick = usePlay((state) => state.stick);
  const open = usePlay((state) => state.open);
  const hand = useTouchHand();
  // Only where something can be dodged: a dungeon (6.8).
  const inDungeon = usePlay((state) => state.inDungeon);
  // Manual combat (D-151): weapons out or away, where there is something to fight.
  const manual = usePlay((state) => state.combatMode === "manual");
  const drawn = usePlay((state) => state.drawn);
  return (
    <>
      {stick && (
        <div
          aria-hidden
          className="pointer-events-none fixed"
          style={{ left: stick.x - 48, top: stick.y - 48 }}
        >
          <Sprite id="ui.touch.stick_base" scale={2} />
          <div
            className="absolute"
            style={{ left: 24 + Math.round(stick.knobX), top: 24 + Math.round(stick.knobY) }}
          >
            <Sprite id="ui.touch.stick_knob" scale={2} />
          </div>
        </div>
      )}
      <div
        data-testid="touch-buttons"
        className={`absolute bottom-16 grid grid-cols-3 gap-2 ${
          hand === "left"
            ? "left-[max(0.5rem,env(safe-area-inset-left))] [direction:rtl]"
            : "right-[max(0.5rem,env(safe-area-inset-right))]"
        }`}
      >
        <RoundButton label="ui.hud.layerUp" onPress={press({ type: "layerUp" })}>
          {t("ui.hud.layerUp")}
        </RoundButton>
        <RoundButton label="ui.hud.bag" onPress={() => open({ kind: "bag" })}>
          <Sprite id="ui.touch.icon.bag" scale={2} />
        </RoundButton>
        <RoundButton label="ui.hud.chat" onPress={() => open({ kind: "chat" })}>
          <Sprite id="ui.touch.icon.chat" scale={2} />
        </RoundButton>
        <RoundButton label="ui.hud.layerDown" onPress={press({ type: "layerDown" })}>
          {t("ui.hud.layerDown")}
        </RoundButton>
        <RoundButton label="ui.hud.leap" onHold={(leap) => input.hold("touch", { leap })}>
          <Sprite id="ui.touch.icon.leap" scale={2} />
        </RoundButton>
        <RoundButton label="ui.hud.place" onPress={press({ type: "secondary" })}>
          <Sprite id="ui.touch.icon.place" scale={2} />
        </RoundButton>
        {inDungeon && manual ? (
          <RoundButton label="ui.hud.draw" onPress={press({ type: "draw" })}>
            {t(drawn ? "ui.hud.sheathe" : "ui.hud.draw")}
          </RoundButton>
        ) : (
          // Turns the view a quarter; four presses go all the way round (issue #233).
          <RoundButton label="ui.hud.turn" onPress={press({ type: "turnView", way: 1 })}>
            {t("ui.hud.turn")}
          </RoundButton>
        )}
        {inDungeon ? (
          <RoundButton label="ui.hud.dodge" onPress={press({ type: "dodge" })}>
            {t("ui.hud.dodge")}
          </RoundButton>
        ) : (
          <span />
        )}
        <RoundButton label="ui.hud.use" onHold={(primary) => input.hold("touch", { primary })}>
          <Sprite id="ui.touch.icon.use" scale={2} />
        </RoundButton>
      </div>
    </>
  );
}
