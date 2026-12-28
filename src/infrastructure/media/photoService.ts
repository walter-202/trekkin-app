import { photoPicker } from "./photoPicker";
import { photoStore } from "./photoStore";

/** A preview is short-lived. Only the committed reference goes into the GPS autosave. */
export interface PhotoResult {
  uri: string;
  file?: Blob;
  release?: () => void;
}

export const photoService = {
  ...photoPicker,
  open: photoStore.open,

  /** Do not retain orphan files when the checkpoint itself cannot be saved. */
  async saveWithCheckpoint(
    draft: PhotoResult | null,
    submit: (photoUrl?: string) => Promise<boolean>,
  ): Promise<boolean> {
    if (!draft) return submit();
    let reference: string;
    try {
      reference = await photoStore.save(draft);
    } catch {
      throw new Error(
        "No se pudo guardar la foto en este dispositivo. Revisa el espacio disponible o quita la foto para guardar la parada.",
      );
    }
    let saved = false;
    try {
      saved = await submit(reference);
      return saved;
    } finally {
      if (!saved) await photoStore.remove(reference).catch(() => {});
    }
  },
};
