import type { LiveActivity } from "../../domain/activity";
import { ACTIVITY_CONFIG } from "../../domain/activity";
import { distanceM, isNearM } from "../../domain/calculations";
import {
  RecordedPointSchema,
  type RecordedPointInput,
} from "../../domain/activity.schemas";

/**
 * HU-06 — Registrar un punto GPS del recorrido.
 * Solo se registran puntos cuando la actividad está EN_CURSO (no en pausa ni
 * finalizada). Se descartan puntos demasiado cercanos (jitter) y saltos grandes
 * (errores GPS); los checkpoints cercanos se marcan como visitados.
 */

export type PointDiscardReason =
  | "accepted"
  | "invalid_phase"
  | "invalid_schema"
  | "low_accuracy"
  | "jitter"
  | "jump";

/** Classifies the persistence outcome using the same rules as RecordPointUseCase. */
export function classifyPointDiscard(
  activity: LiveActivity,
  rawPoint: RecordedPointInput,
): PointDiscardReason {
  if (activity.phase !== "in_progress") return "invalid_phase";
  const parsed = RecordedPointSchema.safeParse(rawPoint);
  if (!parsed.success) return "invalid_schema";
  return classifyMeasurement(activity, parsed.data);
}

function classifyMeasurement(activity: LiveActivity, point: RecordedPointInput) {
  if (point.accuracy != null && point.accuracy > ACTIVITY_CONFIG.MAX_ACCURACY_M) {
    return "low_accuracy";
  }
  if (activity.recordedPoints.length === 0) return "accepted";
  const last = activity.recordedPoints[activity.recordedPoints.length - 1];
  const distance = distanceM(last, point);
  if (distance < ACTIVITY_CONFIG.MIN_GPS_DELTA_M) return "jitter";
  if (distance > ACTIVITY_CONFIG.MAX_GPS_JUMP_M) return "jump";
  return "accepted";
}

export async function RecordPointUseCase(
  activity: LiveActivity,
  rawPoint: RecordedPointInput,
): Promise<LiveActivity> {
  if (activity.phase !== "in_progress") {
    throw new Error(
      "La actividad no está en curso. Reanúdala para continuar el registro.",
    );
  }

  const parsed = RecordedPointSchema.safeParse(rawPoint);
  if (!parsed.success) {
    throw new Error("Punto de ubicación inválido.");
  }
  const point = parsed.data;

  // Un salto erróneo junto a una parada no acredita una visita. Una lectura
  // cercana al punto anterior sí puede cruzar el límite del radio de visita.
  const verdict = classifyMeasurement(activity, point);
  if (verdict === "low_accuracy" || verdict === "jump") {
    return { ...activity, updatedAt: Date.now() };
  }

  const completedCheckpoints = [...activity.completedCheckpoints];
  for (const cp of activity.route.checkpoints) {
    if (completedCheckpoints.includes(cp.id)) continue;
    if (isNearM(point, cp, ACTIVITY_CONFIG.CHECKPOINT_RADIUS_M)) {
      completedCheckpoints.push(cp.id);
    }
  }

  const recordedPoints = verdict === "accepted"
    ? [...activity.recordedPoints, point]
    : activity.recordedPoints;

  return {
    ...activity,
    recordedPoints,
    completedCheckpoints,
    updatedAt: Date.now(),
  };
}
