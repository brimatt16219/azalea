import { balance, content, type SeasonDef, type StringKey } from "@azalea/content";
import type { AwaySummary } from "@azalea/protocol";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";

/** The season a day falls in. Seasons turn every `daysPerSeason` days, and the year goes round. */
export function seasonOfDay(day: number): SeasonDef | undefined {
  const { seasons } = lookups;
  if (seasons.length === 0) return undefined;
  return seasons[Math.floor((day - 1) / balance.time.daysPerSeason) % seasons.length];
}

/** The hour of the day, 0 to 24, from game minutes since the day began. */
export function hourOf(minute: number): number {
  return (balance.time.dayStartHour + minute / 60) % 24;
}

/** True from the hour the night can be slept through. */
export function canSleepAt(minute: number): boolean {
  return minute >= (balance.sleep.fromHour - balance.time.dayStartHour) * 60;
}

/** The clock on the HUD. It moves in steps of ten minutes, so it is calm to look at. */
export function clockText(minute: number): string {
  const whole = Math.floor(minute / 10) * 10;
  const hour = (balance.time.dayStartHour + Math.floor(whole / 60)) % 24;
  return `${hour}:${String(whole % 60).padStart(2, "0")}`;
}

export function seasonName(day: number): string {
  const season = seasonOfDay(day);
  return season ? t(season.name as StringKey) : "";
}

export function weatherName(id: string): string {
  const weather = lookups.weather(id);
  return weather ? t(weather.name as StringKey) : "";
}

/** The day's wind in a word (v0.5, 5.2), or nothing for a wind we do not know. */
export function windName(wind: string | undefined): string {
  return wind && WINDS.includes(wind) ? t(`ui.wind.${wind}` as StringKey) : "";
}

const WINDS = ["calm", "breeze", "windy", "gale"];

/** A weather vane's days ahead, tomorrow first, from the synced `weather:wind,...`. */
export function parseForecast(forecast: string | undefined): { weather: string; wind: string }[] {
  if (!forecast) return [];
  return forecast
    .split(",")
    .map((day) => {
      const [weather = "", wind = ""] = day.split(":");
      return { weather, wind };
    })
    .filter((day) => day.weather !== "");
}

/** "45 min", "2 h", "2 h 5 min": how long something took, in plain words. */
export function spanText(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return t("ui.span.minutes", { minutes });
  if (minutes % 60 === 0) return t("ui.span.hours", { hours });
  return t("ui.span.both", { hours, minutes: minutes % 60 });
}

export interface AwayLine {
  /** An item to draw beside the words. */
  item: string | null;
  text: string;
}

/** The away summary as short, warm lines, biggest news first (11.1). */
export function awayLines(summary: AwaySummary): AwayLine[] {
  const lines: AwayLine[] = [];
  const plain = (text: string) => lines.push({ item: null, text });
  if (summary.trees === 1) plain(t("ui.away.tree"));
  if (summary.trees > 1) plain(t("ui.away.trees", { count: summary.trees }));
  for (const [species, stages] of Object.entries(summary.grown)) {
    // A species has no name of its own: the thing that grows it does.
    const name = content.tileEntities.find((def) =>
      def.components.some((part) => part.kind === "growable" && part.species === species),
    )?.name as StringKey | undefined;
    if (name) plain(t("ui.away.grown", { name: t(name), count: stages }));
  }
  for (const [list, key] of [
    [summary.made, "ui.away.made"],
    [summary.caught, "ui.away.caught"],
  ] as const) {
    for (const [item, count] of Object.entries(list)) {
      const name = lookups.item(item)?.name as StringKey | undefined;
      if (name) lines.push({ item, text: t(key, { name: t(name), count }) });
    }
  }
  if (summary.rainMb > 0) plain(t("ui.away.rain", { mb: summary.rainMb }));
  if (lines.length === 0) plain(t("ui.away.quiet"));
  return lines;
}
