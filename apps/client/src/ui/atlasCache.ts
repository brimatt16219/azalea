import type { WorldLink } from "../net/WorldLink";
import type { AtlasPage } from "../atlas";
import { draw } from "./mapColors";

/**
 * The atlas keeps each zone as it was last seen (v0.6, call 44, 5.10): a
 * picture at one pixel a cell, kept on this device in IndexedDB, so a zone we
 * are not in can still be shown. Nothing of it comes from the host.
 */
export interface ZoneImage {
  readonly zoneId: string;
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** A PNG data URL, one pixel a cell. */
  readonly url: string;
}

const DB = "azalea-atlas";
const STORE = "zones";
const memory = new Map<string, ZoneImage>();
const listeners = new Set<() => void>();

const keyOf = (worldId: string, zoneId: string) => `${worldId}|${zoneId}`;

function open(): Promise<IDBDatabase | null> {
  return new Promise((done) => {
    try {
      if (typeof indexedDB === "undefined") return done(null);
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => done(request.result);
      request.onerror = () => done(null);
    } catch {
      done(null);
    }
  });
}

let loaded: string | null = null;

/** Reads what this device has kept of a world's zones, once per world. */
export async function loadSeen(worldId: string): Promise<void> {
  if (loaded === worldId) return;
  loaded = worldId;
  const db = await open();
  if (!db) return;
  await new Promise<void>((done) => {
    try {
      const request = db.transaction(STORE).objectStore(STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return done();
        const key = String(cursor.key);
        if (key.startsWith(`${worldId}|`) && !memory.has(key)) {
          memory.set(key, cursor.value as ZoneImage);
        }
        cursor.continue();
      };
      request.onerror = () => done();
    } catch {
      done();
    }
  });
  changed();
}

/** The zones of a world this device has seen: the same list until one changes. */
let cached: { worldId: string; list: ZoneImage[] } | null = null;
export function seenZones(worldId: string): ZoneImage[] {
  if (cached?.worldId === worldId) return cached.list;
  const list = [...memory.entries()]
    .filter(([key]) => key.startsWith(`${worldId}|`))
    .map(([, image]) => image);
  cached = { worldId, list };
  return list;
}

function changed(): void {
  cached = null;
  for (const listener of listeners) listener();
}

export function onSeen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Draws the zone we are in at one pixel a cell and keeps it. */
export function rememberZone(link: WorldLink, page: AtlasPage): void {
  const { worldId, zoneId, bounds } = link.mirror;
  if (!worldId || !zoneId || !bounds) return;
  const canvas = document.createElement("canvas");
  draw(canvas, link, page, 1);
  let url: string;
  try {
    url = canvas.toDataURL("image/png");
  } catch {
    return;
  }
  const key = keyOf(worldId, zoneId);
  const image: ZoneImage = { zoneId, bounds: { ...bounds }, url };
  memory.set(key, image);
  changed();
  void open().then((db) => {
    try {
      db?.transaction(STORE, "readwrite").objectStore(STORE).put(image, key);
    } catch {
      // A device that keeps nothing still shows the zone we are in.
    }
  });
}
