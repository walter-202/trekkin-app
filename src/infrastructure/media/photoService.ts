import * as ImagePicker from "expo-image-picker";
import * as LegacyFileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

/**
 * HU-12 — Adaptador de fotos para paradas georreferenciadas (única capa con
 * `expo-image-picker`). En nativo copia las fotos a `documentDirectory` para
 * evitar que la limpieza de caché del SO las elimine; los bytes nunca suben a
 * la nube: viajan en el checkpoint hasta el autosave local.
 * No importa `firebase/*` ni lógica de negocio.
 */

export type PhotoSource = "camera" | "library";

export interface PhotoResult {
  uri: string;
}

const CHECKPOINT_PHOTOS_DIR = "trekkin/checkpoints/";

function photoExtension(uri: string): string {
  const clean = uri.split("?")[0] ?? "";
  const match = clean.match(/\.(jpg|jpeg|png|webp|heic|heif)$/i);
  return match ? `.${match[1].toLowerCase()}` : ".jpg";
}

async function persistLocallyIfNative(uri: string): Promise<string> {
  const docDir = LegacyFileSystem.documentDirectory;
  if (Platform.OS === "web" || !docDir) return uri;
  const targetDir = `${docDir}${CHECKPOINT_PHOTOS_DIR}`;
  if (uri.startsWith(targetDir)) return uri;
  try {
    await LegacyFileSystem.makeDirectoryAsync(targetDir, {
      intermediates: true,
    });
    const dest = `${targetDir}cp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${photoExtension(uri)}`;
    await LegacyFileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

async function pickFrom(
  source: PhotoSource,
): Promise<PhotoResult | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error(
        "Permiso de cámara denegado. Actívalo en ajustes para fotografiar paradas.",
      );
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled || result.assets.length === 0) return null;
    const uri = await persistLocallyIfNative(result.assets[0].uri);
    return { uri };
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Permiso de galería denegado. Actívalo en ajustes para adjuntar fotos.",
    );
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.7,
    allowsEditing: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const uri = await persistLocallyIfNative(result.assets[0].uri);
  return { uri };
}

export const photoService = {
  takePhoto: (): Promise<PhotoResult | null> => pickFrom("camera"),
  pickFromLibrary: (): Promise<PhotoResult | null> => pickFrom("library"),
};
