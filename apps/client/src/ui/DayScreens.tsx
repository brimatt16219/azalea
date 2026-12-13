import { balance, eddies, type StringKey } from "@azalea/content";
import { AetherBar } from "./SpellScreens";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { statusSecondsLeft } from "../net/statusFields";
import { usePlay, useWorldView } from "../services";
import { MORNING_MS, type SleepVote } from "../stores/play";
import { Button } from "./controls";
import {
  awayLines,
  canSleepAt,
  clockText,
  parseForecast,
  seasonName,
  seasonOfDay,
  spanText,
  weatherName,
  windName,
} from "./days";
import { Sheet } from "./Sheet";
import { Sprite, useUiScale } from "./sprites";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/** The clock, the day, the season and the weather, top right under the buttons (11.1). */
export function SkyClock() {
  const sky = usePlay((state) => state.sky);
  const woozy = usePlay((state) => state.woozy);
  const season = seasonOfDay(sky.day);
  const weather = lookups.weather(sky.weather);
  const time = clockText(sky.minute);
  const label = t("ui.hud.sky", {
    time,
    day: sky.day,
    season: seasonName(sky.day),
    weather: weatherName(sky.weather),
  });
  return (
    <div className="flex flex-col items-end gap-1">
      <p
        role="status"
        aria-label={label}
        className={`${frame} flex items-center gap-2 px-2 py-0.5`}
      >
        <span className="min-w-[3.2em] text-right font-bold tabular-nums">{time}</span>
        {season && <Sprite id={season.icon} scale={1} />}
        <span className="text-sm">{t("ui.hud.day", { day: sky.day })}</span>
        {weather && <Sprite id={weather.icon} scale={1} />}
        {sky.wind && <span className="text-xs text-ink-2">{windName(sky.wind)}</span>}
      </p>
      <ForecastLine forecast={sky.forecast} />
      <VitalsLine />
      <BuffsLine />
      <StatusesLine />
      {woozy && (
        <p role="status" className={`${frame} flex items-center gap-2 px-2 py-0.5 text-sm`}>
          <Sprite id="ui.mark.woozy" scale={1} />
          {t("modifier.woozy.name" as StringKey)}
          <span className="sr-only">{t("ui.hud.woozy")}</span>
        </p>
      )}
    </div>
  );
}

/** A weather vane's next days under the clock (5.2): each day's weather and wind. */
function ForecastLine({ forecast }: { forecast: string | undefined }) {
  const days = parseForecast(forecast);
  if (days.length === 0) return null;
  const label = t("ui.hud.forecast", {
    days: days.map((day) => `${weatherName(day.weather)} ${windName(day.wind)}`).join(", "),
  });
  return (
    <p role="status" aria-label={label} className={`${frame} flex items-center gap-2 px-2 py-0.5`}>
      {days.map((day, i) => {
        const weather = lookups.weather(day.weather);
        return (
          <span key={i} className="flex items-center gap-1 text-xs text-ink-2">
            {weather && <Sprite id={weather.icon} scale={1} />}
            {windName(day.wind)}
          </span>
        );
      })}
    </p>
  );
}

/** Hearts under the clock (11.1, D-087), with half hearts. */
function VitalsLine() {
  const vitals = usePlay((state) => state.vitals);
  // Twice the size on a large screen, where the UI is drawn at 3x.
  const big = useUiScale() === 3;
  if (!vitals) return null;
  const { health, maxHearts } = vitals;
  const per = balance.character.hpPerHeart;
  const label = t("ui.hud.vitals", {
    hearts: Math.round((health / per) * 10) / 10,
    max: maxHearts,
  });
  return (
    <div
      role="status"
      aria-label={label}
      data-testid="vitals"
      className={`${frame} flex items-center gap-2 px-2 py-1`}
    >
      <span className="flex gap-px" aria-hidden="true">
        {Array.from({ length: maxHearts }, (_, i) => {
          const left = health - i * per;
          const look = left >= per ? "full" : left > 0 ? "half" : "empty";
          return <Sprite key={i} id={`ui.mark.heart_${look}`} scale={big ? 2 : 1} />;
        })}
      </span>
      <WellspringBar />
      <AetherBar />
    </div>
  );
}

/**
 * The Wellspring beside the hearts (v0.9, 11.1): shown once an orb has poured
 * into it, filled by what it holds of its cap, in Heartcraft's warm rose.
 */
function WellspringBar() {
  const vitality = usePlay((state) => state.vitality);
  if (vitality.cap <= 0) return null;
  const share = Math.round((Math.min(vitality.stored, vitality.cap) / vitality.cap) * 100);
  return (
    <div
      role="progressbar"
      aria-label={t("ui.hud.wellspring", { vt: vitality.stored, cap: vitality.cap })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={share}
      data-testid="wellspring"
      className="h-2 w-12 bg-ink-1"
    >
      <div className="h-full bg-petal-3" style={{ width: `${share}%` }} />
    </div>
  );
}

/** The sprite for a food buff: the dish it came from, or a plain dish for a flavor's buff. */
function buffSprite(
  id: string,
  from: "meal" | "drink" | "dessert" | "feast" | "eddy" | "potion" | "elixir" | "charm" | undefined,
): string {
  // An Eddy boon shows its own icon (5.10).
  const boon = eddies.flatMap((one) => one.boons).find((one) => one.modifier === id);
  if (boon) return boon.icon;
  const dish = /^modifier\.dish\.(.+)$/.exec(id)?.[1];
  if (dish) return `item.${dish}`;
  if (id === balance.feast.modifier) return "te.dining_table.idle";
  // A potion or an elixir shows its own bottle (v0.7, 5.4).
  const brew = /^modifier\.(.+)$/.exec(id)?.[1];
  if ((from === "potion" || from === "elixir") && brew) return `item.${brew}`;
  if (from === "dessert") return "item.plain_sweet";
  return from === "drink" ? "item.dish.glass" : "item.plain_soup";
}

/**
 * The meal and drink buffs we hold, under the hearts (11.1), with the game
 * time each has left. Counted in game time.
 */
function BuffsLine() {
  const modifiers = usePlay((state) => state.modifiers);
  const tick = usePlay((state) => state.tick);
  // A charm that is on shows in the pouch, not here (v0.9, 5.2).
  const buffs = modifiers.filter(
    (held) => held.from !== undefined && held.from !== "charm" && held.untilTick > tick,
  );
  if (buffs.length === 0) return null;
  return (
    <ul
      aria-label={t("ui.hud.buffs")}
      className="flex flex-col items-end gap-1"
      data-testid="buffs"
    >
      {buffs.map((held) => {
        const key = lookups.modifier(held.id)?.name as StringKey | undefined;
        const name = key ? t(key) : held.id;
        const minutes = Math.ceil(((held.untilTick - tick) * 60) / balance.time.ticksPerHour);
        const time =
          minutes >= 60
            ? t("ui.hud.hours", { n: Math.round(minutes / 60) })
            : t("ui.hud.minutes", { n: Math.max(1, minutes) });
        return (
          <li key={held.id} className={`${frame} flex items-center gap-2 px-2 py-0.5 text-sm`}>
            <Sprite id={buffSprite(held.id, held.from)} scale={1} />
            <span>{t("ui.hud.buff", { name, time })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What a fight left on us (issue #182): each status's icon and the seconds it
 * has left, under the buffs, so it reads without a hover.
 */
function StatusesLine() {
  const link = useWorldView((state) => state.link);
  const tick = usePlay((state) => state.tick);
  const me = link?.snapshot()?.players.find((one) => one.sessionId === link.sessionId);
  const ids = me?.statuses ?? [];
  if (ids.length === 0) return null;
  return (
    <ul aria-label={t("ui.hud.statuses")} className="flex flex-wrap justify-end gap-1">
      {ids.map((id, index) => {
        const def = lookups.status(id);
        if (!def) return null;
        const end = me?.statusEnds?.[index] ?? 0;
        const seconds = end > 0 ? statusSecondsLeft(end, tick) : null;
        const name = t(def.name as StringKey);
        return (
          <li
            key={id}
            aria-label={seconds === null ? name : t("ui.hud.status", { name, seconds })}
            className={`${frame} flex items-center gap-1 px-1.5 py-0.5 text-sm tabular-nums`}
          >
            <Sprite id={def.icon} scale={1} />
            {seconds !== null && (
              <span aria-hidden="true">{t("ui.hud.seconds", { n: seconds })}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Seconds left on the vote, counted down on this side between the host's words. */
function useSecondsLeft(vote: SleepVote | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!vote) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [vote]);
  if (!vote) return 0;
  return Math.max(0, Math.ceil(vote.secondsLeft - (now - vote.atMs) / 1000));
}

/** Over the hotbar: what lying in bed is doing, or that others have gone to bed (11.1). */
export function SleepLine() {
  const lying = usePlay((state) => state.lying);
  const vote = usePlay((state) => state.vote);
  const night = usePlay((state) => canSleepAt(state.sky.minute));
  const stayUp = usePlay((state) => state.stayUp);
  const seconds = useSecondsLeft(vote);
  if (lying) {
    const key = !night ? "ui.sleep.resting" : vote ? "ui.sleep.waiting" : "ui.sleep.settling";
    return (
      <p role="status" className={`${frame} px-2 py-0.5`}>
        {t(key, { seconds })}
      </p>
    );
  }
  if (!vote) return null;
  return (
    <div role="status" className={`${frame} flex items-center gap-2 px-2 py-1`}>
      <span>{t("ui.sleep.line", { names: vote.names.join(", "), seconds })}</span>
      <Button quiet className="pointer-events-auto" onClick={stayUp}>
        {t("ui.sleep.vote.stayUp")}
      </Button>
    </div>
  );
}

/** Asked once when someone goes to bed after dark: stay up, or let the morning come. */
export function SleepVoteScreen() {
  const vote = usePlay((state) => state.vote);
  const stayUp = usePlay((state) => state.stayUp);
  const close = usePlay((state) => state.close);
  const seconds = useSecondsLeft(vote);
  if (!vote) return null;
  return (
    <Sheet title={t("ui.sleep.vote.title")} onClose={close} closeLabel="ui.sleep.vote.fine">
      <p className="mt-3 break-words">
        {t("ui.sleep.vote.text", { names: vote.names.join(", "), seconds })}
      </p>
      <Button className="mt-4 w-full" onClick={stayUp}>
        {t("ui.sleep.vote.stayUp")}
      </Button>
    </Sheet>
  );
}

/**
 * The new day. After a night that was slept through the screen opens on it
 * from the dark, in steps. A night that just ran out gets a line.
 */
export function Dawn() {
  const morning = usePlay((state) => state.morning);
  const [step, setStep] = useState(0);
  const atMs = morning?.atMs ?? 0;
  useEffect(() => {
    if (atMs === 0) return;
    setStep(0);
    const timer = setInterval(() => setStep((now) => now + 1), MORNING_MS / 8);
    return () => clearInterval(timer);
  }, [atMs]);
  if (!morning) return null;
  const season = lookups.seasons.find((def) => def.id === morning.season);
  const weather = lookups.weather(morning.weather);
  const title = t("ui.morning.title", {
    day: morning.day,
    season: season ? t(season.name as StringKey) : "",
  });
  const today = t("ui.morning.weather", { weather: weatherName(morning.weather) });
  // Dark for the first half, then lifting in three steps.
  const veil = [
    "opacity-100",
    "opacity-100",
    "opacity-100",
    "opacity-100",
    "opacity-75",
    "opacity-50",
    "opacity-25",
  ];
  return (
    <div
      role="status"
      className={`pointer-events-none fixed inset-0 flex flex-col items-center justify-center gap-2 ${
        morning.slept ? "" : "justify-start pt-24"
      }`}
    >
      {morning.slept && (
        <div className={`absolute inset-0 bg-ink-1 ${veil[step] ?? "opacity-0"}`} />
      )}
      <div className={`${frame} relative flex flex-col items-center gap-1 px-4 py-2`}>
        <p className="flex items-center gap-2 text-xl font-bold">
          {season && <Sprite id={season.icon} scale={2} />}
          {title}
        </p>
        <p className="flex items-center gap-2">
          {weather && <Sprite id={weather.icon} scale={1} />}
          {today}
        </p>
      </div>
    </div>
  );
}

/** What the island did while nobody was here (11.1, D-007). */
export function AwayScreen() {
  const away = usePlay((state) => state.away);
  const close = usePlay((state) => state.close);
  if (!away) return null;
  return (
    <Sheet title={t("ui.away.title")} onClose={close} closeLabel="ui.away.ok">
      <p className="mt-3 break-words">
        {t("ui.away.time", { away: spanText(away.awaySec), banked: spanText(away.bankedSec) })}
      </p>
      <ul className="mt-3 flex flex-col gap-1">
        {awayLines(away).map((line, index) => (
          <li key={index} className="flex items-center gap-2 break-words">
            {line.item && <Sprite id={line.item} scale={2} />}
            {line.text}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
