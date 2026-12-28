import assert from "node:assert/strict";
import { resolveOfflinePackPaths } from "../infrastructure/persistence/offlinePackPaths";
import { shouldUseOfflineTrailFallback } from "../core/domain/offlineMapFallback";

assert.equal(shouldUseOfflineTrailFallback({ hasLocalPack: false, mapReady: false, mapError: true, timedOut: true }), false);
assert.equal(shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: true, mapError: true, timedOut: true }), false);
assert.equal(shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: false, mapError: true, timedOut: false }), true);
assert.equal(shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: false, mapError: false, timedOut: true }), true);
// The initial online style can report ready before the PMTiles style is attempted.
// The later offline failure must still fall back because readiness tracks PMTiles,
// not the first MapLibre load event.
let offlinePackReady = false;
assert.equal(
  shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: offlinePackReady, mapError: true, timedOut: true }),
  true,
);
offlinePackReady = true;
assert.equal(
  shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: offlinePackReady, mapError: true, timedOut: true }),
  false,
);
// An error after a prior offline-ready event clears readiness in the view.
offlinePackReady = false;
assert.equal(
  shouldUseOfflineTrailFallback({ hasLocalPack: true, mapReady: offlinePackReady, mapError: true, timedOut: false }),
  true,
);
console.log("Offline map fallback: only local-pack renderer failures/timeouts use truthful GPX trail fallback");

// Offline launch must select the local archive immediately, including after a browser restart.
import { buildTrekMapScene } from "../presentation/components/map/buildTrekMapScene";
import { buildTrekMapHtml } from "../presentation/components/map/trekMapDocument";
import { buildOfflineVectorStyle } from "../infrastructure/map/mapStyle";

const localFiles = [
  "indexeddb://demo/generation/route.pmtiles",
  "file:///documents/trekkin/route/basemap.pmtiles",
];
for (const offlinePackPath of localFiles) {
  const scene = buildTrekMapScene({ offlinePackPath });
  const url = "pmtiles://" + offlinePackPath;
  assert.equal(scene.offlinePack?.protocolUrl, url);
  const style = buildOfflineVectorStyle(url);
  assert.equal((style.sources.openmaptiles as { url: string }).url, url);
  assert.doesNotMatch(JSON.stringify(style), /https?:\/\//);
}
const html = buildTrekMapHtml("light", "pmtiles://" + localFiles[1]);
assert.doesNotMatch(html, /<script src=|rel="stylesheet" href=|unpkg\.com/);
assert.match(html, /type:"packRange"/);
assert.match(html, /pmtiles:\/\/file:\/\/\/documents/);
assert.match(html, /queryRenderedFeatures/);
assert.match(html, /if \(currentPackUrl\) post\(\{ type: "requestScene" \}\)/);
assert.doesNotMatch(html, /offlinePackReady: Boolean\(nextUrl\)/);
console.log("Offline map: IndexedDB paths, local WebView runtime and visible vector coverage checked");

// iOS can relocate Documents on upgrade. Only the current route's matching
// GPX and PMTiles pair should be addressed in the new container.
const routeDir = "/trekkin/offline/routes/route-1/";
const oldRoot = "file:///app/old/Documents" + routeDir;
const newRoot = "file:///app/new/Documents" + routeDir;
const androidRoot = "file:///data/user/0/app/files" + routeDir;
const pair = (root: string, generation = "generations/v2-9/") => ({
  manifestVersion: 2 as const,
  routeId: "route-1",
  gpxPath: root + generation + "route.gpx",
  pmtilesPath: root + generation + "basemap.pmtiles",
});
assert.deepEqual(resolveOfflinePackPaths(pair(oldRoot), "route-1", newRoot), pair(newRoot));
assert.deepEqual(resolveOfflinePackPaths(pair(oldRoot, ""), "route-1", newRoot), pair(newRoot, ""));
assert.deepEqual(resolveOfflinePackPaths(pair(androidRoot), "route-1", androidRoot), pair(androidRoot));
assert.equal(resolveOfflinePackPaths(pair(oldRoot), "route-2", newRoot), null);
assert.equal(resolveOfflinePackPaths(pair(oldRoot), "route-1", newRoot.replace("route-1", "route-2")), null);
assert.equal(resolveOfflinePackPaths(pair(oldRoot, "generations/../"), "route-1", newRoot), null);
assert.equal(resolveOfflinePackPaths({
  ...pair(oldRoot), pmtilesPath: pair(oldRoot, "generations/stale/").pmtilesPath,
}, "route-1", newRoot), null);
console.log("Offline packs: current native container, paired generations and route isolation checked");

// The fallback must work without WebGL, Expo, the network or a bundled archive.
import { PbfWriter } from "pbf";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseGPX } from "../core/domain/trackFormats";
import { computeBoundingBox } from "../core/domain/geoBounds";
import { localViewport, projectStaticPoint, readStaticBasemap } from "../infrastructure/map/staticBasemap";

function oneRoadArchive(): ArrayBuffer {
  // A PMTiles v3 archive with one uncompressed z0 MVT. Its only road follows
  // the equator from 90°W to 90°E (1024..3072 of 4096 tile units).
  const feature = new PbfWriter();
  feature.writeVarintField(3, 2);
  feature.writePackedVarint(4, [9, 2048, 4096, 10, 4096, 0]);
  const layer = new PbfWriter();
  layer.writeVarintField(15, 2);
  layer.writeStringField(1, "roads");
  layer.writeBytesField(2, feature.finish());
  layer.writeVarintField(5, 4096);
  const tile = new PbfWriter();
  tile.writeBytesField(3, layer.finish());
  const bytes = tile.finish();
  const archive = new Uint8Array(16384 + bytes.length);
  archive.set(new TextEncoder().encode("PMTiles\u0003"));
  const header = new DataView(archive.buffer);
  header.setUint32(8, 127, true);
  header.setUint32(16, 5, true);
  header.setUint32(56, 16384, true);
  header.setUint32(64, bytes.length, true);
  for (const offset of [72, 80, 88]) header.setUint32(offset, 1, true);
  archive.set([1, 1, 1, 1], 96);
  [-90, -45, 90, 45].forEach((v, i) => header.setInt32(102 + 4 * i, v * 1e7, true));
  archive.set([1, 0, 1, bytes.length, 1], 127);
  archive.set(bytes, 16384);
  return archive.buffer;
}

function checkLocalCamera() {
  const bounds = { minLat: -16.523, maxLat: -16.517, minLng: -68.115, maxLng: -68.111 };
  const close = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} should match ${expected}`);
  for (const [width, height] of [[328, 268], [360, 175], [640, 320]]) {
    const home = localViewport(bounds, width, height);
    const cx = width / 2, cy = height / 2;
    const center = home.unproject(cx, cy);
    const tapped = home.unproject(64, 81);
    close(home.point(tapped).x, 64);
    close(home.point(tapped).y, 81);
    for (const level of [-1, 0, 1, 2, 3, 4, 5]) {
      const zoomed = localViewport(home.frameAt(center, level), width, height);
      close(zoomed.point(center).x, cx);
      close(zoomed.point(center).y, cy);
      close(zoomed.scale / home.scale, 2 ** level);
      // Moving the map right and up shifts the old center in that direction.
      const moved = zoomed.unproject(cx - 46, cy + 24);
      const dragged = localViewport(home.frameAt(moved, level), width, height);
      close(dragged.point(center).x, cx + 46);
      close(dragged.point(center).y, cy - 24);
      const located = localViewport(home.frameAt(tapped, level), width, height);
      close(located.point(tapped).x, cx);
      close(located.point(tapped).y, cy);
    }
  }
  console.log("Local map: taps, pan direction, scale, recentering and GPS alignment at seven zoom levels");
}
checkLocalCamera();

async function checkStaticBasemap() {
  const bounds = { minLat: -45, maxLat: 45, minLng: -90, maxLng: 90 };
  const archive = oneRoadArchive();
  let reads = 0;
  const read = async (offset: number, length: number) => {
    reads++;
    return archive.slice(offset, offset + length);
  };
  const extents: typeof bounds[] = [];
  const paths = await readStaticBasemap(read, bounds, 320, 240, (value) => extents.push(value));
  assert.deepEqual(extents, [bounds], "report the actual archive bounds before declaring local coverage");
  assert.deepEqual(paths, [{ layer: "roads", d: "M16 120L304 120" }]);
  assert.equal(reads, 2);
  const point = projectStaticPoint({ lat: 0, lng: -90 }, bounds, 320, 240);
  assert.ok(Math.abs(point.x - 16) < 1e-6 && Math.abs(point.y - 120) < 1e-6);
  const outside = { ...bounds, minLat: 62, maxLat: 64 };
  assert.deepEqual(await readStaticBasemap(read, outside, 320, 240), []);
  assert.equal(reads, 3, "out-of-region archives must stop after the header");
  assert.deepEqual(await readStaticBasemap(async () => new ArrayBuffer(10), bounds, 320, 240), []);
  assert.deepEqual(await readStaticBasemap(async () => { throw new Error("I/O"); }, bounds, 320, 240), []);
  assert.deepEqual(await readStaticBasemap(read, bounds, 0, 240), []);
  assert.equal(reads, 3);

  // A rural Protomaps tile with only an "earth" polygon layer must still report coverage.
  const earthFeature = new PbfWriter();
  earthFeature.writeVarintField(3, 3);
  earthFeature.writePackedVarint(4, [9, 2048, 2048, 26, 4096, 0, 0, 4096, 4095, 0, 15]);
  const earthLayer = new PbfWriter();
  earthLayer.writeVarintField(15, 2);
  earthLayer.writeStringField(1, "earth");
  earthLayer.writeBytesField(2, earthFeature.finish());
  earthLayer.writeVarintField(5, 4096);
  const earthTile = new PbfWriter();
  earthTile.writeBytesField(3, earthLayer.finish());
  const earthBytes = earthTile.finish();
  const earthPack = new Uint8Array(16384 + earthBytes.length);
  earthPack.set(new TextEncoder().encode("PMTiles\u0003"));
  const earthView = new DataView(earthPack.buffer);
  earthView.setUint32(8, 127, true);
  earthView.setUint32(16, 5, true);
  earthView.setUint32(56, 16384, true);
  earthView.setUint32(64, earthBytes.length, true);
  for (const offset of [72, 80, 88]) earthView.setUint32(offset, 1, true);
  earthPack.set([1, 1, 1, 1], 96);
  [-90, -45, 90, 45].forEach((v, i) => earthView.setInt32(102 + 4 * i, v * 1e7, true));
  earthPack.set([1, 0, 1, earthBytes.length, 1], 127);
  earthPack.set(earthBytes, 16384);
  const earthLayers = await readStaticBasemap(
    async (offset, length) => earthPack.buffer.slice(offset, offset + length),
    bounds,
    320,
    240,
  );
  assert.ok(earthLayers.some((p) => p.layer === "earth"), "earth layer must render");

  console.log("Static map: MVT, earth coverage, GPX alignment, range budget, missing coverage and damaged archive passed");

  // Optional external QA archives. No field data is shipped with the app.
  const dir = process.env.TREKKIN_TEST_PMTILES_DIR;
  if (!dir) return;
  const routes = readdirSync(dir).filter((name) => name.startsWith("route-"));
  assert.ok(routes.length);
  for (const route of routes) {
    const data = readFileSync(join(dir, route, "basemap.pmtiles"));
    const { points } = parseGPX(readFileSync(join(dir, route, "route.gpx"), "utf8"));
    const initial = computeBoundingBox(points, 0.035);
    const width = 328, height = 268;
    const home = localViewport(initial, width, height);
    const center = home.unproject(width / 2, height / 2);
    const pan = home.unproject(width / 2 - 20, height / 2 + 10);
    const frames = [initial, home.frameAt(pan, 0), ...[-1, 1, 2, 3, 4, 5].map(level => home.frameAt(center, level))];
    for (const frame of frames) {
      let count = 0;
      const result = await readStaticBasemap(async (offset, length) => {
        count++;
        assert.ok(length <= 256 * 1024);
        return Uint8Array.from(data.subarray(offset, offset + length)).buffer;
      }, frame, width, height, (extent) => {
        assert.ok(points.every(p => p.lat >= extent.minLat && p.lat <= extent.maxLat &&
          p.lng >= extent.minLng && p.lng <= extent.maxLng), route);
      });
      assert.ok(result.length > 0 && result.length <= 24, route);
      assert.ok(count <= 12);
      const commands = result.map((p) => p.d).join("");
      assert.doesNotMatch(commands, /NaN|Infinity/);
      assert.ok((commands.match(/[ML]/g) ?? []).length <= 4800);
    }
    console.log("Local map:", route, frames.length, "frames including pan, zoom and original route");
  }
}
checkStaticBasemap().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
