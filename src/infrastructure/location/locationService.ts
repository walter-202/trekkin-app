import { sessionKey, systemGps, watchSystemGps } from "./systemGps";
import type { LiveActivity } from "../../core/domain/activity";
import { watchForeground } from "./watchForeground";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { createSerialQueue } from "../persistence/serialQueue";
import {
  BACKGROUND_LOCATION_TASK_NAME,
  locationObjectToGpsPosition as toGpsPosition,
} from "./backgroundLocationTask";
import { AndeanTheme } from "../../presentation/theme";

/**
 * The background task is defined at module scope (required by Expo TaskManager).
 * Importing its name here also guarantees the task is registered before a
 * recording attempts to start background updates.
 */

/**
 * HU-06 — Servicio de ubicación (adaptador expo-location).
 * Único punto de acceso a la geolocalización de la app, reutilizado por la
 * actividad GPS y (hu 07) por la confirmación del punto inicial.
 * Los permisos se solicitan SOLO dentro de un contexto con justificación.
 */

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number;
  speed?: number;
  heading?: number;
  timestamp: number;
}

export interface LocationWatch {
  remove: () => void;
}

/**
 * Opciones de precisión para GPS (rescate cruz→main, HU-08, 2026-09-16).
 * Los defaults conservan el comportamiento HU-06 (Balanced, 8 m, 3 s);
 * la grabación (HU-08) pasa `Accuracy.High` + intervalos más finos.
 */
export interface LocationAccuracyOptions {
  accuracy?: Location.Accuracy;
  /** Metros mínimos entre actualizaciones (filtro anti-ruido). */
  distanceInterval?: number;
  /** Milisegundos mínimos entre actualizaciones. */
  timeInterval?: number;
}

export type BackgroundAccess = "unavailable" | "permission" | "settings" | "granted";

export interface BackgroundLocationOptions extends LocationAccuracyOptions {
  /** iOS deferred delivery threshold in milliseconds. */
  deferredUpdatesInterval?: number;
  /** iOS deferred delivery threshold in meters. */
  deferredUpdatesDistance?: number;
}

export const RECORDING_WATCH_OPTIONS: LocationAccuracyOptions = {
  accuracy: Location.Accuracy.High,
  distanceInterval: 5,
  timeInterval: 2500,
};

export const RECORDING_BACKGROUND_OPTIONS: BackgroundLocationOptions = {
  ...RECORDING_WATCH_OPTIONS,
  // Deliver without artificial delays so foreground fixes do not overtake a batch.
  deferredUpdatesInterval: 0,
  deferredUpdatesDistance: 0,
};

// Only native registration/teardown is serialized. Permission dialogs must not
// hold the location queue while the OS is waiting for the user's response.
const nativeUpdates = createSerialQueue();

export const locationService = {
  /** Pide permiso de ubicación en primer plano. Devuelve true si fue concedido. */
  async requestForegroundPermission(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === "granted";
  },

  /** ¿El permiso ya fue concedido? (sin pedirlo). */
  async hasForegroundPermission(): Promise<boolean> {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === "granted";
  },

  /** "Granted" can still mean kilometer-scale fixes on Android 12+ or iOS 14+. */
  async hasApproximateLocation(): Promise<boolean> {
    if (process.env.EXPO_OS === "web") return false;
    try {
      const { android, ios } = await Location.getForegroundPermissionsAsync();
      return android?.accuracy === "coarse" || ios?.accuracy === "reduced";
    } catch {
      return false;
    }
  },

  async foregroundReady(): Promise<boolean> {
    try {
      return (
        (await this.hasForegroundPermission()) && (await Location.hasServicesEnabledAsync())
      );
    } catch {
      return false;
    }
  },

  /** Comprueba el entorno y los permisos sin abrir ajustes ni pedir acceso. */
  async backgroundAccess(): Promise<BackgroundAccess> {
    if (process.env.EXPO_OS === "web") return "unavailable";
    try {
      if (process.env.EXPO_OS === "ios" || process.env.EXPO_OS === "android") {
        const Constants = (require("expo-constants") as typeof import("expo-constants"))
          .default;
        if (Constants.executionEnvironment === "storeClient") return "unavailable";
      }
      if (!systemGps() && !(await TaskManager.isAvailableAsync())) return "unavailable";
      if (!(await Location.isBackgroundLocationAvailableAsync())) return "unavailable";
      const permission = await Location.getBackgroundPermissionsAsync();
      if (permission.status === "granted") return "granted";
      return permission.canAskAgain === false ? "settings" : "permission";
    } catch {
      return "unavailable";
    }
  },

  /** Pide permiso de ubicación en segundo plano (foreground debe existir primero). */
  async requestBackgroundPermission(): Promise<boolean> {
    try {
      // Foreground access can expire while the user reads the explanation.
      // Never turn an Always request into a second foreground dialog.
      if (!(await this.hasForegroundPermission())) return false;
      const { status } = await Location.requestBackgroundPermissionsAsync();
      return status === "granted";
    } catch {
      return false;
    }
  },

  /** ¿El permiso de segundo plano ya fue concedido? (sin pedirlo). */
  async hasBackgroundPermission(): Promise<boolean> {
    try {
      const { status } = await Location.getBackgroundPermissionsAsync();
      return status === "granted";
    } catch {
      return false;
    }
  },

  /**
   * Obtiene la posición actual (pide permiso si aún no se concedió).
   * Devuelve null si el permiso fue denegado o no se pudo obtener la posición.
   * Si el fix en vivo falla (típico en iOS/Expo Go bajo techo), se intenta el
   * último fix conocido del OS como fallback — la frescura la juzga el caller
   * (`seedQualityCheck`, máx. 30 s).
   */
  async getCurrentPosition(
    options?: Pick<LocationAccuracyOptions, "accuracy">,
  ): Promise<GpsPosition | null> {
    if (!(await this.hasForegroundPermission())) {
      if (!(await this.requestForegroundPermission())) {
        return null;
      }
    }
    const gps = systemGps();
    if (gps) return gps.getFix().catch(() => null);
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: options?.accuracy ?? Location.Accuracy.Balanced,
      });
      return toGpsPosition(pos);
    } catch {
      try {
        const last = await Location.getLastKnownPositionAsync({});
        return last ? toGpsPosition(last) : null;
      } catch {
        return null;
      }
    }
  },

  /**
   * Inicia el seguimiento continuo de posición en primer plano.
   * Devuelve null si no hay permiso. El watch se detiene con stopWatching.
   */
  async startWatching(
    onUpdate: (position: GpsPosition) => void,
    options?: LocationAccuracyOptions,
    allowPrompt = true,
    onError?: () => void,
    onPending?: () => void,
    onServiceError?: () => void,
  ): Promise<LocationWatch | null> {
    try {
      if (!(await this.hasForegroundPermission())) {
        if (!allowPrompt || !(await this.requestForegroundPermission())) return null;
      }
      if (!(await Location.hasServicesEnabledAsync())) return null;
      const gps = systemGps();
      if (gps) return await watchSystemGps(gps, options, onUpdate, onError, onPending, onServiceError);
      const sub = await watchForeground(
        {
          accuracy: options?.accuracy ?? Location.Accuracy.Balanced,
          distanceInterval: options?.distanceInterval ?? 8,
          timeInterval: options?.timeInterval ?? 3000,
        },
        (pos) => onUpdate(toGpsPosition(pos)),
        onError,
      );
      return sub;
    } catch {
      return null;
    }
  },

  /**
   * HU-08 — Observa la orientación/brújula del dispositivo en tiempo real (0-360°).
   * Devuelve null si no hay sensor disponible o no se concedieron permisos.
   */
  async watchHeading(onHeading: (heading: number) => void): Promise<LocationWatch | null> {
    if (process.env.EXPO_OS === "web") return null;
    try {
      // Compass is optional. Only the positioning flow may prompt for access.
      if (!(await this.hasForegroundPermission())) return null;
      const sub = await Location.watchHeadingAsync((headingData) => {
        const deg =
          headingData.trueHeading >= 0 ? headingData.trueHeading : headingData.magHeading;
        if (typeof deg === "number" && !isNaN(deg)) {
          onHeading(deg);
        }
      });
      return sub;
    } catch {
      return null;
    }
  },

  /** Starting never asks for Always. TrackingView offers that action explicitly. */
  startBackgroundWatching(
    options?: BackgroundLocationOptions,
    restartFailedTask = false,
    session?: Pick<LiveActivity, "id" | "userId">,
  ): Promise<boolean> {
    return nativeUpdates(async () => {
      try {
        if ((await this.backgroundAccess()) !== "granted") return false;
        const gps = systemGps();
        if (gps) {
          if (!session) return false;
          // The system provider stops itself on failure. A repeated check
          // while the camera is visible must retain the same active service.
          return await gps.startRecording(
            sessionKey(session),
            options?.timeInterval ?? RECORDING_BACKGROUND_OPTIONS.timeInterval!,
            options?.distanceInterval ?? RECORDING_BACKGROUND_OPTIONS.distanceInterval!,
          );
        }
        if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME)) {
          if (!restartFailedTask) return true;
          // Expo can retain the registration after a provider error. A fresh
          // subscription must be created from the foreground on Android 12+.
          await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME);
        }
        await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME, {
          ...RECORDING_BACKGROUND_OPTIONS,
          ...options,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: "Grabando ruta",
            notificationBody: "Trekkin registra tu recorrido en segundo plano.",
            notificationColor: AndeanTheme.colors.primary,
            killServiceOnDestroy: false,
          },
        });
        return await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME);
      } catch {
        return false;
      }
    });
  },

  /** Also checks an existing registration after a cold launch. */
  stopBackgroundWatching(discard?: Pick<LiveActivity, "id" | "userId">): Promise<void> {
    return nativeUpdates(async () => {
      if (process.env.EXPO_OS === "web") return;
      try {
        const gps = systemGps();
        if (gps) {
          await gps.stopRecording();
          if (discard) await gps.acknowledge(sessionKey(discard), Number.MAX_SAFE_INTEGER);
          return;
        }
        if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME)) {
          await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK_NAME);
        }
      } catch {
        // A registration may have disappeared between the check and stop.
      }
    });
  },

  /** Detiene un watch activo. */
  stopWatching(watch: LocationWatch | null): void {
    if (watch) watch.remove();
  },
};
