import type { KeyValueStore } from "@azalea/host";

const STORE = "kv";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexeddb request failed"));
  });
}

/** The browser's IndexedDB as the host's key-value store, for offline worlds (call 47). */
export function openIdbKv(name = "azalea-local"): KeyValueStore {
  let opened: Promise<IDBDatabase> | null = null;
  const db = () => {
    opened ??= new Promise((resolve, reject) => {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error ?? new Error("indexeddb did not open"));
    });
    return opened;
  };
  return {
    async get(key) {
      return request((await db()).transaction(STORE).objectStore(STORE).get(key));
    },
    async values(prefix) {
      const range = IDBKeyRange.bound(prefix, `${prefix}￿`);
      return request((await db()).transaction(STORE).objectStore(STORE).getAll(range));
    },
    async write(puts, deletes) {
      const tx = (await db()).transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      for (const key of deletes) {
        // A key that ends in "|" names every key under it.
        store.delete(key.endsWith("|") ? IDBKeyRange.bound(key, `${key}￿`) : key);
      }
      for (const [key, value] of puts) store.put(value, key);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("indexeddb write failed"));
        tx.onabort = () => reject(tx.error ?? new Error("indexeddb write aborted"));
      });
    },
  };
}
