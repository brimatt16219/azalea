/**
 * The beam of the Ancient Ruins' turning statues (docs/26-milestone-v0.5-spec.md,
 * 5.6, D-184). Pure: the validator proves a beam room can be solved, the sim
 * lights its crystals and the client draws the light.
 *
 * A sun window throws its beam south. A turning statue the beam reaches sends
 * it on the way the statue faces, a crystal it reaches is lit and stops it,
 * and anything solid stops it. A gap does not: light crosses the sky.
 */

export type BeamWay = "n" | "e" | "s" | "w";

export const BEAM_WAYS: readonly BeamWay[] = ["n", "e", "s", "w"];

export const BEAM_STEP: Readonly<Record<BeamWay, readonly [number, number]>> = {
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
};

/** A statue's look is the way it faces; no look faces north. */
export function statueWay(look: string | null | undefined): BeamWay {
  return look === "e" || look === "s" || look === "w" ? look : "n";
}

/** The way a statue faces after one turn clockwise, as its look (north is no look). */
export function turnedLook(look: string | null | undefined): BeamWay | null {
  const next = BEAM_WAYS[(BEAM_WAYS.indexOf(statueWay(look)) + 1) % 4] ?? "n";
  return next === "n" ? null : next;
}

/** What a beam finds in a cell. */
export type BeamCell =
  | { readonly kind: "open" }
  | { readonly kind: "stop" }
  | { readonly kind: "statue"; readonly faces: BeamWay }
  | { readonly kind: "crystal" };

export interface BeamTrace {
  /** Every cell the light passes through, the statues it turns at included, in order. */
  readonly path: readonly (readonly [number, number])[];
  /** The crystal it reached, if any. */
  readonly lit: readonly [number, number] | null;
}

/** How far a beam goes before it fades. */
export const BEAM_MAX = 48;

/** Follows a beam from a sun window, south, until something stops it. */
export function traceBeam(
  from: readonly [number, number],
  at: (x: number, y: number) => BeamCell,
): BeamTrace {
  const path: [number, number][] = [];
  const seen = new Set<string>();
  let [x, y] = from;
  let way: BeamWay = "s";
  for (let step = 0; step < BEAM_MAX; step++) {
    const [dx, dy] = BEAM_STEP[way];
    x += dx;
    y += dy;
    const cell = at(x, y);
    if (cell.kind === "stop") break;
    path.push([x, y]);
    if (cell.kind === "crystal") return { path, lit: [x, y] };
    if (cell.kind === "statue") {
      way = cell.faces;
      // A beam turned back the way it went round in a ring is done.
      const key = `${x},${y},${way}`;
      if (seen.has(key)) break;
      seen.add(key);
    }
  }
  return { path, lit: null };
}
