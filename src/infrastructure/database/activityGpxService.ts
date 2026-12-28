import {
  deleteObject,
  getBytes,
  getMetadata,
  ref,
  uploadBytes,
} from "firebase/storage";
import type {
  ActivityGpxStoragePort,
  ActivityGpxUploadInput,
  ActivityGpxUploadReceipt,
} from "../../core/application/activity/activityGpx";
import { storage } from "../firebase/config";

/** Firebase Storage adapter for private activity GPX artifacts. Errors propagate so callers keep local copies for retry. */
export const activityGpxService: ActivityGpxStoragePort = {
  async upload(
    input: ActivityGpxUploadInput,
  ): Promise<ActivityGpxUploadReceipt> {
    const objectRef = ref(storage, input.path);
    const bytes =
      typeof input.data === "string"
        ? new TextEncoder().encode(input.data)
        : input.data;
    const { metadata } = await uploadBytes(objectRef, bytes, {
      contentType: input.mimeType,
      contentDisposition: `attachment; filename="${input.fileName}"`,
    });
    if (
      metadata.fullPath !== input.path ||
      metadata.contentType !== input.mimeType
    ) {
      throw new Error("Storage devolvió un archivo distinto del recorrido.");
    }
    return { byteSize: metadata.size };
  },

  async download(path: string): Promise<Uint8Array> {
    return new Uint8Array(await getBytes(ref(storage, path)));
  },

  async exists(path: string): Promise<boolean> {
    try {
      await getMetadata(ref(storage, path));
      return true;
    } catch (error: unknown) {
      const code = (error as { code?: unknown } | null | undefined)?.code;
      if (code === "storage/object-not-found") return false;
      throw error;
    }
  },

  async delete(path: string): Promise<void> {
    try {
      await deleteObject(ref(storage, path));
    } catch (error: unknown) {
      const code = (error as { code?: unknown } | null | undefined)?.code;
      if (code === "storage/object-not-found") return;
      throw error;
    }
  },
};
