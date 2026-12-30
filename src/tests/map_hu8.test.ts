import assert from "node:assert/strict";
import { shouldFitBounds } from "../infrastructure/map/mapBridge";
import { buildTrekMapScene } from "../presentation/components/map/buildTrekMapScene";

const start = { lat: -16.5, lng: -68.1, name: "Inicio" };
const first = { lat: -16.5001, lng: -68.1 };
const second = { lat: -16.5002, lng: -68.1 };

const freeScene = buildTrekMapScene({
  track: [first, second],
  start,
  end: undefined,
  fitTo: [start],
  followUser: false,
});

assert.equal(freeScene.followUser, false);
assert.equal(
  freeScene.markers.some((marker) => marker.kind === "end"),
  false,
);
assert.equal(
  shouldFitBounds(freeScene.bounds, freeScene.followUser, false),
  true,
);
assert.equal(
  shouldFitBounds(freeScene.bounds, freeScene.followUser, true),
  false,
);

const focusedScene = buildTrekMapScene({
  track: [first, second],
  currentLocation: second,
  fitTo: [second],
  followUser: true,
});
assert.deepEqual(focusedScene.track, freeScene.track);
assert.notDeepEqual(focusedScene.bounds, freeScene.bounds);
assert.deepEqual(focusedScene.bounds, buildTrekMapScene({ fitTo: [second] }).bounds);
assert.equal(shouldFitBounds(focusedScene.bounds, focusedScene.followUser, true), true);

const guidedScene = buildTrekMapScene({
  trail: [first, second],
  fitTo: [first, second],
});

assert.equal(guidedScene.followUser, undefined);
assert.equal(
  shouldFitBounds(guidedScene.bounds, guidedScene.followUser, true),
  true,
);

const third = { lat: -16.51, lng: -68.12, segmentStart: true };
const fourth = { lat: -16.52, lng: -68.13 };
const resumed = [first, second, third, fourth];
const expectedSegments = [
  [[first.lng, first.lat], [second.lng, second.lat]],
  [[third.lng, third.lat], [fourth.lng, fourth.lat]],
];

// The same scene feeds live tracking, recorded activity details and downloaded GPX routes.
const split = buildTrekMapScene({ track: resumed, trail: resumed });
for (const line of [split.track, split.trail]) {
  assert.equal(line.type, "FeatureCollection");
  assert.deepEqual(line.features.map((item) => item.geometry.coordinates), expectedSegments);
}
const singleFix = buildTrekMapScene({ track: [first, second, third] });
assert.deepEqual(singleFix.track.features, freeScene.track.features);
assert.ok(singleFix.bounds && singleFix.bounds[0][1] <= third.lat);
const consecutivePauses = buildTrekMapScene({
  track: [first, { ...second, segmentStart: true }, third, fourth],
});
assert.deepEqual(
  consecutivePauses.track.features.map((item) => item.geometry.coordinates),
  [expectedSegments[1]],
);

console.log(
  "HU-08 map contract: full scene, separate segments across pauses and camera policy passed",
);
