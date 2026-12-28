import React from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { AndeanTheme as theme } from "../../theme";
import { useReducedMotion } from "./useReducedMotion";

type Props = {
  label: string;
  value: number | null;
  steps?: number;
};

/** Unknown transfer size is indeterminate. Never display made-up progress. */
export function ProgressMeter({ label, value, steps }: Props) {
  const reduced = useReducedMotion();
  const max = steps ?? 100;
  const now = value === null ? null : Math.max(0, Math.min(max, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={now === null ? undefined : { min: 0, max, now }}
      style={styles.track}
    >
      {Array.from({ length: steps ?? 1 }, (_, index) => {
        const portion =
          now === null ? 0 : steps ? Number(index < now) : now / max;
        return (
          <View key={index} style={[styles.segment, !!steps && styles.step]}>
            <Animated.View
              style={[
                styles.fill,
                !!steps && styles.complete,
                {
                  transformOrigin: "left center",
                  transform: [{ scaleX: portion }],
                  transitionProperty: "transform",
                  transitionDuration: reduced ? 0 : theme.motion.reveal,
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

const { colors, spacing, borderRadius } = theme;
const styles = StyleSheet.create({
  track: { width: "100%", flexDirection: "row", gap: spacing.xs },
  segment: {
    flex: 1,
    height: 8,
    overflow: "hidden",
    borderRadius: borderRadius.full,
    backgroundColor: colors.fieldBorder,
  },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.primaryDark },
  step: { height: 4, backgroundColor: colors.borderLight },
  complete: { backgroundColor: colors.primaryLight },
});
