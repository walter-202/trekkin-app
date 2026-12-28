import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { AndeanTheme as theme } from "../../theme";
import { useReducedMotion } from "./useReducedMotion";

const easeOut = cubicBezier(0.23, 1, 0.32, 1);

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}

/** Never swap the subtree when the system motion preference changes. */
export function FadeSlideIn({
  children,
  delay = 0,
  duration = theme.motion.reveal,
  offset = 8,
  style,
}: FadeSlideInProps) {
  const reduced = useReducedMotion();
  const entrance = React.useMemo(
    () => ({
      animationName: {
        from: { opacity: 0, transform: [{ translateY: offset }] },
        to: { opacity: 1, transform: [{ translateY: 0 }] },
      },
      animationDuration: duration,
      animationDelay: delay,
      animationTimingFunction: easeOut,
      animationFillMode: "backwards" as const,
    }),
    [delay, duration, offset],
  );
  return (
    <Animated.View style={[style, !reduced && entrance]}>
      {children}
    </Animated.View>
  );
}

interface RotatingIconProps {
  rotated: boolean;
  children: React.ReactNode;
  duration?: number;
}

export function RotatingIcon({
  rotated,
  children,
  duration = theme.motion.feedback,
}: RotatingIconProps) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={{
        transform: [{ rotate: rotated ? "180deg" : "0deg" }],
        transitionProperty: "transform",
        transitionDuration: reduced ? 0 : duration,
        transitionTimingFunction: easeOut,
      }}
    >
      {children}
    </Animated.View>
  );
}
