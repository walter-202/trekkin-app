import { SaveDraftSchema } from '../../domain/plan.schemas';
import type { RouteModel } from '../../domain/types';
import type { RoutePlan } from '../../domain/plan';

/**
 * HU-07 T4 — Guardar la planificación como borrador.
 * Convierte RoutePlan -> RouteModel{status:'draft'} y lo persiste en Firestore
 * (vía puerto) además de guardar el plan localmente (autosave T5).
 */

export interface SaveDraftPorts {
  saveDraft: (route: RouteModel) => Promise<void>;
  saveLocalPlan: (plan: RoutePlan) => Promise<void>;
  onRemoteError?: (error: unknown) => void;
}

export function makeDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function SaveDraftUseCase(
  args: { plan: RoutePlan; defaultTitle?: string },
  ports: SaveDraftPorts
): Promise<RoutePlan> {
  const plan = args.plan;
  if (!plan.startPoint || !plan.endPoint) {
    throw new Error('Debes seleccionar un punto inicial y un destino antes de guardar.');
  }

  const title =
    plan.title.trim() === '' ? (args.defaultTitle?.trim() ?? 'Borrador sin título') : plan.title;

  const parsed = SaveDraftSchema.parse({
    title,
    difficulty: plan.difficulty,
    description: plan.description,
    terrainType: plan.terrainType,
    weather: plan.weather,
    start: plan.startPoint,
    end: plan.endPoint,
  });

  const id = plan.id || makeDraftId();
  const now = Date.now();

  const route: RouteModel = {
    id,
    title: parsed.title,
    description: parsed.description ?? '',
    terrainType: parsed.terrainType,
    weather: parsed.weather,
    region: '',
    startPoint: {
      ...parsed.start,
      name: parsed.start.name ?? 'Inicio provisional',
    },
    endPoint: {
      ...parsed.end,
      name: parsed.end.name ?? 'Destino provisional',
    },
    distanceKm: 0,
    durationMinutes: 0,
    difficulty: parsed.difficulty,
    modality: 'solo',
    status: 'draft',
    isPrivate: true,
    creatorId: plan.creatorId,
    creatorName: plan.creatorName,
    waypoints: plan.waypoints,
    checkpoints: [],
    photos: [],
    createdAt: plan.createdAt || now,
    updatedAt: now,
  };

  const saved: RoutePlan = {
    ...plan,
    id,
    title: route.title,
    startPoint: { ...parsed.start },
    endPoint: { ...parsed.end },
    difficulty: parsed.difficulty,
    waypoints: route.waypoints,
    createdAt: route.createdAt,
    updatedAt: now,
  };

  // Persistir primero en local para no perder el borrador si no hay conexión.
  await ports.saveLocalPlan(saved);

  try {
    await ports.saveDraft(route);
  } catch (error) {
    if (ports.onRemoteError) {
      ports.onRemoteError(error);
      return saved;
    }
    throw new Error(
      'Borrador guardado en el dispositivo, pero sin conexión para sincronizar en la nube.',
    );
  }

  return saved;
}