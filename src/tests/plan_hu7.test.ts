/**
 * Automated Acceptance Test Suite: HU-07 — Planificar Nueva Ruta
 * Clean Architecture - Pure Domain Schemas & Application Use Cases
 *
 * Scope:
 * - T1: SaveDraftSchema — título obligatorio, dificultad válida, coordenadas
 * - T2: Rechazo de borrador sin puntos
 * - T3: Rechazo de títulos vacíos o demasiado largos
 * - T4: SaveDraftUseCase — status draft, isPrivate, draftId
 * - T5: SetPlanPointsUseCase — coordenadas válidas
 * - T6: ConfirmStartPointUseCase — confirma punto de inicio real
 * - T7: MarkReadyForGpsUseCase — bandera de preparación GPS
 * Raster tile caches are intentionally out of scope. Offline maps use the
 * canonical PMTiles + GPX bundle path instead.
 */

import {
  SaveDraftSchema,
  SetPlanPointsSchema,
  ConfirmStartPointSchema,
  DifficultySchema,
  ROUTE_DIFFICULTY_VALUES,
} from '../core/domain/plan.schemas';
import type { RoutePlan, PlannedPoint } from '../core/domain/plan';
import { buildTrekMapScene } from '../presentation/components/map/buildTrekMapScene';
import { sameWaypoint } from '../presentation/components/map/waypointHandle';
import type { RouteModel } from '../core/domain/types';
import { SaveDraftUseCase, makeDraftId } from '../core/application/plan/SaveDraft.usecase';
import { GetDraftUseCase } from '../core/application/plan/GetDraft.usecase';
import { SetPlanPointsUseCase } from '../core/application/plan/SetPlanPoints.usecase';
import { ConfirmStartPointUseCase } from '../core/application/plan/ConfirmStartPoint.usecase';
import { MarkReadyForGpsUseCase } from '../core/application/plan/MarkReadyForGps.usecase';

interface TestResult {
  id: string;
  hu: 'HU-07';
  criterion: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function recordTest(criterion: string, passed: boolean, detail: string) {
  results.push({
    id: `HU-07-${results.length + 1}`,
    hu: 'HU-07',
    criterion,
    passed,
    detail,
  });
}

function makePlan(overrides?: Partial<RoutePlan>): RoutePlan {
  return {
    id: 'test-plan-001',
    creatorId: 'uid-tester',
    creatorName: 'Tester',
    title: 'Ruta de Prueba',
    status: 'planning',
    startPoint: { lat: -16.5, lng: -68.1, name: 'Inicio' },
    endPoint: { lat: -16.4, lng: -67.9, name: 'Destino' },
    waypoints: [],
    difficulty: 'moderado',
    startPointConfirmed: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

const noopSaveLocal = async (_plan: RoutePlan): Promise<void> => {};
const noopSaveDraft = async (_route: RouteModel): Promise<void> => {};
const noopUpdateDraft = async (_id: string, _updates: Partial<RouteModel>): Promise<void> => {};

export async function runPlanAcceptanceTests(): Promise<TestResult[]> {
  // =========================================================================
  // T1: SaveDraftSchema — valid inputs accepted
  // =========================================================================
  const validDraft = {
    title: 'Camino del Inca',
    difficulty: 'dificil' as const,
    start: { lat: -16.5, lng: -68.1 },
    end: { lat: -16.4, lng: -67.9 },
  };
  const parsed = SaveDraftSchema.safeParse(validDraft);
  recordTest(
    'T1: SaveDraftSchema acepta entrada válida (título, dificultad, coordenadas)',
    parsed.success,
    parsed.success ? 'Schema validó exitosamente' : JSON.stringify(parsed),
  );

  // T1b: All difficulty values are accepted
  let allDiffOk = true;
  for (const d of ROUTE_DIFFICULTY_VALUES) {
    const r = DifficultySchema.safeParse(d);
    if (!r.success) allDiffOk = false;
  }
  recordTest(
    'T1: Todas las dificultades válidas son aceptadas (facil, moderado, dificil, experto)',
    allDiffOk,
    allDiffOk ? 'Las 4 dificultades pasan DifficultySchema' : 'Alguna dificultad falló',
  );

  // T1c: Invalid difficulty rejected
  const badDiff = DifficultySchema.safeParse('extremo');
  recordTest(
    'T1: Dificultad inválida es rechazada',
    !badDiff.success,
    !badDiff.success ? 'Dificultad "extremo" rechazada correctamente' : 'Debió rechazar',
  );

  // =========================================================================
  // T2: Rejection without start or end points
  // =========================================================================
  const planNoStart = makePlan({ startPoint: null });
  try {
    await SaveDraftUseCase(
      { plan: planNoStart },
      { saveDraft: noopSaveDraft, saveLocalPlan: noopSaveLocal },
    );
    recordTest('T2: Rechazo de borrador sin punto de inicio', false, 'No lanzó error');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    recordTest('T2: Rechazo de borrador sin punto de inicio', true, msg);
  }

  const planNoEnd = makePlan({ endPoint: null });
  try {
    await SaveDraftUseCase(
      { plan: planNoEnd },
      { saveDraft: noopSaveDraft, saveLocalPlan: noopSaveLocal },
    );
    recordTest('T2: Rechazo de borrador sin punto de destino', false, 'No lanzó error');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    recordTest('T2: Rechazo de borrador sin punto de destino', true, msg);
  }

  // =========================================================================
  // T3: Title validation
  // =========================================================================
  const emptyTitle = SaveDraftSchema.safeParse({ ...validDraft, title: '' });
  recordTest(
    'T3: Rechazo de título vacío',
    !emptyTitle.success,
    !emptyTitle.success ? 'Título vacío rechazado por Zod' : 'Debió rechazar',
  );

  const longTitle = SaveDraftSchema.safeParse({ ...validDraft, title: 'X'.repeat(201) });
  recordTest(
    'T3: Rechazo de título mayor a 200 caracteres',
    !longTitle.success,
    !longTitle.success ? 'Título de 201 chars rechazado' : 'Debió rechazar',
  );

  const maxTitle = SaveDraftSchema.safeParse({ ...validDraft, title: 'R'.repeat(200) });
  recordTest(
    'T3: Título de exactamente 200 caracteres es aceptado',
    maxTitle.success,
    maxTitle.success ? '200 chars aceptados' : 'Debió aceptar',
  );

  // =========================================================================
  // T4: SaveDraftUseCase — status, privacy, id, local-first ordering
  // =========================================================================
  const capture: { route: RouteModel | null } = { route: null };
  const saveOrder: string[] = [];
  const capturePorts = {
    saveDraft: async (route: RouteModel) => {
      saveOrder.push('remote');
      capture.route = route;
    },
    saveLocalPlan: async (_plan: RoutePlan) => {
      saveOrder.push('local');
    },
  };
  const planForSave = makePlan({ id: '' });
  const resultPlan = await SaveDraftUseCase({ plan: planForSave }, capturePorts);
  recordTest(
    'T4: SaveDraftUseCase persiste en local antes que Firestore',
    saveOrder.join(',') === 'local,remote',
    `orden: ${saveOrder.join(' -> ')}`,
  );

  let savedOfflineLocal: RoutePlan | null = null;
  let remoteWarned = false;
  await SaveDraftUseCase(
    { plan: makePlan({ id: 'draft-offline-1' }) },
    {
      saveLocalPlan: async (p) => { savedOfflineLocal = p; },
      saveDraft: async () => { throw new Error('Offline'); },
      onRemoteError: () => { remoteWarned = true; },
    },
  );
  recordTest(
    'T4: SaveDraftUseCase conserva el borrador local y avisa si Firestore falla',
    savedOfflineLocal !== null && remoteWarned,
    `localSaved=${savedOfflineLocal !== null} warned=${remoteWarned}`,
  );

  const idOk = resultPlan.id.startsWith('draft-');
  recordTest(
    'T4: SaveDraftUseCase genera draftId canónico con prefijo "draft-"',
    idOk,
    `ID generado: ${resultPlan.id}`,
  );

  const statusOk = capture.route !== null && capture.route.status === 'draft';
  recordTest(
    'T4: SaveDraftUseCase asigna status "draft"',
    statusOk,
    `status: ${capture.route?.status}`,
  );

  const privateOk = capture.route !== null && capture.route.isPrivate === true;
  recordTest(
    'T4: SaveDraftUseCase asigna isPrivate: true',
    privateOk,
    `isPrivate: ${capture.route?.isPrivate}`,
  );

  // =========================================================================
  // T5: SetPlanPointsUseCase — validates coordinates
  // =========================================================================
  const validPoints = SetPlanPointsSchema.safeParse({
    start: { lat: -16.5, lng: -68.1, name: 'A' },
    end: { lat: -16.4, lng: -67.9, name: 'B' },
  });
  recordTest(
    'T5: SetPlanPointsSchema acepta coordenadas válidas',
    validPoints.success,
    validPoints.success ? 'Inicio y destino validados' : 'Falló',
  );

  const invalidCoords = SetPlanPointsSchema.safeParse({
    start: { lat: -91, lng: -68 },
    end: { lat: -16, lng: -68 },
  });
  recordTest(
    'T5: SetPlanPointsSchema rechaza latitud fuera de rango',
    !invalidCoords.success,
    !invalidCoords.success ? 'Latitud -91 rechazada' : 'Debió rechazar',
  );

  // =========================================================================
  // T6: ConfirmStartPointUseCase — confirms real start point
  // =========================================================================
  const planForConfirm = makePlan({ startPointConfirmed: false });
  const gpsPoint: PlannedPoint = { lat: -16.501, lng: -68.102, name: 'GPS Real' };
  const confirmed = await ConfirmStartPointUseCase(
    { plan: planForConfirm, start: gpsPoint },
    { updateDraft: noopUpdateDraft, saveLocalPlan: noopSaveLocal },
  );
  recordTest(
    'T6: ConfirmStartPointUseCase marca startPointConfirmed = true',
    confirmed.startPointConfirmed === true,
    `startPointConfirmed: ${confirmed.startPointConfirmed}`,
  );
  recordTest(
    'T6: ConfirmStartPointUseCase actualiza las coordenadas del punto de inicio',
    confirmed.startPoint?.lat === gpsPoint.lat && confirmed.startPoint?.lng === gpsPoint.lng,
    `lat: ${confirmed.startPoint?.lat}, lng: ${confirmed.startPoint?.lng}`,
  );

  // =========================================================================
  // T6b: GetDraftUseCase compares updatedAt between local and remote
  const baseLocal = makePlan({ id: 'draft-sync-1', title: 'Local', updatedAt: 100, startPointConfirmed: true });
  const newerRemote: RouteModel = {
    id: 'draft-sync-1',
    title: 'Remoto más reciente',
    description: '',
    region: '',
    startPoint: { name: 'A', lat: -16.5, lng: -68.1 },
    endPoint: { name: 'B', lat: -16.4, lng: -67.9 },
    distanceKm: 0,
    durationMinutes: 0,
    difficulty: 'moderado',
    modality: 'solo',
    status: 'draft',
    isPrivate: true,
    creatorId: 'uid-tester',
    creatorName: 'Tester',
    waypoints: [],
    checkpoints: [],
    photos: [],
    createdAt: 1,
    updatedAt: 500,
  };
  const fetchedRemote = await GetDraftUseCase(
    { uid: 'uid-tester', id: 'draft-sync-1' },
    { getDraft: async () => newerRemote, loadLocalPlan: async () => baseLocal },
  );
  const fetchedLocal = await GetDraftUseCase(
    { uid: 'uid-tester', id: 'draft-sync-1' },
    { getDraft: async () => ({ ...newerRemote, updatedAt: 50 }), loadLocalPlan: async () => baseLocal },
  );
  recordTest(
    'T6: GetDraftUseCase prefiere la versión más reciente según updatedAt',
    fetchedRemote.title === 'Remoto más reciente' &&
      fetchedRemote.startPointConfirmed === true &&
      fetchedLocal.title === 'Local',
    `remote=${fetchedRemote.title} local=${fetchedLocal.title}`,
  );

  // T7: MarkReadyForGpsUseCase — ready_for_gps transition
  // =========================================================================
  const readyPlan = makePlan({ startPointConfirmed: true });
  const markedReady = await MarkReadyForGpsUseCase(readyPlan, {
    updateDraft: noopUpdateDraft,
    saveLocalPlan: noopSaveLocal,
  });
  recordTest(
    'T7: MarkReadyForGpsUseCase cambia status a "ready_for_gps"',
    markedReady.status === 'ready_for_gps',
    `status: ${markedReady.status}`,
  );

  // T7b: Fails without confirmed start point
  const notConfirmedPlan = makePlan({ startPointConfirmed: false });
  try {
    await MarkReadyForGpsUseCase(notConfirmedPlan, {
      updateDraft: noopUpdateDraft,
      saveLocalPlan: noopSaveLocal,
    });
    recordTest('T7: Rechaza MarkReady sin punto de inicio confirmado', false, 'No lanzó error');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    recordTest('T7: Rechaza MarkReady sin punto de inicio confirmado', true, msg);
  }

  // BK-041: undoLastWaypoint / clearWaypoints / moveWaypoint in usePlanStore
  const planDisk = new Map<string, string>();
  const mockStorage = {
    getItem: async (k: string) => planDisk.get(k) ?? null,
    setItemStrict: async (k: string, v: string) => { planDisk.set(k, v); },
    removeItem: async (k: string) => { planDisk.delete(k); },
  };
  require.cache[require.resolve('../infrastructure/persistence/storage')] = {
    exports: { appStorage: mockStorage },
  } as NodeJS.Module;
  let failRemote = true;
  require.cache[require.resolve('../infrastructure/database/routeService')] = {
    exports: {
      routeService: {
        createDraft: async () => {
          if (failRemote) throw new Error('offline');
        },
      },
    },
  } as NodeJS.Module;
  const { usePlanStore, hasPendingPlanChanges } =
    require('../infrastructure/persistence/usePlanStore') as typeof import('../infrastructure/persistence/usePlanStore');
  usePlanStore.setState({
    plan: makePlan({
      waypoints: [
        { lat: -16.51, lng: -68.11 },
        { lat: -16.52, lng: -68.12, altitude: 3200 },
        { lat: -16.53, lng: -68.13 },
      ],
    }),
  });
  usePlanStore.getState().moveWaypoint(1, { lat: -16.525, lng: -68.125 });
  const moved = usePlanStore.getState().plan?.waypoints[1];
  usePlanStore.getState().moveWaypoint(1, { lat: 999, lng: -68.125 }); // invalid ignored
  const afterInvalidMove = usePlanStore.getState().plan?.waypoints[1];
  usePlanStore.getState().undoLastWaypoint();
  const afterUndo = usePlanStore.getState().plan?.waypoints.length ?? -1;
  usePlanStore.getState().clearWaypoints();
  const afterClear = usePlanStore.getState().plan?.waypoints.length ?? -1;
  // Wait for the asynchronous write queue to drain before inspecting the mock disk.
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const persistedClear = JSON.parse(planDisk.get('trekking_plan_autosave')!) as RoutePlan;
  recordTest(
    'BK-041: usePlanStore soporta undoLastWaypoint, clearWaypoints y moveWaypoint con autosave',
    moved?.lat === -16.525 &&
      moved?.lng === -68.125 &&
      moved.altitude === undefined &&
      afterInvalidMove?.lat === -16.525 &&
      afterUndo === 2 &&
      afterClear === 0 &&
      persistedClear.waypoints.length === 0,
    `moved=(${moved?.lat},${moved?.lng}) afterUndo=${afterUndo} afterClear=${afterClear}`,
  );

  const store = usePlanStore.getState;
  const waypointState = () => store().plan!.waypoints;
  store().undoWaypointEdit(); // clear
  store().undoWaypointEdit(); // delete last
  store().undoWaypointEdit(); // move
  const restored = waypointState();
  recordTest(
    'BK-041: deshacer recupera un trazado con la elevación previa a la edición',
    restored.length === 3 && restored[1]?.altitude === 3200 && restored[1]?.lat === -16.52 &&
      store().waypointHistory.length === 0,
    `restored=${restored.length}`,
  );
  store().addWaypoint({ lat: -16.515, lng: -68.115 }, 1);
  const inserted = waypointState();
  store().removeWaypoint(2);
  const removed = waypointState();
  store().setPlanMeta({ title: 'Edición posterior' });
  store().undoWaypointEdit();
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const savedUndo = JSON.parse(planDisk.get('trekking_plan_autosave')!);
  recordTest(
    'BK-041: insertar y quitar por índice conserva el orden, el título y el autoguardado',
    inserted.length === 4 && inserted[1]?.lat === -16.515 && removed.length === 3 &&
      removed[2]?.lat === -16.53 && savedUndo.title === 'Edición posterior' &&
      savedUndo.waypoints[2]?.altitude === 3200 && !('waypointHistory' in savedUndo),
    `inserted=${inserted.length} removed=${removed.length}`,
  );
  const historyBefore = store().waypointHistory;
  store().moveWaypoint(0, inserted[0]);
  store().removeWaypoint(-1);
  store().addWaypoint({ lat: 99, lng: 0 });
  store().addWaypoint({ lat: 0, lng: 0 }, 10);
  usePlanStore.setState({ saving: true });
  store().undoWaypointEdit();
  store().removeWaypoint(0);
  usePlanStore.setState({ saving: false });
  recordTest(
    'BK-041: un índice inválido, posición idéntica o guardado en curso no consume el historial',
    store().waypointHistory === historyBefore && waypointState() === inserted,
    `history=${historyBefore.length}`,
  );
  for (let i = 1; i <= 12; i++) store().moveWaypoint(0, { lat: i, lng: -68 });
  const historySize = store().waypointHistory.length;
  for (let i = 0; i < 12; i++) store().undoWaypointEdit();
  const earliest = waypointState()[0]?.lat;
  store().clearWaypoints();
  await store().newDraftPlan('other-user', 'Otro senderista');
  store().undoWaypointEdit();
  recordTest(
    'BK-041: se conservan diez cambios y nunca se restauran puntos de otro borrador',
    historySize === 10 && earliest === 2 && !store().waypointHistory.length && !waypointState().length,
    `history=${historySize} earliest=${earliest}`,
  );
  const active = { index: 1, lat: -16, lng: -68 };
  const options = { editableWaypoint: active, onMoveWaypoint: () => {} };
  const marker = buildTrekMapScene(options).editableWaypoint;
  recordTest(
    'BK-041: solo se admite el arrastre del punto activo en un mapa editable',
    sameWaypoint(marker, active) && !sameWaypoint(marker, { ...active, index: 0 }) &&
      !sameWaypoint(marker, { ...active, lat: 10 }) && !sameWaypoint(marker, undefined) &&
      !buildTrekMapScene({ ...options, interactive: false }).editableWaypoint &&
      !buildTrekMapScene({ editableWaypoint: active }).editableWaypoint,
    'Transferencia de selección por MapLibre y descarte de eventos tardíos',
  );

  usePlanStore.setState({ plan: makePlan({ id: '', startPointConfirmed: true, status: 'ready_for_gps' }) });
  usePlanStore.getState().setPlanMeta({ startPoint: { lat: -16.52, lng: -68.12 } });
  const edited = usePlanStore.getState().plan;
  const first = await usePlanStore.getState().saveDraft();
  const pending = usePlanStore.getState().plan;
  failRemote = false;
  const retry = await usePlanStore.getState().updatePlan();
  const synced = usePlanStore.getState().plan;
  recordTest(
    'Mover la salida requiere confirmarla otra vez y el reintento conserva el identificador local',
    !edited?.startPointConfirmed && edited?.status === 'planning' &&
      !first && !!pending?.pendingCreate && hasPendingPlanChanges(pending) &&
      retry && synced?.id === pending.id && !hasPendingPlanChanges(synced),
    `first=${first} retry=${retry}`,
  );

  return results;
}

// If executed directly via `npx tsx src/tests/plan_hu7.test.ts`
if (typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv.some((arg) => arg.includes('plan_hu7'))) {
  console.log('\n============================================================');
  console.log('       TREKKIN APP — SUITE DE ACEPTACIÓN HU-07 (PLAN)       ');
  console.log('============================================================\n');

  runPlanAcceptanceTests().then((allResults) => {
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
      console.log('🎉 TODAS LAS PRUEBAS DE ACEPTACIÓN HU-07 PASARON AL 100%.\n');
      process.exit(0);
    }
  }).catch((err) => {
    console.error('Error fatal al ejecutar pruebas:', err);
    process.exit(1);
  });
}
