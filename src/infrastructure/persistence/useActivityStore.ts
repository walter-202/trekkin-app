import { consumeSystemGps } from "../location/systemGps";
import { visitCheckpoint } from "../../core/application/activity/VisitCheckpoint.usecase";
import { create, type StoreApi } from "zustand";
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
import type { GpsPosition } from "../location/locationService";
import { createRecordingWatch, type RecordingWatchState } from "../location/recordingWatch";
import type { OfflineRoute } from "../../core/domain/offline";
import { StartActivityUseCase, startDownloadedActivity, startRecordedActivity, type RecordedRouteSource } from "../../core/application/activity/StartActivity.usecase";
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
  isResumableLive,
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
  TrackPointRow,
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

function saveLive(live: LiveActivity): Promise<void> {
  return AsyncStorage.setItem(AUTOSAVE_KEY, JSON.stringify(live));
}

function saveLiveHeader(live: LiveActivity): Promise<void> {
  return AsyncStorage.setItem(
    AUTOSAVE_KEY,
    JSON.stringify({ ...slimLiveForAutosave(live), trackStorage: "sqlite" }),
  );
}

// Only local autosave needs the latest segment boundary. Keep the finished
// activity and Firestore schema unchanged.
type RecordedSession = LiveActivity & {
  trackStorage?: "sqlite";
  segment?: { startIndex: number; priorDistanceKm: number };
};

function restoredDistance(live: RecordedSession, points: Coordinates[]): number {
  const segment = live.segment;
  const currentPoints = segment ? points.slice(segment.startIndex) : points;
  return (segment?.priorDistanceKm ?? 0) + accumulatedDistanceKm(currentPoints, {
    minDeltaM: ACTIVITY_CONFIG.MIN_GPS_DELTA_M,
    maxJumpM: ACTIVITY_CONFIG.MAX_GPS_JUMP_M,
  });
}

function loadLive(): Promise<RecordedSession | null> {
  return AsyncStorage.getItem(AUTOSAVE_KEY).then((raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as RecordedSession;
    } catch {
      throw new Error("No se pudo leer la grabación local. No se ha borrado.");
    }
  });
}

let trackDb: TrackDbConnection | null = null;
let trackSchemaReady = false;
let trackCursor: { activityId: string; nextSeq: number } | null = null;
let trackPersistenceUnavailable = false;
const gpxSyncInFlight = new Set<string>();

function getTrackDb(): TrackDbConnection {
  if (!trackDb) trackDb = openTrackDbConnection();
  if (!trackSchemaReady) {
    migrateTrackDb(trackDb);
    trackSchemaReady = true;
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
  segmentStart?: boolean;
}): NewTrackPoint {
  return {
    lat: point.lat,
    lng: point.lng,
    altitude: point.altitude ?? null,
    accuracy: point.accuracy ?? null,
    speed: point.speed ?? null,
    timestamp: point.timestamp ?? Date.now(),
    segmentStart: point.segmentStart,
  };
}

function toRecordedPoint(row: TrackPointRow) {
  return {
    lat: row.lat,
    lng: row.lng,
    altitude: row.altitude ?? undefined,
    accuracy: row.accuracy ?? undefined,
    speed: row.speed ?? undefined,
    timestamp: row.timestamp,
    ...(row.segmentStart ? { segmentStart: true } : {}),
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

function loadFullTrack(live: LiveActivity, expected = live.recordedPoints.length): LiveActivity {
  if (trackPersistenceUnavailable) return live;
  try {
    const db = getTrackDb();
    const rows = loadTrackPoints(db, live.id);
    if (rows.length < expected) throw new Error("Track incompleto");
    if (rows.length === 0) return live;
    return {
      ...live,
      recordedPoints: rows.map(toRecordedPoint),
    };
  } catch {
    throw new Error("No se pudo leer el recorrido completo. Reintenta antes de finalizar.");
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
    restored.totalDistanceKm ?? restoredDistance(restored, restored.recordedPoints);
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
    trackCursor = null;
    const rows = getLastTrackPoints(db, restored.id, TRACK_WINDOW_SIZE);
    const live = restoreLiveFromHeader(restored, () => rows.map(toRecordedPoint));
    const mapTrack = copyMapTrack(loadMapTrack(restored));
    if (mapTrack.length < rows.length || (mapTrack.length === 0 && totalDistanceKm > 0)) {
      throw new Error("Track incompleto");
    }
    live.totalDistanceKm = restoredDistance(restored, mapTrack);
    return { live, mapTrack };
  } catch {
    if (restored.trackStorage === "sqlite" || trackDb || totalDistanceKm > 0) {
      throw new Error("No se pudo abrir el recorrido local. Tus datos se conservan para reintentar.");
    }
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
  discardedStale: number;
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
  discardedStale: 0,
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
      error: "No se pudo sincronizar el recorrido.",
    };
    return {
      activity: { ...activity, isSynced: false, gpx: failed },
      error,
    };
  } finally {
    gpxSyncInFlight.delete(activity.id);
  }
}

interface ActivityState extends RecordingWatchState {
  live: RecordedSession | null;
  mapTrack: Coordinates[];
  activities: TrekkinActivity[];
  unsynced: TrekkinActivity[];
  syncRetryState: Record<string, ActivitySyncRetryMeta>;
  lastResult: TrekkinActivity | null;
  catalogRoutes: RouteModel[];
  isLoading: boolean;
  finishing: boolean;
  error: string | null;
  gpsStats: GpsStats;
  gpsEvents: GpsEvent[];

  loadCatalog: () => Promise<void>;
  startRoute: (
    uid: string,
    userName: string,
    source: string | OfflineRoute | RecordedRouteSource,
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
  recordBackgroundBatch: (points: readonly GpsPosition[]) => Promise<number>;
  pauseActivity: () => Promise<boolean>;
  resumeActivity: () => Promise<boolean>;
  finishActivity: () => Promise<FinishActivityResult | null>;
  visitStop: (activityId: string, checkpointId: string) => Promise<boolean>;
  addCheckpoint: (input: AddCheckpointInput, activityId?: string) => Promise<boolean>;
  listActivities: (uid: string) => Promise<void>;
  processSyncQueue: (options: {
    activityId?: string;
    force?: boolean;
    uid: string;
  }) => Promise<void>;
  loadActivity: (id: string, uid: string) => Promise<TrekkinActivity | null>;
  restoreLiveSession: (refreshTrack?: boolean) => Promise<boolean>;
  clearLive: () => Promise<void>;
  clearError: () => void;
}

// Check inside the serial queue as two screens can request a start together.
function assertNoOngoingRecording(live: LiveActivity | null): void {
  if (isResumableLive(live)) {
    throw new Error("Ya hay un recorrido en curso. Abre Actividad GPS y finalízalo antes de iniciar otro.");
  }
}

type ActivitySetter = StoreApi<ActivityState>["setState"];

async function restoreIfNeeded(
  get: () => ActivityState,
  set: ActivitySetter,
  refreshTrack = false,
): Promise<boolean> {
  const current = get().live;
  if (current) {
    // A headless runtime may have committed more rows while the UI slept.
    // Refresh once per native batch / foreground transition, never per fix.
    if (refreshTrack && current.phase === "in_progress" && trackDb &&
        getMaxSeq(trackDb, current.id) > get().mapTrack.length) {
      const mapTrack = loadMapTrack(current);
      const totalDistanceKm = restoredDistance(current, mapTrack);
      trackCursor = null;
      set({ live: { ...current, recordedPoints: sliceWindow(mapTrack), totalDistanceKm }, mapTrack });
    }
    return isResumableLive(current);
  }
  const restored = await restoreLiveSession();
  if (!restored || !isResumableLive(restored.live)) return false;
  // The archive is written before the final autosave. A crash between those
  // writes must not resurrect a finished recording.
  if ((await loadUnsynced())?.some((item) => item.id === restored.live.id)) return false;
  set({
    live: restored.live,
    mapTrack: restored.mapTrack,
    gpsStats: { ...EMPTY_GPS_STATS },
    gpsEvents: [],
  });
  return true;
}

async function appendReading(
  get: () => ActivityState,
  set: ActivitySetter,
  p: GpsPosition,
  requireCommit = false,
): Promise<void> {
  const live = get().live;
  const count = get().mapTrack.length;
  const startsSegment = count > 0 && live?.segment?.startIndex === count;
  const point = {
    ...(startsSegment ? { segmentStart: true } : {}),
    lat: p.latitude,
    lng: p.longitude,
    timestamp: p.timestamp,
    accuracy: p.accuracy,
    altitude: p.altitude,
    speed: p.speed,
  };
  // Diagnóstico P0-3: se cuenta SIEMPRE el fix recibido, aunque la fase
  // o el filtro lo descarten — el panel muestra por qué no avanza el GPS.
  // A native batch can replay foreground positions or arrive after a resume.
  // Persisted timestamps survive a cold TaskManager launch and screen changes.
  const last = live?.recordedPoints[live.recordedPoints.length - 1];
  const stale = live && (p.timestamp < (live.lastResumedAt ?? live.startedAt ?? 0) ||
    (last?.timestamp != null && p.timestamp <= last.timestamp));
  // The first valid position after a pause starts a new segment. Applying
  // the jump filter to the prior segment could reject every subsequent fix.
  const segment = live && startsSegment ? { ...live, recordedPoints: [] } : live;
  const verdict = !segment || segment.phase !== "in_progress"
    ? "invalid_phase"
    : stale ? "stale" : classifyPointDiscard(segment, point);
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
  else if (verdict === "stale") stats.discardedStale += 1;
  else stats.discardedInvalid += 1;
  set({ gpsStats: stats });
  if (!live || !segment || live.phase !== "in_progress" || stale || verdict === "invalid_schema") return;
  try {
    const persistence = resolvePointPersistence(segment, point);
    const sampled = await RecordPointUseCase(segment, point);
    const updated = startsSegment
      ? { ...sampled, recordedPoints: [...live.recordedPoints, ...sampled.recordedPoints] }
      : sampled;
    if (persistence.action === "insert") {
      const mapPoint: Coordinates = {
        ...(startsSegment ? { segmentStart: true } : {}),
        lat: point.lat,
        lng: point.lng,
        altitude: point.altitude ?? undefined,
        accuracy: point.accuracy ?? undefined,
        timestamp: point.timestamp,
      };
      const distance = live.totalDistanceKm ?? restoredDistance(live, get().mapTrack);
      const totalDistanceKm = last && !startsSegment ? distance + haversineKm(last, point) : distance;
      const tracked: LiveActivity = {
        ...updated,
        recordedPoints: sliceWindow(updated.recordedPoints),
        totalDistanceKm,
      };
      if (trackPersistenceUnavailable) {
        const fullTracked: LiveActivity = { ...updated, totalDistanceKm };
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
    if (requireCommit) throw err;
  }
}

// Android without Google Play Services keeps a private, crash-safe inbox.
// Drain before taking a snapshot for pause or finish and on foreground entry.
function drainGps(get: () => ActivityState, set: ActivitySetter) {
  return consumeSystemGps(get().live, (point) => appendReading(get, set, point, true));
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
  ...createRecordingWatch(get, set),
  gpsStats: { ...EMPTY_GPS_STATS },
  gpsEvents: [],

  restoreLiveSession: (refreshTrack) => enqueue(async () => {
    const restored = await restoreIfNeeded(get, set, refreshTrack);
    if (restored) await drainGps(get, set);
    return restored;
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

  startRoute: (uid, userName, source) =>
    enqueue(async () => {
      set({ isLoading: true, error: null });
      try {
        assertNoOngoingRecording(get().live);
        let live: LiveActivity;
        if (typeof source === "string") {
          live = await StartActivityUseCase(
            { routeId: source, userId: uid, userName },
            { getRoute: (id) => routeService.getRoute(id) },
          );
        } else if ("recording" in source) {
          live = startRecordedActivity(uid, userName, source);
        } else {
          live = startDownloadedActivity({ routeId: source.routeId, userId: uid, userName }, source);
        }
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
        assertNoOngoingRecording(get().live);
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
        assertNoOngoingRecording(get().live);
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

  recordPoint: (p) => enqueue(() => appendReading(get, set, p)),

  // Enqueue the whole ordered batch, including cold restore, before any later
  // foreground callback, pause or finish can interleave with its points.
  recordBackgroundBatch: (points) => enqueue(async () => {
    if (!points.length) return 0;
    const { live, watch, watchStarting } = get();
    if (live && !watch && !watchStarting && isResumableLive(live)) {
      // Expo may reuse a headless runtime after the UI changed the activity.
      // Check the slim control header once per batch before appending any fix.
      const saved = await loadLive();
      const replaced = !saved || saved.id !== live.id || saved.userId !== live.userId;
      if (
        replaced ||
        saved.phase !== live.phase ||
        saved.lastResumedAt !== live.lastResumedAt ||
        saved.updatedAt > live.updatedAt
      ) {
        trackCursor = null;
        set({ live: null, mapTrack: [] });
        // A stale batch cannot belong to the replacement activity. Do not
        // unregister its shared native task from this stale session either.
        if (saved && replaced) return 0;
      }
    }
    if (!(await restoreIfNeeded(get, set, true)) || get().live?.phase !== "in_progress") {
      get().stopWatch();
      return 0;
    }
    const before = get().mapTrack.length;
    for (const point of [...points].sort((a, b) => a.timestamp - b.timestamp)) {
      await appendReading(get, set, point);
    }
    return get().mapTrack.length - before;
  }),

  pauseActivity: () =>
    enqueue(async () => {
      set({ error: null });
      try {
        await drainGps(get, set);
        const live = get().live;
        if (!live) return false;
        const updated = await PauseActivityUseCase(live);
        await saveLiveForPersistence(updated);
        if (trackDb)
          updateActivityHeader(trackDb, updated.id, {
            status: updated.phase,
            updatedAt: updated.updatedAt,
          });
        // Si falla la escritura, la sesión sigue activa y debe continuar recibiendo lecturas.
        get().stopWatch();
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
        const updated: RecordedSession = {
          ...(await ResumeActivityUseCase(live)),
          segment: {
            startIndex: get().mapTrack.length,
            priorDistanceKm: live.totalDistanceKm ?? restoredDistance(live, get().mapTrack),
          },
        };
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

  visitStop: (activityId, checkpointId) =>
    enqueue(async () => {
      const { live } = get();
      if (!live || live.id !== activityId) return false;
      try {
        const updated = visitCheckpoint(live, checkpointId);
        if (updated !== live) await saveLiveForPersistence(updated);
        set({ live: updated, error: null });
        return true;
      } catch {
        set({ error: "No se pudo marcar la parada. Comprueba que sigues grabando e inténtalo otra vez." });
        return false;
      }
    }),

  addCheckpoint: (input: AddCheckpointInput, activityId?: string) =>
    enqueue(async () => {
      const live = get().live;
      if (!live || (activityId !== undefined && live.id !== activityId)) return false;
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
      if (!get().live || get().live?.phase === "finished") return null;
      set({ finishing: true, error: null });
      try {
        await drainGps(get, set);
        const live = get().live!;
        // The in-memory value is a bounded recovery window. Rehydrate the full
        // SQLite track before GPX generation and local-first completion.
        const fullLive = loadFullTrack(live, get().mapTrack.length);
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
        get().stopWatch(live);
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
        ).catch(() => {
          // The initial local archive is durable. Leave the GPX pending.
          set({error: "No se pudo actualizar el estado de sincronización local."});
        });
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

  processSyncQueue: async (options) => {
    if (!options.uid) return;
    const all = (await loadUnsynced()) ?? [];
    const candidates = all.filter(
      (a) => a.userId === options.uid && !a.isSynced && a.recordedPoints.length > 0 &&
        (!options.activityId || options.activityId === a.id),
    );
    if (!candidates.length) return;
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
      // A GPS finish or another upload may have updated the archive while
      // Storage was busy. Never replace it with a pre-request snapshot.
      const latestAll = (await loadUnsynced()) ?? [];
      const latestRetry = await loadSyncRetryState();
      const apply = (a: TrekkinActivity) => a.userId === options.uid && !a.isSynced
        ? result.updatedActivities.get(a.id) ?? a
        : a;
      const mergedAll = latestAll.map(apply);
      if (result.updatedActivities.size) {
        for (const id of result.updatedActivities.keys()) {
          const entry = result.nextRetryState[id];
          if (entry) latestRetry[id] = entry;
          else delete latestRetry[id];
        }
        await saveUnsynced(mergedAll);
        await saveSyncRetryState(latestRetry);
      }
      const {activities, lastResult} = get();
      set({
        syncRetryState: latestRetry,
        activities: activities.map(apply),
        lastResult: lastResult ? apply(lastResult) : null,
        unsynced: mergedAll.filter((a) => a.userId === options.uid && !a.isSynced),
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
      // Sync can finish before Firestore answers. Preserve the latest local
      // track, photo references and sync state when merging the remote list.
      const local = ((await loadUnsynced()) ?? []).filter((a) => a.userId === uid);
      const localIds = new Set(local.map((a) => a.id));
      const merged = [
        ...local,
        ...remote.filter((r) => !localIds.has(r.id)),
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
      const live = get().live;
      get().stopWatch(live ?? undefined);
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
