import type { ActivitySyncRetryMeta } from "../../domain/activity";
import {
  computeSyncBackoffMs,
  isRetryDue,
  shouldSkipPermanentSyncError,
} from "../../domain/activity";
import type { TrekkinActivity } from "../../domain/types";

/**
 * HU-06 (BK-032) — Orquestación pura de la cola de reintentos de sincronización.
 * Filtra actividades pendientes cuya ventana de backoff haya vencido, ejecuta
 * el puerto `syncActivity`, actualiza contadores de backoff exponencial ante
 * errores transitorios y marca como no reintentables los errores permanentes.
 */

export interface RetrySyncActivityOutcome {
  activity: TrekkinActivity;
  error?: unknown;
  /** True when the activity is already syncing in-flight; must not count as a failure. */
  skipped?: boolean;
}

export interface RetrySyncQueuePorts {
  syncActivity: (
    activity: TrekkinActivity,
  ) => Promise<RetrySyncActivityOutcome>;
}

export interface RetrySyncQueueOptions {
  /** Fuerza el reintento inmediato ignorando backoff y marca permanente. */
  force?: boolean;
  /** Reloj inyectable para pruebas deterministas. */
  nowMs?: number;
}

export interface RetrySyncQueueResult {
  updatedActivities: Map<string, TrekkinActivity>;
  nextRetryState: Record<string, ActivitySyncRetryMeta>;
  processedIds: string[];
  succeededIds: string[];
  failedIds: string[];
  permanentIds: string[];
}

export async function RetrySyncQueueUseCase(
  activities: TrekkinActivity[],
  retryState: Record<string, ActivitySyncRetryMeta>,
  ports: RetrySyncQueuePorts,
  options: RetrySyncQueueOptions = {},
): Promise<RetrySyncQueueResult> {
  const nowMs = options.nowMs ?? Date.now();
  const force = Boolean(options.force);
  const nextRetryState: Record<string, ActivitySyncRetryMeta> = {
    ...retryState,
  };
  const updatedActivities = new Map<string, TrekkinActivity>();
  const processedIds: string[] = [];
  const succeededIds: string[] = [];
  const failedIds: string[] = [];
  const permanentIds: string[] = [];

  for (const activity of activities) {
    if (activity.isSynced || activity.recordedPoints.length === 0) {
      delete nextRetryState[activity.id];
      continue;
    }

    const previous = nextRetryState[activity.id];
    if (!force && !isRetryDue(previous, nowMs)) {
      continue;
    }

    processedIds.push(activity.id);
    let synced: TrekkinActivity;
    let failureError: unknown;
    try {
      const outcome = await ports.syncActivity(activity);
      if (outcome.skipped) {
        continue;
      }
      synced = outcome.activity;
      failureError = outcome.error ?? synced.gpx?.error;
    } catch (err: unknown) {
      synced = { ...activity, isSynced: false };
      failureError = err;
    }

    updatedActivities.set(activity.id, synced);

    if (synced.isSynced) {
      delete nextRetryState[activity.id];
      succeededIds.push(activity.id);
      continue;
    }

    const errorMessage =
      failureError instanceof Error
        ? failureError.message
        : String(failureError ?? "Error de sincronización");
    const permanent = shouldSkipPermanentSyncError(failureError);
    const attempts = (previous?.attempts ?? 0) + 1;
    nextRetryState[activity.id] = {
      attempts,
      nextRetryAt: permanent
        ? nowMs
        : nowMs + computeSyncBackoffMs(attempts),
      lastError: errorMessage,
      permanent,
    };
    failedIds.push(activity.id);
    if (permanent) {
      permanentIds.push(activity.id);
    }
  }

  return {
    updatedActivities,
    nextRetryState,
    processedIds,
    succeededIds,
    failedIds,
    permanentIds,
  };
}
