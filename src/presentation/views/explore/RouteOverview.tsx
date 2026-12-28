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

interface RouteOverviewProps {
  route: RouteMetrics;
  layout?: "grid" | "strip";
}

export function RouteOverview({ route, layout = "grid" }: RouteOverviewProps) {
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

  if (layout === "strip") {
    return (
      <View style={styles.strip}>
        {metrics.map(({ label, value, Icon }, index) => (
          <View
            accessible
            accessibilityLabel={label + ", " + value}
            style={[styles.stripCell, index > 0 && styles.borderLeft]}
            key={label}
          >
            <View style={styles.iconBadge}>
              <Icon size={16} color={colors.cta} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.label} numberOfLines={1}>
                {label}
              </Text>
              <Text style={styles.value} numberOfLines={1}>
                {value}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.grid}>
      <View style={styles.row}>
        {metrics.slice(0, 2).map(({ label, value, Icon }, index) => (
          <View
            accessible
            accessibilityLabel={label + ", " + value}
            style={[styles.cell, index > 0 && styles.borderLeft]}
            key={label}
          >
            <View style={styles.iconBadge}>
              <Icon size={16} color={colors.cta} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.label} numberOfLines={1}>
                {label}
              </Text>
              <Text style={styles.value}>{value}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.row, styles.borderTop]}>
        {metrics.slice(2, 4).map(({ label, value, Icon }, index) => (
          <View
            accessible
            accessibilityLabel={label + ", " + value}
            style={[styles.cell, index > 0 && styles.borderLeft]}
            key={label}
          >
            <View style={styles.iconBadge}>
              <Icon size={16} color={colors.cta} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.label} numberOfLines={1}>
                {label}
              </Text>
              <Text style={styles.value}>{value}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    backgroundColor: colors.field,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
  },
  strip: {
    flexDirection: "row",
    backgroundColor: colors.field,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    overflow: "hidden",
  },
  cell: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    gap: 10,
  },
  stripCell: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    gap: 10,
  },
  borderTop: {
    borderTopWidth: 1,
    borderTopColor: colors.fieldBorder,
  },
  borderLeft: {
    borderLeftWidth: 1,
    borderLeftColor: colors.fieldBorder,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.inkSecondary,
  },
  value: {
    color: colors.ink,
    fontSize: sizes.md,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
});
