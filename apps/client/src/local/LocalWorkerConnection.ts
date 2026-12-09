import { PROTOCOL_VERSION } from "@azalea/protocol";
import type { GameConnection, JoinOutcome } from "../net/GameConnection";
import type { FromWorker, ToWorker } from "./protocol";

/** Who plays local worlds on this device, and how a world's seed is found. */
export interface LocalDeps {
  profile(): { id: string; name: string };
  seedOf(worldId: string): Promise<number | null>;
  /** Makes the worker. Tests pass a fake. */
  spawn?: () => Worker;
}

/** How long a closing world may take to save before its worker is stopped anyway. */
const CLOSE_WAIT_MS = 5000;

const spawnWorker = () =>
  new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "azalea-local" });

/** GameConnection to an offline world whose host runs in a Web Worker (call 47). */
export function createLocalConnection(deps: LocalDeps): GameConnection {
  return {
    async join(worldId, _joinToken, handlers): Promise<JoinOutcome> {
      const seed = await deps.seedOf(worldId);
      if (seed === null) return { ok: false, reason: "not_allowed" };
      const worker = (deps.spawn ?? spawnWorker)();
      const tell = (message: ToWorker) => worker.postMessage(message);
      let left = false;
      let joined: (outcome: JoinOutcome) => void = () => undefined;
      const outcome = new Promise<JoinOutcome>((resolve) => {
        joined = resolve;
      });
      const stop = () => worker.terminate();

      worker.onmessage = (event: MessageEvent<FromWorker>) => {
        const message = event.data;
        switch (message.kind) {
          case "joined":
            joined({
              ok: true,
              session: {
                sessionId: message.sessionId,
                send: (sent) => {
                  if (!left) tell({ kind: "send", message: sent });
                },
                leave: () => {
                  if (left) return;
                  left = true;
                  tell({ kind: "close" });
                  setTimeout(stop, CLOSE_WAIT_MS);
                },
              },
            });
            return;
          case "refused":
            joined({ ok: false, reason: message.reason });
            stop();
            return;
          case "message":
            if (!left) handlers.onMessage(message.message);
            return;
          case "state":
            if (left) return;
            handlers.onPlayers(message.players);
            handlers.onState(message.snapshot);
            return;
          case "end":
            if (!left) handlers.onEnd(message.reason);
            return;
          case "closed":
            stop();
            return;
        }
      };
      worker.onerror = () => {
        joined({ ok: false, reason: "lost" });
        if (!left) handlers.onEnd("lost");
      };

      const { id, name } = deps.profile();
      tell({ kind: "open", worldId, seed, profileId: id, name, protocolVersion: PROTOCOL_VERSION });
      return outcome;
    },
  };
}
