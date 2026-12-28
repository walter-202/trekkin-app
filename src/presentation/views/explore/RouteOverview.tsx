import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Clock, Ruler, Mountain, Users } from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import { formatModalityLabel } from "../../../core/domain/routeCatalog";
import { formatDurationMinutes, formatElevation } from "../../utils/format";
import { AndeanTheme } from "../../theme";

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;

type RouteMetrics = Pick<
  RouteModel,
  "distanceKm" | "durationMinutes" | "elevationGainM" | "modality"
>;

export function RouteOverview({ route }: { route: RouteMetrics }) {
  const metrics = [
    {
      label: "Distancia",
      value: route.distanceKm.toFixed(1) + " km",
      Icon: Ruler,
    },
    {
      label: "Duración",
      value: formatDurationMinutes(route.durationMinutes),
      Icon: Clock,
    },
    {
      label: "Desnivel",
      value: formatElevation(route.elevationGainM),
      Icon: Mountain,
    },
    {
      label: "Modalidad",
      value: formatModalityLabel(route.modality),
      Icon: Users,
    },
  ];
  return (
    <View style={styles.grid}>
      {metrics.map(({ label, value, Icon }) => (
        <View
          accessible
          accessibilityLabel={label + ", " + value}
          style={styles.cell}
          key={label}
        >
          <Icon size={18} color={colors.focus} />
          <View style={styles.copy}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: colors.field,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    paddingVertical: spacing.xs,
  },
  cell: {
    flexGrow: 1,
    flexBasis: "50%",
    minWidth: 128,
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    gap: spacing.sm,
  },
  copy: { flex: 1, gap: spacing.xs },
  label: { fontSize: sizes.sm, color: colors.inkSecondary },
  value: { color: colors.ink, fontSize: sizes.md, fontWeight: "800" },
});
