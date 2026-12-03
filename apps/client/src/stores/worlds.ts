import type { StringKey } from "@azalea/content";
import { InviteCodeSchema, WorldNameSchema, type WorldSummary } from "@azalea/protocol";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiErrorKey } from "../errors";
import type { Api } from "../net/api";

export interface WorldsState {
  /** null until the first load finishes. */
  worlds: WorldSummary[] | null;
  busy: boolean;
  error: StringKey | null;
  load(): Promise<void>;
  /** Each returns the world to open, or null (with `error` set) if it did not work. */
  create(name: string): Promise<string | null>;
  redeem(code: string): Promise<string | null>;
  clearError(): void;
}

export function createWorldsStore(api: Api): StoreApi<WorldsState> {
  return createStore<WorldsState>((set, get) => ({
    worlds: null,
    busy: false,
    error: null,

    async load() {
      const result = await api.listWorlds();
      if (result.ok) set({ worlds: result.data, error: null });
      else set({ error: apiErrorKey(result.error) });
    },

    async create(name) {
      const parsed = WorldNameSchema.safeParse(name);
      if (!parsed.success) {
        set({ error: "ui.worlds.nameNeeded" });
        return null;
      }
      if (get().busy) return null;
      set({ busy: true, error: null });
      const result = await api.createWorld(parsed.data);
      if (!result.ok) {
        set({ busy: false, error: apiErrorKey(result.error) });
        return null;
      }
      set({ busy: false, worlds: [...(get().worlds ?? []), result.data] });
      return result.data.id;
    },

    async redeem(code) {
      const parsed = InviteCodeSchema.safeParse(code);
      if (!parsed.success) {
        set({ error: "error.invite.invalid" });
        return null;
      }
      if (get().busy) return null;
      set({ busy: true, error: null });
      const result = await api.redeemInvite(parsed.data);
      if (!result.ok) {
        set({ busy: false, error: apiErrorKey(result.error) });
        return null;
      }
      set({ busy: false });
      void get().load();
      return result.data.worldId;
    },

    clearError: () => set({ error: null }),
  }));
}
