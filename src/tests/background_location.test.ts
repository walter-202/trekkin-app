import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { LocationObject, LocationTaskOptions } from "expo-location";
import { ExportTrackFileUseCase } from "../core/application/activity/ExportTrackFile.usecase";
import { parseGPX, splitTrackSegments } from "../core/domain/trackFormats";
import { activityDocument } from "../infrastructure/database/activityDocument";
import {
  getTrackDbVersion,
  migrateTrackDb,
  type TrackDbConnection,
} from "../infrastructure/database/activityTrackDb";
import type { LiveActivity } from "../core/domain/activity";

type Executor = (body: {
  data?: { locations: LocationObject[] };
  error?: { message: string };
}) => Promise<number>;
const definitions = new Map<string, Executor>();
let available = true;
let foreground = false;
let permission = false;
let canAskAgain = true;
let precision: { ios?: { accuracy: "full" | "reduced" }; android?: { accuracy: "fine" | "coarse" } } = {};
let foregroundRequests = 0;
let backgroundRequests = 0;
let registered = false;
let nativeStarts = 0;
let nativeStops = 0;
let lastOptions: LocationTaskOptions | undefined;
let emit!: (fix: LocationObject) => void;
let subscriptions = 0;

function mock(path: string, exports: unknown) {
  require.cache[require.resolve(path)] = { exports } as NodeJS.Module;
}

const constants = { executionEnvironment: "standalone" };
mock("expo-constants", { default: constants });
mock("expo", { requireOptionalNativeModule: () => ({ needsSystemGps: () => false }) });
mock("expo-task-manager", {
  defineTask: (name: string, executor: Executor) => definitions.set(name, executor),
  isAvailableAsync: async () => available,
});
const status = (value: boolean) => ({ status: value ? "granted" : "denied", canAskAgain });
mock("expo-location", {
  Accuracy: { High: 6, Balanced: 3 },
  hasServicesEnabledAsync: async () => true,
  isBackgroundLocationAvailableAsync: async () => true,
  getForegroundPermissionsAsync: async () => ({ ...status(foreground), ...precision }),
  requestForegroundPermissionsAsync: async () => {
    foregroundRequests++;
    return status(foreground);
  },
  getBackgroundPermissionsAsync: async () => status(permission),
  requestBackgroundPermissionsAsync: async () => {
    assert.ok(foreground);
    backgroundRequests++;
    canAskAgain = false;
    return status(permission);
  },
  watchPositionAsync: async (_options: unknown, onFix: typeof emit) => {
    subscriptions++;
    emit = onFix;
    return {
      remove: () => {
        subscriptions--;
      },
    };
  },
  hasStartedLocationUpdatesAsync: async () => registered,
  startLocationUpdatesAsync: async (name: string, options: LocationTaskOptions) => {
    assert.ok(definitions.has(name));
    lastOptions = options;
    nativeStarts++;
    registered = true;
  },
  stopLocationUpdatesAsync: async () => {
    await new Promise((resolve) => setTimeout(resolve, 2));
    registered = false;
    nativeStops++;
  },
});

// Production schema, SQL, store, queue and task executor. Only device bindings,
// AsyncStorage and cloud boundaries are injected. No sensors or network required.
const sqlite = new DatabaseSync(":memory:");
function openTestConnection(sqlite: DatabaseSync) {
  return {
    execSync: (sql: string) => sqlite.exec(sql),
    runSync: (sql: string, args: SQLInputValue[]) => sqlite.prepare(sql).run(...args),
    getFirstSync: (sql: string, args: SQLInputValue[]) =>
      sqlite.prepare(sql).get(...args) ?? null,
    getAllSync: (sql: string, args: SQLInputValue[]) => sqlite.prepare(sql).all(...args),
  } as unknown as TrackDbConnection;
}
const db = openTestConnection(sqlite);
mock("expo-sqlite", { openDatabaseSync: () => db });
const key = "trekking_activity_autosave";
const disk = new Map<string, string>();
let failSave = false;
mock("@react-native-async-storage/async-storage", {
  getItem: async (k: string) => disk.get(k) ?? null,
  setItem: async (k: string, value: string) => {
    if (failSave && k === key) throw new Error("disk unavailable");
    disk.set(k, value);
  },
  removeItem: async (k: string) => {
    disk.delete(k);
  },
});
const startPoint = { name: "Inicio", lat: -16.498, lng: -68.1 };
const endPoint = { name: "Meta", lat: -16.456, lng: -68.1 };
mock("../infrastructure/database/routeService", {
  routeService: {
    getRoute: async (id: string) => ({
      id,
      title: "Circuito",
      status: "published",
      difficulty: "moderado",
      startPoint,
      endPoint,
      waypoints: [startPoint, endPoint],
    }),
  },
});
mock("../infrastructure/database/activityGpxService", { activityGpxService: {} });
mock("../infrastructure/database/activityService", {
  activityService: { createActivity: () => new Promise(() => {}) },
});
const { BACKGROUND_LOCATION_TASK_NAME } =
  require("../infrastructure/location/backgroundLocationTask") as typeof import("../infrastructure/location/backgroundLocationTask");
const { locationService, RECORDING_WATCH_OPTIONS } =
  require("../infrastructure/location/locationService") as typeof import("../infrastructure/location/locationService");
const { useActivityStore: store } =
  require("../infrastructure/persistence/useActivityStore") as typeof import("../infrastructure/persistence/useActivityStore");
const { reconcileRecording } =
  require("../infrastructure/location/reconcileRecording") as typeof import("../infrastructure/location/reconcileRecording");

const epoch = Date.now();
let clock = epoch;
function sample(index: number): LocationObject {
  return {
    coords: {
      latitude: -16.5 + index * 0.0001,
      longitude: -68.1,
      accuracy: 4,
      altitude: 4000 + index,
      altitudeAccuracy: 3,
      heading: -1,
      speed: -1,
    },
    timestamp: epoch + index * 2500 + 0.3,
  };
}
const state = store.getState;
const execute = definitions.get(BACKGROUND_LOCATION_TASK_NAME)!;
const batch = (...indices: number[]) =>
  execute({ data: { locations: indices.map(sample) } });
const resumeApp = () => reconcileRecording("owner", () => true);
const rows = () =>
  sqlite.prepare("SELECT seq, timestamp FROM track_points ORDER BY seq").all();

function testLegacyMigration() {
  const legacy = new DatabaseSync(":memory:");
  const connection = openTestConnection(legacy);
  legacy.exec(`
    CREATE TABLE track_points (id INTEGER PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL);
    INSERT INTO track_points (id,lat,lng) VALUES(1,-16.5,-68.1);
    PRAGMA user_version = 1;
  `);
  migrateTrackDb(connection);
  migrateTrackDb(connection);
  assert.equal(getTrackDbVersion(connection), 2);
  const row = legacy.prepare("SELECT lat,lng,segmentStart FROM track_points").get();
  assert.deepEqual({ ...row }, { lat: -16.5, lng: -68.1, segmentStart: 0 });
  legacy.close();
  console.log("SQLite migration: version 1 to 2 keeps existing points and is idempotent");
}

async function main() {
  testLegacyMigration();
  assert.equal(typeof execute, "function", "Expo task registered at bundle load");
  assert.equal(await batch(1), 0, "No activity, no capture");
  assert.ok(await state().startFreeRecording({ lat: -16.5, lng: -68.1 }, "owner", "Lucía"));
  await resumeApp();
  assert.equal(foregroundRequests, 0, "Cold recovery never prompts");
  assert.equal(await state().startWatch(), false);
  assert.equal(foregroundRequests, 1);
  assert.equal(await locationService.requestBackgroundPermission(), false);
  assert.equal(foregroundRequests, 1, "An Always request never reopens the foreground prompt");
  assert.equal(backgroundRequests, 0, "Never ask for Always without foreground");
  if (process.env.EXPO_OS === "android" || process.env.EXPO_OS === "ios") {
    constants.executionEnvironment = "storeClient";
    assert.equal(await locationService.backgroundAccess(), "unavailable");
    constants.executionEnvironment = "standalone";
    console.log("Expo adapter simulation:", process.env.EXPO_OS, "Expo Go excluded");
  }
  foreground = true;
  available = false;
  assert.ok(await state().startWatch());
  assert.equal(state().backgroundAccess, "unavailable", "Expo Go / unavailable provider");
  available = true;
  await resumeApp();
  assert.equal(state().backgroundAccess, "permission");
  assert.equal(backgroundRequests, 0, "Offer the explanation before the system dialog");
  assert.ok(await state().startWatch(RECORDING_WATCH_OPTIONS, "enable-background"));
  assert.equal(backgroundRequests, 1);
  assert.equal(state().backgroundAccess, "settings");
  assert.equal(state().backgroundWatchActive, false);
  emit(sample(1));
  await state().restoreLiveSession();
  assert.equal(rows().length, 1, "Foreground survives denied Always permission");
  // A cold Android process can inherit a native task even if Zustand was
  // reset and Always permission was withdrawn in Settings.
  registered = true;
  nativeStarts++;
  await resumeApp();
  assert.equal(registered, false, "Revoke the stale Expo task even without an in-memory active flag");
  assert.equal(subscriptions, 1, "Keep foreground location updates");
  assert.equal(backgroundRequests, 1);
  precision = { android: { accuracy: "coarse" } };
  await resumeApp();
  assert.equal(state().approximateLocation, true, "Android approximate access should offer Settings");
  precision = { ios: { accuracy: "reduced" } };
  await resumeApp();
  assert.equal(state().approximateLocation, true, "iOS reduced precision should offer Settings");
  precision = { ios: { accuracy: "full" } };
  permission = true;
  const previousStarts = nativeStarts;
  await Promise.all([resumeApp(), resumeApp(), state().startWatch()]);
  assert.equal(subscriptions, 1);
  assert.equal(nativeStarts, previousStarts + 1);
  assert.equal(state().approximateLocation, false, "Returning from Settings clears the precision notice");
  assert.equal(state().backgroundWatchActive, true);
  assert.equal(lastOptions?.pausesUpdatesAutomatically, false);
  assert.equal(lastOptions?.foregroundService?.killServiceOnDestroy, false);
  assert.equal(lastOptions?.showsBackgroundLocationIndicator, true);
  assert.equal(lastOptions?.deferredUpdatesInterval, 0);
  console.log("GPS precision: Android coarse and iOS reduced access, Settings restoration and stale registration removal passed");
  console.log(
    "GPS permissions: foreground denial, optional background access, Settings and single native subscription passed",
  );

  clock = epoch + 11_000;
  assert.equal(await batch(3, 2, 1, 3), 2, "Sort the batch and ignore duplicates");
  assert.equal(await batch(1, 2, 3), 0, "Do not replay foreground or old batches");
  const oldEmit = emit;
  const id = state().live!.id;
  const saved = JSON.parse(disk.get(key)!) as LiveActivity;
  assert.equal(saved.recordedPoints.length, 0);
  assert.equal(saved.id, id);
  failSave = true;
  assert.equal(await batch(4), 1, "SQLite insert survives a failed header write");
  failSave = false;
  // Drop all in-memory recording state. The Expo executor must restore the
  // slim durable header and positions without any view or UI initialization.
  store.setState({ live: null, mapTrack: [], error: null });
  clock = epoch + 13_000;
  assert.equal(await batch(5, 4), 1);
  assert.equal(state().live!.id, id);
  assert.equal(rows().length, 5);
  assert.ok(state().live!.totalDistanceKm! > 0.044);
  assert.equal(state().mapTrack.length, 5);
  const beforePauseKm = state().live!.totalDistanceKm;
  const beforePause = state().live!;
  assert.equal(await state().pauseActivity(), true);
  // A retained headless runtime has the old session in memory while the UI
  // has already paused the recording and persisted its new control state.
  store.setState({ live: beforePause });
  assert.equal(await batch(6), 0, "No positioning while paused");
  assert.equal(state().live?.phase, "paused");
  assert.equal(JSON.parse(disk.get(key)!).phase, "paused");
  assert.equal(rows().length, 5);
  const paused = state().live!;
  clock = epoch + 17_000;
  assert.ok(await state().resumeActivity());
  store.setState({ live: paused });
  assert.equal(await batch(6, 7), 1, "Restore resume state and ignore delayed batches from the pause");
  assert.equal(state().live?.phase, "in_progress");
  await state().startWatch();
  oldEmit(sample(9));
  assert.equal(rows().length, 6);
  assert.equal(
    state().live!.totalDistanceKm,
    beforePauseKm,
    "Paused displacement is excluded",
  );
  store.setState({ live: null, mapTrack: [] });
  assert.ok(await state().restoreLiveSession());
  assert.equal(
    state().live!.totalDistanceKm,
    beforePauseKm,
    "Segment boundary survives cold recovery",
  );
  assert.equal(state().mapTrack[5].segmentStart, true);
  assert.equal(state().live?.recordedPoints[5].segmentStart, true);
  assert.equal(registered, true, "A delayed stop must not kill the resumed watch");
  assert.equal(subscriptions, 1);
  assert.equal(await execute({ error: { message: "provider unavailable" } }), 0);
  assert.equal(state().backgroundWatchActive, false);
  assert.ok(state().backgroundWatchError);
  const startsBeforeRecovery = nativeStarts;
  await resumeApp();
  assert.equal(nativeStarts, startsBeforeRecovery + 1, "A failed registration must be renewed");
  assert.equal(subscriptions, 1);
  assert.equal(state().backgroundWatchActive, true);
  console.log(
    "GPS executor: overlapping and reordered batches, cold state, pause, resume and task error recovery passed",
  );

  clock = epoch + 20_000;
  await reconcileRecording("other", () => true);
  assert.equal(state().live?.phase, "paused");
  assert.equal(subscriptions, 0);
  assert.equal(await batch(8), 0, "No capture on account change");
  assert.ok(await state().resumeActivity());
  await state().startWatch();
  const afterLongPause = [sample(10), sample(9)];
  afterLongPause.forEach((fix) => {
    fix.coords.latitude += 0.01;
  });
  assert.equal(
    await execute({ data: { locations: afterLongPause } }),
    2,
    "Reacquire even after moving over 400 m during a pause",
  );
  assert.ok(
    state().live!.totalDistanceKm! < 0.06,
    "Do not count the 1 km traveled in pause",
  );
  const beforeFinish = disk.get(key)!;
  const completing = state().live!;
  const result = await state().finishActivity();
  await locationService.stopBackgroundWatching();
  assert.equal(result?.saved.recordedPoints.length, 8);
  assert.ok(result);
  const exported = ExportTrackFileUseCase(result.saved);
  const recovered = parseGPX(exported.content);
  assert.deepEqual(
    splitTrackSegments(recovered.points).map((part) => part.length),
    [5, 1, 2],
  );
  assert.equal(recovered.totalDistanceKm, 0.06);
  assert.ok(!JSON.stringify(activityDocument(result.saved)).includes("segmentStart"));
  console.log(
    "Segmented GPX: SQLite → archive → GPX → parser retained 5 + 1 + 2 fixes in three segments",
  );
  assert.deepEqual(
    rows().map((row) => row.seq),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.equal(new Set(rows().map((row) => row.timestamp)).size, 8);
  assert.equal(subscriptions, 0);
  assert.equal(nativeStarts, nativeStops);
  assert.equal(registered, false);
  store.setState({ live: completing });
  assert.equal(await batch(11), 0, "A retained task cannot append after the UI archives a recording");
  assert.equal(JSON.parse(disk.get(key)!).phase, "finished");
  console.log("Retained headless runtime: persisted pause, resume and archive override stale JS state");
  disk.set(key, beforeFinish);
  store.setState({ live: null, mapTrack: [] });
  assert.equal(await batch(12), 0, "A stale header cannot resurrect the durable archive");
  const nextOwner = { ...completing, id: "new-session", userId: "another-hiker" };
  disk.set(key, JSON.stringify(nextOwner));
  store.setState({ live: completing });
  assert.equal(await batch(13), 0, "A late batch must not follow a switch to another user's activity");
  assert.equal(JSON.parse(disk.get(key)!).id, nextOwner.id);
  disk.delete(key);
  assert.equal(rows().length, 8);
  console.log(
    "GPS archive: account change, exactly eight SQLite points, late callbacks and finished-session protection passed",
  );
  await testGuidedRoute();
  await testBrowserWatch();
  if (!process.env.EXPO_OS) await testAndroidLocationManager();
}

async function testGuidedRoute() {
  clock = epoch + 49_000;
  assert.ok(await state().startRoute("owner", "Lucía", "route-1"));
  assert.ok(await state().beginTracking());
  assert.ok(await state().startWatch());
  const id = state().live!.id;
  const indices = Array.from({ length: 420 }, (_, i) => i + 20);
  clock = epoch + 1_100_000;
  assert.equal(await batch(...indices), 420);
  assert.equal(
    await batch(...indices.slice(0, 20)),
    0,
    "Ignore stale readings outside the 300-point window",
  );
  assert.equal(state().live!.recordedPoints.length, 300);
  assert.equal(state().mapTrack.length, 420);
  // Simulate an additional row from another Expo runtime while the view slept.
  sqlite
    .prepare(
      `INSERT INTO track_points (activityId,seq,lat,lng,timestamp) VALUES(?,?,?,?,?)`,
    )
    .run(id, 421, endPoint.lat, endPoint.lng, clock);
  await resumeApp();
  assert.equal(state().mapTrack.length, 421);
  assert.equal(state().live!.recordedPoints.at(-1)?.lat, endPoint.lat);
  assert.equal(await batch(440, 441), 1, "Continue from SQLite's last sequence");
  assert.equal(state().mapTrack.length, 422);
  permission = false;
  await resumeApp();
  assert.equal(registered, false, "Permission withdrawal waits for native teardown");
  assert.ok(state().watch, "Revoked background access must preserve foreground GPS");
  assert.equal(state().backgroundWatchActive, false);
  const result = await state().finishActivity();
  assert.equal(result?.saved.recordedPoints.length, 422);
  assert.equal(new Set(result?.saved.recordedPoints.map((fix) => fix.timestamp)).size, 422);
  assert.equal(subscriptions, 0);
  console.log(
    "Guided GPS: 422 distinct fixes including a headless SQLite row, window recovery and permission withdrawal passed",
  );
}

// Simulate Expo bindings only. Use the production scoped queue adapter, store,
// GPS filters, archive, GPX encoder and SQLite schema throughout the test.
async function testAndroidLocationManager() {
  process.env.EXPO_OS = "android";
  const listeners = new Map<string, (data?: unknown) => void>();
  let currentWatch = 0;
  let serviceKey: string | null = null;
  let activityVisible = true;
  let serviceStarts = 0;
  let serviceStops = 0;
  const fix = (i: number) => ({
    id: i,
    latitude: sample(i).coords.latitude,
    longitude: sample(i).coords.longitude,
    timestamp: Math.trunc(sample(i).timestamp),
    accuracy: 4,
  });
  const queue = new Map<string, ReturnType<typeof fix>[]>();
  let failAck = false;
  const module = {
    needsSystemGps: () => true,
    getFix: async () => fix(444),
    addListener: (event: string, fn: (data?: unknown) => void) => {
      listeners.set(event, fn);
      return { remove: () => listeners.delete(event) };
    },
    watch: async (id: number) => { currentWatch = id; },
    unwatch: async (id: number) => { if (currentWatch === id) currentWatch = 0; },
    startRecording: async (session: string, interval: number, distance: number) => {
      assert.equal(interval, 2500);
      assert.equal(distance, 5);
      if (!permission) return false;
      if (serviceKey === session) return true;
      if (!activityVisible) return false;
      serviceStarts++;
      serviceKey = session;
      return true;
    },
    stopRecording: async () => { serviceStops++; serviceKey = null; },
    pending: async (session: string) => (queue.get(session) ?? []).slice(0, 2),
    acknowledge: async (session: string, through: number) => {
      if (failAck) throw new Error("ack unavailable");
      queue.set(session, (queue.get(session) ?? []).filter(({ id }) => id > through));
    },
  };
  mock("expo", {
    requireOptionalNativeModule: (name: string) => {
      assert.equal(name, "TrekkinGps");
      return module;
    },
  });
  clock = epoch + 1_110_000;
  foreground = true;
  permission = false;
  available = false; // FusedLocationProvider and TaskManager are unavailable
  assert.deepEqual(await locationService.getCurrentPosition(), fix(444));
  assert.ok(await state().startFreeRecording({ lat: -16.5, lng: -68.1 }, "owner", "Julia"));
  const session = JSON.stringify(["owner", state().live!.id]);
  const unrelated = JSON.stringify(["other-owner", state().live!.id]);
  queue.set(unrelated, [fix(445)]);
  assert.ok(await state().startWatch(RECORDING_WATCH_OPTIONS));
  assert.equal(serviceKey, null);
  assert.ok(currentWatch > 0);
  const oldListener = listeners.get("onGpsFix")!;
  oldListener({ ...fix(445), watchId: currentWatch });
  await state().restoreLiveSession();
  assert.equal(state().mapTrack.length, 1);
  permission = true;
  await resumeApp();
  assert.equal(serviceKey, session);
  assert.equal(state().backgroundWatchActive, true);
  assert.equal(subscriptions, 0, "AOSP must not subscribe to Expo's fused provider");
  serviceKey = null; // The native service shuts down before reporting its own failure.
  listeners.get("onGpsServiceError")!();
  assert.equal(state().backgroundWatchActive, false, "Do not report a failed service as active");
  assert.ok(state().backgroundWatchError);
  await resumeApp();
  assert.ok(state().backgroundWatchActive);
  assert.equal(serviceKey, session);
  permission = false;
  await resumeApp();
  assert.equal(serviceKey, null, "Revoke background tracking while keeping foreground GPS");
  assert.ok(currentWatch > 0);
  permission = true;
  await resumeApp();
  assert.equal(serviceKey, session);

  // A queue signal in the foreground must commit before the next app action.
  queue.set(session, [fix(446)]);
  listeners.get("onGpsQueue")!();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state().mapTrack.length, 2);
  assert.equal(queue.get(session)!.length, 0);

  // Simulate a locked device. The service kept writing without React.
  clock = epoch + 1_130_000;
  queue.set(session, [fix(447), fix(448), fix(449)]);
  store.setState({ live: null, mapTrack: [] });
  failSave = true;
  await assert.rejects(state().restoreLiveSession(true), /disk unavailable/);
  assert.equal(queue.get(session)!.length, 3, "Retain uncommitted batch");
  failSave = false;
  failAck = true;
  await assert.rejects(state().restoreLiveSession(true), /ack unavailable/);
  failAck = false;
  await resumeApp();
  assert.equal(state().mapTrack.length, 5, "Recovery is idempotent across paginated retries");
  assert.equal(queue.get(session)!.length, 0);

  queue.set(session, [fix(450)]);
  assert.ok(await state().pauseActivity());
  assert.equal(state().mapTrack.length, 6, "Pause snapshots all committed provider rows");
  assert.equal(currentWatch, 0);
  assert.equal(listeners.size, 0);
  clock = epoch + 1_132_000;
  assert.ok(await state().resumeActivity());
  await resumeApp();
  oldListener({ ...fix(453), watchId: currentWatch });
  queue.set(session, [fix(451), fix(452), fix(453)]);
  clock = epoch + 1_135_000;
  const result = await state().finishActivity();
  await locationService.stopBackgroundWatching();
  assert.ok(result);
  assert.equal(serviceKey, null);
  assert.equal(queue.get(session)!.length, 0);
  assert.equal(queue.get(unrelated)!.length, 1, "The owner's queue is isolated");
  assert.deepEqual(splitTrackSegments(parseGPX(ExportTrackFileUseCase(result.saved).content).points)
    .map((segment) => segment.length), [6, 1], "Finish drains pending GPS and excludes paused displacement");
  assert.ok(await state().startFreeRecording({ lat: -16.5, lng: -68.1 }, "owner", "Julia"));
  const nextSession = JSON.stringify(["owner", state().live!.id]);
  await resumeApp();
  assert.equal(serviceKey, nextSession);
  // Closing the Android permission prompt can briefly resume React. The
  // camera then hides MainActivity before that permission check completes.
  const counts = [serviceStarts, serviceStops];
  store.setState({ backgroundWatchError: "Previous transient error" });
  const duringPrompt = resumeApp();
  activityVisible = false;
  await duringPrompt;
  await resumeApp();
  assert.equal(serviceKey, nextSession, "Do not stop an active owner while the camera covers React");
  assert.equal(state().backgroundWatchActive, true);
  assert.deepEqual([serviceStarts, serviceStops], counts, "Rechecking must not restart a healthy service");
  assert.equal(await locationService.startBackgroundWatching(RECORDING_WATCH_OPTIONS, false, {
    id: state().live!.id, userId: "other-owner",
  }), false, "Do not reuse the active service for another user or start one from background");
  queue.set(nextSession, [fix(455), fix(456), fix(457)]);
  clock = epoch + 1_144_000;
  activityVisible = true;
  await resumeApp();
  assert.deepEqual(state().mapTrack.map((p) => p.timestamp),
    [455, 456, 457].map((i) => fix(i).timestamp), "Recover every fix collected while in the camera");
  assert.deepEqual([serviceStarts, serviceStops], counts);
  console.log("AOSP camera permission simulation: no service restart across two rechecks, three fixes recovered");

  queue.set(nextSession, [fix(458)]);
  failAck = true;
  await reconcileRecording("other-owner", () => true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(serviceKey, null, "Stop the old owner's service even if replay fails at sign-out");
  assert.equal(queue.get(nextSession)!.length, 1, "Retain the old owner's unacknowledged fixes");
  delete process.env.EXPO_OS;
  console.log("AOSP adapter: initial and foreground fixes, service activation, queued replay after suspension, disk and ack retries, owner isolation, pause and GPX passed");
}

// A browser may issue any watch id and deliver a queued update after removal.
async function testBrowserWatch() {
  const { watchForeground } =
    await import("../infrastructure/location/watchForeground.web");
  const updates: number[] = [];
  const removed: number[] = [];
  let emit!: PositionCallback;
  const subscription = await watchForeground(
    {},
    (point) => updates.push(point.coords.latitude),
    undefined,
    {
      watchPosition: (fn) => {
        emit = fn;
        return 47;
      },
      clearWatch: (id) => removed.push(id),
    },
  );
  const fix = sample(2) as GeolocationPosition;
  emit(fix);
  subscription.remove();
  subscription.remove();
  emit(fix);
  assert.deepEqual(updates, [fix.coords.latitude]);
  assert.deepEqual(removed, [47]);
}

const originalNow = Date.now;
Date.now = () => clock;
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    Date.now = originalNow;
    sqlite.close();
  });
