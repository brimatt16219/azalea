import { balance, type StringKey } from "@azalea/content";
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { debugMode, usePlay, useWorldView } from "../services";
import { Button } from "./controls";
import { ItemSlot, itemName } from "./ItemSlot";
import { Sprite, useUiScale } from "./sprites";
import { TouchControls } from "./TouchControls";

const HOTBAR = balance.inventory.hotbarSlots;
/** Chat lines stay this long after the last one arrived. */
const CHAT_FADE_MS = 8000;

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

function Hotbar() {
  const inventory = usePlay((state) => state.inventory);
  const selected = usePlay((state) => state.selected);
  const select = usePlay((state) => state.select);
  const scale = useUiScale();
  const chosen = useRef<HTMLDivElement>(null);
  const held = inventory[selected] ?? null;

  // On a narrow phone six slots show and the bar swipes (11.4). Keep the one in hand in view.
  useEffect(() => {
    chosen.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected]);

  return (
    <div className="flex flex-col items-center gap-1">
      {held && <p className={`${frame} px-2 text-sm`}>{itemName(held.item)}</p>}
      <div
        role="group"
        aria-label={t("ui.hud.hotbar")}
        className="pointer-events-auto flex max-w-[264px] snap-x overflow-x-auto [scrollbar-width:none] min-[480px]:max-w-none"
      >
        {Array.from({ length: HOTBAR }, (_, slot) => (
          <div key={slot} ref={slot === selected ? chosen : undefined} className="snap-start">
            <ItemSlot
              index={slot + 1}
              scale={scale}
              stack={inventory[slot] ?? null}
              chosen={slot === selected}
              onPick={() => select(slot)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ActivityBar() {
  const activity = usePlay((state) => state.activity);
  const from = usePlay((state) => state.activityFromTick);
  const tick = usePlay((state) => state.tick);
  if (!activity) return null;
  const done = Math.min(1, Math.max(0, (tick - from) / Math.max(1, activity.endsAtTick - from)));
  const output =
    activity.kind === "craft" ? lookups.recipe(activity.recipe)?.outputs[0]?.item : undefined;
  return (
    <div role="status" className={`${frame} w-48 px-2 py-1 text-sm`}>
      <p>{output ? t("ui.hud.making", { name: itemName(output) }) : t("ui.hud.filling")}</p>
      <div className="mt-1 h-[6px] bg-wood-2">
        <div className="h-full bg-leaf-3" style={{ width: `${Math.round(done * 100)}%` }} />
      </div>
    </div>
  );
}

function Toasts() {
  const toasts = usePlay((state) => state.toasts);
  return (
    <ul aria-live="polite" className="flex flex-col items-center gap-1">
      {toasts.map((toast) => (
        <li key={toast.id} className={`${frame} flex items-center gap-2 px-2 py-0.5`}>
          {toast.item && <Sprite id={toast.item} scale={1} />}
          <span>
            {t(toast.key, toast.vars)}
            {toast.item && ` ${itemName(toast.item)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ChatLog() {
  const chat = usePlay((state) => state.chat);
  const chatAtMs = usePlay((state) => state.chatAtMs);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (chatAtMs === 0) return;
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), CHAT_FADE_MS);
    return () => clearTimeout(timer);
  }, [chatAtMs]);
  if (!fresh) return null;
  return (
    <ul aria-live="polite" className="flex max-w-[70vw] flex-col items-start gap-1 sm:max-w-sm">
      {chat.slice(-4).map((line, i) => (
        <li key={`${line.ts}-${i}`} className={`${frame} px-2 py-0.5 text-sm break-words`}>
          {t("ui.chat.says", { name: line.from.name, text: line.text })}
        </li>
      ))}
    </ul>
  );
}

const PROMPT_GLYPH = {
  keyboard: "ui.glyph.mouse_right",
  touch: "ui.touch.icon.place",
  gamepad: "ui.glyph.pad.a",
} as const;

function PromptLine() {
  const prompt = usePlay((state) => state.prompt);
  const device = usePlay((state) => state.device);
  if (!prompt) return null;
  return (
    <p className={`${frame} flex items-center gap-2 px-2 py-0.5`}>
      <Sprite id={PROMPT_GLYPH[device]} scale={1} />
      {t(prompt.key as StringKey, prompt.vars)}
    </p>
  );
}

/**
 * What sits over the world while playing (11.4): the hotbar and the name of
 * the thing in hand, what the use button would do, gains and refusals, the
 * bar of something being made, the last chat lines, and a way to the menu.
 * On a phone, the round buttons too.
 */
export function Hud() {
  const setMenuOpen = useWorldView((state) => state.setMenuOpen);
  const stats = useWorldView((state) => state.stats);
  const device = usePlay((state) => state.device);
  const open = usePlay((state) => state.open);

  return (
    <div className="pointer-events-none fixed inset-0 p-[max(0.5rem,env(safe-area-inset-top))] select-none">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-2">
          {debugMode && stats && (
            <p role="status" className={`${frame} px-2 py-1`}>
              {t("ui.world.stats", { ...stats })}
            </p>
          )}
          <ChatLog />
        </div>
        <div className="flex gap-2">
          {device !== "touch" && (
            <>
              <Button quiet className="pointer-events-auto" onClick={() => open({ kind: "chat" })}>
                {t("ui.hud.chat")}
              </Button>
              <Button quiet className="pointer-events-auto" onClick={() => open({ kind: "bag" })}>
                {t("ui.hud.bag")}
              </Button>
            </>
          )}
          <Button className="pointer-events-auto" onClick={() => setMenuOpen(true)}>
            {t("ui.world.menu")}
          </Button>
        </div>
      </div>

      <div className="absolute inset-x-0 top-16 flex flex-col items-center gap-1">
        <Toasts />
      </div>

      {device === "touch" && <TouchControls />}

      <div className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-1">
        <PromptLine />
        <ActivityBar />
        <Hotbar />
      </div>
    </div>
  );
}
