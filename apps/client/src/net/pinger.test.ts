import { expect, test } from "vitest";
import type { ClientMessage } from "@azalea/protocol";
import { createPinger } from "./pinger";

test("a ping carries the average of the round trips so far", () => {
  let now = 0;
  const sent: ClientMessage[] = [];
  const pinger = createPinger(
    (message) => sent.push(message),
    () => now,
  );
  pinger.ping();
  expect(sent[0]).toEqual({ type: "ping", payload: { seq: 1 } });
  now = 80;
  pinger.pong(1);
  pinger.ping();
  now = 200;
  pinger.pong(2);
  expect(pinger.rttMs()).toBe(100);
  pinger.ping();
  expect(sent[2]).toEqual({ type: "ping", payload: { seq: 3, rttMs: 100 } });
  // A pong for nothing we sent changes nothing.
  pinger.pong(99);
  expect(pinger.rttMs()).toBe(100);
});
