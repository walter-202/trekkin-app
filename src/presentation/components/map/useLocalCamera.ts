import { useEffect, useMemo, useState } from "react";
import { Animated, PanResponder } from "react-native";
import { computeBoundingBox } from "../../../core/domain/geoBounds";
import type { Coordinates } from "../../../core/domain/types";
import { localViewport } from "../../../infrastructure/map/staticBasemap";
import type { TrekMapProps } from "./TrekMap.types";

const MIN_LEVEL = -1;
const MAX_LEVEL = 5;
type Camera = { center: Coordinates | null; level: number; following: boolean };
const home: Camera = { center: null, level: 0, following: false };

/** Gestures move the existing drawing. Only a release requests new local tiles. */
export function useLocalCamera(props: TrekMapProps, width: number, height: number) {
  const { trail, track, start, end, currentLocation, onPress, onPressCoordinate } = props;
  const [camera, setCamera] = useState<Camera>(home);
  const [picked, setPicked] = useState<Coordinates | null>(null);
  const [drag] = useState(() => new Animated.ValueXY());

  // A live position far from the trail must not shrink the downloaded route.
  const extent = useMemo(() => {
    const points = [...(trail?.length ? trail : track ?? [])];
    if (start) points.push(start);
    if (end) points.push(end);
    return computeBoundingBox(points, 0);
  }, [trail, track, start, end]);
  const { minLat, maxLat, minLng, maxLng } = extent;
  const initial = useMemo(() => {
    const latPad = Math.max(maxLat - minLat, 0.005) * 0.035;
    const lngPad = Math.max(maxLng - minLng, 0.005) * 0.035;
    return { minLat: minLat - latPad, maxLat: maxLat + latPad, minLng: minLng - lngPad, maxLng: maxLng + lngPad };
  }, [maxLat, minLat, maxLng, minLng]);
  const bounds = useMemo(() => {
    if (!camera.center) return initial;
    return localViewport(initial, width, height).frameAt(camera.center, camera.level);
  }, [initial, width, height, camera]);
  const viewport = useMemo(() => localViewport(bounds, width, height), [bounds, width, height]);
  const center = viewport.unproject(width / 2, height / 2);
  const { lat, lng } = currentLocation ?? {};
  useEffect(() => {
    if (!camera.following || lat == null || lng == null) return;
    const { x, y } = viewport.point({ lat, lng });
    // Keep GPS jitter local. Reframe only when the puck moves away from center.
    if (Math.abs(x - width / 2) > width / 6 || Math.abs(y - height / 2) > height / 6) {
      setCamera({ ...camera, center: { lat, lng } });
    }
  }, [camera, lat, lng, height, width, viewport]);

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onShouldBlockNativeResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, gesture) => drag.setValue({ x: gesture.dx, y: gesture.dy }),
    onPanResponderTerminate: () => drag.setValue({ x: 0, y: 0 }),
    onPanResponderRelease: (event, { dx, dy }) => {
      drag.setValue({ x: 0, y: 0 });
      if (Math.hypot(dx, dy) < 5) {
        const point = viewport.unproject(event.nativeEvent.locationX, event.nativeEvent.locationY);
        setPicked(point);
        onPress?.(point);
        onPressCoordinate?.(point);
        return;
      }
      const moved = viewport.unproject(width / 2 - dx, height / 2 - dy);
      setCamera(previous => ({ ...previous, center: moved, following: false }));
      setPicked(null);
    },
  }), [drag, height, width, onPress, onPressCoordinate, viewport]);

  return {
    viewport, bounds, extent, center, picked, drag, handlers: responder.panHandlers,
    level: camera.level, canZoomIn: camera.level < MAX_LEVEL, canZoomOut: camera.level > MIN_LEVEL,
    following: camera.following,
    reset() { setPicked(null); setCamera(home); },
    zoom(delta: number) {
      setPicked(null);
      setCamera(previous => ({ ...previous, center, level: Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, previous.level + delta)) }));
    },
    locate() {
      if (!currentLocation) return;
      setPicked(null);
      setCamera({ center: currentLocation, level: Math.max(1, camera.level), following: true });
    },
  };
}
