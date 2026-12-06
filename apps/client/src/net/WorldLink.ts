import type { ClientMessage } from "@azalea/protocol";
import type { RoomSnapshot } from "./GameConnection";
import type { WorldMirror } from "./WorldMirror";

/**
 * Everything the world scene needs from a live session: the mirror of the
 * world, the shared state as it arrives, and a way to send intents. The scene
 * does not care whether a server or a local stand-in is behind it.
 */
export interface WorldLink {
  readonly mirror: WorldMirror;
  /** Our own key in the snapshot's players. */
  readonly sessionId: string;
  send(message: ClientMessage): void;
  /** A fresh number for a message that changes something, so a refusal can be matched (7). */
  nextSeq(): number;
  /** The latest patch, or null before the first one. */
  snapshot(): RoomSnapshot | null;
  onSnapshot(listener: (snapshot: RoomSnapshot) => void): () => void;
  /** The round trip to the host, averaged over the last few pings. 0 when unknown or local. */
  rttMs(): number;
}

/** Counts up from 1. One per link, shared by everything that sends through it. */
export function createSeq(): () => number {
  let seq = 0;
  return () => ++seq;
}

/** The moving half of a link: holds the latest snapshot and tells listeners about new ones. */
export function createSnapshotFeed() {
  let latest: RoomSnapshot | null = null;
  const listeners = new Set<(snapshot: RoomSnapshot) => void>();
  return {
    snapshot: () => latest,
    onSnapshot(listener: (snapshot: RoomSnapshot) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    push(snapshot: RoomSnapshot) {
      latest = snapshot;
      for (const listener of [...listeners]) listener(snapshot);
    },
  };
}
