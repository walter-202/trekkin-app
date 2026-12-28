import * as FileSystem from "expo-file-system/legacy";
import type { PhotoResult } from "./photoService";

const directory = "trekkin/checkpoints/";

function photoDirectory(): string {
  if (!FileSystem.documentDirectory) throw new Error("Almacenamiento no disponible.");
  return FileSystem.documentDirectory + directory;
}

export const photoStore = {
  async save(draft: PhotoResult): Promise<string> {
    const path = photoDirectory();
    await FileSystem.makeDirectoryAsync(path, { intermediates: true });
    const extension = draft.uri.match(/\.(jpeg|jpg|png|webp|heic|heif)(?:[?#]|$)/i)?.[1] ?? "jpg";
    const destination = `${path}cp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension.toLowerCase()}`;
    try {
      await FileSystem.copyAsync({ from: draft.uri, to: destination });
      const info = await FileSystem.getInfoAsync(destination);
      if (!info.exists || info.isDirectory || !info.size) throw new Error("Foto incompleta.");
      return destination;
    } catch (error) {
      await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => {});
      throw error;
    }
  },

  async open(reference: string): Promise<PhotoResult | null> {
    // The absolute path of the iOS app sandbox may change after an update.
    const name = reference.match(/\/trekkin\/checkpoints\/(cp-[\w-]+\.\w+)$/)?.[1];
    if (!name || !reference.startsWith("file://")) return null;
    const uri = photoDirectory() + name;
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && !info.isDirectory && info.size > 0 ? { uri } : null;
  },

  async remove(reference: string): Promise<void> {
    if (reference.startsWith(photoDirectory())) {
      await FileSystem.deleteAsync(reference, { idempotent: true });
    }
  },
};
