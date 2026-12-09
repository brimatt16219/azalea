/// <reference lib="webworker" />
import { KvStorage, WorldHost, type Transport } from "@azalea/host";
import { SIM_TICK_MS } from "@azalea/sim";
import { playersOfView, snapshotOfView } from "./viewSnapshot";
import { openIdbKv } from "./idbKv";
import { LOCAL_SESSION, type FromWorker, type ToWorker } from "./protocol";

/**
 * An offline world (call 47): the same WorldHost the server runs, in a Web
 * Worker, with the browser's IndexedDB for storage. Dev tools stay off.
 */
const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (message: FromWorker) => scope.postMessage(message);

let host: WorldHost | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const transport: Transport = {
  send: (_sessionId, message) => post({ kind: "message", message }),
  close: (_sessionId, reason) => post({ kind: "end", reason }),
  sync: (view) =>
    post({
      kind: "state",
      snapshot: snapshotOfView(view, LOCAL_SESSION),
      players: playersOfView(view),
    }),
};

async function open(request: Extract<ToWorker, { kind: "open" }>): Promise<void> {
  const live = await WorldHost.create({
    worldId: request.worldId,
    transport,
    storage: new KvStorage(openIdbKv()),
    seed: request.seed,
    nowMs: Date.now(),
    onSaveError: (error) => console.error("local world save failed", error),
  });
  const result = await live.join(
    {
      sessionId: LOCAL_SESSION,
      profileId: request.profileId,
      name: request.name,
      isGuest: true,
      // A local world is the player's own: they own its signs and its filter.
      owner: true,
      protocolVersion: request.protocolVersion,
    },
    Date.now(),
  );
  if (!result.ok) {
    await live.stop();
    post({ kind: "refused", reason: result.reason });
    return;
  }
  host = live;
  timer = setInterval(() => live.advance(Date.now()), SIM_TICK_MS);
  post({ kind: "joined", sessionId: LOCAL_SESSION });
}

async function close(): Promise<void> {
  if (timer !== null) clearInterval(timer);
  timer = null;
  const live = host;
  host = null;
  if (live) {
    live.leave(LOCAL_SESSION, Date.now());
    await live.stop();
  }
  post({ kind: "closed" });
}

scope.onmessage = (event: MessageEvent<ToWorker>) => {
  const request = event.data;
  switch (request.kind) {
    case "open":
      void open(request).catch((error: unknown) => {
        console.error("local world did not open", error);
        post({ kind: "refused", reason: "not_allowed" });
      });
      return;
    case "send":
      host?.handleMessage(LOCAL_SESSION, request.message.type, request.message.payload, Date.now());
      return;
    case "close":
      void close();
      return;
  }
};
