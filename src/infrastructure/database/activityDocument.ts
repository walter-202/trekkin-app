import type { TrekkinActivity } from "../../core/domain/types";
import { stripUndefined } from "./sanitizeDoc";

/** Both creates and partial updates must keep local tracks and photo URIs off Firestore. */
export function activityDocument(activity: Partial<TrekkinActivity>): Record<string, unknown> {
  const { recordedPoints, checkpoints, ...summary } = activity;
  return stripUndefined({
    ...summary,
    checkpoints: checkpoints?.map(({ photoUrl, ...point }) => point),
  }) as Record<string, unknown>;
}
