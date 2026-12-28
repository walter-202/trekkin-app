import { calculateTrackDistanceKm } from '../../../core/domain/calculations';
import type { PlannedPoint } from '../../../core/domain/plan';
import type { RouteDifficulty } from '../../../core/domain/types';

export const difficultyLabels: Record<RouteDifficulty, string> = {
  facil: 'Fácil',
  moderado: 'Moderado',
  dificil: 'Difícil',
  experto: 'Experto',
};

export function planDistance(points: PlannedPoint[]): string {
  const km = calculateTrackDistanceKm(points);
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(2).replace('.', ',')} km`;
}

export function coordinateText(point: PlannedPoint) {
  return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
}
