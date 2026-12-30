import { startRecordedActivity } from "../core/application/activity/StartActivity.usecase";
import { isFreeRecording } from "../core/domain/activity";
import assert from "node:assert/strict";
import { BeginTrackingUseCase } from "../core/application/activity/BeginTracking.usecase";
import { StartFreeRecordingUseCase } from "../core/application/activity/StartFreeRecording.usecase";
import { freeRecordingBootAction } from "../presentation/views/record/freeRecordingBoot";
import type { LiveActivity } from "../core/domain/activity";

async function main() {
  const free = await BeginTrackingUseCase(
    StartFreeRecordingUseCase({
      position: { lat: -16.5, lng: -68.1 },
      userId: "owner",
      userName: "Tester",
    }),
  );

  const recording = {
    routeTitle: "Mi trazado",
    userId: "owner",
    durationSeconds: 420,
    recordedPoints: [
      { lat: 0, lng: 0, timestamp: 10 }, { lat: 0, lng: .001 },
      { lat: 1, lng: 1, segmentStart: true }, { lat: 1, lng: 1.001 },
    ],
  };
  const repeated = startRecordedActivity("owner", "Tester", { recording });
  assert.equal(repeated.phase, "ready");
  assert.equal(isFreeRecording(repeated), false);
  assert.match(repeated.route.routeId, /^free-replay-/);
  assert.equal(repeated.route.distanceKm, .22, "Una pausa no suma el salto de posición");
  assert.equal(repeated.route.waypoints[2].segmentStart, true);
  assert.equal(repeated.route.waypoints[0].timestamp, undefined);
  assert.equal(recording.recordedPoints[0].timestamp, 10);
  assert.deepEqual(repeated.recordedPoints, []);
  assert.throws(() => startRecordedActivity("other", "Tester", { recording }), /otra cuenta/);
  for (const points of [[], [{lat: 0, lng: 0}], [{lat: 0, lng: 0}, {lat: 94, lng: 1}]]) {
    assert.throws(() => startRecordedActivity("owner", "Tester", {
      recording: { ...recording, recordedPoints: points },
    }), /válidos/);
  }

  let starts = 0;
  const action = freeRecordingBootAction(free);
  if (action !== "resume") starts += 1;
  assert.equal(action, "resume");
  assert.equal(starts, 0);

  const guided: LiveActivity = { ...free, origin: "route" };
  assert.equal(freeRecordingBootAction(guided), "blocked");
  assert.equal(freeRecordingBootAction(null), "start");
  assert.equal(
    freeRecordingBootAction({ ...free, phase: "finished" }),
    "start",
  );

  console.log(
    "Free recording boot: existing free session resumes without a new start",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
