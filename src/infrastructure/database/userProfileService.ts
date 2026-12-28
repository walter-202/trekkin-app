import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  limit,
  orderBy,
  startAfter,
  documentId,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import type { AccountLogEntry, UserProfile } from '../../core/domain/types';
import { AccountLogSchema } from '../../core/domain/userManagement.schemas';
import type { UserPage, UserPageCursor } from '../../core/application/admin/ListUsers.usecase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { stripUndefined } from './sanitizeDoc';

const USERS_COLLECTION = 'users';
const ACCOUNT_LOGS_COLLECTION = 'accountLogs';

export const userProfileService = {
  /**
   * Retrieves a user profile by UID from Firestore.
   */
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const docPath = `${USERS_COLLECTION}/${uid}`;
    try {
      const docRef = doc(db, USERS_COLLECTION, uid);
      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) {
        return null;
      }
      return snapshot.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  },

  /**
   * Creates a new user profile document in Firestore.
   */
  async createUserProfile(profile: UserProfile): Promise<void> {
    const docPath = `${USERS_COLLECTION}/${profile.uid}`;
    try {
      const docRef = doc(db, USERS_COLLECTION, profile.uid);
      const cleanProfile = stripUndefined({
        ...profile,
        createdAt: profile.createdAt || Date.now(),
      }) as Record<string, unknown>;
      await setDoc(docRef, cleanProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  },

  /**
   * Updates non-restricted fields of an existing user profile.
   */
  async updateUserProfile(uid: string, updates: Partial<UserProfile>): Promise<void> {
    const docPath = `${USERS_COLLECTION}/${uid}`;
    try {
      const docRef = doc(db, USERS_COLLECTION, uid);
      // Clean undefined values
      const cleanUpdates = Object.entries(updates).reduce<Record<string, any>>((acc, [key, val]) => {
        if (val !== undefined) acc[key] = val;
        return acc;
      }, {});

      await updateDoc(docRef, cleanUpdates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  },

  /**
   * Atomically updates a user profile (role / isBlocked) and writes its
   * corresponding `accountLogs` audit entry in one Firestore `writeBatch`.
   */
  async applyAdminUserMutationWithLog(
    uid: string,
    updates: Partial<UserProfile>,
    logEntry: AccountLogEntry,
  ): Promise<void> {
    const docPath = `${USERS_COLLECTION}/${uid}`;
    const parsedLog = AccountLogSchema.parse(logEntry);
    try {
      const cleanUpdates = stripUndefined(
        updates as Record<string, unknown>,
      ) as Record<string, unknown>;
      const cleanLog = stripUndefined(
        parsedLog as Record<string, unknown>,
      ) as Record<string, unknown>;
      const batch = writeBatch(db);
      batch.update(doc(db, USERS_COLLECTION, uid), cleanUpdates);
      batch.set(doc(db, ACCOUNT_LOGS_COLLECTION, parsedLog.id), cleanLog);
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  },

  /**
   * Deletes a user profile (Admin privileged operation).
   */
  async deleteUserProfile(uid: string): Promise<void> {
    const docPath = `${USERS_COLLECTION}/${uid}`;
    try {
      const docRef = doc(db, USERS_COLLECTION, uid);
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  },

  /**
   * Real-time listener for user profile updates.
   */
  subscribeToUserProfile(
    uid: string,
    onUpdate: (profile: UserProfile | null, fromCache: boolean) => void,
    onError?: (err: unknown) => void
  ): () => void {
    const docPath = `${USERS_COLLECTION}/${uid}`;
    const docRef = doc(db, USERS_COLLECTION, uid);

    return onSnapshot(
      docRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        // A cache miss while offline does not mean that the server has no profile.
        const profile = snapshot.exists() ? snapshot.data() as UserProfile : null;
        onUpdate(profile, snapshot.metadata.fromCache);
      },
      (error) => {
        console.warn(`Firestore Error [${OperationType.GET}] on ${docPath}:`, error);
        if (onError) onError(error);
      }
    );
  },

  /**
   * Lists users (e.g. for administration, HU-10).
   */
  async listUsers(max = 50): Promise<UserProfile[]> {
    const collectionPath = USERS_COLLECTION;
    try {
      const q = query(collection(db, collectionPath), limit(max));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((d) => d.data() as UserProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
  },

  /** Lists one bounded, deterministically ordered page for HU-10. */
  async listUsersPage(args: {
    cursor: UserPageCursor | null;
    limit: number;
  }): Promise<UserPage> {
    const collectionPath = USERS_COLLECTION;
    try {
      const usersQuery = query(
        collection(db, collectionPath),
        orderBy(documentId(), 'asc'),
        ...(args.cursor ? [startAfter(args.cursor)] : []),
        limit(args.limit + 1),
      );
      const snapshot = await getDocs(usersQuery);
      const pageDocs = snapshot.docs.slice(0, args.limit);
      const lastDoc = pageDocs[pageDocs.length - 1] ?? null;
      return {
        users: pageDocs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile),
        cursor: lastDoc,
        hasMore: snapshot.docs.length > args.limit,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
  },
};
