import { create } from "zustand";
import type {
  ActivitySyncRetryMeta,
  LiveActivity,
} from "../../core/domain/activity";
import type {
  ActivityGpxMetadata,
  Coordinates,
  TrekkinActivity,
  RouteModel,
} from "../../core/domain/types";
import type { RoutePlan } from "../../core/domain/plan";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createSerialQueue } from "./serialQueue";
import { routeService } from "../database/routeService";
import { activityService } from "../database/activityService";
import {
  locationService,
  type GpsPosition,
  type LocationWatch,
  type LocationAccuracyOptions,
} from "../location/locationService";
import { StartActivityUseCase } from "../../core/application/activity/StartActivity.usecase";
import { StartRecordingFromPlanUseCase } from "../../core/application/activity/StartRecordingFromPlan.usecase";
import {
  StartFreeRecordingUseCase,
  type FreeRecordingPosition,
} from "../../core/application/activity/StartFreeRecording.usecase";
import { BeginTrackingUseCase } from "../../core/application/activity/BeginTracking.usecase";
import {
  RecordPointUseCase,
  classifyPointDiscard,
} from "../../core/application/activity/RecordPoint.usecase";
import { PauseActivityUseCase } from "../../core/application/activity/PauseActivity.usecase";
import { ResumeActivityUseCase } from "../../core/application/activity/ResumeActivity.usecase";
import {
  FinishActivityUseCase,
  type FinishActivityResult,
} from "../../core/application/activity/FinishActivity.usecase";
import {
  AddCheckpointUseCase,
  type AddCheckpointInput,
} from "../../core/application/activity/AddCheckpoint.usecase";
import { ListActivitiesUseCase } from "../../core/application/activity/ListActivities.usecase";
import { GetActivityUseCase } from "../../core/application/activity/GetActivity.usecase";
import {
  resolvePointPersistence,
  restoreLiveFromHeader,
  sliceWindow,
  nextSeqAfterMax,
  slimLiveForAutosave,
  TRACK_WINDOW_SIZE,
} from "../../core/application/activity/TrackWindow";
import {
  accumulatedDistanceKm,
  haversineKm,
} from "../../core/domain/calculations";
import {
  ACTIVITY_CONFIG,
  computeSyncBackoffMs,
  shouldSkipPermanentSyncError,
} from "../../core/domain/activity";
import { ExportTrackFileUseCase } from "../../core/application/activity/ExportTrackFile.usecase";
import { RetrySyncQueueUseCase } from "../../core/application/activity/RetrySyncQueue.usecase";
import {
  activityGpxStoragePath,
  SyncActivityGpxUseCase,
} from "../../core/application/activity/activityGpx";
import {
  openTrackDbConnection,
  migrateTrackDb,
  saveActivityHeader,
  updateActivityHeader,
  insertTrackPoint,
  backfillTrackPoints,
  getMaxSeq,
  getLastTrackPoints,
  loadTrackPoints,
  deleteActivity as deleteTrackDbActivity,
} from "../database/activityTrackDb";
import type {
  ActivityHeader,
  NewTrackPoint,
  TrackDbConnection,
} from "../database/activityTrackDb";

/**
 * HU-06 — Estado de la actividad (zustand) con autosave local.
 * - La actividad en curso vive en AsyncStorage (clave trekking_activity_autosave),
 *   por lo que no se pierde al salir de la pantalla ni ante pérdida de conexión.
 * - El recorrido se persiste en Firestore al FINALIZAR (colección `activities`).
 * - Completed activities stay in the local archive, including after cloud upload.
 *   The legacy unsynced key is retained for compatibility with existing records.
 */
const AUTOSAVE_KEY = "trekking_activity_autosave";
const UNSYNCED_KEY = "trekking_activity_unsynced";
const SYNC_RETRY_KEY = "trekking_activity_sync_retry";
const enqueue = createSerialQueue();
let watchGeneration = 0;

function saveLive(live: LiveActivity): Promise<void> {
  return AsyncStorage.setItem(AUTOSAVE_KEY, JSON.stringify(live));
}

function saveLiveHeader(live: LiveActivity): Promise<void> {
  return AsyncStorage.setItem(
    AUTOSAVE_KEY,
    JSON.stringify(slimLiveForAutosave(live)),
  );
}

function loadLive(): Promise<LiveActivity | null> {
  return AsyncStorage.getItem(AUTOSAVE_KEY).then((raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as LiveActivity;
    } catch {
      throw new Error("No se pudo leer la grabación local. No se ha borrado.");
    }
  });
}

let trackDb: TrackDbConnection | null = null;
let trackCursor: { activityId: string; nextSeq: number } | null = null;
let trackPersistenceUnavailable = false;
const gpxSyncInFlight = new Set<string>();

function getTrackDb(): TrackDbConnection {
  if (!trackDb) {
    trackDb = openTrackDbConnection();
    migrateTrackDb(trackDb);
  }
  return trackDb;
}

function toNewTrackPoint(point: {
  lat: number;
  lng: number;
  altitude?: number | null;
  accuracy?: number | null;
  speed?: number | null;
  timestamp?: number;
}): NewTrackPoint {
  return {
    lat: point.lat,
    lng: point.lng,
    altitude: point.altitude ?? null,
    accuracy: point.accuracy ?? null,
    speed: point.speed ?? null,
    timestamp: point.timestamp ?? Date.now(),
  };
}

function headerFromLive(live: LiveActivity): ActivityHeader {
  return {
    id: live.id,
    userId: live.userId,
    routeId: live.route.routeId,
    routeTitle: live.route.routeTitle,
    origin: live.origin ?? null,
    status: live.phase,
    startedAt: live.startedAt ?? live.createdAt,
    finishedAt: live.finishedAt ?? null,
    distanceKm: live.totalDistanceKm ?? 0,
    durationSec: Math.round(live.accumulatedActiveMs / 1000),
    synced: 0,
    createdAt: live.createdAt,
    updatedAt: live.updatedAt,
  };
}

function ensureTrackReady(live: LiveActivity): number {
  if (trackCursor?.activityId === live.id) return trackCursor.nextSeq;
  const db = getTrackDb();
  let max = getMaxSeq(db, live.id);
  saveActivityHeader(db, headerFromLive(live));
  // Backfill old AsyncStorage autosaves once, before switching to the slim form.
  if (max < live.recordedPoints.length) {
    const missing = live.recordedPoints.slice(max).map(toNewTrackPoint);
    backfillTrackPoints(db, live.id, missing, max + 1);
    max = live.recordedPoints.length;
  }
  trackCursor = { activityId: live.id, nextSeq: nextSeqAfterMax(max) };
  return trackCursor.nextSeq;
}

function initializeTrackPersistence(live: LiveActivity): boolean {
  if (trackPersistenceUnavailable) return false;
  try {
    ensureTrackReady(live);
    return true;
  } catch (error) {
    // SQLite is native-only in this app. Keep web/tsx and old clients on the
    // existing AsyncStorage path, while surfacing failures from an opened DB.
    if (trackDb === null) {
      trackPersistenceUnavailable = true;
      return false;
    }
    throw error;
  }
}

function saveLiveForPersistence(live: LiveActivity): Promise<void> {
  return trackPersistenceUnavailable ? saveLive(live) : saveLiveHeader(live);
}

function loadFullTrack(live: LiveActivity): LiveActivity {
  try {
    const db = getTrackDb();
    const rows = loadTrackPoints(db, live.id);
    if (rows.length === 0) return live;
    return {
      ...live,
      recordedPoints: rows.map((row) => ({
        lat: row.lat,
        lng: row.lng,
        altitude: row.altitude ?? undefined,
        accuracy: row.accuracy ?? undefined,
        speed: row.speed ?? undefined,
        timestamp: row.timestamp,
      })),
    };
  } catch {
    return live;
  }
}

function loadMapTrack(live: LiveActivity): Coordinates[] {
  return loadFullTrack(live).recordedPoints;
}

interface RestoredLiveSession {
  live: LiveActivity;
  mapTrack: Coordinates[];
}

function copyMapTrack(points: Coordinates[]): Coordinates[] {
  return points.map((point) => ({ ...point }));
}

export async function restoreLiveSession(): Promise<RestoredLiveSession | null> {
  const restored = await loadLive();
  if (!restored) return null;
  const totalDistanceKm =
    restored.totalDistanceKm ??
    accumulatedDistanceKm(restored.recordedPoints, {
      minDeltaM: ACTIVITY_CONFIG.MIN_GPS_DELTA_M,
      maxJumpM: ACTIVITY_CONFIG.MAX_GPS_JUMP_M,
    });
  if (restored.recordedPoints.length > 0) {
    try {
      ensureTrackReady(restored);
      return {
        live: {
          ...restored,
          recordedPoints: sliceWindow(restored.recordedPoints),
          totalDistanceKm,
        },
        mapTrack: copyMapTrack(loadMapTrack(restored)),
      };
    } catch {
      if (trackDb === null) {
        trackPersistenceUnavailable = true;
      } else {
        throw new Error(
          "No se pudo recuperar el track local. Reintenta para continuar el backfill.",
        );
      }
    }
    return {
      live: {
        ...restored,
        totalDistanceKm,
      },
      mapTrack: copyMapTrack(restored.recordedPoints),
    };
  }
  try {
    const db = getTrackDb();
    const rows = getLastTrackPoints(db, restored.id, TRACK_WINDOW_SIZE);
    const live = restoreLiveFromHeader(restored, () =>
      rows.map((row) => ({
        lat: row.lat,
        lng: row.lng,
        altitude: row.altitude ?? undefined,
        accuracy: row.accuracy ?? undefined,
        speed: row.speed ?? undefined,
        timestamp: row.timestamp,
      })),
    );
    return {
      live,
      mapTrack: copyMapTrack(loadMapTrack(restored)),
    };
  } catch {
    trackPersistenceUnavailable = true;
    return {
      live: restored,
      mapTrack: copyMapTrack(restored.recordedPoints),
    };
  }
}

function saveUnsynced(list: TrekkinActivity[]): Promise<void> {
  return AsyncStorage.setItem(UNSYNCED_KEY, JSON.stringify(list));
}

function loadUnsynced(): Promise<TrekkinActivity[] | null> {
  return AsyncStorage.getItem(UNSYNCED_KEY).then((raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as TrekkinActivity[];
    } catch {
      throw new Error("No se pudo leer el historial local. No se ha borrado.");
    }
  });
}

function saveSyncRetryState(
  state: Record<string, ActivitySyncRetryMeta>,
): Promise<void> {
  return AsyncStorage.setItem(SYNC_RETRY_KEY, JSON.stringify(state));
}

function loadSyncRetryState(): Promise<Record<string, ActivitySyncRetryMeta>> {
  return AsyncStorage.getItem(SYNC_RETRY_KEY)
    .then((raw) => {
      if (!raw) return {};
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return {};
        }
        return parsed as Record<string, ActivitySyncRetryMeta>;
      } catch {
        return {};
      }
    })
    .catch(() => ({}));
}

function pendingGpxMetadata(activity: TrekkinActivity): ActivityGpxMetadata {
  return {
    storagePath: activityGpxStoragePath(activity.userId, activity.id),
    fileName: "activity.gpx",
    mimeType: "application/gpx+xml",
    status: "pending",
    updatedAt: Date.now(),
  };
}

/** Diagnóstico GPS en vivo (P0-3): por qué se acepta/descarta cada fix. */
export interface GpsStats {
  received: number;
  accepted: number;
  discardedAccuracy: number;
  discardedTooClose: number;
  discardedTooFar: number;
  discardedInvalid: number;
  lastReason: string | null;
}

export interface GpsEvent {
  t: string;
  type: string;
}

export const EMPTY_GPS_STATS: GpsStats = {
  received: 0,
  accepted: 0,
  discardedAccuracy: 0,
  discardedTooClose: 0,
  discardedTooFar: 0,
  discardedInvalid: 0,
  lastReason: null,
};

function diagTime(): string {
  return new Date().toLocaleTimeString("es-BO", { hour12: false });
}

function pushDiagEvent(prev: GpsEvent[], type: string): GpsEvent[] {
  return [...prev.slice(-19), { t: diagTime(), type }];
}

async function syncFinishedActivity(
  activity: TrekkinActivity,
): Promise<{ activity: TrekkinActivity; error?: unknown; skipped?: boolean }> {
  if (!activity.recordedPoints || activity.recordedPoints.length === 0) {
    return { activity, skipped: true };
  }
  if (gpxSyncInFlight.has(activity.id)) {
    return { activity, skipped: true };
  }
  gpxSyncInFlight.add(activity.id);
  const pending = activity.gpx ?? pendingGpxMetadata(activity);
  try {
    // Lazy import keeps pure/unit test consumers independent of Firebase SDK initialization.
    const { activityGpxService } =
      await import("../database/activityGpxService");
    await activityService.createActivity({
      ...activity,
      isSynced: false,
      gpx: pending,
    });
    const file = ExportTrackFileUseCase(activity);
    const synced = await SyncActivityGpxUseCase(
      {
        userId: activity.userId,
        activityId: activity.id,
        fileName: file.fileName,
        mimeType: "application/gpx+xml",
        content: file.content,
      },
      {
        ...activityGpxService,
        save: async (metadata) => {
          await activityService.updateActivityGpxMetadata(
            activity.id,
            metadata,
          );
        },
      },
    );
    if (synced.error) {
      return {
        activity: { ...activity, isSynced: false, gpx: synced.metadata },
        error: synced.error,
      };
    }
    const completed = { ...activity, isSynced: true, gpx: synced.metadata };
    await activityService.updateActivity(activity.id, {
      isSynced: true,
      gpx: synced.metadata,
    });
    return { activity: completed };
  } catch (error: unknown) {
    const failed: ActivityGpxMetadata = {
      ...pending,
      status: "failed",
      updatedAt: Date.now(),
      error: error instanceof Error ? error.message : String(error),
    };
    return {
      activity: { ...activity, isSynced: false, gpx: failed },
      error,
    };
  } finally {
    gpxSyncInFlight.delete(activity.id);
  }
}

interface ActivityState {
  live: LiveActivity | null;
  mapTrack: Coordinates[];
  activities: TrekkinActivity[];
  unsynced: TrekkinActivity[];
  syncRetryState: Record<string, ActivitySyncRetryMeta>;
  lastResult: TrekkinActivity | null;
  catalogRoutes: RouteModel[];
  isLoading: boolean;
  finishing: boolean;
  error: string | null;
  watch: LocationWatch | null;
  backgroundWatchActive: boolean;
  backgroundWatchError: string | null;
  gpsStats: GpsStats;
  gpsEvents: GpsEvent[];

  loadCatalog: () => Promise<void>;
  startRoute: (
    uid: string,
    userName: string,
    routeId: string,
  ) => Promise<boolean>;
  startFromPlan: (
    plan: RoutePlan,
    uid: string,
    userName: string,
  ) => Promise<boolean>;
  startFreeRecording: (
    position: FreeRecordingPosition,
    uid: string,
    userName: string,
  ) => Promise<boolean>;
  beginTracking: () => Promise<boolean>;
  recordPoint: (p: GpsPosition) => Promise<void>;
  pauseActivity: () => Promise<boolean>;
  resumeActivity: () => Promise<boolean>;
  finishActivity: () => Promise<FinishActivityResult | null>;
  addCheckpoint: (input: AddCheckpointInput) => Promise<boolean>;
  startWatch: (options?: LocationAccuracyOptions) => Promise<boolean>;
  stopWatch: () => void;
  listActivities: (uid: string) => Promise<void>;
  processSyncQueue: (options?: {
    force?: boolean;
    uid?: string;
  }) => Promise<void>;
  loadActivity: (id: string, uid: string) => Promise<TrekkinActivity | null>;
  restoreLiveSession: () => Promise<boolean>;
  clearLive: () => Promise<void>;
  clearError: () => void;
}

export const useActivityStore = create<ActivityState>((set, get) => ({
  live: null,
  mapTrack: [],
  activities: [],
  unsynced: [],
  syncRetryState: {},
  lastResult: null,
  catalogRoutes: [],
  isLoading: false,
  finishing: false,
  error: null,
  watch: null,
  backgroundWatchActive: false,
  backgroundWatchError: null,
  gpsStats: { ...EMPTY_GPS_STATS },
  gpsEvents: [],

  restoreLiveSession: () =>
    enqueue(async () => {
      if (get().live)
        return (
          get().live!.phase === "in_progress" || get().live!.phase === "paused"
        );
      const restored = await restoreLiveSession();
      if (restored) {
        const resumable =
          restored.live.phase === "in_progress" ||
          restored.live.phase === "paused";
        if (resumable) {
          set({
            live: restored.live,
            mapTrack: restored.mapTrack,
            gpsStats: { ...EMPTY_GPS_STATS },
            gpsEvents: [],
          });
          return true;
        }
      }
      return false;
    }),

  loadCatalog: async () => {
    set({ isLoading: true, error: null });
    try {
      // Restaurar actividad persistida (no se pierde al salir de la pantalla),
      // pero solo si está en curso o pausada. Una selección sin iniciar (ready)
      // o una actividad ya cerrada (finished) vuelve a mostrar el catálogo.
      await get().restoreLiveSession();
      const routes = await routeService.listPublishedRoutes();
      set({ catalogRoutes: routes, isLoading: false });
    } catch (err: unknown) {
      set({
        catalogRoutes: [],
        error:
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las rutas de Firestore.",
        isLoading: false,
      });
    }
  },

  startRoute: (uid, userName, routeId) =>
    enqueue(async () => {
      set({ isLoading: true, error: null });
      try {
        const live = await StartActivityUseCase(
          { routeId, userId: uid, userName },
          {
            getRoute: (id) => routeService.getRoute(id),
          },
        );
        if (initializeTrackPersistence(live)) await saveLiveHeader(live);
        else await saveLive(live);
        set({
          live,
          mapTrack: loadMapTrack(live),
          isLoading: false,
          gpsStats: { ...EMPTY_GPS_STATS },
          gpsEvents: [],
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo cargar la ruta seleccionada.",
          isLoading: false,
        });
        return false;
      }
    }),

  startFromPlan: (plan, uid, userName) =>
    enqueue(async () => {
      set({ isLoading: true, error: null });
      try {
        const prepared = StartRecordingFromPlanUseCase({
          plan,
          userId: uid,
          userName,
        });
        const live = await BeginTrackingUseCase(prepared);
        if (initializeTrackPersistence(live)) await saveLiveHeader(live);
        else await saveLive(live);
        set({
          live,
          mapTrack: loadMapTrack(live),
          isLoading: false,
          gpsStats: { ...EMPTY_GPS_STATS },
          gpsEvents: [],
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo iniciar la grabación GPS.",
          isLoading: false,
        });
        return false;
      }
    }),

  startFreeRecording: (position, uid, userName) =>
    enqueue(async () => {
      set({ isLoading: true, error: null });
      try {
        const prepared = StartFreeRecordingUseCase({
          position,
          userId: uid,
          userName,
        });
        const live = await BeginTrackingUseCase(prepared);
        if (initializeTrackPersistence(live)) await saveLiveHeader(live);
        else await saveLive(live);
        set({
          live,
          mapTrack: loadMapTrack(live),
          isLoading: false,
          gpsStats: { ...EMPTY_GPS_STATS },
          gpsEvents: [],
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo iniciar la grabación GPS.",
          isLoading: false,
        });
        return false;
      }
    }),

  beginTracking: () =>
    enqueue(async () => {
      const live = get().live;
      if (!live) return false;
      set({ error: null });
      try {
        const updated = await BeginTrackingUseCase(live);
        if (initializeTrackPersistence(updated)) await saveLiveHeader(updated);
        else await saveLive(updated);
        set({
          live: updated,
          mapTrack: loadMapTrack(updated),
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo iniciar la actividad",
        });
        return false;
      }
    }),

  recordPoint: (p) =>
    enqueue(async () => {
      const live = get().live;
      const point = {
        lat: p.latitude,
        lng: p.longitude,
        timestamp: p.timestamp,
        accuracy: p.accuracy,
        altitude: p.altitude,
        speed: p.speed,
      };
      // Diagnóstico P0-3: se cuenta SIEMPRE el fix recibido, aunque la fase
      // o el filtro lo descarten — el panel muestra por qué no avanza el GPS.
      const verdict = live
        ? classifyPointDiscard(live, point)
        : "invalid_phase";
      const state = get();
      const stats: GpsStats = {
        ...state.gpsStats,
        received: state.gpsStats.received + 1,
        lastReason: verdict.toUpperCase(),
      };
      if (verdict === "accepted") stats.accepted += 1;
      else if (verdict === "low_accuracy") stats.discardedAccuracy += 1;
      else if (verdict === "jitter") stats.discardedTooClose += 1;
      else if (verdict === "jump") stats.discardedTooFar += 1;
      else stats.discardedInvalid += 1;
      set({ gpsStats: stats });
      if (!live || live.phase !== "in_progress") return;
      try {
        const persistence = resolvePointPersistence(live, point);
        const updated = await RecordPointUseCase(live, point);
        if (persistence.action === "insert") {
          const mapPoint: Coordinates = {
            lat: point.lat,
            lng: point.lng,
            altitude: point.altitude ?? undefined,
            accuracy: point.accuracy ?? undefined,
            timestamp: point.timestamp,
          };
          const previous = live.recordedPoints[live.recordedPoints.length - 1];
          const distance =
            live.totalDistanceKm ??
            accumulatedDistanceKm(live.recordedPoints, {
              minDeltaM: ACTIVITY_CONFIG.MIN_GPS_DELTA_M,
              maxJumpM: ACTIVITY_CONFIG.MAX_GPS_JUMP_M,
            });
          const tracked: LiveActivity = {
            ...updated,
            recordedPoints: sliceWindow(updated.recordedPoints),
            totalDistanceKm: previous
              ? distance + haversineKm(previous, point)
              : distance,
          };
          if (trackPersistenceUnavailable) {
            const fullTracked: LiveActivity = {
              ...updated,
              totalDistanceKm: previous
                ? distance + haversineKm(previous, point)
                : distance,
            };
            await saveLive(fullTracked);
            set({
              live: fullTracked,
              mapTrack:
                get().mapTrack.length > 0
                  ? [...get().mapTrack, mapPoint]
                  : fullTracked.recordedPoints,
            });
            return;
          }
          const db = getTrackDb();
          const seq = ensureTrackReady(live);
          insertTrackPoint(db, live.id, seq, toNewTrackPoint(point));
          if (trackCursor) trackCursor.nextSeq = seq + 1;
          set({
            live: tracked,
            mapTrack:
              get().mapTrack.length > 0
                ? [...get().mapTrack, mapPoint]
                : updated.recordedPoints,
          });
          await saveLiveHeader(tracked);
        } else {
          // Rejected fixes can still update checkpoint/updatedAt state, but do not
          // create a SQLite row or inflate the in-memory window.
          await saveLiveForPersistence(updated);
          set({ live: updated });
        }
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo guardar el punto GPS.",
        });
      }
    }),

  pauseActivity: () =>
    enqueue(async () => {
      const live = get().live;
      if (!live) return false;
      set({ error: null });
      try {
        const updated = await PauseActivityUseCase(live);
        get().stopWatch();
        await saveLiveForPersistence(updated);
        if (trackDb)
          updateActivityHeader(trackDb, updated.id, {
            status: updated.phase,
            updatedAt: updated.updatedAt,
          });
        set({
          live: updated,
          gpsEvents: pushDiagEvent(get().gpsEvents, "paused"),
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo pausar la actividad",
        });
        return false;
      }
    }),

  resumeActivity: () =>
    enqueue(async () => {
      const live = get().live;
      if (!live) return false;
      set({ error: null });
      try {
        const updated = await ResumeActivityUseCase(live);
        await saveLiveForPersistence(updated);
        if (trackDb)
          updateActivityHeader(trackDb, updated.id, {
            status: updated.phase,
            updatedAt: updated.updatedAt,
          });
        set({
          live: updated,
          gpsEvents: pushDiagEvent(get().gpsEvents, "resumed"),
        });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo reanudar la actividad",
        });
        return false;
      }
    }),

  addCheckpoint: (input: AddCheckpointInput) =>
    enqueue(async () => {
      const live = get().live;
      if (!live) return false;
      try {
        const { activity } = AddCheckpointUseCase(live, input);
        await saveLiveForPersistence(activity);
        set({ live: activity });
        return true;
      } catch (err: unknown) {
        set({
          error:
            err instanceof Error
              ? err.message
              : "No se pudo registrar la parada",
        });
        return false;
      }
    }),

  finishActivity: () =>
    enqueue(async () => {
      const live = get().live;
      if (!live || live.phase === "finished") return null;
      set({ finishing: true, error: null });
      try {
        // The in-memory value is a bounded recovery window. Rehydrate the full
        // SQLite track before GPX generation and local-first completion.
        const fullLive = loadFullTrack(live);
        let localHistory = (await loadUnsynced()) ?? [];
        let savedWithGpx: TrekkinActivity | null = null;
        const finished = await FinishActivityUseCase(fullLive, {
          // Persist the durable archive (UNSYNCED_KEY) BEFORE writing
          // phase="finished" to AUTOSAVE_KEY so a disk error never locks retry.
          saveLocalActivity: async () => {
            // Wait until FinishActivityUseCase invokes saveActivity with the computed
            // TrekkinActivity metrics; persist UNSYNCED_KEY there before AUTOSAVE_KEY.
          },
          saveActivity: async (saved) => {
            savedWithGpx = {
              ...saved,
              isSynced: false,
              gpx: pendingGpxMetadata(saved),
            };
            localHistory = [
              ...localHistory.filter((a) => a.id !== savedWithGpx!.id),
              savedWithGpx,
            ];
            await saveUnsynced(localHistory);
          },
        });
        const finalSaved = savedWithGpx ?? {
          ...finished.saved,
          isSynced: false,
          gpx: pendingGpxMetadata(finished.saved),
        };
        // Stop GPS only after the durable archive write has succeeded so a
        // save failure never leaves recording silently dead.
        get().stopWatch();
        try {
          // Keep AUTOSAVE_KEY slim when SQLite already holds the full track.
          await saveLiveForPersistence(finished.activity);
        } catch {
          // UNSYNCED_KEY already holds the durable finished activity.
        }
        const result = { ...finished, saved: finalSaved };
        set({
          live: result.activity,
          lastResult: result.saved,
          unsynced: localHistory.filter((a) => !a.isSynced),
          finishing: false,
        });
        try {
          const db = getTrackDb();
          updateActivityHeader(db, result.saved.id, {
            status: "finished",
            finishedAt: result.activity.finishedAt ?? Date.now(),
            distanceKm: result.saved.distanceCoveredKm,
            durationSec: result.saved.durationSeconds,
            updatedAt: Date.now(),
          });
        } catch {
          // SQLite is an optimization for recovery; the local archive is already durable.
        }
        void syncFinishedActivity(result.saved).then((outcome) =>
          enqueue(async () => {
            const synced = outcome.activity;
            const history = ((await loadUnsynced()) ?? []).map((a) =>
              a.id === synced.id ? synced : a,
            );
            await saveUnsynced(history);
            const retryState = await loadSyncRetryState();
            const nextRetryState = { ...retryState };
            if (synced.isSynced) {
              delete nextRetryState[synced.id];
            } else if (outcome.error || synced.gpx?.error) {
              const errVal = outcome.error ?? synced.gpx?.error;
              const prev = nextRetryState[synced.id];
              const attempts = (prev?.attempts ?? 0) + 1;
              const permanent = shouldSkipPermanentSyncError(errVal);
              const nowMs = Date.now();
              nextRetryState[synced.id] = {
                attempts,
                nextRetryAt: permanent
                  ? nowMs
                  : nowMs + computeSyncBackoffMs(attempts),
                lastError:
                  errVal instanceof Error
                    ? errVal.message
                    : String(errVal ?? "Error de sincronización"),
                permanent,
              };
            }
            await saveSyncRetryState(nextRetryState).catch(() => {});
            set({
              unsynced: history.filter((a) => !a.isSynced),
              syncRetryState: nextRetryState,
              activities: get().activities.map((a) =>
                a.id === synced.id ? synced : a,
              ),
              lastResult:
                get().lastResult?.id === synced.id ? synced : get().lastResult,
            });
            if (trackDb && synced.isSynced) {
              updateActivityHeader(trackDb, synced.id, {
                synced: 1,
                updatedAt: Date.now(),
              });
            }
          }),
        );
        return result;
      } catch (err: unknown) {
        set({
          finishing: false,
          error:
            err instanceof Error
              ? err.message
              : "No se pudo guardar la actividad en el dispositivo.",
        });
        return null;
      }
    }),

  startWatch: async (options) => {
    get().stopWatch();
    // Await the previous native task teardown before registering a new one;
    // otherwise an in-flight stop could tear down the just-resumed session.
    if (typeof locationService.stopBackgroundWatching === "function") {
      await locationService.stopBackgroundWatching();
    }
    const generation = watchGeneration;
    const sub = await locationService.startWatching((p) => {
      get().recordPoint(p);
    }, options);
    if (generation !== watchGeneration || get().live?.phase !== "in_progress") {
      if (sub) locationService.stopWatching(sub);
      set({
        watch: null,
        backgroundWatchActive: false,
        backgroundWatchError: null,
      });
      return false;
    }
    set({ watch: sub });
    if (typeof locationService.startBackgroundWatching === "function") {
      let backgroundStarted = false;
      try {
        backgroundStarted =
          await locationService.startBackgroundWatching(options);
      } catch {
        backgroundStarted = false;
      }
      if (
        generation !== watchGeneration ||
        get().live?.phase !== "in_progress"
      ) {
        if (backgroundStarted) {
          void locationService.stopBackgroundWatching();
        }
        if (sub) locationService.stopWatching(sub);
        set({
          watch: null,
          backgroundWatchActive: false,
          backgroundWatchError: null,
        });
        return false;
      }
      set({
        backgroundWatchActive: backgroundStarted,
        backgroundWatchError: backgroundStarted
          ? null
          : "GPS foreground activo; GPS background no se pudo iniciar.",
      });
    } else {
      set({
        backgroundWatchActive: false,
        backgroundWatchError:
          "GPS background no disponible en esta plataforma.",
      });
    }
    return sub != null;
  },

  stopWatch: () => {
    watchGeneration += 1;
    const { watch } = get();
    if (watch) locationService.stopWatching(watch);
    if (typeof locationService.stopBackgroundWatching === "function") {
      void locationService.stopBackgroundWatching();
    }
    set({
      watch: null,
      backgroundWatchActive: false,
      backgroundWatchError: null,
    });
  },

  processSyncQueue: async (options) => {
    const all = ((await loadUnsynced().catch(() => null)) ?? []).slice();
    const candidates = options?.uid
      ? all.filter((a) => a.userId === options.uid)
      : all;
    const retryState = await loadSyncRetryState();
    const result = await RetrySyncQueueUseCase(
      candidates,
      retryState,
      {
        syncActivity: (activity) => syncFinishedActivity(activity),
      },
      { force: options?.force },
    );
    await enqueue(async () => {
      const latestAll = (await loadUnsynced().catch(() => null)) ?? all;
      const mergedAll = latestAll.map(
        (a) => result.updatedActivities.get(a.id) ?? a,
      );
      await saveUnsynced(mergedAll).catch(() => {});
      await saveSyncRetryState(result.nextRetryState).catch(() => {});
      const current = get().activities;
      set({
        syncRetryState: result.nextRetryState,
        activities: current.map(
          (a) => result.updatedActivities.get(a.id) ?? a,
        ),
        unsynced: (options?.uid
          ? mergedAll.filter((a) => a.userId === options.uid)
          : mergedAll
        ).filter((a) => !a.isSynced),
      });
      if (trackDb) {
        for (const id of result.succeededIds) {
          try {
            updateActivityHeader(trackDb, id, {
              synced: 1,
              updatedAt: Date.now(),
            });
          } catch {
            // Non-blocking SQLite header update.
          }
        }
      }
    });
  },

  listActivities: async (uid) => {
    set({ activities: [], isLoading: true, error: null });
    try {
      const joined = ((await loadUnsynced()) ?? []).filter(
        (a) => a.userId === uid,
      );
      const retryState = await loadSyncRetryState();
      // Retry due pending/failed GPX syncs honoring exponential backoff.
      if (joined.some((a) => !a.isSynced && a.recordedPoints.length > 0)) {
        void get()
          .processSyncQueue({ uid })
          .catch(() => {
            /* local history remains available for a later retry */
          });
      }
      set({
        activities: joined,
        unsynced: joined.filter((a) => !a.isSynced),
        syncRetryState: retryState,
        isLoading: false,
      });
      const remote = await ListActivitiesUseCase(uid, {
        listByUser: activityService.listUserActivities,
      });
      const merged = [
        ...joined,
        ...remote.filter((r) => !joined.some((j) => j.id === r.id)),
      ].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      set({ activities: merged, isLoading: false });
    } catch (err: unknown) {
      set({
        error:
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las actividades.",
        isLoading: false,
      });
    }
  },

  loadActivity: async (id, uid) => {
    set({ error: null });
    const local = ((await loadUnsynced()) ?? []).find(
      (a) => a.id === id && a.userId === uid,
    );
    if (local) return local;
    try {
      return await GetActivityUseCase(
        { id, userId: uid },
        { get: activityService.getActivity },
      );
    } catch (err: unknown) {
      set({
        error:
          err instanceof Error
            ? err.message
            : "No se pudo cargar la actividad.",
      });
      return null;
    }
  },

  clearLive: () =>
    enqueue(async () => {
      get().stopWatch();
      const live = get().live;
      const activityId = live?.id;
      let canDeleteTrackDb = true;
      if (activityId && live?.phase === "finished") {
        const lastResult = get().lastResult;
        const archived =
          (lastResult?.id === activityId && lastResult.isSynced) ||
          ((await loadUnsynced().catch(() => null)) ?? []).some(
            (a) => a.id === activityId,
          );
        canDeleteTrackDb = archived;
      }
      await AsyncStorage.removeItem(AUTOSAVE_KEY);
      if (activityId && canDeleteTrackDb && !trackPersistenceUnavailable) {
        try {
          const db = getTrackDb();
          deleteTrackDbActivity(db, activityId);
        } catch {
          // SQLite may be unavailable on web/tests; keep state cleanup intact.
        } finally {
          if (trackCursor?.activityId === activityId) trackCursor = null;
        }
      } else if (activityId && trackCursor?.activityId === activityId) {
        trackCursor = null;
      }
      set({
        live: null,
        mapTrack: [],
        lastResult: null,
        error: null,
        gpsStats: { ...EMPTY_GPS_STATS },
        gpsEvents: [],
      });
    }),

  clearError: () => set({ error: null }),
}));
