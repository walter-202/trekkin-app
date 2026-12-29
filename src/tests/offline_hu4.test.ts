/**
 * Automated Acceptance Test Suite: HU-04 (Descargar ruta offline)
 * Clean Architecture - Pure Domain & Application Use Cases
 *
 * Scope (criterios pegados T1–T12):
 * - C3/C4: tamaño estimado de la descarga (mapa + trazado + info).
 * - T6–T9: descarga de mapa vectorial, trazado e información básica.
 * - T10: progreso por etapas (map → trail → info).
 * - T12: listar y consultar rutas descargadas sin conexión.
 */

import { startDownloadedActivity } from '../core/application/activity/StartActivity.usecase';
import type { RouteModel } from '../core/domain/types';
import { OfflineRouteSchema } from '../core/domain/offline.schemas';
import {
  DOWNLOAD_STAGES,
  MIN_OFFLINE_PMTILES_BYTES,
  computeDownloadProgressPercent,
  formatBytes,
  isOfflinePackOutdated,
  isResumableDownloadError,
  verifyOfflineArtifactBytes,
  type OfflineDownloadStage,
  type OfflineRoute,
} from '../core/domain/offline';
import { EstimateRouteDownloadSizeUseCase } from '../core/application/offline/EstimateRouteDownloadSize.usecase';
import { CheckOfflineSpaceUseCase } from '../core/application/offline/CheckOfflineSpace.usecase';
import {
  DownloadRouteOfflineUseCase,
  type DownloadProgressInfo,
} from '../core/application/offline/DownloadRouteOffline.usecase';
import { ListOfflineRoutesUseCase } from '../core/application/offline/ListOfflineRoutes.usecase';
import { GetOfflineRouteUseCase } from '../core/application/offline/GetOfflineRoute.usecase';
import { downloadProgress } from '../presentation/views/explore/downloadProgress';

interface TestResult {
  id: string;
  hu: 'HU-04';
  criterion: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function recordTest(criterion: string, passed: boolean, detail: string) {
  results.push({
    id: `HU-04-${results.length + 1}`,
    hu: 'HU-04',
    criterion,
    passed,
    detail,
  });
}

const PUBLISHED_ROUTE: RouteModel = {
  id: 'ruta-huayna-potosi',
  title: 'Huayna Potosí — Refugio',
  description: 'Ruta de aproximación al refugio Casa Blanca.',
  region: 'Cordillera Real · El Alto',
  startPoint: { name: 'Paso Zongo', lat: -16.25, lng: -68.13 },
  endPoint: { name: 'Refugio Casa Blanca', lat: -16.265, lng: -68.145 },
  distanceKm: 6.8,
  durationMinutes: 240,
  elevationGainM: 620,
  difficulty: 'moderado',
  modality: 'acompañado',
  status: 'published',
  isPrivate: false,
  creatorId: 'guia-demo',
  creatorName: 'Club Andino',
  waypoints: [
    { lat: -16.25, lng: -68.13 },
    { lat: -16.258, lng: -68.138 },
    { lat: -16.265, lng: -68.145 },
  ],
  checkpoints: [
    {
      id: 'cp-descanso',
      name: 'Descanso Piedra Grande',
      category: 'descanso',
      lat: -16.258,
      lng: -68.138,
      createdAt: 1717000000000,
    },
  ],
  photos: [],
  createdAt: 1717000000000,
  updatedAt: 1717000000000,
  artifacts: {
    version: 1,
    gpx: { kind: 'gpx', version: 1, storagePath: 'routes/ruta-huayna-potosi/v1/route.gpx', fileName: 'route.gpx', mimeType: 'application/gpx+xml', byteSize: 128, status: 'uploaded', updatedAt: 1717000000000 },
    pmtiles: { kind: 'pmtiles', version: 1, storagePath: 'routes/ruta-huayna-potosi/v1/basemap.pmtiles', fileName: 'basemap.pmtiles', mimeType: 'application/vnd.pmtiles', byteSize: 5 * 1024 * 1024, status: 'uploaded', updatedAt: 1717000000000 },
  },
};

export async function runOfflineAcceptanceTests(): Promise<TestResult[]> {
  // =========================================================================
  // C3/C4: TAMAÑO ESTIMADO
  // =========================================================================
  const estimate = EstimateRouteDownloadSizeUseCase(PUBLISHED_ROUTE);
  const partsSum = estimate.mapBytes + estimate.trailBytes + estimate.infoBytes;
  recordTest(
    'C3/C4: El tamaño estimado desglosa mapa + trazado + info y la suma es el total',
    partsSum === estimate.totalBytes && estimate.totalBytes > 0,
    `mapa=${estimate.mapBytes}B, trazado=${estimate.trailBytes}B, info=${estimate.infoBytes}B, total=${estimate.totalBytes}B`,
  );

  const estimate2 = EstimateRouteDownloadSizeUseCase(PUBLISHED_ROUTE);
  recordTest(
    'C3: El cálculo de tamaño estimado es determinista',
    estimate2.mapBytes === estimate.mapBytes &&
      estimate2.trailBytes === estimate.trailBytes &&
      estimate2.infoBytes === estimate.infoBytes,
    `Primer total=${estimate.totalBytes}B, segundo=${estimate2.totalBytes}B`,
  );

  recordTest(
    'C4: formatBytes muestra KB/MB legible',
    formatBytes(estimate.totalBytes).includes('MB') &&
      formatBytes(5 * 1024 * 1024) === '5.0 MB',
    `total=${formatBytes(estimate.totalBytes)}, 5MB=${formatBytes(5 * 1024 * 1024)}`,
  );

  // =========================================================================
  // T6–T10: DESCARGA CON PROGRESO POR ETAPAS
  // =========================================================================
  const callLog: string[] = [];
  const stagesSeen: OfflineDownloadStage[] = [];

  const finalizedRecord = await DownloadRouteOfflineUseCase(
    PUBLISHED_ROUTE,
    {
      downloadArtifact: async (id, kind) => {
        callLog.push(`${kind}:${id}`);
        return {
          tempPath: `${id}-${kind}.part`, finalPath: `${id}-${kind}`, byteSize: kind === 'pmtiles' ? 5 * 1024 * 1024 : 128,
          headerBytes: kind === 'pmtiles' ? 'PMTiles\u0003' : '<gpx',
          ...(kind === 'gpx' ? { readTrackPoints: async () => PUBLISHED_ROUTE.waypoints } : {}),
        };
      },
      cleanupArtifact: async (path) => { callLog.push(`cleanup:${path}`); },
      finalize: async (id) => {
        callLog.push(`finalize:${id}`);
      },
    },
    {
      onStage: (s) => stagesSeen.push(s),
      downloadedAt: 1720000000000,
    },
  );

  recordTest(
    'T2/T5: La descarga exige confirmación vía puerto finalize (flujo completo)',
    callLog.join(',') ===
      `pmtiles:${PUBLISHED_ROUTE.id},gpx:${PUBLISHED_ROUTE.id},finalize:${PUBLISHED_ROUTE.id}`,
    callLog.join(' → '),
  );

  recordTest(
    'T10: Progreso en orden mapa → trazado → info',
    stagesSeen.join(',') === 'map,trail,info' &&
      stagesSeen.length === DOWNLOAD_STAGES.length,
    stagesSeen.join(' → '),
  );

  recordTest(
    'T6/T7/T8: El registro final contiene mapa, trazado e información básica',
    !!finalizedRecord &&
      finalizedRecord.map.trailPointCount === PUBLISHED_ROUTE.waypoints.length &&
      finalizedRecord.trail.length === PUBLISHED_ROUTE.waypoints.length &&
      finalizedRecord.checkpoints.length === PUBLISHED_ROUTE.checkpoints.length &&
      finalizedRecord.title === PUBLISHED_ROUTE.title &&
      finalizedRecord.distanceKm === PUBLISHED_ROUTE.distanceKm,
    `routeId=${finalizedRecord?.routeId}, trail=${finalizedRecord?.trail.length} pts, checkpoints=${finalizedRecord?.checkpoints.length}`,
  );

  recordTest(
    'T9: El registro persistido valida el esquema Zod',
    finalizedRecord ? OfflineRouteSchema.safeParse(finalizedRecord).success : false,
    finalizedRecord
      ? `estimatedSizeMB=${finalizedRecord.estimatedSizeMB}, downloadedAt=${finalizedRecord.downloadedAt}`
      : 'sin registro',
  );

  let rejected = false;
  try {
    await DownloadRouteOfflineUseCase(
      { ...PUBLISHED_ROUTE, status: 'draft' },
      {
        downloadArtifact: async () => ({ tempPath: 'x.part', finalPath: 'x', byteSize: 1, headerBytes: 'PMTiles\u0003' }),
        cleanupArtifact: async () => {},
        finalize: async () => {},
      },
    );
  } catch {
    rejected = true;
  }
  recordTest(
    'Invariante: solo rutas publicadas pueden descargarse',
    rejected,
    'ruta draft rechazada sin persistir',
  );

  // =========================================================================
  // T12: CONSULTA SIN CONEXIÓN (solo repositorio local)
  // =========================================================================
  const store = new Map<string, OfflineRoute>();
  if (finalizedRecord) store.set(finalizedRecord.routeId, finalizedRecord);

  const offlineAgain: OfflineRoute = {
    ...(finalizedRecord as OfflineRoute),
    routeId: 'ruta-valle-luna',
    title: 'Valle de la Luna — Circuito',
    downloadedAt: 1730000000000,
  };
  store.set(offlineAgain.routeId, offlineAgain);

  const listed = await ListOfflineRoutesUseCase({
    list: async () => Array.from(store.values()),
  });
  recordTest(
    'T12: Listar rutas descargadas ordenadas por fecha (más reciente primero)',
    listed.length === 2 && listed[0].routeId === 'ruta-valle-luna',
    `orden: ${listed.map((r) => r.routeId).join(' > ')}`,
  );

  const one = await GetOfflineRouteUseCase(offlineAgain.routeId, {
    get: async (id) => store.get(id) ?? null,
  });
  recordTest(
    'T12: Obtener una ruta descargada y consultar su detalle sin red',
    one.title === 'Valle de la Luna — Circuito' &&
      one.distanceKm === offlineAgain.distanceKm,
    `detalle offline: ${one.title}`,
  );

  const args = { routeId: one.routeId, userId: 'hiker', userName: 'Caminante' };
  const ready = startDownloadedActivity(args, one);
  recordTest(
    'T12: Preparar GPS directamente desde la descarga sin consultar el catálogo',
    ready.route.fromDownload === true && ready.route.routeId === one.routeId &&
      ready.route.waypoints === one.trail && ready.phase === 'ready' &&
      ready.recordedPoints.length === 0 && ready.userId === args.userId,
    'el GPX planificado y la grabación del usuario permanecen separados',
  );
  const invalid = [{ ...one, trail: [] }, { ...one, routeId: 'otra' },
    { ...one, trail: [one.startPoint, { lat: 91, lng: 0 }] }];
  recordTest(
    'T12: Rechazar paquetes sin traza, de otra ruta o con coordenadas imposibles',
    invalid.every(pack => {
      try { startDownloadedActivity(args, pack); return false; }
      catch { return true; }
    }),
    'se conserva la descarga para que el usuario pueda sustituirla',
  );

  let missingThrows = false;
  try {
    await GetOfflineRouteUseCase('ruta-no-descargada', {
      get: async () => null,
    });
  } catch {
    missingThrows = true;
  }
  recordTest(
    'T12: Ruta no descargada informa error claro',
    missingThrows,
    'lanzó "aún no está descargada"',
  );

  // =========================================================================
  // ESPACIO EN DISCO (gate previo a descargar)
  // =========================================================================
  const requiredBytes = estimate.totalBytes;
  const enough = await CheckOfflineSpaceUseCase(requiredBytes, {
    getFreeDiskBytes: async () => requiredBytes + 1024,
  });
  recordTest(
    'Espacio: con disco suficiente el veredicto es "enough"',
    enough.verdict === 'enough' && enough.freeBytes === requiredBytes + 1024,
    `libres=${enough.freeBytes}B requeridos=${enough.requiredBytes}B`,
  );

  const short = await CheckOfflineSpaceUseCase(requiredBytes, {
    getFreeDiskBytes: async () => 1,
  });
  recordTest(
    'Espacio: sin disco suficiente el veredicto es "insufficient"',
    short.verdict === 'insufficient' && short.freeBytes === 1,
    `libres=1B requeridos=${short.requiredBytes}B`,
  );

  const unknownThrow = await CheckOfflineSpaceUseCase(requiredBytes, {
    getFreeDiskBytes: async () => { throw new Error('no disponible'); },
  });
  const unknownNull = await CheckOfflineSpaceUseCase(requiredBytes, {
    getFreeDiskBytes: async () => null,
  });
  recordTest(
    'Espacio: si el dispositivo no informa, el veredicto es "unknown" (no bloquea)',
    unknownThrow.verdict === 'unknown' && unknownNull.verdict === 'unknown',
    'puerto que falla o null → unknown',
  );

  // =========================================================================
  // CORTE DE RED: auto-pausa conserva avance, corrupción limpia
  // =========================================================================
  recordTest(
    'Red: el clasificador distingue corte de red de error de integridad',
    isResumableDownloadError(new Error('Network request failed')) &&
      isResumableDownloadError({ code: 'storage/retry-limit-exceeded' }) &&
      isResumableDownloadError(new Error('Sin conexión a internet')) &&
      !isResumableDownloadError(new Error('El SHA-256 de gpx no coincide con el publicado.')) &&
      !isResumableDownloadError(new Error('El archivo gpx está vacío o incompleto.')),
    'red=true ×3, integridad=false ×2',
  );

  const okArtifact = (kind: 'pmtiles' | 'gpx') => ({
    tempPath: `${PUBLISHED_ROUTE.id}-${kind}.part`,
    finalPath: `${PUBLISHED_ROUTE.id}-${kind}`,
    byteSize: kind === 'pmtiles' ? 5 * 1024 * 1024 : 128,
    headerBytes: kind === 'pmtiles' ? 'PMTiles\u0003' : '<gpx',
    ...(kind === 'gpx' ? { readTrackPoints: async () => PUBLISHED_ROUTE.waypoints } : {}),
  });

  // Corte durante el GPX: no se limpia (se conserva lo verificado para reanudar).
  const keptLog: string[] = [];
  let networkError: unknown = null;
  try {
    await DownloadRouteOfflineUseCase(
      PUBLISHED_ROUTE,
      {
        downloadArtifact: async (id, kind) => {
          if (kind === 'gpx') throw new Error('Network request failed');
          return okArtifact(kind);
        },
        cleanupArtifact: async (path) => { keptLog.push(`cleanup:${path}`); },
        finalize: async () => {},
      },
      { downloadedAt: 1720000000000 },
    );
  } catch (err) {
    networkError = err;
  }
  recordTest(
    'Red: ante corte de red se conserva el avance (sin cleanup) y se propaga el error',
    networkError instanceof Error &&
      networkError.message === 'Network request failed' &&
      keptLog.length === 0,
    `error propagado, cleanups=${keptLog.length}`,
  );

  // Corrupción (tamaño distinto): se limpia para reintentar desde cero.
  const cleanedLog: string[] = [];
  let integrityError: unknown = null;
  try {
    await DownloadRouteOfflineUseCase(
      PUBLISHED_ROUTE,
      {
        downloadArtifact: async (id, kind) => {
          if (kind === 'gpx') return { ...okArtifact(kind), byteSize: 999 };
          return okArtifact(kind);
        },
        cleanupArtifact: async (path) => { cleanedLog.push(`cleanup:${path}`); },
        finalize: async () => {},
      },
      { downloadedAt: 1720000000000 },
    );
  } catch (err) {
    integrityError = err;
  }
  recordTest(
    'Integridad: ante tamaño corrupto se limpia todo y se informa el desajuste',
    integrityError instanceof Error &&
      String(integrityError.message).includes('no coincide') &&
      cleanedLog.length === 2,
    `cleanups=${cleanedLog.length}`,
  );

  // Reintento tras corte: re-solicita ambos artefactos (infra reutiliza el
  // verificado) y finaliza con manifiesto válido.
  const retryLog: string[] = [];
  let attempts = 0;
  const retried = await DownloadRouteOfflineUseCase(
    PUBLISHED_ROUTE,
    {
      downloadArtifact: async (id, kind) => {
        attempts += 1;
        retryLog.push(`${kind}:${id}`);
        if (attempts === 2) throw new Error('Network request failed');
        return okArtifact(kind);
      },
      cleanupArtifact: async () => {},
      finalize: async (id) => { retryLog.push(`finalize:${id}`); },
    },
    { downloadedAt: 1720000000000 },
  ).catch(() => null);
  recordTest(
    'Red: el primer intento cae en el GPX pero conserva el mapa verificado',
    retried === null && retryLog.join(',') === `pmtiles:${PUBLISHED_ROUTE.id},gpx:${PUBLISHED_ROUTE.id}`,
    retryLog.join(' → '),
  );

  const resumedLog: string[] = [];
  const resumed = await DownloadRouteOfflineUseCase(
    PUBLISHED_ROUTE,
    {
      downloadArtifact: async (id, kind) => {
        resumedLog.push(`${kind}:${id}`);
        return okArtifact(kind);
      },
      cleanupArtifact: async () => {},
      finalize: async (id) => { resumedLog.push(`finalize:${id}`); },
    },
    { downloadedAt: 1720000000000 },
  );
  recordTest(
    'Red: Reanudar completa la descarga y genera manifiesto válido',
    resumedLog.join(',') === `pmtiles:${PUBLISHED_ROUTE.id},gpx:${PUBLISHED_ROUTE.id},finalize:${PUBLISHED_ROUTE.id}` &&
      OfflineRouteSchema.safeParse(resumed).success,
    resumedLog.join(' → '),
  );

  // =========================================================================
  // VERIFICACIÓN: isBundledCopy vs isLocalFallback y allowApproximateSize
  // =========================================================================
  let bundledAccepted = true;
  try {
    verifyOfflineArtifactBytes({
      kind: 'pmtiles',
      expectedByteSize: 5 * 1024 * 1024,
      expectedSha256: 'b'.repeat(64),
      actualByteSize: MIN_OFFLINE_PMTILES_BYTES + 256,
      headerPrefix: 'PMTiles\u0003',
      isBundledCopy: true,
      isLocalFallback: false,
    });
  } catch {
    bundledAccepted = false;
  }

  let fallbackRejected = false;
  try {
    verifyOfflineArtifactBytes({
      kind: 'pmtiles',
      expectedByteSize: 5 * 1024 * 1024,
      actualByteSize: 5 * 1024 * 1024,
      headerPrefix: 'PMTiles\u0003',
      isLocalFallback: true,
      isBundledCopy: true,
    });
  } catch (err) {
    fallbackRejected = String(err).includes('no está publicado');
  }

  let approxGpxRejected = false;
  try {
    verifyOfflineArtifactBytes({
      kind: 'gpx',
      expectedByteSize: 128,
      actualByteSize: 256,
      headerPrefix: '<gpx',
      trackPointCount: 3,
      isBundledCopy: true,
    });
  } catch (err) {
    approxGpxRejected = String(err).includes('no coincide');
  }

  recordTest(
    'Integridad: isBundledCopy permite PMTiles válido; isLocalFallback se rechaza y GPX exige tamaño exacto',
    bundledAccepted && fallbackRejected && approxGpxRejected,
    `bundledAccepted=${bundledAccepted}, fallbackRejected=${fallbackRejected}, approxGpxRejected=${approxGpxRejected}`,
  );

  // =========================================================================
  // BK-010/012/014: PAUSA, DETECCIÓN DESACTUALIZADO Y PROGRESO POR BYTES
  // =========================================================================
  recordTest(
    'BK-010: pausa explícita se clasifica como reanudable (conserva parcial)',
    isResumableDownloadError(new Error('Descarga pausada por el usuario.')),
    'pausada → true',
  );

  const samePack = isOfflinePackOutdated(
    { artifactVersion: 1, gpxSha256: 'a'.repeat(64), pmtilesSha256: 'b'.repeat(64) },
    {
      artifacts: {
        ...PUBLISHED_ROUTE.artifacts!,
        gpx: { ...PUBLISHED_ROUTE.artifacts!.gpx, sha256: 'a'.repeat(64) },
        pmtiles: { ...PUBLISHED_ROUTE.artifacts!.pmtiles, sha256: 'b'.repeat(64) },
      },
    },
  );
  const newerVersion = isOfflinePackOutdated(
    { artifactVersion: 1, gpxSha256: 'a'.repeat(64), pmtilesSha256: 'b'.repeat(64) },
    {
      artifacts: {
        ...PUBLISHED_ROUTE.artifacts!,
        version: 2,
        gpx: { ...PUBLISHED_ROUTE.artifacts!.gpx, version: 2, sha256: 'a'.repeat(64) },
        pmtiles: { ...PUBLISHED_ROUTE.artifacts!.pmtiles, version: 2, sha256: 'b'.repeat(64) },
      },
    },
  );
  const changedPmtilesSha = isOfflinePackOutdated(
    { artifactVersion: 1, gpxSha256: 'a'.repeat(64), pmtilesSha256: 'b'.repeat(64) },
    {
      artifacts: {
        ...PUBLISHED_ROUTE.artifacts!,
        gpx: { ...PUBLISHED_ROUTE.artifacts!.gpx, sha256: 'a'.repeat(64) },
        pmtiles: { ...PUBLISHED_ROUTE.artifacts!.pmtiles, sha256: 'c'.repeat(64) },
      },
    },
  );
  const changedGpxSha = isOfflinePackOutdated(
    { artifactVersion: 1, gpxSha256: 'a'.repeat(64), pmtilesSha256: 'b'.repeat(64) },
    {
      artifacts: {
        ...PUBLISHED_ROUTE.artifacts!,
        gpx: { ...PUBLISHED_ROUTE.artifacts!.gpx, sha256: 'd'.repeat(64) },
        pmtiles: { ...PUBLISHED_ROUTE.artifacts!.pmtiles, sha256: 'b'.repeat(64) },
      },
    },
  );
  const bundledNoSha = isOfflinePackOutdated(
    { artifactVersion: 1 },
    {
      artifacts: {
        ...PUBLISHED_ROUTE.artifacts!,
        pmtiles: { ...PUBLISHED_ROUTE.artifacts!.pmtiles, sha256: 'b'.repeat(64) },
      },
    },
  );
  const missingArtifacts = isOfflinePackOutdated(
    { artifactVersion: 1 },
    { artifacts: undefined },
  );
  recordTest(
    'BK-012: isOfflinePackOutdated detecta versión mayor y cambios de SHA sin falsos positivos',
    !samePack.outdated &&
      newerVersion.outdated &&
      changedPmtilesSha.outdated &&
      changedGpxSha.outdated &&
      !bundledNoSha.outdated &&
      !missingArtifacts.outdated,
    `same=${samePack.outdated}, ver=${newerVersion.outdated}, pmtilesSha=${changedPmtilesSha.outdated}, gpxSha=${changedGpxSha.outdated}, noSha=${bundledNoSha.outdated}`,
  );

  const pctChecks =
    computeDownloadProgressPercent(0, 1000) === 0 &&
    computeDownloadProgressPercent(500, 1000) === 50 &&
    computeDownloadProgressPercent(1500, 1000) === 100 &&
    computeDownloadProgressPercent(100, 0) === null &&
    computeDownloadProgressPercent(100, -1) === null &&
    computeDownloadProgressPercent(100, undefined) === null &&
    computeDownloadProgressPercent(Number.NaN, 100) === 0;
  recordTest(
    'BK-014: computeDownloadProgressPercent acota 0..100 y tolera totales desconocidos/0',
    pctChecks,
    `0%=${computeDownloadProgressPercent(0, 1000)}, 50%=${computeDownloadProgressPercent(500, 1000)}, clamp=${computeDownloadProgressPercent(1500, 1000)}, zero=${computeDownloadProgressPercent(100, 0)}`,
  );

  const progressEvents: DownloadProgressInfo[] = [];
  await DownloadRouteOfflineUseCase(
    PUBLISHED_ROUTE,
    {
      downloadArtifact: async (id, kind, _metadata, _gen, onProgress) => {
        if (kind === 'pmtiles') {
          onProgress?.({ bytesWritten: 2 * 1024 * 1024, bytesExpected: 5 * 1024 * 1024, resumed: true });
          onProgress?.({ bytesWritten: 5 * 1024 * 1024, bytesExpected: 5 * 1024 * 1024 });
        } else {
          onProgress?.({ bytesWritten: 64, bytesExpected: 128 });
          onProgress?.({ bytesWritten: 128, bytesExpected: 128 });
        }
        return okArtifact(kind);
      },
      cleanupArtifact: async () => {},
      finalize: async () => {},
    },
    {
      downloadedAt: 1720000000000,
      onProgress: (p) => progressEvents.push(p),
    },
  );
  const sawResumed40 = progressEvents.some(
    (p) => p.stage === 'map' && p.progressPercent === 40 && p.resumed === true,
  );
  const sawTrail50 = progressEvents.some(
    (p) => p.stage === 'trail' && p.progressPercent === 50,
  );
  const sawInfo100 = progressEvents.some(
    (p) => p.stage === 'info' && p.progressPercent === 100,
  );
  recordTest(
    'BK-014: DownloadRouteOfflineUseCase propaga progreso por bytes y bandera resumed',
    sawResumed40 && sawTrail50 && sawInfo100,
    `events=${progressEvents.length}, resumed40=${sawResumed40}, trail50=${sawTrail50}, info100=${sawInfo100}`,
  );

  const displayed = progressEvents.map(downloadProgress);
  const rounded = downloadProgress({
    stage: 'map', progressPercent: 100, bytesWritten: 996, bytesExpected: 1000,
  });
  recordTest(
    'La descarga diferencia transferencia, verificación y guardado sin completar antes de tiempo',
    displayed.some(p => p.percent === 40 && p.step === 'Paso 1 de 3') &&
      displayed.some(p => p.label === 'Verificando el mapa…' && p.percent === null) &&
      displayed.some(p => p.percent === 50 && p.step === 'Paso 2 de 3') &&
      displayed.some(p => p.label === 'Verificando el recorrido GPX…' && p.percent === null) &&
      displayed.some(p => p.label === 'Guardando la ruta…' && p.step === 'Paso 3 de 3') &&
      displayed.every(p => p.percent !== 100) && rounded.percent === 99,
    displayed.map(p => p.label).join(' · '),
  );

  return results;
}

// If executed directly via `npx tsx src/tests/offline_hu4.test.ts`
if (typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv.some((arg) => arg.includes('offline_hu4'))) {
  console.log('\n============================================================');
  console.log('       TREKKIN APP — SUITE DE ACEPTACIÓN HU-04 (OFFLINE)     ');
  console.log('============================================================\n');

  runOfflineAcceptanceTests().then((allResults) => {
    let failedCount = 0;
    allResults.forEach((r) => {
      const statusIcon = r.passed ? '✓ PASS' : '✗ FAIL';
      console.log(`[${statusIcon}] [${r.hu}] ${r.criterion}`);
      console.log(`        Detalle: ${r.detail}\n`);
      if (!r.passed) failedCount++;
    });

    console.log('------------------------------------------------------------');
    console.log(`Total Pruebas: ${allResults.length} | Aprobadas: ${allResults.length - failedCount} | Fallidas: ${failedCount}`);
    console.log('------------------------------------------------------------\n');

    if (failedCount > 0) {
      process.exit(1);
    } else {
      console.log('🎉 TODAS LAS PRUEBAS DE ACEPTACIÓN HU-04 PASARON AL 100%.\n');
      process.exit(0);
    }
  }).catch((err) => {
    console.error('Error fatal al ejecutar pruebas:', err);
    process.exit(1);
  });
}
