import type {
  LocationCallback,
  LocationOptions,
  LocationSubscription,
} from "expo-location";

/**
 * Expo's web observer and the browser assign independent watch ids. Keep the
 * browser id alongside its callback, including across heading watches/resumes.
 * Foreground permission is managed by locationService before subscribing.
 */
export async function watchForeground(
  _options: LocationOptions,
  onPosition: LocationCallback,
  onError?: () => void,
  geo: Pick<Geolocation, "watchPosition" | "clearWatch"> = navigator.geolocation,
): Promise<LocationSubscription> {
  let active = true;
  const id = geo.watchPosition(
    ({ coords, timestamp }) => {
      if (!active) return;
      onPosition({
        timestamp,
        coords: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          altitude: coords.altitude,
          heading: coords.heading,
          accuracy: coords.accuracy,
          speed: coords.speed,
          altitudeAccuracy: coords.altitudeAccuracy,
        },
      });
    },
    (error) => {
      if (active && error.code === error.PERMISSION_DENIED) onError?.();
    },
    { enableHighAccuracy: true, maximumAge: 0 },
  );
  return {
    remove() {
      if (!active) return;
      active = false;
      geo.clearWatch(id);
    },
  };
}
