import { BEAM_STEP, type BeamWay } from "./beam";

/**
 * The Gale Roost's gust doors (docs/26-milestone-v0.5-spec.md, 5.12, D-195).
 * Pure: the validator proves a gust room can be solved, the sim opens its
 * doors and the client draws the wind.
 *
 * A room's wind blows the way its weather vane points. Every fan in the room
 * blows that way in a straight line: a gust door it reaches is blown open and
 * stops it, and anything solid stops it. A gap does not: wind crosses the sky.
 */

/** What a gust finds in a cell. */
export type GustCell = "open" | "stop" | "door";

/** How far a gust goes before it fades. */
export const GUST_MAX = 30;

/** The cells a fan's gust passes, in order, and the gust door it blew open, if any. */
export function traceGust(
  from: readonly [number, number],
  way: BeamWay,
  at: (x: number, y: number) => GustCell,
): { path: (readonly [number, number])[]; door: readonly [number, number] | null } {
  const path: [number, number][] = [];
  const [dx, dy] = BEAM_STEP[way];
  let [x, y] = from;
  for (let step = 0; step < GUST_MAX; step++) {
    x += dx;
    y += dy;
    const cell = at(x, y);
    if (cell === "stop") break;
    path.push([x, y]);
    if (cell === "door") return { path, door: [x, y] };
  }
  return { path, door: null };
}

/** The gust doors every fan blows open with the wind one way, as `x,y` keys. */
export function blownDoors(
  fans: readonly (readonly [number, number])[],
  way: BeamWay,
  at: (x: number, y: number) => GustCell,
): Set<string> {
  const blown = new Set<string>();
  for (const fan of fans) {
    const door = traceGust(fan, way, at).door;
    if (door) blown.add(`${door[0]},${door[1]}`);
  }
  return blown;
}
