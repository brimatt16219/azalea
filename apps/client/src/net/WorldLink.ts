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
  /** The latest patch, or null before the first one. */
  snapshot(): RoomSnapshot | null;
  onSnapshot(listener: (snapshot: RoomSnapshot) => void): () => void;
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
