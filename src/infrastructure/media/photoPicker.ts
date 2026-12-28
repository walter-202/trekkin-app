import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { CheckpointPhotoDraftSchema, type CheckpointPhotoDraft } from "../../core/domain/activity.schemas";
import { appStorage } from "../persistence/storage";
import type { PhotoResult } from "./photoService";

const DRAFT_KEY = "trekkin-checkpoint-photo-picker";
const options: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.8,
  allowsEditing: false,
};

export class CameraPermissionError extends Error {
  constructor(readonly needsSettings: boolean, legacyStorage = false) {
    super(legacyStorage
      ? "Esta versión de Android requiere permisos de cámara y almacenamiento. Revisa los permisos en Ajustes o usa la galería."
      : needsSettings
      ? "Activa el permiso de cámara en Ajustes o elige una foto de la galería."
      : "Permite el acceso a la cámara o elige una foto de la galería.");
  }
}

function readPhoto(result: ImagePicker.ImagePickerResult): PhotoResult | null {
  if (result.canceled || !result.assets.length) return null;
  const asset = result.assets[0];
  const release = asset.file ? () => URL.revokeObjectURL(asset.uri) : undefined;
  if (!asset.uri || (asset.type && asset.type !== "image") ||
      (asset.mimeType && !asset.mimeType.startsWith("image/")) ||
      (asset.file && (!asset.width || !asset.height))) {
    release?.();
    throw new Error("La imagen no se puede abrir. Elige otra foto.");
  }
  return { uri: asset.uri, file: asset.file, release };
}

async function pick(camera: boolean, draft?: CheckpointPhotoDraft): Promise<PhotoResult | null> {
  if (camera) {
    let permission = await ImagePicker.getCameraPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await ImagePicker.requestCameraPermissionsAsync();
    }
    if (!permission.granted) throw new CameraPermissionError(!permission.canAskAgain);
  }
  // Never await before the web file picker. A user gesture is required.
  const backup = Platform.OS === "android" && draft;
  if (backup) {
    await appStorage.setItemStrict(DRAFT_KEY, JSON.stringify(CheckpointPhotoDraftSchema.parse(backup)));
  }
  try {
    return readPhoto(camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options));
  } catch (error) {
    // Expo also requests WRITE_EXTERNAL_STORAGE for the camera on Android 9 and older.
    if (camera && Platform.OS === "android" && Number(Platform.Version) < 29 &&
        error instanceof Error && "code" in error && error.code === "ERR_USER_REJECTED_PERMISSIONS") {
      throw new CameraPermissionError(true, true);
    }
    throw error;
  } finally {
    // Only reached when Android returned to this Activity instance.
    if (backup) await appStorage.removeItem(DRAFT_KEY);
  }
}

export interface RestoredCheckpoint {
  draft: CheckpointPhotoDraft;
  photo: PhotoResult | null;
}

/** Expo keeps at most one native picker result. Only show it to the initiating
 * user on the original recording, and still require an explicit save.
 */
async function recover(activityId: string, userId: string): Promise<RestoredCheckpoint | null> {
  if (Platform.OS !== "android") return null;
  const raw = await appStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    const result = await ImagePicker.getPendingResultAsync().catch(() => null);
    const draft = CheckpointPhotoDraftSchema.parse(JSON.parse(raw));
    if (draft.activityId !== activityId || draft.userId !== userId) return null;
    try {
      return { draft, photo: result && "canceled" in result ? readPhoto(result) : null };
    } catch {
      return { draft, photo: null };
    }
  } catch {
    return null;
  } finally {
    await appStorage.removeItem(DRAFT_KEY);
  }
}

export const photoPicker = {
  takePhoto: (draft?: CheckpointPhotoDraft) => pick(true, draft),
  pickFromLibrary: (draft?: CheckpointPhotoDraft) => pick(false, draft),
  recover,
};
