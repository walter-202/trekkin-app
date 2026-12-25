import assert from "node:assert/strict";
import {
  SEED_ROUTE_IDS,
  isSeedRouteId,
} from "../core/domain/seedRoutes";
import {
  MIN_OFFLINE_PMTILES_BYTES,
  verifyOfflineArtifactBytes,
} from "../core/domain/offline";
import { BUNDLED_PMTILES_MODULES } from "../infrastructure/map/bundledPmtiles.generated";

assert.equal(SEED_ROUTE_IDS.length, 5);
assert.ok(isSeedRouteId("route-takesi"));
assert.equal(isSeedRouteId("ruta-inventada"), false);

// Sin `npm run pmtiles:extract:seed` el registry está vacío en CI.
assert.equal(Object.keys(BUNDLED_PMTILES_MODULES).length, 0);

// Una copia empaquetada válida no se rechaza como fallback local inválido.
assert.doesNotThrow(() =>
  verifyOfflineArtifactBytes({
    kind: "pmtiles",
    expectedByteSize: 5 * 1024 * 1024,
    actualByteSize: MIN_OFFLINE_PMTILES_BYTES + 1024,
    headerPrefix: "PMTiles\u0003",
    isBundledCopy: true,
    isLocalFallback: false,
  }),
);
assert.throws(
  () =>
    verifyOfflineArtifactBytes({
      kind: "pmtiles",
      expectedByteSize: 5 * 1024 * 1024,
      actualByteSize: 1024,
      headerPrefix: "PMTiles\u0003",
      isBundledCopy: true,
    }),
  /demasiado pequeño/i,
);
assert.throws(
  () =>
    verifyOfflineArtifactBytes({
      kind: "pmtiles",
      expectedByteSize: 5 * 1024 * 1024,
      actualByteSize: MIN_OFFLINE_PMTILES_BYTES + 1024,
      headerPrefix: "INVALID!",
      isBundledCopy: true,
    }),
  /PMTiles v3/i,
);
assert.throws(
  () =>
    verifyOfflineArtifactBytes({
      kind: "pmtiles",
      expectedByteSize: 5 * 1024 * 1024,
      actualByteSize: 5 * 1024 * 1024,
      headerPrefix: "PMTiles\u0003",
      isLocalFallback: true,
    }),
  /no está publicado/i,
);

console.log("Bundled PMTiles: seed route ids, bundled copy verification, and optional module registry passed");
