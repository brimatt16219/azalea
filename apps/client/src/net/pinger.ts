import { balance } from "@azalea/content";
import type { ClientMessage } from "@azalea/protocol";

/** How often the client pings the host, for the round trip the minigames forgive (D-079). */
export const PING_EVERY_MS = 2000;

export interface Pinger {
  /** The average of the last few round trips, in milliseconds. 0 before the first pong. */
  rttMs(): number;
  /** A ping goes out, carrying the round trip measured so far. */
  ping(): void;
  pong(seq: number): void;
}

/** Times pings against their pongs. The clock is passed in so a test can drive it. */
export function createPinger(send: (message: ClientMessage) => void, nowMs: () => number): Pinger {
  let seq = 0;
  const sent = new Map<number, number>();
  let samples: number[] = [];
  const average = () =>
    samples.length === 0 ? 0 : Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
  return {
    rttMs: average,
    ping() {
      seq += 1;
      sent.set(seq, nowMs());
      // A pong that never came is forgotten after a while.
      for (const old of sent.keys()) if (old < seq - 5) sent.delete(old);
      const rtt = average();
      send({ type: "ping", payload: { seq, ...(samples.length > 0 ? { rttMs: rtt } : {}) } });
    },
    pong(answered) {
      const at = sent.get(answered);
      if (at === undefined) return;
      sent.delete(answered);
      samples = [...samples, Math.max(0, nowMs() - at)].slice(-balance.minigame.rttSamples);
    },
  };
}
