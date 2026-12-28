import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "./useReducedMotion";

const USE_NATIVE_DRIVER = Platform.OS !== "web";

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Restrained action-triggered entrance (e.g. mode switches, expanding panels,
 * route detail open). Renders immediately without motion when reduced motion is enabled.
 */
export const FadeSlideIn: React.FC<FadeSlideInProps> = ({
  children,
  delay = 0,
  duration = 220,
  offset = 8,
  style,
}) => {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, progress, reduced]);

  if (reduced) {
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [offset, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

interface RotatingIconProps {
  rotated: boolean;
  children: React.ReactNode;
  duration?: number;
}

/** Smooth 180-degree rotation for disclosure chevrons and expandable controls. */
export const RotatingIcon: React.FC<RotatingIconProps> = ({
  rotated,
  children,
  duration = 180,
}) => {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(rotated ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(rotated ? 1 : 0);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: rotated ? 1 : 0,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start();
    return () => anim.stop();
  }, [duration, progress, reduced, rotated]);

  return (
    <Animated.View
      style={{
        transform: [
          {
            rotate: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ["0deg", "180deg"],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
};
