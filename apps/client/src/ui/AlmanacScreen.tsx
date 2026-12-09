import type { QuestDef, StringKey } from "@azalea/content";
import { balance } from "@azalea/content";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import {
  almanacTabs,
  objectiveLines,
  questState,
  questsOfTab,
  thingName,
  waitingClaims,
  whatNow,
  type QuestState,
} from "./almanac";
import { Button } from "./controls";
import { RecipeLine, ThingButton } from "./LookupScreen";
import { DEFAULT_SHAPE, firstToWorkOn, layOutQuests, questLine } from "./questLayout";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/** Pixels between quests on the graph, and the size of one. */
const STEP_X = 72;
const STEP_Y = 60;
const NODE = 48;
const LINE = 4;
/** How far a chapter's backing reaches past its quests. */
const BAND_PAD = 6;
const LANE_ROWS = DEFAULT_SHAPE.lane;

const questName = (quest: QuestDef) => t(quest.name as StringKey);

const NODE_TONE: Record<QuestState, string> = {
  locked: "bg-glow-3 opacity-50 [--frame:var(--color-ink-3)]",
  open: "bg-sky-4 [--frame:var(--color-wood-4)]",
  done: "bg-petal-5 [--frame:var(--color-petal-2)]",
  claimed: "bg-grass-5 [--frame:var(--color-leaf-2)]",
};

/** A bar with hard edges: how much of something is there. */
export function Meter({ value, target }: { value: number; target: number }) {
  const part = target <= 0 ? 0 : Math.min(1, value / target);
  return (
    <span aria-hidden className="block h-2 w-full bg-ink-3">
      <span className="block h-full bg-leaf-3" style={{ width: `${Math.round(part * 100)}%` }} />
    </span>
  );
}

/**
 * The quest graph of one tab (11.1). Each quest is a button at its place on
 * the grid, with lines from the quests it needs. It pans by dragging (finger
 * or mouse), and the arrows or a gamepad move from quest to quest, which
 * brings the one in focus into view.
 */
function QuestGraph({
  tab,
  onPick,
  returning,
}: {
  tab: string;
  onPick: (quest: QuestDef) => void;
  /** Coming back from this quest's page: it gets the focus, so no scroll to the start. */
  returning: boolean;
}) {
  const book = usePlay((state) => state.quests);
  const quests = useMemo(() => questsOfTab(tab), [tab]);
  const layout = useMemo(() => layOutQuests(quests), [quests]);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  );
  const spotOf = (quest: QuestDef) => layout.spots.get(quest.id) ?? { col: 0, row: 0, lane: 0 };
  const at = (quest: QuestDef) => ({
    left: spotOf(quest).col * STEP_X,
    top: spotOf(quest).row * STEP_Y,
  });

  // A tab opens where the player is: at the first quest they can work on.
  const opened = useRef(returning);
  useLayoutEffect(() => {
    if (opened.current) {
      opened.current = false;
      return;
    }
    const start = firstToWorkOn(
      layout,
      (id) => {
        const quest = lookups.quest(id);
        return quest ? questState(book, quest) : "locked";
      },
      ["open", "done"] as const,
    );
    const spot = start ? layout.spots.get(start) : undefined;
    const view = box.current;
    if (!view) return;
    if (!spot) {
      view.scrollTo?.(0, 0);
      return;
    }
    view.scrollTo?.(
      Math.max(0, spot.col * STEP_X + NODE / 2 - view.clientWidth / 2),
      Math.max(0, spot.row * STEP_Y + NODE / 2 - view.clientHeight / 2),
    );
    // Only when the tab changes: the book changing under the player must not move the view.
  }, [layout]);

  // The arrows go to the nearest quest that way.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    const from = quests.find((quest) => quest.id === document.activeElement?.id.slice(6));
    if (!way || !from) return;
    event.preventDefault();
    const [dx = 0, dy = 0] = way;
    const a = spotOf(from);
    let best: { quest: QuestDef; cost: number } | null = null;
    for (const quest of quests) {
      const b = spotOf(quest);
      const along = (b.col - a.col) * dx + (b.row - a.row) * dy;
      const across = Math.abs((b.col - a.col) * dy + (b.row - a.row) * dx);
      if (along <= 0) continue;
      const cost = along + across * 2;
      if (!best || cost < best.cost) best = { quest, cost };
    }
    if (best) document.getElementById(`quest-${best.quest.id}`)?.focus();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A finger pans by itself. The mouse needs a hand.
    if (event.pointerType !== "mouse" || !box.current) return;
    const { scrollLeft: left, scrollTop: top } = box.current;
    drag.current = { x: event.clientX, y: event.clientY, left, top, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = drag.current;
    if (!from || !box.current) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    from.moved = true;
    box.current.scrollTo(from.left - dx, from.top - dy);
  };

  return (
    <div
      ref={box}
      role="group"
      aria-label={t("ui.almanac.graph")}
      className="px-frame mt-3 max-h-[60dvh] overflow-auto bg-sky-3 p-4 [--frame:var(--color-wood-4)]"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => setTimeout(() => (drag.current = null))}
      onPointerLeave={() => (drag.current = null)}
      onClickCapture={(event) => {
        // Letting go after a drag is not a press.
        if (drag.current?.moved) event.stopPropagation();
      }}
    >
      <div
        className="relative"
        style={{
          width: Math.max(0, layout.cols * STEP_X - (STEP_X - NODE)),
          height: Math.max(0, layout.rows * STEP_Y - (STEP_Y - NODE)),
        }}
      >
        {layout.bands.map((band) => (
          <div
            key={band.chapters.join("+")}
            aria-hidden
            className="absolute bg-sky-2"
            style={{
              left: band.col * STEP_X - BAND_PAD,
              top: band.row * STEP_Y - BAND_PAD,
              width: band.cols * STEP_X - (STEP_X - NODE) + BAND_PAD * 2,
              height: band.rows * STEP_Y - (STEP_Y - NODE) + BAND_PAD * 2,
            }}
          >
            <p className="truncate px-1 text-sm leading-tight text-ink-2">
              {band.chapters
                .map((chapter) => t(`almanac.chapter.${tab}.${chapter}` as StringKey))
                .join(" · ")}
            </p>
          </div>
        ))}
        {quests.flatMap((quest) =>
          quest.needs.map((needId) => {
            const need = lookups.quest(needId);
            if (!need) return null;
            const from = { x: at(need).left + NODE, y: at(need).top + NODE / 2 };
            const to = { x: at(quest).left, y: at(quest).top + NODE / 2 };
            const lane = Math.round(spotOf(quest).lane * STEP_Y + (LANE_ROWS * STEP_Y) / 2);
            const corners = questLine(from, to, lane, STEP_X - NODE);
            const tone = book.done.includes(need.id) ? "bg-wood-3" : "bg-ink-3";
            const half = LINE / 2;
            return (
              <span key={`${need.id}>${quest.id}`} aria-hidden>
                {corners.slice(1).map((end, i) => {
                  const start = corners[i] ?? end;
                  return (
                    <span
                      key={i}
                      className={`absolute ${tone}`}
                      style={{
                        left: Math.min(start.x, end.x) - half,
                        top: Math.min(start.y, end.y) - half,
                        width: Math.abs(end.x - start.x) + LINE,
                        height: Math.abs(end.y - start.y) + LINE,
                      }}
                    />
                  );
                })}
              </span>
            );
          }),
        )}
        {quests.map((quest) => {
          const state = questState(book, quest);
          return (
            <button
              key={quest.id}
              id={`quest-${quest.id}`}
              type="button"
              aria-label={t("ui.almanac.node", {
                name: questName(quest),
                state: t(`ui.almanac.state.${state}`),
              })}
              title={questName(quest)}
              className={`px-frame px-focus absolute flex items-center justify-center ${NODE_TONE[state]}`}
              style={{ ...at(quest), width: NODE, height: NODE }}
              onClick={() => onPick(quest)}
              onFocus={(event) =>
                event.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" })
              }
            >
              <Sprite id={quest.icon} scale={2} />
              {state === "done" && <Mark sprite="ui.mark.reward" />}
              {state === "claimed" && <Mark sprite="ui.mark.done" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Mark({ sprite }: { sprite: string }) {
  return <Sprite id={sprite} scale={2} className="absolute -top-1 -right-1" />;
}

/** One quest's page: what it asks, how far along it is, what it gives, and how to do it. */
function QuestSheet({ quest }: { quest: QuestDef }) {
  const book = usePlay((state) => state.quests);
  const claim = usePlay((state) => state.claim);
  const pin = usePlay((state) => state.pin);
  const state = questState(book, quest);
  const pinned = book.pins.includes(quest.id);
  const pinsFull = !pinned && book.pins.length >= balance.almanac.pins;
  const waiting = quest.needs.filter((need) => !book.done.includes(need));

  return (
    <div className="mt-3">
      <div className="flex items-center gap-3">
        <Sprite id={quest.icon} scale={3} />
        <div className="min-w-0">
          <h2 className="text-xl font-bold break-words">{questName(quest)}</h2>
          <p className="text-sm text-ink-2">
            {t(`almanac.chapter.${quest.tab}.${quest.chapter}` as StringKey)}
            {" · "}
            {t(`ui.almanac.state.${state}`)}
          </p>
        </div>
      </div>
      <p className="mt-2 break-words">{t(quest.text as StringKey)}</p>
      {waiting.length > 0 && (
        <p className="mt-2 text-ink-2">
          {waiting.map((need) => t("ui.almanac.needs", { name: thingName(need) })).join(" ")}
        </p>
      )}

      <h3 className="mt-3 font-bold">{t("ui.almanac.objectives")}</h3>
      {state === "locked" && <p className="text-ink-2">{t("ui.almanac.countsOnceOpen")}</p>}
      <ul className="flex flex-col gap-2">
        {objectiveLines(book, quest).map((line, index) => (
          <li key={index}>
            <p className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{line.text}</span>
              {line.counted && (
                <span className="font-bold">
                  {t("ui.almanac.progress", { value: line.value, target: line.target })}
                </span>
              )}
            </p>
            {line.counted && <Meter value={line.value} target={line.target} />}
          </li>
        ))}
      </ul>

      <h3 className="mt-3 font-bold">{t("ui.almanac.rewards")}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {(quest.rewards.items ?? []).map((reward) => (
          <ThingButton key={reward.item} item={reward.item} count={reward.count} />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {state === "done" && (
          <Button onClick={() => claim(quest.id)}>{t("ui.almanac.claim")}</Button>
        )}
        {state !== "claimed" && (
          <Button quiet active={pinned} disabled={pinsFull} onClick={() => pin(quest.id, !pinned)}>
            {t(pinned ? "ui.almanac.unpin" : "ui.almanac.pin")}
          </Button>
        )}
        {pinsFull && state !== "claimed" && (
          <p className="text-sm text-ink-2">{t("ui.almanac.pinsFull")}</p>
        )}
      </div>

      {quest.guide && quest.guide.length > 0 && (
        <>
          <h3 className="mt-3 font-bold">{t("ui.almanac.guide")}</h3>
          <ul className="flex flex-col gap-2">
            {quest.guide.map((id) => {
              const recipe = lookups.recipe(id);
              return (
                <li key={id}>
                  {recipe ? <RecipeLine recipe={recipe} /> : <ThingButton item={id} />}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * The Almanac (11.1): the tabs, the quest graph, "What now?" and a sheet for
 * each quest. Quests are the world's, claims and pins are each member's.
 */
export function AlmanacScreen({ questId }: { questId: string | undefined }) {
  const book = usePlay((state) => state.quests);
  const open = usePlay((state) => state.open);
  const close = usePlay((state) => state.close);
  const flags = usePlay((state) => state.flags);
  const tabs = almanacTabs(flags);
  const [tab, setTab] = useState(tabs[0] ?? "");
  const [asking, setAsking] = useState(false);
  const quest = questId ? lookups.quest(questId) : undefined;
  const suggestions = whatNow(book);
  const pick = (next: QuestDef) => open({ kind: "almanac", questId: next.id });
  const claimAll = usePlay((state) => state.claimAll);
  const pinAll = usePlay((state) => state.pinAll);
  const claims = waitingClaims(book);
  const unpinned = suggestions.filter((next) => !book.pins.includes(next.id));
  const pinRoom = balance.almanac.pins - book.pins.length;

  // Coming back from a quest's page, the graph has that quest in focus.
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (questId) last.current = questId;
    else if (last.current) document.getElementById(`quest-${last.current}`)?.focus();
  }, [questId]);

  if (quest) {
    return (
      <Sheet title={t("ui.almanac.title")} onClose={close} closeLabel="ui.almanac.back">
        <QuestSheet quest={quest} />
      </Sheet>
    );
  }
  return (
    <Sheet title={t("ui.almanac.title")} onClose={close} wide>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("ui.almanac.tabs")} className="flex flex-wrap gap-2">
          {tabs.map((id) => (
            <Button key={id} quiet active={id === tab} onClick={() => setTab(id)}>
              {t(`almanac.tab.${id}` as StringKey)}
            </Button>
          ))}
        </div>
        <span className="flex-1" />
        {claims > 0 && (
          <Button onClick={claimAll}>{t("ui.almanac.claimAll", { count: claims })}</Button>
        )}
        <Button aria-expanded={asking} onClick={() => setAsking(!asking)}>
          {t("ui.almanac.whatNow")}
        </Button>
      </div>
      {asking && (
        <ul className="mt-2 flex flex-col gap-2">
          {suggestions.length === 0 && <li className="text-ink-2">{t("ui.almanac.nothingNow")}</li>}
          {unpinned.length > 0 && (
            <li className="flex flex-wrap items-center gap-2">
              {/* The first ones listed are pinned while there is room (issue 175). */}
              <Button
                quiet
                disabled={pinRoom <= 0}
                onClick={() => pinAll(unpinned.map((next) => next.id))}
              >
                {t("ui.almanac.pinAll")}
              </Button>
              {pinRoom <= 0 && (
                <span className="text-sm text-ink-2">{t("ui.almanac.pinsFull")}</span>
              )}
            </li>
          )}
          {suggestions.map((next) => (
            <li key={next.id}>
              <Button
                quiet
                className="flex w-full items-center gap-2 text-left"
                onClick={() => pick(next)}
              >
                <Sprite id={next.icon} scale={2} />
                <span className="min-w-0 flex-1 break-words">{questName(next)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <QuestGraph tab={tab} onPick={pick} returning={last.current !== undefined} />
    </Sheet>
  );
}
