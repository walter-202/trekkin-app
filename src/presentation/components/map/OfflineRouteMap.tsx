import React, { memo, useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path, Circle, G, ClipPath, Rect, Defs } from "react-native-svg";
import { Crosshair, LocateFixed, Minus, Plus } from "lucide-react-native";
import { isUsableOfflineBasemap, type OfflineRoute } from "../../../core/domain/offline";
import { splitTrackSegments } from "../../../core/domain/trackFormats";
import type { Coordinates } from "../../../core/domain/types";
import type { GeoBounds } from "../../../core/domain/geoBounds";
import { MAP_ATTRIBUTION } from "../../../infrastructure/map/mapStyle";
import { readStaticBasemap } from "../../../infrastructure/map/staticBasemap";
import { readLocalRange } from "../../../infrastructure/persistence/readLocalRange";
import { AndeanTheme as theme } from "../../theme";
import type { TrekMapProps } from "./TrekMap.types";
import { useLocalCamera } from "./useLocalCamera";

const { colors, mapPalette: palette } = theme;
const strokes = {
  earth: palette.offlineEarth,
  water: palette.offlineWater, landcover: palette.offlineLandcover,
  landuse: palette.offlineLanduse, transportation: palette.offlineRoads,
  roads: palette.offlineRoads, waterway: palette.offlineWater,
};
type Layers = Awaited<ReturnType<typeof readStaticBasemap>>;
type Frame = { bounds: GeoBounds; layers: Layers; extent?: GeoBounds };
type Status = "offline" | "loading" | "trace";
type Props = TrekMapProps & { onStatus?: (status: Status) => void };

const Base = memo(function Base({ layers }: { layers: Layers }) {
  return <>{layers.map(({ layer, d }, index) => {
    const line = layer === "roads" || layer === "transportation" || layer === "waterway";
    return <Path key={index} d={d} fillRule="evenodd" fill={line ? "none" : strokes[layer]}
      stroke={line ? strokes[layer] : "none"} strokeWidth={1.4} />;
  })}</>;
});

function Control({ label, icon: Icon, onPress, disabled, selected }: {
  label: string; icon: typeof Plus; onPress: () => void; disabled?: boolean; selected?: boolean;
}) {
  return <Pressable accessibilityLabel={label} accessibilityRole="button"
    accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.control, pressed && styles.pressed, disabled && styles.disabled]}>
    <Icon size={20} strokeWidth={2.4} color={selected ? colors.primaryLight : colors.text} />
  </Pressable>;
}

function useLocalTiles(path: string | undefined, bounds: GeoBounds, width: number, height: number) {
  const [frame, setFrame] = useState<Frame>();
  useEffect(() => {
    if (!path) return;
    let active = true;
    const read = (offset: number, length: number) => {
      if (!active) throw new Error("Consulta cerrada.");
      return readLocalRange(path, offset, length);
    };
    let extent: GeoBounds | undefined;
    void readStaticBasemap(read, bounds, width, height, value => { extent = value; })
      .then(layers => { if (active) setFrame({ bounds, layers, extent }); });
    return () => { active = false; };
  }, [path, bounds, width, height]);
  return frame?.bounds === bounds ? frame : undefined;
}

/** Local vector view for WebViews without a working MapLibre runtime. */
export function LocalVectorMap(props: Props) {
  const { trail, track, start, end, currentLocation, pointsOfInterest, offlinePackPath, onStatus } = props;
  const [width, setWidth] = useState(360);
  const height = Math.max(170, props.height ?? 268);
  const camera = useLocalCamera(props, width, height);
  const frame = useLocalTiles(offlinePackPath, camera.bounds, width, height);
  const { point } = camera.viewport;
  const geometry = useMemo(() => {
    const line = (points?: Coordinates[]) => splitTrackSegments(points ?? []).map(segment =>
      segment.map((p, i) => {
        const { x, y } = point(p);
        return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      }).join("")
    ).join("");
    return { trail: line(trail), track: line(track), points: pointsOfInterest?.map(point),
      start: start && point(start), end: end && point(end) };
  }, [trail, track, start, end, pointsOfInterest, point]);
  const user = currentLocation && point(currentLocation);
  const picked = camera.picked && point(camera.picked);
  const extent = frame?.extent;
  const route = camera.extent;
  const hasBase = Boolean(frame?.layers.length);
  const coversRoute = extent && route.minLat >= extent.minLat && route.maxLat <= extent.maxLat &&
    route.minLng >= extent.minLng && route.maxLng <= extent.maxLng;
  const status: Status = !offlinePackPath ? "trace" : !frame ? "loading" : hasBase && coversRoute ? "offline" : "trace";
  useEffect(() => { onStatus?.(status); }, [status, onStatus]);
  const label = status === "loading" ? "Cargando mapa…" : status === "offline" ? "Mapa local"
    : hasBase ? "Cobertura parcial" : "Sin mapa base";
  const selection = camera.picked ?? camera.center;
  const controls = props.interactive !== false;

  return (
    <View style={[styles.plot, { height }]} onLayout={event => {
      const measured = Math.round(event.nativeEvent.layout.width);
      if (measured > 32) setWidth(measured);
    }}>
      <View style={StyleSheet.absoluteFill} {...(controls ? camera.handlers : {})}
        accessible accessibilityRole="image" accessibilityLabel={props.accessibilityLabel ?? "Mapa del recorrido"}
        accessibilityHint="Arrastra para mover el mapa o toca un punto para consultar sus coordenadas.">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: camera.drag.getTranslateTransform() }]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
            <Defs><ClipPath id="viewport"><Rect width={width} height={height} /></ClipPath></Defs>
            <G clipPath="url(#viewport)">
              {frame && <Base layers={frame.layers} />}
              {!!geometry.trail && <Path d={geometry.trail} stroke={colors.background} strokeWidth={6} fill="none" />}
              {!!geometry.trail && <Path d={geometry.trail} stroke={colors.primaryLight} strokeWidth={3.5} fill="none" />}
              {!!geometry.track && <Path d={geometry.track} stroke={colors.trackOrange} strokeWidth={4} fill="none" />}
              {geometry.points?.map(({ x, y }, i) => <Circle key={i} cx={x} cy={y} r={4}
                fill={colors.primaryLight} stroke={colors.background} strokeWidth={1.5} />)}
              {geometry.start && <Circle cx={geometry.start.x} cy={geometry.start.y} r={6} fill={colors.primaryLight} stroke={colors.white} strokeWidth={2} />}
              {geometry.end && <Circle cx={geometry.end.x} cy={geometry.end.y} r={6} fill={colors.amberLight} stroke={colors.white} strokeWidth={2} />}
              {user && <Circle cx={user.x} cy={user.y} r={8} fill={palette.userPuck} stroke={palette.userPuckBorder} strokeWidth={3} />}
              {picked && <Circle cx={picked.x} cy={picked.y} r={7} fill="none" stroke={colors.white} strokeWidth={2} />}
            </G>
          </Svg>
        </Animated.View>
      </View>
      <View pointerEvents="none" style={styles.badge}>
        <Text style={styles.text} accessibilityLiveRegion="polite">{label} · {2 ** camera.level}×</Text>
      </View>
      {controls && <View style={styles.controls}>
        <Control icon={Plus} label="Acercar mapa" disabled={!camera.canZoomIn} onPress={() => camera.zoom(1)} />
        <Control icon={Minus} label="Alejar mapa" disabled={!camera.canZoomOut} onPress={() => camera.zoom(-1)} />
        <Control icon={Crosshair} label="Centrar recorrido" onPress={camera.reset} />
      </View>}
      {controls && currentLocation && <View style={styles.locate}>
        <Control icon={LocateFixed} label="Mi ubicación" selected={camera.following} onPress={camera.locate} />
      </View>}
      <View pointerEvents="none" style={styles.readout}>
        <Text style={styles.text}>{picked ? "Punto" : "Centro"} · {selection.lat.toFixed(5)}, {selection.lng.toFixed(5)}</Text>
        {hasBase && <Text style={styles.credit}>{MAP_ATTRIBUTION}</Text>}
      </View>
    </View>
  );
}

export function OfflineRouteMap({ route, onStatus }: { route: OfflineRoute; onStatus?: Props["onStatus"] }) {
  return <LocalVectorMap trail={route.trail} start={route.startPoint} end={route.endPoint}
    offlinePackPath={isUsableOfflineBasemap(route) ? route.pmtilesPath : undefined}
    pointsOfInterest={route.checkpoints} onStatus={onStatus} accessibilityLabel={"Mapa de " + route.title} />;
}

const styles = StyleSheet.create({
  plot: { backgroundColor: palette.offlineBackground, borderRadius: theme.borderRadius.lg, overflow: "hidden", width: "100%" },
  badge: { position: "absolute", left: 8, top: 8, backgroundColor: colors.overlay, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 9 },
  controls: { position: "absolute", top: 8, right: 8, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card },
  control: { width: theme.touchTarget, height: theme.touchTarget, justifyContent: "center", alignItems: "center" },
  pressed: { backgroundColor: colors.ctaPressed },
  disabled: { opacity: 0.4 },
  locate: { position: "absolute", left: 8, bottom: 56, borderRadius: 12, backgroundColor: colors.card, overflow: "hidden" },
  text: { color: colors.text, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  readout: { position: "absolute", left: 8, bottom: 8, right: 58, alignSelf: "flex-start", alignItems: "flex-start" },
  credit: { color: colors.textSecondary, fontSize: 10, backgroundColor: colors.overlay },
});
