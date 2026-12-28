import {
  RouteFiltersSchema,
  type RouteFilters,
} from "../../domain/route.schemas";
import type { RouteModel } from "../../domain/types";

/**
 * HU-03 C3/C4 — Buscar/filtrar rutas publicadas según criterios.
 * Puro: valida filtros con Zod y filtra en memoria sobre el catálogo
 * publicado (evita índices compuestos en Firestore).
 */
export interface SearchRoutesPorts {
  listPublished: () => Promise<RouteModel[]>;
}

// La consulta no altera el texto original de los nombres geográficos.
function searchKey(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function matchesTexto(route: RouteModel, words: string[]): boolean {
  if (!words.length) return true;
  const haystack = searchKey(
    [
      route.title,
      route.description,
      route.region,
      route.startPoint?.name,
      route.endPoint?.name,
      route.creatorName,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

function matchesDistanceRange(
  distanceKm: number,
  range: RouteFilters["distanceRange"],
): boolean {
  if (range === "short") return distanceKm < 10;
  if (range === "medium") return distanceKm >= 10 && distanceKm <= 25;
  if (range === "long") return distanceKm > 25;
  return true;
}

function matchesDurationRange(
  durationMinutes: number,
  range: RouteFilters["durationRange"],
): boolean {
  if (range === "short") return durationMinutes <= 120;
  if (range === "medium")
    return durationMinutes > 120 && durationMinutes <= 360;
  if (range === "long") return durationMinutes > 360;
  return true;
}

export async function SearchRoutesUseCase(
  rawFilters: Partial<RouteFilters>,
  ports: SearchRoutesPorts,
): Promise<RouteModel[]> {
  const filters = RouteFiltersSchema.parse(rawFilters);
  return filterPublishedRoutes(await ports.listPublished(), filters);
}

/** Aplica los mismos criterios a las páginas ya descargadas, sin nueva lectura. */
export function filterPublishedRoutes(
  all: readonly RouteModel[],
  filters: RouteFilters,
): RouteModel[] {
  const words = searchKey(filters.texto).split(/\s+/).filter(Boolean);
  const region = searchKey(filters.region ?? "");

  return all.filter((route) => {
    if (route.status !== "published") return false;
    if (filters.dificultad && route.difficulty !== filters.dificultad)
      return false;
    if (!matchesDistanceRange(route.distanceKm, filters.distanceRange))
      return false;
    if (!matchesDurationRange(route.durationMinutes, filters.durationRange))
      return false;
    if (
      filters.distanciaMinKm !== undefined &&
      route.distanceKm < filters.distanciaMinKm
    )
      return false;
    if (
      filters.distanciaMaxKm !== undefined &&
      route.distanceKm > filters.distanciaMaxKm
    )
      return false;
    if (region && !searchKey(route.region ?? "").includes(region)) return false;
    if (filters.modalidad && route.modality !== filters.modalidad) return false;
    if (!matchesTexto(route, words)) return false;
    return true;
  });
}
