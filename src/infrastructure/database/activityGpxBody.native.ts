import type { ActivityGpxUploadInput } from "../../core/application/activity/activityGpx";

/** React Native only accepts strings and Blobs in Firebase's multipart Blob. */
export function activityGpxBody({ data, mimeType }: ActivityGpxUploadInput): Blob {
  const xml = typeof data === "string"
    ? data
    : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
  return new Blob([xml], { type: mimeType });
}
