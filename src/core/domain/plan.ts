import type { Coordinates, RouteConditions, RouteDifficulty } from './types';

/**
 * Clean Architecture — Dominio Planificación (HU-07).
 * Tipos puros para el estado de una ruta en planificación (borrador).
 * Independientes de Firebase, React y librerías de mapas.
 */

export type PlanStatus = 'planning' | 'ready_for_gps';

export interface PlannedPoint {
  lat: number;
  lng: number;
  name?: string;
  altitude?: number;
}

export interface RoutePlan extends RouteConditions {
  description?: string;
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  status: PlanStatus;
  startPoint: PlannedPoint | null;
  endPoint: PlannedPoint | null;
  waypoints: Coordinates[];
  difficulty: RouteDifficulty;
  startPointConfirmed: boolean;
  createdAt: number;
  updatedAt: number;
  /** Last cloud revision acknowledged locally. Never sent as a route field. */
  remoteUpdatedAt?: number;
}