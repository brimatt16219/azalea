import { balance } from "../balance";
import { seasons } from "./calendar";

/**
 * The night sky (docs/30-milestone-v0.9-spec.md 5.3, D-325): the sixteen
 * constellations and which are up tonight. Drawing reads the shapes now
 * (v0.9 row 5); Stargazing traces them and attunes to them (row 9). Pure:
 * the sky of a night is worked out from its day alone, the same on the host
 * and every client.
 */

/** How bright a constellation is, and so what can see it. */
export type ConstellationClass = "bright" | "dim" | "faint";

export interface ConstellationDef {
  id: string;
  name: string;
  class: ConstellationClass;
  /** A bright one: the seasons it is up in. */
  seasons?: readonly string[];
  /** A dim one: the moon's phases it is up in, 1 to 8. */
  phases?: readonly number[];
  /** Where it hangs on the dome, 0 to 1 across and down. */
  at: readonly [number, number];
  /** Its stars, in units of the dome's height from `at`. */
  stars: readonly (readonly [number, number])[];
  /** Its lines, as pairs of star indexes. */
  lines: readonly (readonly [number, number])[];
}

const c = (def: ConstellationDef): ConstellationDef => def;

export const CONSTELLATIONS: readonly ConstellationDef[] = [
  c({
    id: "constellation.plough",
    name: "constellation.plough.name",
    class: "bright",
    seasons: ["season.spring", "season.summer"],
    at: [0.08, 0.12],
    stars: [
      [0, 0.1],
      [0.05, 0.12],
      [0.1, 0.11],
      [0.14, 0.08],
      [0.15, 0.16],
      [0.21, 0.17],
      [0.2, 0.09],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  }),
  c({
    id: "constellation.anvil",
    name: "constellation.anvil.name",
    class: "bright",
    seasons: ["season.autumn", "season.winter"],
    at: [0.34, 0.06],
    stars: [
      [0, 0],
      [0.16, 0],
      [0.12, 0.06],
      [0.1, 0.13],
      [0.04, 0.13],
      [0.03, 0.06],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
    ],
  }),
  c({
    id: "constellation.sail",
    name: "constellation.sail.name",
    class: "bright",
    seasons: ["season.summer", "season.autumn"],
    at: [0.58, 0.04],
    stars: [
      [0.06, 0],
      [0.06, 0.18],
      [0, 0.17],
      [0.16, 0.18],
      [0.13, 0.05],
    ],
    lines: [
      [0, 1],
      [2, 3],
      [0, 4],
      [4, 3],
    ],
  }),
  c({
    id: "constellation.lantern",
    name: "constellation.lantern.name",
    class: "bright",
    seasons: ["season.winter", "season.spring"],
    at: [0.8, 0.1],
    stars: [
      [0.05, 0],
      [0, 0.05],
      [0.1, 0.05],
      [0, 0.14],
      [0.1, 0.14],
      [0.05, 0.17],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 5],
      [4, 5],
    ],
  }),
  c({
    id: "constellation.hearth",
    name: "constellation.hearth.name",
    class: "bright",
    seasons: ["season.autumn", "season.winter"],
    at: [0.18, 0.36],
    stars: [
      [0, 0.1],
      [0.08, 0],
      [0.16, 0.1],
      [0.14, 0.18],
      [0.02, 0.18],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  }),
  c({
    id: "constellation.shield",
    name: "constellation.shield.name",
    class: "bright",
    seasons: ["season.spring", "season.autumn"],
    at: [0.46, 0.3],
    stars: [
      [0, 0],
      [0.14, 0],
      [0.13, 0.1],
      [0.07, 0.17],
      [0.01, 0.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  }),
  c({
    id: "constellation.loom",
    name: "constellation.loom.name",
    class: "bright",
    seasons: ["season.summer", "season.winter"],
    at: [0.7, 0.34],
    stars: [
      [0, 0],
      [0, 0.16],
      [0.08, 0.04],
      [0.08, 0.12],
      [0.16, 0],
      [0.16, 0.16],
    ],
    lines: [
      [0, 1],
      [4, 5],
      [0, 2],
      [2, 4],
      [1, 3],
      [3, 5],
    ],
  }),
  c({
    id: "constellation.herd",
    name: "constellation.herd.name",
    class: "dim",
    phases: [1, 2, 3, 4],
    at: [0.03, 0.4],
    stars: [
      [0, 0.05],
      [0.05, 0],
      [0.11, 0.02],
      [0.13, 0.08],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
    ],
  }),
  c({
    id: "constellation.kiln",
    name: "constellation.kiln.name",
    class: "dim",
    phases: [3, 4, 5, 6],
    at: [0.3, 0.52],
    stars: [
      [0.05, 0],
      [0, 0.08],
      [0.1, 0.08],
      [0.05, 0.12],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
    ],
  }),
  c({
    id: "constellation.tide",
    name: "constellation.tide.name",
    class: "dim",
    phases: [5, 6, 7, 8],
    at: [0.6, 0.54],
    stars: [
      [0, 0.04],
      [0.05, 0],
      [0.1, 0.04],
      [0.15, 0],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
    ],
  }),
  c({
    id: "constellation.lode",
    name: "constellation.lode.name",
    class: "dim",
    phases: [7, 8, 1, 2],
    at: [0.88, 0.4],
    stars: [
      [0, 0],
      [0.06, 0.04],
      [0.03, 0.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
    ],
  }),
  c({
    id: "constellation.hourglass",
    name: "constellation.hourglass.name",
    class: "dim",
    phases: [2, 3, 4, 5],
    at: [0.4, 0.14],
    stars: [
      [0, 0],
      [0.08, 0],
      [0.04, 0.06],
      [0, 0.12],
      [0.08, 0.12],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 4],
      [4, 2],
    ],
  }),
  c({
    id: "constellation.bloom",
    name: "constellation.bloom.name",
    class: "dim",
    phases: [6, 7, 8, 1],
    at: [0.92, 0.2],
    stars: [
      [0.04, 0],
      [0, 0.04],
      [0.08, 0.04],
      [0.04, 0.08],
      [0.04, 0.04],
    ],
    lines: [
      [4, 0],
      [4, 1],
      [4, 2],
      [4, 3],
    ],
  }),
  c({
    id: "constellation.wisp",
    name: "constellation.wisp.name",
    class: "faint",
    at: [0.24, 0.6],
    stars: [
      [0, 0.06],
      [0.04, 0],
      [0.08, 0.05],
    ],
    lines: [
      [0, 1],
      [1, 2],
    ],
  }),
  c({
    id: "constellation.echo",
    name: "constellation.echo.name",
    class: "faint",
    at: [0.5, 0.62],
    stars: [
      [0, 0],
      [0.05, 0.03],
      [0.1, 0],
      [0.15, 0.03],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
    ],
  }),
  c({
    id: "constellation.crown",
    name: "constellation.crown.name",
    class: "faint",
    at: [0.76, 0.6],
    stars: [
      [0, 0.04],
      [0.04, 0],
      [0.07, 0.04],
      [0.1, 0],
      [0.14, 0.04],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  }),
];

/** A small hash of whole numbers, the same on the host and every client. */
function hash(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The season of a day, counted from day 1. */
export function seasonOfSkyDay(day: number): string {
  const index = Math.floor((day - 1) / balance.time.daysPerSeason) % seasons.length;
  return seasons[index]?.id ?? seasons[0].id;
}

/** The moon's phase on a day, 1 (new) to 8: one a day. */
export function moonPhase(day: number): number {
  return (
    ((((day - 1) % balance.stars.moonPhases) + balance.stars.moonPhases) %
      balance.stars.moonPhases) +
    1
  );
}

export interface SkyTonight {
  /** The constellations up tonight, bright first. */
  up: readonly string[];
  phase: number;
  shower: boolean;
}

/**
 * The sky of a night (call 20): each bright constellation up on 12 of the
 * 14 nights of its seasons, each dim one on its four phases, the faint ones
 * only in a shower, and a shower one night in 9, one in 5 in winter.
 */
export function skyTonight(day: number): SkyTonight {
  const season = seasonOfSkyDay(day);
  const phase = moonPhase(day);
  const odds = season === "season.winter" ? balance.stars.winterShower : balance.stars.showerChance;
  const shower = hash(day, 9001) % odds === 0;
  const up = CONSTELLATIONS.filter((one, i) => {
    if (one.class === "bright") {
      return (
        one.seasons?.includes(season) === true &&
        hash(day, i + 1) % balance.time.daysPerSeason >= balance.stars.brightOffNights
      );
    }
    if (one.class === "dim") return one.phases?.includes(phase) === true;
    return shower;
  }).map((one) => one.id);
  return { up, phase, shower };
}

/**
 * Starfall's trace contest (v0.9, 5.10, D-367): the constellations of the
 * list for a day, picked by a hash of the day from every constellation, so
 * the host and the client name the same list with nothing sent.
 */
export function starfallList(day: number): readonly string[] {
  return CONSTELLATIONS.map((one, i) => ({ id: one.id, at: hash(day, 7000 + i) }))
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .slice(0, balance.festival.starfall.list)
    .map((one) => one.id);
}

/** True when a look is a costume: an outfit past the starting ones, or a dye (Hollow Eve, 5.10). */
export const isCostume = (look: { readonly outfit: number; readonly dye?: string | undefined }) =>
  look.outfit >= balance.wardrobe.outfits || look.dye !== undefined;
