import assert from "node:assert/strict";
import { calculateElevationDeltaM } from "../core/domain/calculations";
import {
  deviationAlert,
  elevationProfile,
  highestObservedAltitude,
  trailEffort,
  gearFor,
  personalStats,
} from "../core/domain/fieldInsights";
import {
  assertDraftRevision,
  DraftConflict,
  nextDraftRevision,
  duplicateDraft,
} from "../core/domain/draftVersion";
import { reportSchema } from "../core/domain/routeReport";
import { GetDraftUseCase } from "../core/application/plan/GetDraft.usecase";
import { SaveDraftUseCase } from "../core/application/plan/SaveDraft.usecase";
import type { RouteModel, TrekkinActivity } from "../core/domain/types";
import type { RoutePlan } from "../core/domain/plan";

function testElevation() {
  const point = (i: number, altitude?: number, segmentStart = false) => ({
    lat: 0,
    lng: 0.001 * i,
    altitude,
    segmentStart,
  });
  assert.equal(elevationProfile([point(0), point(1, 20)]), null);
  assert.equal(elevationProfile([point(0, 1), point(1, 2, true)]), null);
  assert.equal(highestObservedAltitude([point(0), point(1, NaN), point(2, Infinity)]), undefined);
  assert.equal(highestObservedAltitude([point(0), point(1, 0)]), 0);
  assert.equal(highestObservedAltitude([point(0, -8), point(1), point(2, -12)]), -8);
  assert.equal(highestObservedAltitude([point(0, 4630), point(1, 5120, true)]), 5120);
  const input = [
    point(0, 100),
    point(1, 111),
    point(2),
    point(3, 300),
    point(13, 400, true),
    point(14, 380),
  ];
  const chart = elevationProfile(input)!;
  assert.deepEqual(calculateElevationDeltaM(input), { gainM: 11, lossM: 20 });
  assert.equal(chart.coverage, 50);
  assert.equal(chart.peakGrade, -18);
  assert.deepEqual(
    chart.plot.map((p) => p.start),
    [true, false, true, true, false],
  );
  assert.equal(chart.high, 400);
  assert.equal(chart.low, 100);
  const many = elevationProfile(
    Array.from({ length: 15000 }, (_, i) => point(i, i === 1301 ? 1000 : 30)),
  )!;
  assert.ok(many.plot.length <= 480);
  assert.ok(many.plot.some((p) => p.altitude === 1000));
  assert.equal(trailEffort(2, 100).equivalent, 3);
  assert.equal(trailEffort(1, 0, 600).level, "experto");
  assert.equal(trailEffort(1, 0, 0, -30).level, "dificil");
  const gear = gearFor(60, "snow", true, "dificil");
  for (const keyword of ["Carpa", "Guantes", "Frontal", "Calzado"])
    assert.ok(gear.some((s) => s.includes(keyword)));
  assert.equal(gearFor(60, "trail", false, "facil").length, 4);
  assert.equal(gearFor(240, "trail", false, "facil").length, 6);
}

function testHistory() {
  const day = 86400000,
    now = 50 * day;
  const activity = (
    days: number,
    km: number,
    userId = "a",
    status: TrekkinActivity["status"] = "completed",
  ): TrekkinActivity => ({
    id: String(days),
    startedAt: now - days * day,
    userId,
    distanceCoveredKm: km,
    durationSeconds: 3600,
    status,
    routeId: "test",
    routeTitle: "",
    userName: "",
    remainingDistanceKm: 0,
    recordedPoints: [],
    completedCheckpoints: [],
    checkpoints: [],
    isSynced: false,
    createdAt: now,
  });
  const entries = [
    activity(7, 4),
    activity(1, 2, "a", "incomplete"),
    activity(2, 20, "b"),
    activity(0, 2, "a", "paused"),
    activity(14, 7),
    activity(-1, 100),
  ];
  const week = personalStats(entries, "a", 7, now);
  assert.deepEqual(
    [week.km, week.completed, week.total, week.speed, week.change, week.longest],
    [6, 1, 2, 3, -1, 4],
  );
  assert.equal(personalStats(entries, "a", 0, now).km, 13);
  assert.equal(personalStats(entries, "a", 30, now).change, null);
  assert.equal(personalStats(entries, "c", 30, now).speed, null);
  assert.equal(personalStats(entries, "b", 7, now).total, 1);
}

async function testVersions() {
  const plan: RoutePlan = {
    id: "draft-23-x",
    title: "Prueba",
    creatorName: "Demo",
    creatorId: "a",
    status: "planning",
    difficulty: "facil",
    startPoint: { lat: 1, lng: 1, altitude: 100 },
    endPoint: { lat: 1, lng: 1.1, altitude: 125 },
    waypoints: [],
    startPointConfirmed: true,
    createdAt: 1,
    updatedAt: 1,
  };
  let stored: RouteModel | undefined;
  const saved = await SaveDraftUseCase(
    { plan },
    {
      saveLocalPlan: async () => {},
      saveDraft: async (route) => {
        stored = route;
      },
    },
  );
  assert.ok(stored);
  const cloud = stored;
  assert.equal(cloud.endPoint.altitude, 125);
  assertDraftRevision(null, "a", null);
  assertDraftRevision(cloud, "a", saved.updatedAt);
  assert.throws(() => assertDraftRevision(cloud, "a", null), DraftConflict);
  assert.throws(() => assertDraftRevision(cloud, "a", saved.updatedAt - 1), DraftConflict);
  assert.throws(() => assertDraftRevision(cloud, "b", saved.updatedAt), /cuenta/);
  assert.throws(
    () => assertDraftRevision({ ...cloud, status: "published" }, "a", saved.updatedAt),
    /cuenta/,
  );
  assert.throws(() => assertDraftRevision(null, "a", saved.updatedAt), /disponible/);
  const future = Date.now() + 900000;
  assert.equal(nextDraftRevision({ ...saved, remoteUpdatedAt: future }), future + 1);
  const copy = duplicateDraft({ ...saved, remoteUpdatedAt: future });
  assert.equal(copy.id, "");
  assert.equal(copy.remoteUpdatedAt, undefined);
  assert.equal(copy.startPointConfirmed, false);
  const reopen = (lat: number) =>
    GetDraftUseCase(
      { uid: "a", id: plan.id },
      {
        loadLocalPlan: async () => plan,
        getDraft: async () => ({ ...cloud, startPoint: { ...cloud.startPoint, lat } }),
      },
    );
  assert.ok((await reopen(1)).startPointConfirmed);
  assert.equal((await reopen(2)).startPointConfirmed, false);
  assert.equal((await reopen(1)).startPoint?.altitude, 100);
}
async function run() {
  assert.equal(deviationAlert(50, false), false);
  assert.equal(deviationAlert(51, false), true);
  assert.equal(deviationAlert(45, true), true);
  assert.equal(deviationAlert(35, true), false);
  testElevation();
  testHistory();
  const report = { routeId: "ruta-03", kind: "access", note: "  Entrada cerrada  " };
  assert.equal(reportSchema.parse(report).note, "Entrada cerrada");
  for (const patch of [
    { kind: "invalid" },
    { note: "     " },
    { note: "corto" },
    { note: "A".repeat(501) },
    { routeId: "a/b" },
  ])
    assert.ok(!reportSchema.safeParse({ ...report, ...patch }).success);
  await testVersions();
  console.log(
    "OK · perfil, esfuerzo, equipo, estadísticas privadas, reportes y versiones de borrador",
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
