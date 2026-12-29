import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { RouteMap } from "../../components/map/RouteMap";
import { AndeanTheme as theme } from "../../theme";
import type { useActivityMap } from "./useActivityMap";

type Props = Omit<React.ComponentProps<typeof RouteMap>, "offlinePackPath"> & {
  source: ReturnType<typeof useActivityMap>;
};

/** Do not request an online basemap until the local package lookup finishes. */
export function ActivityMap({ source, ...props }: Props) {
  if (!source.checking) return <RouteMap {...props} offlinePackPath={source.map?.path} />;
  return (
    <View style={[styles.placeholder, { height: props.height }]}>
      <ActivityIndicator color={theme.colors.primaryLight} />
      <Text accessibilityLiveRegion="polite" style={styles.hint}>Comprobando mapa guardado…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    width: "100%",
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.mapPalette.offlineBackground,
    justifyContent: "center",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  hint: { color: theme.colors.text, fontSize: theme.typography.sizes.sm },
});
