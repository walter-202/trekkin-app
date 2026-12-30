import { DraftConflict, duplicateDraft } from '../../core/domain/draftVersion';
import { create, type StoreApi } from 'zustand';
import type { PlannedPoint, RoutePlan } from '../../core/domain/plan';
import type { Coordinates, RouteModel } from '../../core/domain/types';
import { CoordinatesSchema } from '../../core/domain/activity.schemas';
import { appStorage } from './storage';
import { routeService } from '../database/routeService';
import { InitializePlanUseCase } from '../../core/application/plan/InitializePlan.usecase';
import { SetPlanPointsUseCase } from '../../core/application/plan/SetPlanPoints.usecase';
import { SaveDraftUseCase } from '../../core/application/plan/SaveDraft.usecase';
import { ListDraftsUseCase } from '../../core/application/plan/ListDrafts.usecase';
import { GetDraftUseCase } from '../../core/application/plan/GetDraft.usecase';
import { UpdatePlanUseCase } from '../../core/application/plan/UpdatePlan.usecase';
import { ConfirmStartPointUseCase } from '../../core/application/plan/ConfirmStartPoint.usecase';
import { MarkReadyForGpsUseCase } from '../../core/application/plan/MarkReadyForGps.usecase';

/**
 * HU-07 — Estado de planificación (zustand) con autosave local.
 * El plan completo se guarda en AsyncStorage (clave trekking_plan_autosave)
 * para no perder la información al salir (T5). Firestore se sincroniza
 * según corresponda a través de los casos de uso.
 */
const AUTOSAVE_KEY = 'trekking_plan_autosave';
const MAX_UNDO_HISTORY = 10;
export const MAX_WAYPOINTS = 5000;

// Keep rapid edits, cloud acknowledgements and resets in the same order on slow devices.
let pendingWrite = Promise.resolve();
function enqueueWrite(write: () => Promise<void>) {
  const job = pendingWrite.then(write);
  pendingWrite = job.catch(() => undefined);
  return job;
}
function saveLocalPlan(plan: LocalPlan): Promise<void> {
  return enqueueWrite(() => appStorage.setItemStrict(AUTOSAVE_KEY, JSON.stringify(plan)));
}

async function loadLocalPlan(): Promise<RoutePlan | null> {
  await pendingWrite;
  return appStorage.getItem(AUTOSAVE_KEY).then((raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as RoutePlan;
    } catch {
      return null;
    }
  });
}

type LocalPlan = RoutePlan & { pendingCreate?: boolean; hasEdits?: boolean };

export function hasPendingPlanChanges(plan: LocalPlan): boolean {
  return Boolean(
    plan.pendingCreate || plan.hasEdits ||
      (!plan.id && (plan.title || plan.startPoint || plan.endPoint || plan.waypoints.length))
  );
}

type PlanEdits = Partial<Pick<RoutePlan, 'title' | 'difficulty' | 'description' | 'weather' | 'terrainType' | 'waypoints' | 'startPoint' | 'endPoint'>>;

function guardedUpdate(plan: LocalPlan) {
  return (id: string, patch: Partial<RouteModel>) =>
    routeService.updateDraft(id, plan.creatorId, plan.remoteUpdatedAt ?? plan.updatedAt, patch);
}

interface PlanState {
  conflict: RouteModel | null;
  dismissConflict: () => void;
  resolveConflict: (choice: 'copy' | 'cloud') => Promise<boolean>;
  plan: LocalPlan | null;
  drafts: RouteModel[];
  isLoading: boolean;
  saving: boolean;
  error: string | null;
  lastSavedAt: number | null;
  initializePlan: (uid: string, creatorName: string, forceNew?: boolean) => Promise<void>;
  newDraftPlan: (uid: string, creatorName: string) => Promise<boolean>;
  setPoints: (start: PlannedPoint, end: PlannedPoint) => Promise<boolean>;
  setPlanMeta: (updates: PlanEdits) => void;
  waypointHistory: Coordinates[][];
  addWaypoint: (point: Coordinates, index?: number) => void;
  removeWaypoint: (index: number) => void;
  undoWaypointEdit: () => void;
  undoLastWaypoint: () => void;
  clearWaypoints: () => void;
  moveWaypoint: (index: number, coord: Coordinates) => void;
  saveDraft: () => Promise<boolean>;
  listDrafts: (uid: string) => Promise<void>;
  loadDraft: (id: string, uid: string) => Promise<boolean>;
  updatePlan: () => Promise<boolean>;
  confirmStart: (start: PlannedPoint) => Promise<boolean>;
  markReadyForGps: () => Promise<boolean>;
  clearPlan: () => Promise<void>;
  clearError: () => void;
}

// The undo stack lives only in memory. Reuse immutable point arrays, never persist
// old coordinates in the draft or roll back unrelated fields such as title or start.
function editLocalPlan(
  set: StoreApi<PlanState>['setState'],
  get: StoreApi<PlanState>['getState'],
  updates: PlanEdits,
  undo = false,
) {
  const { plan, saving, waypointHistory } = get();
  if (!plan || saving) return;
  let history = waypointHistory;
  if (updates.waypoints) {
    if (undo) history = waypointHistory.slice(0, -1);
    else if (updates.startPoint || updates.endPoint) history = []; // Imported track
    else history = [...waypointHistory, plan.waypoints].slice(-MAX_UNDO_HISTORY);
  }
  const changedStart = updates.startPoint && (
    updates.startPoint.lat !== plan.startPoint?.lat || updates.startPoint.lng !== plan.startPoint?.lng
  );
  const next: LocalPlan = {
    ...plan, ...updates, hasEdits: true,
    ...(changedStart ? { startPointConfirmed: false, status: 'planning' as const } : {}),
    updatedAt: Date.now(),
  };
  void saveLocalPlan(next).catch(() => {
    if (get().plan === next) {
      set({ error: 'No se guardaron los últimos cambios en el dispositivo. Guarda el borrador antes de salir.' });
    }
  });
  set({ plan: next, waypointHistory: history, error: null, lastSavedAt: null });
}

export const usePlanStore = create<PlanState>((set, get) => ({
  plan: null,
  waypointHistory: [],
  conflict: null,
  dismissConflict: () => set({ conflict: null }),
  resolveConflict: async (choice) => {
    const { conflict, plan, saving } = get();
    if (
      saving ||
      !conflict ||
      !plan ||
      plan.creatorId !== conflict.creatorId ||
      plan.id !== conflict.id
    )
      return false;
    set({ saving: true });
    if (choice === 'copy') {
      const copy = { ...duplicateDraft(plan), hasEdits: true, pendingCreate: false };
      try {
        await saveLocalPlan(copy);
      } catch {
        set({ saving: false, conflict: null, error: 'No se pudo crear la copia local.' });
        return false;
      }
      set({ waypointHistory: [], plan: copy, conflict: null, error: null, saving: false });
      return get().saveDraft();
    }
    try {
      const fresh = await GetDraftUseCase(
        { id: plan.id, uid: plan.creatorId },
        { getDraft: routeService.getLatestDraft, loadLocalPlan: async () => null }
      );
      await saveLocalPlan(fresh);
      set({ waypointHistory: [], plan: fresh, conflict: null, error: null, saving: false });
      return true;
    } catch {
      set({
        error: 'No se pudo abrir la versión remota. Se conservaron tus cambios.',
        saving: false,
        conflict: null,
      });
      return false;
    }
  },
  drafts: [],
  isLoading: false,
  saving: false,
  error: null,
  lastSavedAt: null,

  initializePlan: async (uid, creatorName, forceNew = false) => {
    set({ isLoading: true, error: null });
    try {
      const plan = await InitializePlanUseCase({ uid, creatorName, forceNew }, { loadLocalPlan });
      set({ waypointHistory: [], plan, conflict: null, isLoading: false, lastSavedAt: null });
    } catch (err: any) {
      set({ error: err?.message ?? 'Error al iniciar la planificación', isLoading: false });
    }
  },

  newDraftPlan: async (uid, creatorName) => {
    try {
      const plan = await InitializePlanUseCase({ uid, creatorName, forceNew: true }, { loadLocalPlan });
      await saveLocalPlan(plan);
      set({ waypointHistory: [], plan, conflict: null, error: null, lastSavedAt: null });
      return true;
    } catch {
      set({ error: 'No se pudo guardar el nuevo borrador en el dispositivo. Revisa el espacio disponible.' });
      return false;
    }
  },

  setPoints: async (start, end) => {
    const plan = get().plan;
    if (!plan) return false;
    set({ saving: true, error: null });
    try {
      const updated = await SetPlanPointsUseCase({ plan, start, end }, { saveLocalPlan });
      set({ plan: updated, saving: false });
      return true;
    } catch (err: any) {
      set({ error: err?.message ?? 'No se pudieron guardar los puntos', saving: false });
      return false;
    }
  },

  setPlanMeta: (updates) => editLocalPlan(set, get, updates),

  addWaypoint: (point, index) => {
    const points = get().plan?.waypoints;
    if (!points || points.length >= MAX_WAYPOINTS) return;
    const at = index ?? points.length;
    if (!Number.isInteger(at) || at < 0 || at > points.length) return;
    const parsed = CoordinatesSchema.safeParse(point);
    if (!parsed.success) return;
    const next = points.slice();
    next.splice(at, 0, parsed.data);
    get().setPlanMeta({ waypoints: next });
  },

  removeWaypoint: (index) => {
    const points = get().plan?.waypoints;
    if (!Number.isInteger(index) || !points?.[index]) return;
    get().setPlanMeta({ waypoints: points.filter((_, i) => i !== index) });
  },

  undoWaypointEdit: () => {
    const previous = get().waypointHistory.at(-1);
    if (previous) editLocalPlan(set, get, { waypoints: previous }, true);
  },

  undoLastWaypoint: () => {
    const plan = get().plan;
    if (plan?.waypoints.length) get().removeWaypoint(plan.waypoints.length - 1);
  },

  clearWaypoints: () => {
    if (get().plan?.waypoints.length) get().setPlanMeta({ waypoints: [] });
  },

  moveWaypoint: (index, coord) => {
    const plan = get().plan;
    if (!Number.isInteger(index) || !plan?.waypoints[index] || !CoordinatesSchema.safeParse(coord).success) return;
    const current = plan.waypoints[index];
    if (current.lat === coord.lat && current.lng === coord.lng) return;
    get().setPlanMeta({
      waypoints: plan.waypoints.map((wp, i) =>
        i === index ? { lat: coord.lat, lng: coord.lng } : wp
      ),
    });
  },

  saveDraft: async () => {
    const plan = get().plan;
    if (!plan || get().saving) return false;
    set({ saving: true, error: null });
    try {
      let syncFailed = false;
      let conflict: RouteModel | null = null;
      const saved = await SaveDraftUseCase(
        { plan, defaultTitle: 'Nueva ruta' },
        {
          saveDraft: routeService.createDraft,
          // Preserve the generated id if the app closes before the first sync.
          saveLocalPlan: (value) => saveLocalPlan({ ...value, pendingCreate: true }),
          onRemoteError: (error) => {
            syncFailed = true;
            if (error instanceof DraftConflict) conflict = error.cloud;
          },
        }
      );
      const local = {
        ...saved,
        remoteUpdatedAt: syncFailed ? undefined : saved.updatedAt,
        pendingCreate: syncFailed,
        hasEdits: syncFailed,
      };
      await saveLocalPlan(local);
      if (syncFailed) {
        set({
          plan: local,
          conflict,
          saving: false,
          error: 'Borrador local pendiente de sincronización. Vuelve a guardar para reintentar.',
        });
        return false;
      }
      set({ plan: local, saving: false, lastSavedAt: Date.now() });
      return true;
    } catch (err: any) {
      set({ error: err?.message ?? 'Error al guardar el borrador', saving: false });
      return false;
    }
  },

  listDrafts: async (uid) => {
    set({ isLoading: true, error: null });
    try {
      const drafts = await ListDraftsUseCase(uid, { listDrafts: routeService.listUserDrafts });
      set({ drafts, isLoading: false });
    } catch (err: any) {
      set({ error: err?.message ?? 'No se pudieron cargar los borradores', isLoading: false });
    }
  },

  loadDraft: async (id, uid) => {
    set({ isLoading: true, error: null });
    try {
      const plan = await GetDraftUseCase(
        { uid, id },
        { getDraft: routeService.getRoute, loadLocalPlan }
      );
      set({ waypointHistory: [], plan, conflict: null, isLoading: false });
      return true;
    } catch (err: any) {
      set({ error: err?.message ?? 'No se pudo abrir el borrador', isLoading: false });
      return false;
    }
  },

  updatePlan: async () => {
    const plan = get().plan;
    if (!plan) return false;
    if (plan.pendingCreate) return get().saveDraft();
    set({ saving: true, error: null });
    try {
      const snapshot: LocalPlan = { ...plan, hasEdits: false };
      const updated = await UpdatePlanUseCase(snapshot, {
        updateDraft: guardedUpdate(plan),
        saveLocalPlan,
      });
      set({ plan: updated, saving: false, lastSavedAt: Date.now() });
      return true;
    } catch (err: any) {
      if (err instanceof DraftConflict) set({ conflict: err.cloud });
      set({ error: err?.message ?? 'No se pudo actualizar la planificación', saving: false });
      return false;
    }
  },

  confirmStart: async (start) => {
    const plan = get().plan;
    if (!plan) return false;
    set({ saving: true, error: null });
    try {
      const updated = await ConfirmStartPointUseCase(
        { plan, start },
        { updateDraft: guardedUpdate(plan), saveLocalPlan }
      );
      set({ plan: updated, saving: false, lastSavedAt: Date.now() });
      return true;
    } catch (err: any) {
      if (err instanceof DraftConflict) set({ conflict: err.cloud });
      set({ error: err?.message ?? 'No se pudo confirmar el punto de inicio', saving: false });
      return false;
    }
  },

  markReadyForGps: async () => {
    const plan = get().plan;
    if (!plan) return false;
    set({ saving: true, error: null });
    try {
      const updated = await MarkReadyForGpsUseCase(plan, {
        updateDraft: guardedUpdate(plan),
        saveLocalPlan,
      });
      set({ plan: updated, saving: false, lastSavedAt: Date.now() });
      return true;
    } catch (err: any) {
      if (err instanceof DraftConflict) set({ conflict: err.cloud });
      set({ error: err?.message ?? 'No se pudo preparar la ruta para grabación', saving: false });
      return false;
    }
  },

  clearPlan: async () => {
    set({ waypointHistory: [], plan: null, conflict: null, error: null, lastSavedAt: null });
    await enqueueWrite(() => appStorage.removeItem(AUTOSAVE_KEY));
  },

  clearError: () => set({ error: null }),
}));