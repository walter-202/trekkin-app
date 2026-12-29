import { assertDraftRevision } from "../../core/domain/draftVersion";
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  runTransaction,
  updateDoc,
  deleteField,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  type DocumentData,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "../firebase/config";
import type { RouteModel } from "../../core/domain/types";
import type { RoutePublicationArtifacts } from "../../core/domain/types";
import { PublishRouteUseCase, ValidateRoutePublicationUseCase } from "../../core/application/route/PublishRoute.usecase";
import { parseOptionalRoutePreview } from "../../core/domain/routeCatalog";
import { handleFirestoreError, OperationType } from "./firestoreErrors";
import { stripUndefined } from "./sanitizeDoc";

const ROUTES_COLLECTION = "routes";

function toPublishedCatalogRoute(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): RouteModel {
  const data = snapshot.data();
  const preview = parseOptionalRoutePreview(data.preview);

  return {
    ...(data as RouteModel),
    id: snapshot.id,
    preview,
    // Catalog results discard legacy full geometry and detail-only checkpoints.
    waypoints: [],
    checkpoints: [],
    photos: Array.isArray(data.photos) ? (data.photos as string[]) : [],
  };
}

function assertPageSize(pageSize: number): void {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("El tamaño de página debe ser un entero entre 1 y 100.");
  }
}

function publishedCatalogConstraints(
  pageSize: number,
  lastDoc?: unknown,
) {
  return [
    where("status", "==", "published"),
    orderBy("createdAt", "desc"),
    orderBy(documentId(), "asc"),
    ...(lastDoc
      ? [startAfter(lastDoc as QueryDocumentSnapshot<DocumentData>)]
      : []),
    limit(pageSize),
  ];
}

/**
 * HU-03 + HU-07 — Servicio Firestore `routes` (único lugar con
 * `firebase/firestore` para este módulo).
 * HU-03: catálogo público (`where status == 'published'` + get por id).
 * Filtros de texto/dificultad/distancia se aplican en cliente (usecase)
 * para evitar índices compuestos.
 * HU-07: borradores de planificación (`status == 'draft'`, solo creador).
 */
export const routeService = {
  // ---------- HU-03: catálogo público/aprobado ----------

  /**
   * Lista rutas publicadas aplicando un límite por defecto para proteger la cuota de Firestore.
   */
  async listPublishedRoutes(limitCount: number = 20): Promise<RouteModel[]> {
    try {
      assertPageSize(limitCount);
      const q = query(
        collection(db, ROUTES_COLLECTION),
        ...publishedCatalogConstraints(limitCount),
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map(toPublishedCatalogRoute);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ROUTES_COLLECTION);
    }
  },

  /**
   * Paginación por cursor para explorar el catálogo en bloques sin saturar la red ni memoria.
   */
  async listPublishedRoutesPaginated(
    pageSize: number = 20,
    lastDoc?: unknown,
  ): Promise<{ routes: RouteModel[]; lastVisible: unknown | null; hasMore: boolean }> {
    try {
      assertPageSize(pageSize);
      const q = query(
        collection(db, ROUTES_COLLECTION),
        ...publishedCatalogConstraints(pageSize + 1, lastDoc),
      );
      const snapshot = await getDocs(q);
      // Firestore can resolve a disconnected request with an empty local
      // cache. A missing cache is not evidence that no routes are published.
      if (snapshot.empty && snapshot.metadata.fromCache) {
        throw Object.assign(new Error("No cached routes"), { code: "unavailable" });
      }
      const hasMore = snapshot.docs.length > pageSize;
      const pageDocs = snapshot.docs.slice(0, pageSize);
      const lastVisible = pageDocs.at(-1) ?? null;
      return {
        routes: pageDocs.map(toPublishedCatalogRoute),
        lastVisible,
        hasMore,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, ROUTES_COLLECTION);
    }
  },

  async getRouteById(id: string): Promise<RouteModel | null> {
    const docPath = `${ROUTES_COLLECTION}/${id}`;
    try {
      const snapshot = await getDoc(doc(db, ROUTES_COLLECTION, id));
      if (!snapshot.exists()) return null;
      const data = snapshot.data();
      return {
        ...(data as RouteModel),
        id: snapshot.id,
        preview: parseOptionalRoutePreview(data.preview),
        waypoints: Array.isArray(data.waypoints) ? data.waypoints : [],
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  },

  // ---------- HU-07: borradores de planificación ----------

  async createDraft(route: RouteModel): Promise<void> {
    const ref = doc(db, ROUTES_COLLECTION, route.id);
    await runTransaction(
      db,
      async (tx) => {
        const snapshot = await tx.get(ref);
        assertDraftRevision(
          snapshot.exists() ? (snapshot.data() as RouteModel) : null,
          route.creatorId,
          null,
        );
        tx.set(ref, stripUndefined(route) as RouteModel);
      },
      { maxAttempts: 2 },
    );
  },

  /** Explicit conflict resolution requires a current server response. */
  async getLatestDraft(id: string): Promise<RouteModel | null> {
    const snapshot = await getDocFromServer(doc(db, ROUTES_COLLECTION, id));
    return snapshot.exists() ? (snapshot.data() as RouteModel) : null;
  },

  async getRoute(id: string): Promise<RouteModel | null> {
    const docPath = `${ROUTES_COLLECTION}/${id}`;
    try {
      const docRef = doc(db, ROUTES_COLLECTION, id);
      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) {
        return null;
      }
      return snapshot.data() as RouteModel;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  },

  /**
   * Lista los borradores del usuario (status 'draft') más recientes primero.
   */
  async listUserDrafts(uid: string): Promise<RouteModel[]> {
    const collectionPath = ROUTES_COLLECTION;
    try {
      const q = query(
        collection(db, collectionPath),
        where("creatorId", "==", uid),
        where("status", "==", "draft"),
        orderBy("updatedAt", "desc"),
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((d) => d.data() as RouteModel);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
  },

  /** Retry reads the latest revision. A concurrent edit requires a user choice. */
  async updateDraft(
    id: string,
    uid: string,
    expected: number,
    updates: Partial<RouteModel>,
  ): Promise<void> {
    const ref = doc(db, ROUTES_COLLECTION, id);
    await runTransaction(
      db,
      async (tx) => {
        const snapshot = await tx.get(ref);
        assertDraftRevision(
          snapshot.exists() ? (snapshot.data() as RouteModel) : null,
          uid,
          expected,
        );
        tx.update(ref, stripUndefined(updates) as DocumentData);
      },
      { maxAttempts: 2 },
    );
  },

  /** Admin publication expects both artifacts to exist at the validated Storage paths. */
  async publishRoute(
    id: string,
    artifacts: RoutePublicationArtifacts,
  ): Promise<void> {
    const validated = ValidateRoutePublicationUseCase(id, artifacts);
    const docPath = `${ROUTES_COLLECTION}/${id}`;
    const routeRef = doc(db, ROUTES_COLLECTION, id);
    let snapshot: DocumentSnapshot<DocumentData>;
    try {
      snapshot = await getDoc(routeRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
    if (!snapshot.exists()) throw new Error(`No existe la ruta ${id} para publicar.`);
    const data = snapshot.data();
    const route: RouteModel = {
      ...(data as RouteModel),
      id: snapshot.id,
      preview: parseOptionalRoutePreview(data.preview),
      waypoints: Array.isArray(data.waypoints) ? data.waypoints : [],
    };
    await PublishRouteUseCase(route, validated, {
      publish: async (_routeId, updates) => {
        try {
          await updateDoc(routeRef, {
            ...updates,
            waypoints: deleteField(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        }
      },
    });
  },

  /**
   * Elimina un borrador (solo creador mientras sea draft).
   */
  async deleteDraft(id: string): Promise<void> {
    const docPath = `${ROUTES_COLLECTION}/${id}`;
    try {
      const docRef = doc(db, ROUTES_COLLECTION, id);
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  },
};
