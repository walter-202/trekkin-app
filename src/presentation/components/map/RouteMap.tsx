import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { RefreshCw } from "lucide-react-native";
import { TrekMap } from "./TrekMap";
import { LocalVectorMap } from "./OfflineRouteMap";
import type { TrekMapProps } from "./TrekMap.types";
import { latLngToWorldPoint, type GeoPoint } from "./mercator";
import { splitTrackSegments } from "../../../core/domain/trackFormats";
import { AndeanTheme as theme } from "../../theme";

export type MapStatus = "loading" | "online" | "offline" | "trace";
type Props = TrekMapProps & { onStatus?: (state: MapStatus) => void };
const { colors, mapPalette } = theme;
const W = 320;
const H = 154;

// The geometry is a schematic, not an offline basemap. Keep aspect ratio and GPS breaks.
function Trace({ track, trail, currentLocation, start, end }: TrekMapProps) {
  const drawing = useMemo(() => {
    const guide = splitTrackSegments(trail ?? []);
    const recorded = splitTrackSegments(track ?? []);
    const first = start ?? trail?.[0] ?? track?.[0];
    const last = currentLocation ?? track?.at(-1) ?? end ?? trail?.at(-1);
    const world = (point: GeoPoint) => latLngToWorldPoint(point.lat, point.lng, 18);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    const include = (point: GeoPoint) => {
      const { x, y } = world(point);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    };
    trail?.forEach(include);
    track?.forEach(include);
    if (first) include(first);
    if (last) include(last);
    const scale = Math.min((W - 42) / Math.max(1, right - left), (H - 32) / Math.max(1, bottom - top));
    const project = (point: GeoPoint) => {
      const { x, y } = world(point);
      return { cx: W / 2 + (x - (left + right) / 2) * scale, cy: H / 2 + (y - (top + bottom) / 2) * scale };
    };
    const line = (segments: GeoPoint[][]) => segments.map(segment =>
      segment.map((point, i) => {
        const { cx, cy } = project(point);
        return (i === 0 ? "M" : "L") + cx.toFixed(1) + " " + cy.toFixed(1);
      }).join("")
    ).join("");
    return { guide: line(guide), track: line(recorded), first: first && project(first), last: last && project(last) };
  }, [track, trail, currentLocation, start, end]);
  return (
    <View style={styles.plot} accessible accessibilityLabel="Esquema del recorrido sin mapa base">
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        <Path d="M0 38H320M0 77H320M0 116H320M40 0V154M100 0V154M160 0V154M220 0V154M280 0V154"
          stroke={mapPalette.offlineTransportation} fill="none" />
        {!!drawing.guide && <Path d={drawing.guide} stroke={colors.primaryLight} strokeWidth={3} fill="none" />}
        {!!drawing.track && <Path d={drawing.track} stroke={colors.trackOrange} strokeWidth={3} fill="none" />}
        {drawing.first && <Circle {...drawing.first} r={5} fill={colors.primaryLight} stroke={colors.white} strokeWidth={2} />}
        {drawing.last && <Circle {...drawing.last} r={6} fill={currentLocation ? mapPalette.userPuck : colors.trackOrange} stroke={colors.white} strokeWidth={2} />}
      </Svg>
    </View>
  );
}

/** A failed map request must not interrupt GPS, hide its samples or imply local coverage. */
function RenderAttempt({ onStatus, ...props }: Props) {
  const [status, setStatus] = useState<MapStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const localFallback = status === "trace" && Boolean(props.offlinePackPath);
  useEffect(() => {
    if (localFallback) return;
    onStatus?.(status);
    if (status !== "loading") return;
    const timer = setTimeout(() => setStatus("trace"), 12000);
    return () => clearTimeout(timer);
  }, [status, onStatus, localFallback]);
  if (localFallback) return <LocalVectorMap {...props} onStatus={onStatus} />;
  return (
    <View style={[styles.frame, { height: props.height ?? 280 }]}>
      {status === "trace" ? (
        <>
          <Trace {...props} />
          <View style={styles.caption}>
            <Text style={styles.text} accessibilityLiveRegion="polite">Sin mapa base</Text>
            <Pressable
              onPress={() => { setAttempt(n => n + 1); setStatus("loading"); }}
              accessibilityRole="button" accessibilityLabel="Reintentar cargar el mapa"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <RefreshCw size={15} color={colors.primaryLight} />
              <Text style={styles.link}>Reintentar</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <TrekMap {...props} key={attempt} onMapReady={local => setStatus(local ? "offline" : "online")}
          onMapError={() => setStatus("trace")}>
          {props.children}
          {status === "loading" && (
            <View style={styles.loading} pointerEvents="none">
              <ActivityIndicator color={colors.primaryLight} />
              <Text style={styles.text}>Cargando mapa…</Text>
            </View>
          )}
        </TrekMap>
      )}
    </View>
  );
}

export function RouteMap(props: Props) {
  // Only remount when switching between online and a different offline pack;
  // online mapTheme switches update in-place via TrekMap.setStyle.
  return <RenderAttempt key={props.offlinePackPath ?? "online"} {...props} />;
}

const styles = StyleSheet.create({
  frame: { width: "100%", backgroundColor: mapPalette.offlineBackground, borderRadius: theme.borderRadius.lg, overflow: "hidden" },
  plot: { flex: 1, minHeight: 0 },
  caption: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, backgroundColor: colors.backgroundSecondary },
  loading: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: mapPalette.offlineBackground },
  text: { flexShrink: 1, fontSize: 13, color: colors.text, fontWeight: "600" },
  action: { flexDirection: "row", gap: 6, alignItems: "center", marginLeft: "auto", paddingHorizontal: 4, minHeight: theme.touchTarget },
  link: { color: colors.primaryLight, fontWeight: "700", fontSize: 13 },
  pressed: { opacity: 0.7 },
});
