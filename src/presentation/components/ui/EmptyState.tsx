import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { LucideIcon } from "lucide-react-native";
import { AndeanTheme as theme } from "../../theme";

const {
  colors: c,
  spacing: s,
  typography: { sizes },
} = theme;

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

/** A local illustration keeps guidance usable with no connection or map tiles. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
}: EmptyStateProps) {
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.scene} accessible={false} aria-hidden>
        <Svg width="100%" height="100%" viewBox="0 0 252 104">
          <Circle cx={128} cy={51} r={46} fill={c.successBg} />
          <Circle cx={67} cy={39} r={15} fill={c.warningSoft} />
          <Path
            d="M7 84L48 50L65 61L96 29L131 72L171 37L193 62L205 53L247 85Z"
            fill={c.successBorder}
          />
          <Path
            d="M30 85L83 54L108 73L150 47L178 68L195 58L230 85Z"
            fill={c.primaryLight}
          />
          <Path
            d="M7 84Q63 58 124 79Q188 54 246 84Q137 104 7 84Z"
            fill={c.successText}
          />
          <Path
            d="M115 92C86 83 178 84 143 77L129 73"
            stroke={c.warningSoft}
            strokeWidth={2.3}
            strokeLinecap="round"
            strokeDasharray="4 5"
            fill="none"
          />
          <Path
            d="M34 76L41 63L48 76H43V81H39V76ZM195 75L204 58L213 75H206V80H202V75Z"
            fill={c.cta}
          />
          <Path d="M126 72L112 52H140Z" fill={c.cta} />
          <Circle cx={126} cy={36} r={25} fill={c.cta} />
        </Svg>
        <View style={styles.icon}>
          <Icon color={c.white} size={24} strokeWidth={1.9} />
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {description && <Text style={styles.body}>{description}</Text>}
      {children && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "center",
    alignItems: "center",
    width: "100%",
    maxWidth: 420,
    gap: s.sm,
    paddingVertical: s.md,
  },
  scene: { width: "100%", maxWidth: 252, height: 104 },
  icon: { position: "absolute", top: 24, alignSelf: "center" },
  title: {
    color: c.ink,
    fontSize: sizes.lg,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  body: {
    color: c.inkSecondary,
    textAlign: "center",
    maxWidth: 330,
    fontSize: sizes.md,
    lineHeight: 22,
  },
  actions: { marginTop: s.sm, width: "100%", maxWidth: 276, gap: s.sm },
});
