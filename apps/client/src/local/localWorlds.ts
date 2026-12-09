import type { StringKey } from "@azalea/content";
import { KvStorage, type KeyValueStore } from "@azalea/host";
import { createStore, type StoreApi } from "zustand/vanilla";
import { apiErrorKey } from "../errors";
import type { Api } from "../net/api";

/** An offline world on this device (call 47). */
export interface LocalWorld {
  id: string;
  name: string;
  seed: number;
  createdAt: number;
  day: number;
  blooms: number;
  /** The online world it was uploaded as, if it was (call 46). */
  uploadedAs?: string;
}

/** Who plays offline on this device: one character id, kept on the device. */
export interface LocalProfile {
  id: string;
  name: string;
}

export interface LocalWorldsState {
  worlds: LocalWorld[] | null;
  busy: boolean;
  error: StringKey | null;
  load(): Promise<void>;
  create(name: string): Promise<string | null>;
  /** Sends a world up to the server; the online world's id, or null. The local copy stays. */
  upload(worldId: string): Promise<string | null>;
  clearError(): void;
}

export interface LocalWorldsDeps {
  kv: KeyValueStore;
  api: Api;
  profile: () => LocalProfile;
  /** A fresh world id and seed. */
  newId?: () => string;
  newSeed?: () => number;
  now?: () => number;
}

const META = "local|";

/** The seed of a local world, or null when there is no such world. */
export async function localSeedOf(kv: KeyValueStore, worldId: string): Promise<number | null> {
  const meta = (await kv.get(`${META}${worldId}`)) as LocalWorld | undefined;
  return meta?.seed ?? null;
}

export function createLocalWorldsStore(deps: LocalWorldsDeps): StoreApi<LocalWorldsState> {
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const newSeed = deps.newSeed ?? (() => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
  const now = deps.now ?? (() => Date.now());
  const storage = new KvStorage(deps.kv);

  return createStore<LocalWorldsState>((set, get) => {
    const load = async () => {
      const metas = (await deps.kv.values(META)) as LocalWorld[];
      const worlds: LocalWorld[] = [];
      for (const meta of metas) {
        // The day and petals come from the save, once there is one.
        const state = (await deps.kv.get(`world|${meta.id}`)) as
          { blooms?: number; time?: { day?: number } } | undefined;
        worlds.push({ ...meta, day: state?.time?.day ?? 1, blooms: state?.blooms ?? 0 });
      }
      worlds.sort((a, b) => b.createdAt - a.createdAt);
      set({ worlds });
    };

    return {
      worlds: null,
      busy: false,
      error: null,
      load,

      async create(name) {
        const trimmed = name.trim().slice(0, 32);
        if (!trimmed) {
          set({ error: "ui.worlds.nameNeeded" });
          return null;
        }
        const world: LocalWorld = {
          id: newId(),
          name: trimmed,
          seed: newSeed(),
          createdAt: now(),
          day: 1,
          blooms: 0,
        };
        await deps.kv.write([[`${META}${world.id}`, world]], []);
        await load();
        set({ error: null });
        return world.id;
      },

      async upload(worldId) {
        if (get().busy) return null;
        const meta = (await deps.kv.get(`${META}${worldId}`)) as LocalWorld | undefined;
        const profile = deps.profile();
        const rows = meta ? await storage.exportRows(worldId, profile.id) : null;
        if (!meta || !rows) {
          set({ error: "ui.local.nothingToUpload" });
          return null;
        }
        set({ busy: true, error: null });
        const result = await deps.api.uploadWorld({
          name: meta.name,
          localProfileId: profile.id,
          ...rows,
        });
        if (!result.ok) {
          set({ busy: false, error: apiErrorKey(result.error) });
          return null;
        }
        await deps.kv.write([[`${META}${worldId}`, { ...meta, uploadedAs: result.data.id }]], []);
        await load();
        set({ busy: false });
        return result.data.id;
      },

      clearError() {
        set({ error: null });
      },
    };
  });
}

const PROFILE_KEY = "azalea.localProfile";

let remembered: LocalProfile | null = null;

/** This device's offline character, made the first time it is asked for. */
export function localProfile(name: string): LocalProfile {
  remembered ??= keptProfile(name);
  return remembered;
}

function keptProfile(name: string): LocalProfile {
  try {
    const kept = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null") as LocalProfile | null;
    if (kept?.id) return kept;
  } catch {
    // A broken entry is made again.
  }
  const made = { id: crypto.randomUUID(), name };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(made));
  } catch {
    // Storage refused (private mode): the id lasts this visit.
  }
  return made;
}
