import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Checkpoint, CheckpointCategory } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;

export const checkpointCategoryLabels: Record<CheckpointCategory, string> = {
  agua: "Agua",
  camping: "Camping",
  peligro: "Peligro",
  vista: "Vista",
  descanso: "Descanso",
  flora_fauna: "Flora y fauna",
  refugio: "Refugio",
};

export function formatCheckpointCategory(category: CheckpointCategory): string {
  return checkpointCategoryLabels[category] ?? category.replace("_", " ");
}

interface CheckpointTimelineProps {
  checkpoints: Checkpoint[];
  emptyMessage?: string;
}

/**
 * Ordered trail sequence for route waypoints: numbered markers connect
 * consecutive stops from trailhead to destination with clean category pills.
 */
export function CheckpointTimeline({
  checkpoints,
  emptyMessage = "No hay puntos registrados para esta ruta.",
}: CheckpointTimelineProps) {
  if (checkpoints.length === 0) {
    return <Text style={styles.empty}>{emptyMessage}</Text>;
  }

  return (
    <View style={styles.list}>
      {checkpoints.map((cp, index) => {
        const isLast = index === checkpoints.length - 1;
        const isDanger = cp.category === "peligro";
        const categoryLabel = formatCheckpointCategory(cp.category);

        return (
          <View
            key={cp.id}
            style={styles.item}
            accessible
            accessibilityLabel={[
              `Punto ${index + 1}`,
              cp.name,
              categoryLabel,
              cp.notes,
            ]
              .filter(Boolean)
              .join(". ")}
          >
            <View style={styles.rail}>
              <View style={[styles.node, isDanger && styles.nodeDanger]}>
                <Text style={[styles.nodeText, isDanger && styles.nodeTextDanger]}>
                  {index + 1}
                </Text>
              </View>
              {!isLast ? <View style={styles.connector} /> : null}
            </View>
            <View style={[styles.content, !isLast && styles.contentSpaced]}>
              <View style={styles.header}>
                <Text style={styles.name}>{cp.name}</Text>
                <View style={[styles.pill, isDanger && styles.pillDanger]}>
                  <Text
                    style={[styles.pillText, isDanger && styles.pillTextDanger]}
                  >
                    {categoryLabel}
                  </Text>
                </View>
              </View>
              {cp.notes ? <Text style={styles.notes}>{cp.notes}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  empty: {
    color: colors.inkSecondary,
    fontSize: sizes.md,
    lineHeight: 22,
  },
  item: {
    flexDirection: "row",
    gap: spacing.md,
  },
  rail: {
    width: 28,
    alignItems: "center",
  },
  node: {
    width: 26,
    height: 26,
    borderRadius: borderRadius.full,
    backgroundColor: colors.successBg,
    borderWidth: 1.5,
    borderColor: colors.successBorder,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  nodeDanger: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
  },
  nodeText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.cta,
    fontVariant: ["tabular-nums"],
  },
  nodeTextDanger: {
    color: colors.warningText,
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: 18,
    backgroundColor: colors.fieldBorder,
    marginVertical: 4,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 5,
    paddingBottom: 4,
  },
  contentSpaced: {
    paddingBottom: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  name: {
    fontSize: sizes.md,
    fontWeight: "700",
    color: colors.ink,
    flexShrink: 1,
  },
  pill: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillDanger: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.fieldLabel,
  },
  pillTextDanger: {
    color: colors.warningText,
  },
  notes: {
    color: colors.inkSecondary,
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 620,
  },
});
