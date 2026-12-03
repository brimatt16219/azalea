/**
 * Typed event bus between the Phaser layer and the React UI.
 * The UI never reads Phaser objects directly: the game emits events here,
 * stores listen, and components read the stores.
 */
export interface Bus<Events extends Record<string, unknown>> {
  on<K extends keyof Events>(type: K, handler: (payload: Events[K]) => void): () => void;
  emit<K extends keyof Events>(type: K, payload: Events[K]): void;
}

export function createBus<Events extends Record<string, unknown>>(): Bus<Events> {
  const handlers = new Map<keyof Events, Set<(payload: never) => void>>();
  return {
    on(type, handler) {
      const set = handlers.get(type) ?? new Set();
      set.add(handler as (payload: never) => void);
      handlers.set(type, set);
      return () => set.delete(handler as (payload: never) => void);
    },
    emit(type, payload) {
      // Copy first, so a handler that unsubscribes during emit does not skip its neighbor.
      for (const handler of [...(handlers.get(type) ?? [])]) {
        (handler as (payload: unknown) => void)(payload);
      }
    },
  };
}

/** Events the game layer sends to the UI. Extended per milestone. */
export interface GameEvents extends Record<string, unknown> {
  "game:ready": { renderer: "webgl" | "canvas" };
  /** Sent twice a second while the world is shown in debug mode (the renderer check). */
  "world:stats": { fps: number; drawCalls: number; faces: number };
}

export const gameBus = createBus<GameEvents>();
