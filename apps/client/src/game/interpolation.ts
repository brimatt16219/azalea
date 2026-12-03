/** A place the host reported, and when we heard it. */
interface Sample {
  atMs: number;
  x: number;
  y: number;
  h: number;
}

/** A jump further than this is a respawn or a correction, not a walk: do not slide across it. */
const TELEPORT_TILES = 3;

/**
 * Smooths another player's movement. Patches arrive 10 times a second, so the
 * player is drawn a little in the past, between the two patches around that
 * moment (docs/20-milestone-v0.1-spec.md, 7.5).
 */
export interface Track {
  push(atMs: number, x: number, y: number, h: number): void;
  at(nowMs: number): { x: number; y: number; h: number };
}

export function createTrack(delayMs: number): Track {
  let samples: Sample[] = [];
  return {
    push(atMs, x, y, h) {
      const last = samples.at(-1);
      if (last && Math.hypot(x - last.x, y - last.y) > TELEPORT_TILES) samples = [];
      samples.push({ atMs, x, y, h });
      // Two samples behind the drawn moment are all that is ever needed.
      if (samples.length > 8) samples.shift();
    },
    at(nowMs) {
      const when = nowMs - delayMs;
      const first = samples[0];
      const last = samples.at(-1);
      if (!first || !last) return { x: 0, y: 0, h: 0 };
      if (when <= first.atMs) return first;
      if (when >= last.atMs) return last;
      for (let i = 1; i < samples.length; i++) {
        const from = samples[i - 1];
        const to = samples[i];
        if (!from || !to || when > to.atMs) continue;
        const t = (when - from.atMs) / Math.max(1, to.atMs - from.atMs);
        return {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          // Heights step, they never slide: a body is on one floor or the other.
          h: t < 0.5 ? from.h : to.h,
        };
      }
      return last;
    },
  };
}
