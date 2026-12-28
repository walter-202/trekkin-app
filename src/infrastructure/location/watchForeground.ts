import * as Location from "expo-location";

/** Native provider. Metro resolves watchForeground.web on browsers. */
export function watchForeground(
  options: Location.LocationOptions,
  onPosition: Location.LocationCallback,
  onError?: () => void,
) {
  return Location.watchPositionAsync(options, onPosition, onError);
}
