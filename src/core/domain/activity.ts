import type {
  ActivityStatus,
  Checkpoint,
  Coordinates,
  LiveActivityOrigin,
  RouteDifficulty,
  RouteModel,
  TrekkinActivity,
} from "./types";
import {
  accumulatedDistanceKm,
  remainingDistanceToEndKm,
} from "./calculations";

/**
 * Clean Architecture — Dominio Actividad (HU-06 "Realizar una ruta existente").
 * Tipos puros para una actividad personal de recorrido: máquina de estados,
 * umbrales configurables y métricas. Independiente de Firebase, React y mapas.
 */

export type ActivityPhase =
  "preparing" | "ready" | "in_progress" | "paused" | "finished";

/** Resumen inmutable de la ruta publicada que se está realizando. */
export interface LiveRouteInfo {
  /** Offline snapshots always keep the downloaded GPX, even when the online preview changes. */
  fromDownload?: boolean;
  routeId: string;
  routeTitle: string;
  description?: string;
  photos?: string[];
  startPoint: { name: string; lat: number; lng: number };
  endPoint: { name: string; lat: number; lng: number };
  waypoints: Coordinates[];
  checkpoints: Checkpoint[];
  distanceKm: number;
  durationMinutes: number;
  difficulty: RouteDifficulty;
}

/**
 * Estado en vivo de la actividad durante la sesión (persistido en autosave local
 * `trekking_activity_autosave`). Se vuelca a Firestore al finalizar
 * (colección `activities`, reglas ya existentes).
 */
export interface LiveActivity {
  id: string;
  userId: string;
  userName: string;
  /** Flujo que creó la actividad (`free` = GRABAR RUTA). Opcional por autosaves previos. */
  origin?: LiveActivityOrigin;
  route: LiveRouteInfo;
  phase: ActivityPhase;
  startedAt: number | null;
  lastResumedAt: number | null;
  /** Tiempo activo acumulado, excluyendo pausas. */
  accumulatedActiveMs: number;
  recordedPoints: Coordinates[];
  /** Total distance retained while the in-memory track is windowed. */
  totalDistanceKm?: number;
  completedCheckpoints: string[];
  /** Paradas agregadas en vivo por el usuario durante la actividad (HU-08). */
  newCheckpoints?: Checkpoint[];
  finishedAt?: number;
  finalStatus?: ActivityStatus;
  createdAt: number;
  updatedAt: number;
}

/** Umbrales configurables para la determinación de estado y filtrado GPS. */
export const ACTIVITY_CONFIG = {
  /** Radio para considerar la actividad COMPLETA al llegar al punto final. */
  END_RADIUS_M: 150,
  /** Radio para marcar un checkpoint como visitado. */
  CHECKPOINT_RADIUS_M: 120,
  /** Mínimo desplazamiento entre puntos para acumular distancia (evita jitter). */
  MIN_GPS_DELTA_M: 8,
  /** Desplazamiento máximo razonable entre puntos (salto mayor = error GPS). */
  MAX_GPS_JUMP_M: 400,
  /** Precisión GPS máxima aceptable (m) — cruz HU-08: descartar accuracy > 25 m. */
  MAX_ACCURACY_M: 25,
  /** Cobertura mínima sobre la distancia oficial para considerar COMPLETA. */
  COMPLETE_COVERAGE_RATIO: 0.95,
} as const;

/**
 * Máquina de estados de la actividad. No permite transiciones inválidas:
 * no pausar sin iniciar, no reanudar sin pausar, no iniciar dos veces,
 * no registrar puntos tras finalizar, no modificar una actividad finalizada.
 */
const TRANSITIONS: Record<ActivityPhase, ActivityPhase[]> = {
  preparing: ["ready"],
  ready: ["in_progress"],
  in_progress: ["paused", "finished"],
  paused: ["in_progress", "finished"],
  finished: [],
};

export function canTransition(from: ActivityPhase, to: ActivityPhase): boolean {
  return TRANSITIONS[from].includes(to);
}

/** ¿La actividad está en curso o pausada (recuperable al volver a la vista)? */
export function isResumableLive(
  live: LiveActivity | null | undefined,
): boolean {
  return (
    live != null && (live.phase === "in_progress" || live.phase === "paused")
  );
}

/**
 * ¿La actividad (viva o guardada) proviene de GRABAR RUTA?
 * Origen explícito manda; el prefijo `free-` en `routeId` solo rescata
 * documentos/autosaves previos a la introducción del campo `origin`.
 */
export function isFreeSavedActivity(
  saved:
    | {
        origin?: LiveActivityOrigin;
        routeId: string;
      }
    | null
    | undefined,
): boolean {
  if (saved == null) return false;
  if (saved.origin !== undefined) return saved.origin === "free";
  return saved.routeId.startsWith("free-");
}

/**
 * ¿La actividad en vivo proviene de GRABAR RUTA (grabación libre)?
 * Delega en `isFreeSavedActivity` con la forma aplanada.
 */
export function isFreeRecording(
  live: LiveActivity | null | undefined,
): boolean {
  if (live == null) return false;
  return isFreeSavedActivity({
    origin: live.origin,
    routeId: live.route.routeId,
  });
}

/** Tiempo activo actual (milisegundos), excluyendo pausas. */
export function activeElapsedMs(activity: LiveActivity): number {
  const base = activity.accumulatedActiveMs;
  if (activity.phase === "in_progress" && activity.lastResumedAt != null) {
    return base + Math.max(0, Date.now() - activity.lastResumedAt);
  }
  return base;
}

/** Snapshot de la ruta publicada que se está recorriendo (evita modificar el catálogo). */
export function toLiveRouteInfo(route: RouteModel): LiveRouteInfo {
  return {
    routeId: route.id,
    routeTitle: route.title,
    description: route.description ?? undefined,
    photos: route.photos ?? [],
    startPoint: route.startPoint ?? { name: "Punto inicial", lat: 0, lng: 0 },
    endPoint: route.endPoint ?? { name: "Punto final", lat: 0, lng: 0 },
    waypoints: route.waypoints ?? [],
    checkpoints: route.checkpoints ?? [],
    distanceKm: route.distanceKm ?? 0,
    durationMinutes: route.durationMinutes ?? 0,
    difficulty: route.difficulty,
  };
}

function roundKm(value: number): number {
  const f = 1000;
  return Math.round(value * f) / f;
}

export const SYNC_BACKOFF_SCHEDULE_MS = [
  30_000,
  60_000,
  120_000,
  240_000,
  600_000,
] as const;

export interface ActivitySyncRetryMeta {
  attempts: number;
  nextRetryAt: number;
  lastError?: string;
  permanent?: boolean;
}

/** Exponential backoff capped at 10 min: 30s -> 60s -> 120s -> 240s -> 600s. */
export function computeSyncBackoffMs(attempts: number): number {
  if (!Number.isFinite(attempts) || attempts <= 0) {
    return SYNC_BACKOFF_SCHEDULE_MS[0];
  }
  const idx = Math.min(
    Math.floor(attempts) - 1,
    SYNC_BACKOFF_SCHEDULE_MS.length - 1,
  );
  return SYNC_BACKOFF_SCHEDULE_MS[idx];
}

export function isRetryDue(
  entry: { nextRetryAt?: number; permanent?: boolean } | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!entry) return true;
  if (entry.permanent) return false;
  if (entry.nextRetryAt == null || !Number.isFinite(entry.nextRetryAt)) {
    return true;
  }
  return nowMs >= entry.nextRetryAt;
}

export function shouldSkipPermanentSyncError(err: unknown): boolean {
  const msg = (
    err instanceof Error ? err.message : String(err ?? "")
  ).toLowerCase();
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "").toLowerCase()
      : "";
  const combined = `${code} ${msg}`;
  return (
    combined.includes("permission-denied") ||
    combined.includes("missing or insufficient permissions") ||
    combined.includes("unauthenticated") ||
    combined.includes("storage/unauthorized") ||
    combined.includes("invalid-argument") ||
    combined.includes("storage/invalid-argument") ||
    combined.includes("storage/bucket-not-found") ||
    combined.includes("not-found")
  );
}

/**
 * Convierte una actividad finalizada en el modelo persistible `TrekkinActivity`
 * (colección `activities`). Reutilizado por el use case de finalización y por el
 * store para conservar localmente la actividad si falla el guardado en Firestore.
 */
export function toTrekkinActivity(
  activity: LiveActivity,
  options: { isSynced?: boolean } = {},
): TrekkinActivity {
  const endPoint = activity.route.endPoint;
  const routePolyline: Coordinates[] = [...activity.route.waypoints, endPoint];
  const lastPoint = activity.recordedPoints[activity.recordedPoints.length - 1];
  const distanceCoveredKm = activity.totalDistanceKm ?? accumulatedDistanceKm(
    activity.recordedPoints,
    {
      minDeltaM: ACTIVITY_CONFIG.MIN_GPS_DELTA_M,
      maxJumpM: ACTIVITY_CONFIG.MAX_GPS_JUMP_M,
    },
  );
  const remainingKm = lastPoint
    ? remainingDistanceToEndKm(lastPoint, routePolyline)
    : activity.route.distanceKm;

  return {
    id: activity.id,
    userId: activity.userId,
    userName: activity.userName,
    routeId: activity.route.routeId,
    routeTitle: activity.route.routeTitle,
    status: activity.finalStatus ?? "incomplete",
    startedAt: activity.startedAt ?? activity.createdAt,
    finishedAt: activity.finishedAt ?? activity.updatedAt,
    distanceCoveredKm: roundKm(distanceCoveredKm),
    remainingDistanceKm: roundKm(remainingKm),
    durationSeconds: Math.round(activity.accumulatedActiveMs / 1000),
    recordedPoints: activity.recordedPoints,
    completedCheckpoints: activity.completedCheckpoints,
    // HU-12 — las paradas manuales (con foto local) sobreviven al finish
    // junto a las oficiales; los bytes de foto nunca viajan a Firestore.
    checkpoints: [
      ...(activity.route.checkpoints ?? []),
      ...(activity.newCheckpoints ?? []),
    ],
    isSynced: options.isSynced ?? true,
    createdAt: activity.startedAt ?? activity.createdAt,
    origin: activity.origin,
  };
}
