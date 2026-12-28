import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  signInWithPopup,
  GoogleAuthProvider,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword as firebaseUpdatePassword,
} from "firebase/auth";
import { auth } from "../firebase/config";
import { userProfileService } from "../database/userProfileService";
import { UserRole, UserProfile } from "../../core/domain/types";
import type { RegisterArgs } from "../../core/application/auth/RegisterUser.usecase";
import { RegisterUserUseCase } from "../../core/application/auth/RegisterUser.usecase";
import { LoginUserUseCase } from "../../core/application/auth/LoginUser.usecase";
import { LogoutUserUseCase } from "../../core/application/auth/LogoutUser.usecase";
import { UpdateUserProfileUseCase } from "../../core/application/auth/UpdateUserProfile.usecase";
import { ChangePasswordUseCase } from "../../core/application/auth/ChangePassword.usecase";
import type {
  ChangePasswordInput,
  UpdateProfileInput,
} from "../../core/domain/auth.schemas";
import { appStorage } from "../persistence/storage";

interface AuthContextType {
  currentUser: UserProfile | null;
  firebaseUser: User | null;
  loading: boolean;
  error: string | null;
  login: (email: string, pass: string) => Promise<void>;
  register: (args: RegisterArgs) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: UpdateProfileInput) => Promise<void>;
  changePassword: (data: ChangePasswordInput) => Promise<void>;
  hasRole: (allowedRoles: UserRole[]) => boolean;
  isAdmin: boolean;
  /**
   * Servicio reutilizable para HU-03…HU-10.
   * Guest = visitante sin registrar (HU-01/02 no cambian): SOLO memoria, nunca se
   * persiste en `trekkin_auth_user`. Distingue “invitado” de “sin sesión”.
   */
  isGuest: boolean;
  isAuthenticated: boolean;
  continueAsGuest: () => void;
  exitGuest: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AUTH_STORAGE_KEY = "trekkin_auth_user";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const extractRoleFromDoc = (roleValue: unknown): UserRole => {
    if (roleValue === "admin") return "admin";
    return "user";
  };

  const profileUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Wait for local storage and Firebase identity before restoring any profile.
    const storageReady = appStorage.initialize();
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      await storageReady;
      if (cancelled || auth.currentUser?.uid !== user?.uid) return;
      setFirebaseUser(user);

      // Clean up previous profile subscription if user changes
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }

      if (user) {
        setIsGuest(false);
        // Real-time synchronization with the user document in Firestore
        const unsubProfile = userProfileService.subscribeToUserProfile(
          user.uid,
          (profileDoc, fromCache) => {
            if (cancelled || auth.currentUser?.uid !== user.uid) return;
            if (fromCache && !profileDoc) {
              // Wait for a server snapshot before considering a profile missing.
              // Use only the local profile belonging to the restored Firebase user.
              const saved = appStorage.getItemSync(AUTH_STORAGE_KEY);
              let cached: UserProfile | null = null;
              try {
                cached = saved ? JSON.parse(saved) : null;
              } catch {
                // A malformed local copy cannot identify the current user.
              }
              setCurrentUser(cached?.uid === user.uid && !cached.isBlocked
                ? { ...cached, role: "user" }
                : null);
              setLoading(false);
              return;
            }
            if (profileDoc) {
              // HU-02: cuenta bloqueada → sin sesión, nunca entra a la app.
              if (profileDoc.isBlocked) {
                setError(
                  "Tu cuenta está bloqueada. Contacta al administrador.",
                );
                setCurrentUser(null);
                appStorage.removeItem(AUTH_STORAGE_KEY);
                firebaseSignOut(auth).catch(() => {});
                setLoading(false);
                return;
              }
              // Synchronize role automatically from Firestore document
              const role = extractRoleFromDoc(profileDoc.role);
              const syncedProfile: UserProfile = {
                ...profileDoc,
                role,
              };
              setIsGuest(false);
              setCurrentUser(syncedProfile);
              appStorage.setItem(
                AUTH_STORAGE_KEY,
                JSON.stringify(syncedProfile),
              );
            } else {
              // Initial user profile setup if document does not exist yet
              const initialRole = extractRoleFromDoc(undefined);
              const newProfile: UserProfile = {
                uid: user.uid,
                email: user.email || "",
                displayName:
                  user.displayName || user.email?.split("@")[0] || "Senderista",
                username: user.email ? user.email.split("@")[0] : "senderista",
                summitsCount: 0,
                gpsAccuracy: "±2.4m Preciso",
                role: initialRole,
                isBlocked: false,
                createdAt: Date.now(),
              };
              userProfileService.createUserProfile(newProfile).catch((err) => {
                console.warn(
                  "Initial profile write in Firestore warning:",
                  err,
                );
              });
              setIsGuest(false);
              setCurrentUser(newProfile);
              appStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newProfile));
            }
            setLoading(false);
          },
          (err) => {
            console.warn(
              "Firestore user profile sync warning (offline or fallback):",
              err,
            );
            setLoading(false);
          },
        );

        profileUnsubRef.current = unsubProfile;
      } else {
        setCurrentUser(null);
        appStorage.removeItem(AUTH_STORAGE_KEY);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
    };
  }, []);

  const login = async (email: string, pass: string) => {
    setError(null);
    try {
      // HU-02: delega al caso de uso (valida LoginSchema, chequea isBlocked, sincroniza rol).
      const profile = await LoginUserUseCase(
        { email, password: pass },
        {
          signIn: async (signInEmail, signInPass) => {
            const cred = await signInWithEmailAndPassword(
              auth,
              signInEmail,
              signInPass,
            );
            return {
              uid: cred.user.uid,
              email: cred.user.email || signInEmail,
            };
          },
          getProfile: async (uid) => {
            const docFound = await userProfileService.getUserProfile(uid);
            if (!docFound) return null;
            return {
              ...docFound,
              role: extractRoleFromDoc(docFound.role),
            };
          },
          createProfile: (fresh) => userProfileService.createUserProfile(fresh),
          saveSession: (synced) =>
            appStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(synced)),
        },
      );
      setCurrentUser(profile);
      setIsGuest(false);
    } catch (err: any) {
      if (isNetworkError(err)) {
        setError(
          "Sin conexión. No se pudo verificar tu sesión. Reintenta con red.",
        );
      } else {
        const blockerMsg = String(err?.message || "");
        const zodMsg = err?.issues?.[0]?.message as string | undefined;
        setError(
          zodMsg ??
            (blockerMsg.includes("bloqueada")
              ? blockerMsg
              : "Credenciales inválidas. Verifica tu correo y contraseña."),
        );
      }
      throw err;
    }
  };

  const register = async (args: RegisterArgs) => {
    setError(null);
    try {
      // HU-01: delega al caso de uso (valida RegisterSchema, rol 'user' automático).
      await RegisterUserUseCase(args, {
        createAuthAccount: async (registerEmail, registerPass) => {
          const cred = await createUserWithEmailAndPassword(
            auth,
            registerEmail,
            registerPass,
          );
          return { uid: cred.user.uid };
        },
        createProfile: (newProfile) =>
          userProfileService.createUserProfile(newProfile),
      });
      // HU-01 C6: sin auto-sesión — Firebase auto-loguea al crear cuenta, lo revertimos
      // para redirigir a login. La vista muestra el mensaje de éxito y cambia de modo.
      try {
        await firebaseSignOut(auth);
      } catch {
        // ignore offline
      }
      setCurrentUser(null);
      await appStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (err: any) {
      if (isNetworkError(err)) {
        const message =
          "Sin conexión. No se pudo crear la cuenta. Reintenta con red.";
        setError(message);
        throw new Error(message);
      }
      const zodMsg = err?.issues?.[0]?.message as string | undefined;
      const code = String(err?.code || "");
      const friendly = code.includes("email-already-in-use")
        ? "Este correo ya está registrado. Inicia sesión."
        : code.includes("weak-password")
          ? "La contraseña es muy débil. Usa al menos 8 caracteres."
          : code.includes("invalid-email")
            ? "Introduce un correo electrónico válido."
            : undefined;
      const message =
        zodMsg ??
        friendly ??
        err?.message ??
        "No se pudo crear la cuenta. Verifica tus datos.";
      setError(message);
      throw new Error(message);
    }
  };

  const loginWithGoogle = async () => {
    setError(null);
    try {
      // Lazy import keeps Node/tsx unit tests free of react-native Flow syntax.
      const { Platform } = await import("react-native");
      if (Platform.OS !== "web") {
        const message =
          "El inicio de sesión con Google solo está disponible en web.";
        setError(message);
        throw new Error(message);
      }

      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Synchronize role and profile directly from Firestore document
      const existingDoc = await userProfileService.getUserProfile(user.uid);
      if (existingDoc) {
        if (existingDoc.isBlocked) {
          await firebaseSignOut(auth).catch(() => {});
          setCurrentUser(null);
          await appStorage.removeItem(AUTH_STORAGE_KEY);
          const message =
            "Tu cuenta está bloqueada. Contacta al administrador.";
          setError(message);
          throw new Error(message);
        }
        const role = extractRoleFromDoc(existingDoc.role);
        const resolvedAvatarUrl = user.photoURL || existingDoc.avatarUrl;
        const syncedProfile: UserProfile = {
          ...existingDoc,
          displayName: user.displayName || existingDoc.displayName,
          ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
          role,
        };
        try {
          await userProfileService.updateUserProfile(user.uid, {
            displayName: syncedProfile.displayName,
            ...(resolvedAvatarUrl ? { avatarUrl: resolvedAvatarUrl } : {}),
          });
        } catch {
          // offline
        }
        setCurrentUser(syncedProfile);
        setIsGuest(false);
        appStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(syncedProfile));
      } else {
        const initialRole = extractRoleFromDoc(undefined);
        const newProfile: UserProfile = {
          uid: user.uid,
          email: user.email || "",
          displayName: user.displayName || "Senderista",
          username: user.email ? user.email.split("@")[0] : "senderista",
          ...(user.photoURL ? { avatarUrl: user.photoURL } : {}),
          summitsCount: 0,
          gpsAccuracy: "±2.4m Preciso",
          role: initialRole,
          isBlocked: false,
          createdAt: Date.now(),
        };
        try {
          await userProfileService.createUserProfile(newProfile);
        } catch {
          // offline
        }
        setCurrentUser(newProfile);
        setIsGuest(false);
        appStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newProfile));
      }
    } catch (err: any) {
      const message =
        err?.message || "No se pudo iniciar sesión con Google.";
      setError(message);
      throw new Error(message);
    }
  };

  const logout = async () => {
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
    // HU-02 C10: cierre seguro vía caso de uso (signOut Firebase + limpia sesión local).
    await LogoutUserUseCase({
      signOut: async () => {
        try {
          await firebaseSignOut(auth);
        } catch {
          // ignore offline — el usecase igual limpia la sesión local en finally
        }
      },
      clearSession: () => appStorage.removeItem(AUTH_STORAGE_KEY),
    });
    setCurrentUser(null);
    setIsGuest(false);
  };

  const hasRole = (allowedRoles: UserRole[]): boolean => {
    if (!currentUser) return false;
    return allowedRoles.includes(currentUser.role);
  };

  /** HU-03 (scaffold): entra como invitado sin crear sesión (solo memoria). */
  const continueAsGuest = () => {
    setError(null);
    setIsGuest(true);
  };

  /** Vuelve a AuthView (HU-01/02). No toca la sesión persistida. */
  const exitGuest = () => {
    setIsGuest(false);
  };

  const updateProfile = async (data: UpdateProfileInput) => {
    if (!currentUser) {
      throw new Error("No hay una sesión activa para modificar.");
    }
    setError(null);
    try {
      const updated = await UpdateUserProfileUseCase(
        currentUser.uid,
        data,
        currentUser,
        {
          updateProfileInDb: async (uid, updates) => {
            await userProfileService.updateUserProfile(uid, updates);
          },
          saveSession: async (synced) => {
            await appStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(synced));
          },
        }
      );
      setCurrentUser(updated);
    } catch (err: any) {
      const msg = err?.issues?.[0]?.message || err?.message || "Error al actualizar perfil";
      setError(msg);
      throw err;
    }
  };

  const changePassword = async (data: ChangePasswordInput) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !activeUser.email) {
      const message = "No hay una sesión activa con correo y contraseña.";
      setError(message);
      throw new Error(message);
    }
    const hasProviderList = activeUser.providerData.length > 0;
    const usesPasswordProvider = activeUser.providerData.some(
      (p) => p.providerId === "password",
    );
    if (hasProviderList && !usesPasswordProvider) {
      const message =
        "Tu cuenta usa un proveedor externo y no tiene contraseña local.";
      setError(message);
      throw new Error(message);
    }
    setError(null);
    try {
      await ChangePasswordUseCase(data, {
        reauthenticate: async (currentPassword) => {
          const credential = EmailAuthProvider.credential(
            activeUser.email!,
            currentPassword,
          );
          await reauthenticateWithCredential(activeUser, credential);
        },
        updatePassword: async (newPassword) => {
          await firebaseUpdatePassword(activeUser, newPassword);
        },
        isNetworkError,
      });
    } catch (err: any) {
      const zodMsg = err?.issues?.[0]?.message as string | undefined;
      const msg =
        zodMsg ?? err?.message ?? "No se pudo actualizar la contraseña.";
      setError(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  const isAuthenticated = currentUser !== null;

  const isAdmin = currentUser?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        loading,
        error,
        login,
        register,
        loginWithGoogle,
        logout,
        updateProfile,
        changePassword,
        hasRole,
        isAdmin,
        isGuest,
        isAuthenticated,
        continueAsGuest,
        exitGuest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

/** Fallbacks locales SOLO ante fallos de conectividad, nunca ante credenciales inválidas (HU-02). */
export const isNetworkError = (err: any): boolean => {
  const code = String(err?.code || "").toLowerCase();
  const msg = String(err?.message || "").toLowerCase();
  return (
    code.includes("network") ||
    code.includes("timeout") ||
    code.includes("unavailable") ||
    code.includes("deadline") ||
    code.includes("offline") ||
    msg.includes("network") ||
    msg.includes("offline") ||
    msg.includes("failed to fetch") ||
    msg.includes("load failed")
  );
};
