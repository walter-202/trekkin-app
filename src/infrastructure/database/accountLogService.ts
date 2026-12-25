import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase/config";
import type { AccountLogEntry } from "../../core/domain/types";
import { AccountLogSchema } from "../../core/domain/userManagement.schemas";
import { handleFirestoreError, OperationType } from "./firestoreErrors";

const LOGS_COLLECTION = "accountLogs";

/** Parse & sort valid account log docs newest-first (tolerates malformed legacy entries). */
export function mapAccountLogEntries(rawEntries: unknown[]): AccountLogEntry[] {
  const valid: AccountLogEntry[] = [];
  for (const raw of rawEntries) {
    const parsed = AccountLogSchema.safeParse(raw);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return valid.sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * HU-10 T7 — Bitácora de gestión de cuentas.
 * Única capa que importa `firebase/firestore` para el historial
 * de bloqueos, desbloqueos y cambios de rol. Solo escribe el admin.
 */
export const accountLogService = {
  /**
   * Registra una operación de administración de cuenta (bloqueo/desbloqueo/rol).
   */
  async createLog(entry: AccountLogEntry): Promise<void> {
    const parsed = AccountLogSchema.parse(entry);
    try {
      const docRef = doc(db, LOGS_COLLECTION, parsed.id);
      await setDoc(docRef, parsed);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, LOGS_COLLECTION);
    }
  },

  /**
   * Lista las últimas entradas de bitácora para un usuario (más recientes primero).
   * Si falta el índice compuesto `(userId, createdAt)`, degrada a consulta simple
   * ordenada en cliente.
   */
  async listAccountLogs(
    targetUserId: string,
    max = 30,
  ): Promise<AccountLogEntry[]> {
    const uid = targetUserId.trim();
    if (!uid) return [];
    const safeMax = Math.max(1, Math.min(100, Math.floor(max)));
    try {
      const q = query(
        collection(db, LOGS_COLLECTION),
        where("userId", "==", uid),
        orderBy("createdAt", "desc"),
        limit(safeMax),
      );
      const snapshot = await getDocs(q);
      return mapAccountLogEntries(
        snapshot.docs.map((d) => ({ ...d.data(), id: d.id })),
      );
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code ?? "")
          : "";
      const msg = error instanceof Error ? error.message : String(error ?? "");
      if (
        code === "failed-precondition" ||
        msg.toLowerCase().includes("index")
      ) {
        try {
          const fallbackQuery = query(
            collection(db, LOGS_COLLECTION),
            where("userId", "==", uid),
            limit(safeMax),
          );
          const snapshot = await getDocs(fallbackQuery);
          return mapAccountLogEntries(
            snapshot.docs.map((d) => ({ ...d.data(), id: d.id })),
          );
        } catch (fallbackError) {
          handleFirestoreError(
            fallbackError,
            OperationType.LIST,
            LOGS_COLLECTION,
          );
        }
      }
      handleFirestoreError(error, OperationType.LIST, LOGS_COLLECTION);
    }
  },
};
