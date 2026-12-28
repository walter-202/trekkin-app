import type { LocationObject } from "expo-location";
import * as TaskManager from "expo-task-manager";
import type { GpsPosition } from "./locationService";

/** Stable name persisted by Expo across app process restarts. */
export const BACKGROUND_LOCATION_TASK_NAME = "trekkin-background-location";

interface BackgroundLocationTaskData {
  locations?: LocationObject[];
}

export function locationObjectToGpsPosition(location: LocationObject): GpsPosition {
  const { coords } = location;
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy ?? undefined,
    altitude: coords.altitude ?? undefined,
    heading: coords.heading != null && coords.heading >= 0 ? coords.heading : undefined,
    // iOS uses a negative speed when the reading is unknown. It is not a
    // reason to drop an otherwise valid GPS fix.
    speed: coords.speed != null && coords.speed >= 0 ? coords.speed : undefined,
    timestamp: Math.trunc(location.timestamp),
  };
}

/** Expo can call this executor without mounting React views or a signed-in UI. */
TaskManager.defineTask<BackgroundLocationTaskData>(
  BACKGROUND_LOCATION_TASK_NAME,
  async ({ data, error }) => {
    if (!error && !data?.locations?.length) return 0;
    const { useActivityStore } = await import("../persistence/useActivityStore");
    try {
      if (error) throw error;
      return await useActivityStore
        .getState()
        .recordBackgroundBatch((data?.locations ?? []).map(locationObjectToGpsPosition));
    } catch {
      useActivityStore.setState({
        backgroundWatchActive: false,
        backgroundWatchError:
          "Se interrumpió el registro en segundo plano. Revisa los permisos y reintenta.",
      });
      return 0;
    }
  },
);
