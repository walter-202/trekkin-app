import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Clock3, Route, LocateFixed } from "lucide-react-native";
import { AndeanTheme as T } from "../../theme";
import { formatDuration, formatKm } from "../../utils/format";

interface Props {
  distance: number;
  seconds: number;
  remaining?: number;
  offRoute?: boolean;
  points?: number;
}

/** Same reading order and units while recording, in the summary and in history. */
export function ActivityMetrics({ distance, seconds, remaining, offRoute, points }: Props) {
  const items = [
    { Icon: Route, label: "Distancia", value: formatKm(distance) },
    { Icon: Clock3, label: "Tiempo", value: formatDuration(seconds) },
    ...(remaining !== undefined
      ? [{ Icon: LocateFixed, label: "Restante", value: offRoute ? "Fuera de ruta" : formatKm(remaining) }]
      : points !== undefined ? [{ Icon: LocateFixed, label: "Puntos", value: String(points) }] : []),
  ];
  return (
    <View style={s.row}>
      {items.map(({Icon, label, value}, i) => (
        <View key={label} style={[s.metric, i > 0 && s.divider]} accessible accessibilityLabel={label + ", " + value}>
          <Icon size={17} color={T.colors.primaryLight} />
          <Text adjustsFontSizeToFit numberOfLines={2} style={[s.value, value === "Fuera de ruta" && s.warning]}>{value}</Text>
          <Text style={s.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", backgroundColor: T.colors.backgroundSecondary, borderRadius: T.borderRadius.lg, paddingVertical: T.spacing.lg },
  metric: { flex: 1, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", gap: 3 },
  divider: { borderLeftWidth: 1, borderColor: T.colors.borderLight },
  value: { color: T.colors.white, fontSize: 20, fontWeight: "800", fontVariant: ["tabular-nums"], textAlign: "center", letterSpacing: -0.4 },
  label: { color: T.colors.textSecondary, fontSize: T.typography.sizes.sm, fontWeight: "600" },
  warning: { color: T.colors.warningSoft, fontSize: 13 },
});
