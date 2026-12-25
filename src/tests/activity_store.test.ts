/// <reference types="node" />
import assert from "node:assert/strict";
import type { LiveActivity } from "../core/domain/activity";
import type { TrekkinActivity } from "../core/domain/types";
import type { GpsPosition } from "../infrastructure/location/locationService";

const disk = new Map<string, string>();
let diskFull = false;
const writeOrder: string[] = [];
const storage = {
  getItem: async (key: string) => disk.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    await new Promise((resolve) => setTimeout(resolve, 2));
    if (diskFull) throw new Error("Disk full");
    writeOrder.push(key);
    disk.set(key, value);
  },
  removeItem: async (key: string) => {
    disk.delete(key);
  },
};
function mock(path: string, exports: unknown) {
  require.cache[require.resolve(path)] = { exports } as NodeJS.Module;
}
mock("@react-native-async-storage/async-storage", storage);
mock("../infrastructure/persistence/storage", { appStorage: storage });
mock("../infrastructure/database/routeService", { routeService: {} });
let failCreateRemote = false;
let createCalls = 0;
mock("../infrastructure/database/activityService", {
  activityService: {
    createActivity: () => {
      createCalls += 1;
      if (failCreateRemote) {
        return Promise.reject(new Error("temporary network failure"));
      }
      return new Promise(() => {});
    },
    listUserActivities: async () => {
      throw new Error("Offline");
    },
  },
});
mock("../infrastructure/location/locationService", {
  locationService: {
    stopWatching: () => {},
    startWatching: async () => null,
  },
});
const { useActivityStore } =
  require("../infrastructure/persistence/useActivityStore") as typeof import("../infrastructure/persistence/useActivityStore");

async function main() {
  const store = useActivityStore;
  await store
    .getState()
    .startFreeRecording({ lat: 0, lng: 0 }, "owner", "Hiker");
  const now = Date.now();
  const point = (index: number): GpsPosition => ({
    latitude: index * 0.0001,
    longitude: 0,
    timestamp: now + index * 1000,
    accuracy: 5,
  });
  await Promise.all(
    [1, 2, 3].map((i) => store.getState().recordPoint(point(i))),
  );
  assert.equal(
    store.getState().live!.recordedPoints.length,
    3,
    "Concurrent callbacks must all survive",
  );
  diskFull = true;
  await store.getState().recordPoint(point(4));
  assert.equal(
    store.getState().live!.recordedPoints.length,
    3,
    "Do not claim an unpersisted point",
  );
  assert.match(store.getState().error!, /Disk full/);
  diskFull = false;
  await store.getState().recordPoint(point(4));
  assert.equal(
    store.getState().live!.recordedPoints.length,
    4,
    "Queue recovers after failure",
  );
  writeOrder.length = 0;
  let timeout: ReturnType<typeof setTimeout>;
  const result = await Promise.race([
    store.getState().finishActivity(),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(
        () => reject(new Error("Finish waited for network")),
        500,
      );
    }),
  ]).finally(() => clearTimeout(timeout));
  assert.ok(result);
  assert.equal(result.saved.isSynced, false);
  assert.equal(result.saved.recordedPoints.length, 4);
  assert.ok(
    writeOrder.indexOf("trekking_activity_unsynced") >= 0 &&
      writeOrder.indexOf("trekking_activity_autosave") >
        writeOrder.indexOf("trekking_activity_unsynced"),
    "UNSYNCED_KEY must be written before AUTOSAVE_KEY phase=finished",
  );
  const archive = JSON.parse(
    disk.get("trekking_activity_unsynced")!,
  ) as TrekkinActivity[];
  assert.equal(archive[0].id, result.saved.id);
  await store.getState().clearLive();
  await store.getState().listActivities("owner");
  assert.equal(
    store.getState().activities.length,
    1,
    "History works without Firestore",
  );
  await store.getState().listActivities("other");
  assert.equal(
    store.getState().activities.length,
    0,
    "Local history must be owner-scoped",
  );
  assert.equal(
    await store.getState().loadActivity(result.saved.id, "other"),
    null,
  );

  // If finish fails to write UNSYNCED_KEY, AUTOSAVE_KEY stays in_progress for retry.
  await store
    .getState()
    .startFreeRecording({ lat: 0, lng: 0 }, "owner", "Hiker");
  await store.getState().recordPoint(point(1));
  diskFull = true;
  assert.equal(await store.getState().finishActivity(), null);
  const unfailedAutosave = JSON.parse(
    disk.get("trekking_activity_autosave")!,
  ) as LiveActivity;
  assert.equal(unfailedAutosave.phase, "in_progress");
  diskFull = false;
  assert.ok(await store.getState().finishActivity());
  await store.getState().clearLive();

  await store
    .getState()
    .startFreeRecording({ lat: 0, lng: 0 }, "owner", "Hiker");
  for (let i = 0; i < 305; i += 1) {
    await store.getState().recordPoint(point(i));
  }
  assert.equal(store.getState().live!.recordedPoints.length, 305);
  assert.equal(
    (JSON.parse(disk.get("trekking_activity_autosave")!) as LiveActivity)
      .recordedPoints.length,
    305,
    "AsyncStorage fallback must never truncate points when SQLite is unavailable",
  );
  assert.equal(store.getState().mapTrack.length, 305);
  await store.getState().clearLive();

  const legacyPoints = Array.from({ length: 305 }, (_, i) => ({
    lat: i * 0.0001,
    lng: 0,
    timestamp: now + i * 1000,
  }));
  const legacy: LiveActivity = {
    id: "legacy-map-track",
    userId: "owner",
    userName: "Hiker",
    route: {
      routeId: "free-legacy",
      routeTitle: "Legacy free",
      startPoint: { name: "Inicio", lat: 0, lng: 0 },
      endPoint: { name: "Final", lat: 0, lng: 0 },
      waypoints: [],
      checkpoints: [],
      distanceKm: 0,
      durationMinutes: 0,
      difficulty: "facil",
    },
    phase: "in_progress",
    startedAt: now,
    lastResumedAt: now,
    accumulatedActiveMs: 0,
    recordedPoints: legacyPoints,
    totalDistanceKm: 1,
    completedCheckpoints: [],
    createdAt: now,
    updatedAt: now,
    origin: "free",
  };
  disk.set("trekking_activity_autosave", JSON.stringify(legacy));
  assert.equal(await store.getState().restoreLiveSession(), true);
  assert.equal(store.getState().live!.recordedPoints.length, 305);
  assert.equal(store.getState().mapTrack.length, 305);
  assert.notStrictEqual(
    store.getState().live!.recordedPoints,
    store.getState().mapTrack,
  );
  await store.getState().clearLive();

  // BK-032: processSyncQueue records backoff metadata, ignores in-flight, and respects force option.
  const retryableAct: TrekkinActivity = {
    ...archive[0],
    id: "act-retry-backoff",
    isSynced: false,
  };
  disk.set("trekking_activity_unsynced", JSON.stringify([...archive, retryableAct]));
  failCreateRemote = true;
  createCalls = 0;
  await store.getState().processSyncQueue({ uid: "owner", force: true });
  const retryRaw = disk.get("trekking_activity_sync_retry");
  assert.ok(retryRaw, "Retry metadata must be persisted");
  const retryMeta = JSON.parse(retryRaw) as Record<
    string,
    { attempts: number; nextRetryAt: number; permanent?: boolean }
  >;
  assert.equal(retryMeta["act-retry-backoff"]?.attempts, 1);
  assert.ok((retryMeta["act-retry-backoff"]?.nextRetryAt ?? 0) > Date.now());
  assert.equal(retryMeta[archive[0].id], undefined, "In-flight sync must not record failure");
  const callsAfterFailure = createCalls;
  assert.equal(callsAfterFailure, 1);
  // Non-forced pass must skip the item while backoff window is active.
  await store.getState().processSyncQueue({ uid: "owner" });
  assert.equal(createCalls, callsAfterFailure);
  // Forced pass must bypass backoff.
  await store.getState().processSyncQueue({ uid: "owner", force: true });
  assert.equal(createCalls, callsAfterFailure + 1);
  failCreateRemote = false;

  console.log(
    "Activity store: ordered capture, mapTrack, disk failure, offline finish/history, retry backoff and ownership passed",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
