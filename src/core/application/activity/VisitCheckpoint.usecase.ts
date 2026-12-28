import type { LiveActivity } from "../../domain/activity";

/** HU-06. Manual confirmation never creates a GPS fix or a new route point. */
export function visitCheckpoint(activity: LiveActivity, id: string): LiveActivity {
  if (activity.phase !== "in_progress") {
    throw new Error("Reanuda el recorrido para marcar una parada.");
  }
  if (!activity.route.checkpoints.some(point => point.id === id)) {
    throw new Error("Esta parada no pertenece al recorrido.");
  }
  // A GPS reading can auto-complete the stop while the confirmation is open.
  if (activity.completedCheckpoints.includes(id)) return activity;
  return {
    ...activity,
    completedCheckpoints: [...activity.completedCheckpoints, id],
    updatedAt: Date.now(),
  };
}
