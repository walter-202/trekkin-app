import type { PhotoResult } from "./photoService";

const storeName = "checkpoints";
const prefix = "trekkin-photo://";

/** Blobs stay in IndexedDB. Wait for the entire transaction, including quota checks. */
async function transact<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("trekkin-photos", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const photoStore = {
  async save({ file }: PhotoResult): Promise<string> {
    if (!file?.size || !file.type.startsWith("image/")) throw new Error("Foto inválida.");
    const random = crypto.getRandomValues(new Uint32Array(4));
    const reference = prefix + random.join("-");
    await transact("readwrite", (store) => store.add(file, reference));
    return reference;
  },

  async open(reference: string): Promise<PhotoResult | null> {
    if (!reference.startsWith(prefix)) return null;
    const file: unknown = await transact("readonly", (store) => store.get(reference));
    if (!(file instanceof Blob)) return null;
    const uri = URL.createObjectURL(file);
    return { uri, release: () => URL.revokeObjectURL(uri) };
  },

  async remove(reference: string): Promise<void> {
    await transact("readwrite", (store) => store.delete(reference));
  },
};
