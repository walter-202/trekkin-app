import type { ActivityGpxUploadInput } from "../../core/application/activity/activityGpx";

/** Web and Node accept typed arrays in Firebase's multipart request. */
export function activityGpxBody({ data }: ActivityGpxUploadInput): Uint8Array {
  return typeof data === "string" ? new TextEncoder().encode(data) : data;
}
