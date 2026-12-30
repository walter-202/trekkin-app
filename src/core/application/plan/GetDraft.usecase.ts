import type { RouteModel } from '../../domain/types';
import type { RoutePlan } from '../../domain/plan';

/**
 * HU-07 T6 (recuperar) — Obtener un borrador por id y reconstruir RoutePlan.
 * Valida propiedad y restaura el estado de confirmación desde el autosave local.
 */

export interface GetDraftPorts {
  getDraft: (id: string) => Promise<RouteModel | null>;
  loadLocalPlan: () => Promise<RoutePlan | null>;
}

export async function GetDraftUseCase(
  args: { uid: string; id: string },
  ports: GetDraftPorts
): Promise<RoutePlan> {
  const local = await ports.loadLocalPlan();
  const ownedLocal =
    local && local.id === args.id && local.creatorId === args.uid
      ? local
      : null;

  let route: RouteModel | null = null;
  try {
    route = await ports.getDraft(args.id);
  } catch (error) {
    if (ownedLocal) return ownedLocal;
    throw error;
  }

  if (!route) {
    if (ownedLocal) return ownedLocal;
    throw new Error('El borrador no existe o ya fue eliminado.');
  }
  if (route.creatorId !== args.uid) {
    throw new Error('No tienes permiso para abrir este borrador.');
  }
  if (route.status !== 'draft') throw new Error('La ruta ya no es un borrador.');
  const sameStart =
    ownedLocal?.startPoint?.lat === route.startPoint?.lat &&
    ownedLocal?.startPoint?.lng === route.startPoint?.lng;
  if (
    ownedLocal &&
    (ownedLocal.remoteUpdatedAt === route.updatedAt ||
      (ownedLocal.remoteUpdatedAt == null && ownedLocal.updatedAt >= route.updatedAt))
  ) {
    return ownedLocal;
  }

  return {
    id: route.id,
    creatorId: route.creatorId,
    creatorName: route.creatorName,
    title: route.title,
    description: route.description === 'Planificación de nueva ruta (HU-07)' ? '' : route.description,
    terrainType: route.terrainType,
    weather: route.weather,
    status: 'planning',
    startPoint: toPlannedPoint(route.startPoint),
    endPoint: toPlannedPoint(route.endPoint),
    waypoints: route.waypoints,
    difficulty: route.difficulty,
    // El flag de confirmación es local: se conserva si coinciden el borrador y las coordenadas.
    startPointConfirmed: ownedLocal && sameStart ? ownedLocal.startPointConfirmed : false,
    createdAt: route.createdAt,
    remoteUpdatedAt: route.updatedAt,
    updatedAt: route.updatedAt,
  };
}

function toPlannedPoint(
  point: { name?: string; lat: number; lng: number; altitude?: number } | undefined
): RoutePlan['startPoint'] {
  if (!point) return null;
  return {
    lat: point.lat,
    lng: point.lng,
    name: point.name,
    ...(point.altitude != null && { altitude: point.altitude }),
  };
}
