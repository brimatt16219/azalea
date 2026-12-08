import { balance, content } from "@azalea/content";
import { arriveDayOf, sailDays } from "@azalea/sim";
import type { SkyView } from "@azalea/protocol";

/**
 * The Helm (v0.5, 5.11, D-192): the regions home can sail to from where it
 * is, and how long each voyage would take today. The days come from the same
 * `sailDays` the host uses, with the sail area the host told us; the host
 * still decides when a heading is set.
 */

type Wind = Parameters<typeof sailDays>[5];

/** Why a heading cannot be set right now, or null when it can. */
export type HeadingBlock = "no_sails" | "under_way";

export interface Heading {
  readonly region: string;
  /** Game days at sea, 1 to 3. */
  readonly days: number;
  /** The calendar day it would arrive on, at 6:00. */
  readonly arriveDay: number;
  readonly block: HeadingBlock | null;
}

const WINDS: readonly Wind[] = ["calm", "breeze", "windy", "gale"];

/** Today's wind as the sky snapshot has it, calm when it says nothing. */
export function windOfSky(wind: string | undefined): Wind {
  return WINDS.find((one) => one === wind) ?? "calm";
}

/** The regions next to home's, each with its voyage from here. */
export function helmHeadings(
  sky: Pick<SkyView, "region" | "voyage" | "song">,
  clock: { readonly day: number; readonly minute: number },
  wind: Wind,
  sails: number,
): Heading[] {
  const here = content.regions.find((one) => one.id === sky.region);
  if (!here) return [];
  const chartOf = (id: string) => content.regions.find((one) => one.id === id)?.chart;
  const tickOfDay = Math.round((clock.minute * balance.time.ticksPerHour) / 60);
  return here.neighbors.map((region) => {
    const days = sailDays(balance, chartOf, sky.region, region, sails, wind, sky.song);
    return {
      region,
      days,
      arriveDay: arriveDayOf(balance, { day: clock.day, tickOfDay }, days),
      block: sails <= 0 ? "no_sails" : sky.voyage?.to === region ? "under_way" : null,
    };
  });
}
