import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { AndeanTheme } from "../../theme";

/** Isolíneas ornamentales de las cabeceras de identidad. */
export function Contour() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={styles.art}>
      <Svg width="100%" height="100%" viewBox="0 0 300 200" preserveAspectRatio="xMaxYMid slice">
        {Array.from({ length: 14 }, (_, index) => (
          <Path key={index} d="M 20 280 C 15 165 160 245 136 132 S 228 65 215 -30"
            transform={`translate(${index * 12 - 12} ${index * 5 - 50})`}
            fill="none" stroke={AndeanTheme.colors.primaryLight} strokeWidth={1} />
        ))}
      </Svg>
    </View>
  );
}
const styles = StyleSheet.create({
  art: { ...StyleSheet.absoluteFill, overflow: "hidden", opacity: 0.14 },
});
