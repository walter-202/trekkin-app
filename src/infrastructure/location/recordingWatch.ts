import type { LiveActivity } from "../../core/domain/activity";
import {
  locationService,
  type BackgroundAccess,
  type GpsPosition,
  type LocationAccuracyOptions,
  type LocationWatch,
} from "./locationService";

export type WatchIntent = "start" | "restore" | "enable-background";
export interface RecordingWatchState {
  watch: LocationWatch | null;
  watchStarting: boolean;
  backgroundWatchActive: boolean;
  approximateLocation: boolean;
  backgroundWatchError: string | null;
  backgroundAccess: BackgroundAccess;
  startWatch: (options?: LocationAccuracyOptions, intent?: WatchIntent) => Promise<boolean>;
  stopWatch: (discard?: LiveActivity) => void;
}

type WatchSession = RecordingWatchState & {
  live: LiveActivity | null;
  recordPoint: (point: GpsPosition) => Promise<void>;
  restoreLiveSession: (refreshTrack?: boolean) => Promise<boolean>;
};

/** One physical subscription per active session, shared across screen remounts. */
export function createRecordingWatch(
  get: () => WatchSession,
  set: (patch: Partial<RecordingWatchState>) => void,
): RecordingWatchState {
  let generation = 0;
  let pending: Promise<boolean> | null = null;
  const idle = {
    watch: null,
    watchStarting: false,
    backgroundWatchActive: false,
    approximateLocation: false,
    backgroundWatchError: null,
    backgroundAccess: "unavailable" as const,
  };

  function stopWatch(discard?: LiveActivity) {
    generation += 1;
    pending = null;
    const { watch } = get();
    set(idle);
    if (watch) locationService.stopWatching(watch);
    void locationService.stopBackgroundWatching?.(discard);
  }

  async function attach(
    session: LiveActivity,
    options: LocationAccuracyOptions | undefined,
    intent: WatchIntent,
    token: number,
  ): Promise<boolean> {
    const active = () =>
      token === generation &&
      session.id === get().live?.id &&
      session.userId === get().live?.userId &&
      get().live?.phase === "in_progress";
    if (get().watch) {
      const ready = await locationService.foregroundReady();
      if (!active()) return false;
      if (!ready) {
        stopWatch();
        return false;
      }
    } else {
      const sub = await locationService.startWatching(
        (point) => {
          if (active()) void get().recordPoint(point);
        },
        options,
        intent !== "restore",
        () => {
          if (active()) stopWatch();
        },
        () => {
          if (active()) void get().restoreLiveSession(true).catch(() => {
            if (active()) set({ backgroundWatchError: "No se pudo guardar el lote GPS. Reintenta." });
          });
        },
        () => {
          if (active()) set({
            backgroundWatchActive: false,
            backgroundWatchError: "Se interrumpió el registro en segundo plano. Reintenta.",
          });
        },
      );
      if (!active()) {
        if (sub) locationService.stopWatching(sub);
        return false;
      }
      if (!sub) {
        stopWatch();
        return false;
      }
      set({ watch: sub });
    }

    let access = await locationService.backgroundAccess();
    if (!active()) return false;
    if (intent === "enable-background" && access === "permission") {
      await locationService.requestBackgroundPermission();
      if (!active()) return false;
      access = await locationService.backgroundAccess();
      if (!active()) return false;
    }
    const approximateLocation = await locationService.hasApproximateLocation();
    if (!active()) return false;
    const enabled =
      access === "granted" &&
      (await locationService.startBackgroundWatching(options, !!get().backgroundWatchError, session));
    if (!active()) return false;
    if (!enabled) {
      // An OS registration may outlive this JS process. Check it even when the
      // in-memory flag is false, without removing the foreground subscription.
      await locationService.stopBackgroundWatching();
      if (!active()) return false;
    }
    set({
      approximateLocation,
      backgroundAccess: access,
      backgroundWatchActive: enabled,
      backgroundWatchError:
        !enabled && access === "granted"
          ? "No se pudo activar el GPS en segundo plano."
          : null,
    });
    return true;
  }

  return {
    ...idle,
    stopWatch,
    startWatch(options, intent = "start") {
      const { live } = get();
      if (live?.phase !== "in_progress") return Promise.resolve(false);
      if (pending) return pending;
      const token = generation;
      set({ watchStarting: true });
      pending = attach(live, options, intent, token).finally(() => {
        if (token === generation) {
          pending = null;
          set({ watchStarting: false });
        }
      });
      return pending;
    },
  };
}
