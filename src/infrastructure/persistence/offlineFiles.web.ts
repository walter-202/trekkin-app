import type { OfflineRoute } from "../../core/domain/offline";

export interface PartialFile {
  revision: string;
  data: Blob;
  complete: boolean;
}

export interface SavedPack {
  record: OfflineRoute;
  pmtiles: Blob;
  gpx: Blob;
}

// WebKit can fail even FileReader/Blob.arrayBuffer() while offline. Keep
// validated PMTiles in addressable binary blocks, separate from the catalogue.
// Existing v1 Blob entries remain usable until their next download.
const BLOCK_BYTES = 256 * 1024;
type StoredPack = SavedPack | { record: OfflineRoute; mapBytes: number };

export const supportsOfflineFiles =
  typeof indexedDB !== "undefined" && !!globalThis.crypto?.subtle;

let connection: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (!supportsOfflineFiles)
    throw new Error(
      "Este navegador necesita almacenamiento local y una conexión HTTPS.",
    );
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("trekkin-offline", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("packs");
        request.result.createObjectStore("parts");
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          connection = undefined;
        };
        resolve(database);
      };
      request.onerror = () => {
        connection = undefined;
        reject(request.error);
      };
    });
  }
  return connection;
}

/** Wait for commit, not just the individual request. A failed replacement keeps the old pack. */
async function transact<T>(
  mode: IDBTransactionMode,
  action: (packs: IDBObjectStore, parts: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = database.transaction(["packs", "parts"], mode);
    tx.onabort = () =>
      reject(
        tx.error?.name === "QuotaExceededError"
          ? new Error(
              "Espacio insuficiente. Elimina otra descarga e inténtalo de nuevo.",
            )
          : new Error(
              "No se pudo guardar o leer la descarga en este navegador.",
            ),
      );
    try {
      const request = action(tx.objectStore("packs"), tx.objectStore("parts"));
      tx.oncomplete = () => resolve(request.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export const offlineFiles = {
  get: (id: string): Promise<StoredPack | undefined> =>
    transact("readonly", (packs) => packs.get(id)),
  list: (): Promise<StoredPack[]> =>
    transact("readonly", (packs) => packs.getAll()),
  part: (path: string): Promise<PartialFile | undefined> =>
    transact("readonly", (_, parts) => parts.get(path)),
  save: (path: string, file: PartialFile) =>
    transact("readwrite", (_, parts) => parts.put(file, path)),
  remove: (path: string) =>
    transact("readwrite", (_, parts) => parts.delete(path)),
  async commit(id: string, pack?: SavedPack) {
    // Resolve both files before opening the transaction. IndexedDB cannot
    // keep an idle transaction alive while a Blob is being read.
    const map = await pack?.pmtiles.arrayBuffer();
    const gpx = await pack?.gpx.arrayBuffer();
    return transact("readwrite", (packs, parts) => {
      parts.delete(id + "/pmtiles");
      parts.delete(id + "/gpx");
      // Array keys are disjoint from the string keys for paused transfers.
      // Delete all previous generations for this route in the same commit.
      parts.delete(IDBKeyRange.bound([id], [id, []]));
      if (pack && map && gpx) {
        const { record } = pack;
        for (let start = 0; start < map.byteLength; start += BLOCK_BYTES) {
          parts.put(map.slice(start, start + BLOCK_BYTES), [id, record.pmtilesPath, start]);
        }
        parts.put(gpx, [id, record.gpxPath]);
        packs.put({ record, mapBytes: map.byteLength }, id);
      } else packs.delete(id);
      return packs.count(id);
    });
  },
};

/** Resolve only the exact immutable generation referenced by the map. */
export async function readMapRange(
  path: string,
  offset: number,
  length: number,
) {
  const id = decodeURIComponent(
    path.slice("indexeddb://".length).split("/")[0],
  );
  const pack = await offlineFiles.get(id);
  if (!pack || pack.record.pmtilesPath !== path)
    throw new Error("El mapa guardado ya no está disponible.");
  if ("pmtiles" in pack)
    return { data: await pack.pmtiles.slice(offset, offset + length).arrayBuffer() };
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length < 0)
    throw new Error("Rango del mapa inválido.");
  const end = Math.min(offset + length, pack.mapBytes);
  if (end <= offset) return { data: new ArrayBuffer(0) };
  const first = Math.floor(offset / BLOCK_BYTES) * BLOCK_BYTES;
  const range = IDBKeyRange.bound([id, path, first], [id, path, end], false, true);
  const blocks: ArrayBuffer[] = await transact("readonly", (_, parts) => parts.getAll(range));
  if (blocks.length !== Math.ceil((end - first) / BLOCK_BYTES))
    throw new Error("El mapa guardado está incompleto.");
  const result = new Uint8Array(end - offset);
  blocks.forEach((block, index) => {
    const start = first + index * BLOCK_BYTES;
    const from = Math.max(start, offset);
    const to = Math.min(start + BLOCK_BYTES, end);
    result.set(new Uint8Array(block, from - start, to - from), from - offset);
  });
  return { data: result.buffer };
}
