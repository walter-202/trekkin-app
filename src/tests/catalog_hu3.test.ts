import assert from "node:assert/strict";
import { ListPublishedRoutesUseCase } from "../core/application/explore/ListPublishedRoutes.usecase";
import {
  ListPublishedRoutesPaginatedUseCase,
  mergePublishedRoutePages,
} from "../core/application/explore/ListPublishedRoutesPaginated.usecase";
import { SearchRoutesUseCase } from "../core/application/explore/SearchRoutes.usecase";
import { RouteFiltersSchema } from "../core/domain/route.schemas";
import {
  formatModalityLabel,
  parseOptionalRoutePreview,
} from "../core/domain/routeCatalog";
import { buildRoutePreview } from "../core/domain/routePreview";
import type { RouteModel } from "../core/domain/types";

function route(id: string, createdAt: number, title: string): RouteModel {
  return {
    id,
    title,
    description: `Description for ${title}`,
    region: "La Paz",
    startPoint: { name: `Start ${title}`, lat: -16.5, lng: -68.15 },
    endPoint: { name: `End ${title}`, lat: -16.51, lng: -68.14 },
    distanceKm: 5,
    durationMinutes: 120,
    difficulty: "moderado",
    modality: "acompañado",
    status: "published",
    isPrivate: false,
    creatorId: "guide-1",
    creatorName: "Guide",
    waypoints: [],
    checkpoints: [],
    photos: [],
    createdAt,
    updatedAt: createdAt,
  };
}

const oldest = route("oldest", 1, "Valle Antiguo");
const sameDateSecond = route("b-route", 2, "Bosque");
const sameDateFirst = route("a-route", 2, "Amanecer");
const unordered = [oldest, sameDateSecond, sameDateFirst];

async function main(): Promise<void> {
  const sorted = await ListPublishedRoutesUseCase({
    listPublished: async () => unordered,
  });
  assert.deepEqual(sorted.map((item) => item.id), ["a-route", "b-route", "oldest"]);

  const searched = await SearchRoutesUseCase(
    { texto: "start amanecer", dificultad: "moderado" },
    { listPublished: async () => sorted },
  );
  assert.deepEqual(searched.map((item) => item.id), ["a-route"]);

  const canyon = { ...route("canon", 3, "Cañón del Valle de las Ánimas"), region: "Potosí" };
  const hidden = { ...canyon, id: "borrador", status: "draft" as const };
  const accented = await SearchRoutesUseCase(
    { texto: "  ANIMAS    canon  ", region: "potosi" },
    { listPublished: async () => [hidden, canyon, oldest] },
  );
  assert.deepEqual(accented, [canyon], "Busca sin acentos ni mayúsculas, conservando el nombre original");
  assert.deepEqual(
    await SearchRoutesUseCase(
      { texto: "va\u0301lle" }, { listPublished: async () => [oldest] },
    ),
    [oldest],
    "Acepta acentos combinados en la consulta",
  );

  const receivedCursors: unknown[] = [];
  const firstPage = await ListPublishedRoutesPaginatedUseCase(
    2,
    undefined,
    {
      listPublishedPage: async (pageSize, cursor) => {
        assert.equal(pageSize, 2);
        receivedCursors.push(cursor);
        return {
          routes: [sameDateSecond, sameDateFirst],
          lastVisible: "cursor-page-1",
          hasMore: true,
        };
      },
    },
  );
  assert.deepEqual(firstPage.routes.map((item) => item.id), ["a-route", "b-route"]);
  assert.equal(firstPage.hasMore, true);

  const secondPage = await ListPublishedRoutesPaginatedUseCase(
    2,
    firstPage.lastVisible,
    {
      listPublishedPage: async (_pageSize, cursor) => {
        receivedCursors.push(cursor);
        return { routes: [oldest], lastVisible: "cursor-page-2", hasMore: false };
      },
    },
  );
  assert.deepEqual(receivedCursors, [undefined, "cursor-page-1"]);
  assert.deepEqual(secondPage.routes.map((item) => item.id), ["oldest"]);
  assert.equal(secondPage.hasMore, false);
  assert.deepEqual(
    mergePublishedRoutePages([sameDateFirst, sameDateSecond], [sameDateSecond, oldest]).map(
      (item) => item.id,
    ),
    ["a-route", "b-route", "oldest"],
  );

  assert.equal(parseOptionalRoutePreview(undefined), undefined);
  const preview = buildRoutePreview([
    { lat: -16.5, lng: -68.15 },
    { lat: -16.51, lng: -68.14 },
  ]);
  assert.deepEqual(parseOptionalRoutePreview(preview), preview);
  assert.throws(() => parseOptionalRoutePreview({ ...preview, pointCount: 3 }));

  // RF-07 — etiqueta de modalidad sugerida para la tarjeta resumen.
  assert.equal(formatModalityLabel("solo"), "Solo");
  assert.equal(formatModalityLabel("acompañado"), "Acompañado");
  assert.equal(formatModalityLabel(undefined), "Modalidad no especificada");
  assert.equal(formatModalityLabel("grupal"), "Modalidad no especificada");

  // HU-13 — filtros avanzados combinables por distancia y duración.
  const catalogForRanges: RouteModel[] = [
    { ...route("short-quick", 1, "Sendero Corto"), distanceKm: 9.9, durationMinutes: 120, difficulty: "facil" },
    { ...route("medium-edge-low", 2, "Cumbre Media"), distanceKm: 10, durationMinutes: 121, difficulty: "moderado" },
    { ...route("medium-edge-high", 3, "Valle Medio"), distanceKm: 25, durationMinutes: 360, difficulty: "dificil" },
    { ...route("long-epic", 4, "Travesía Larga"), distanceKm: 25.1, durationMinutes: 361, difficulty: "dificil" },
  ];

  const byDistShort = await SearchRoutesUseCase({ distanceRange: "short" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDistShort.map((item) => item.id), ["short-quick"]);

  const byDistMedium = await SearchRoutesUseCase({ distanceRange: "medium" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDistMedium.map((item) => item.id), ["medium-edge-low", "medium-edge-high"]);

  const byDistLong = await SearchRoutesUseCase({ distanceRange: "long" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDistLong.map((item) => item.id), ["long-epic"]);

  const byDurShort = await SearchRoutesUseCase({ durationRange: "short" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDurShort.map((item) => item.id), ["short-quick"]);

  const byDurMedium = await SearchRoutesUseCase({ durationRange: "medium" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDurMedium.map((item) => item.id), ["medium-edge-low", "medium-edge-high"]);

  const byDurLong = await SearchRoutesUseCase({ durationRange: "long" }, { listPublished: async () => catalogForRanges });
  assert.deepEqual(byDurLong.map((item) => item.id), ["long-epic"]);

  const combined = await SearchRoutesUseCase(
    {
      texto: "valle",
      dificultad: "dificil",
      distanceRange: "medium",
      durationRange: "medium",
    },
    { listPublished: async () => catalogForRanges },
  );
  assert.deepEqual(combined.map((item) => item.id), ["medium-edge-high"]);

  const conflicting = await SearchRoutesUseCase(
    {
      texto: "valle",
      dificultad: "facil",
      distanceRange: "medium",
      durationRange: "medium",
    },
    { listPublished: async () => catalogForRanges },
  );
  assert.deepEqual(conflicting, []);

  assert.equal(RouteFiltersSchema.parse({}).distanceRange, "all");
  assert.equal(RouteFiltersSchema.parse({}).durationRange, "all");
  assert.throws(() => RouteFiltersSchema.parse({ distanceRange: "ultra" }));
  assert.throws(() => RouteFiltersSchema.parse({ durationRange: "brief" }));

  console.log("HU-03/HU-13 catalog: stable ordering, loaded-set search, pagination ports, advanced range filters and legacy previews passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
