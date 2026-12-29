import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { cubicBezier } from "react-native-reanimated";
import { AndeanTheme as theme } from "../../theme";
import { useReducedMotion } from "./useReducedMotion";

const Target = Animated.createAnimatedComponent(Pressable);
const { motion, colors } = theme;
const focusVisibleSupported =
  typeof CSS !== "undefined" && CSS.supports?.("selector(:focus-visible)");
const feedback = {
  transitionProperty: [
    "transform",
    "backgroundColor",
    "borderColor",
    "opacity",
  ],
  transitionDuration: motion.feedback,
  transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const;

type Interaction = { pressed: boolean; hovered: boolean; focused: boolean };
type Props = Omit<PressableProps, "style" | "children"> & {
  ref?: React.Ref<React.ComponentRef<typeof Pressable>>;
  style?: StyleProp<ViewStyle> | ((state: Interaction) => StyleProp<ViewStyle>);
  children: React.ReactNode | ((state: Interaction) => React.ReactNode);
  feedbackMode?: "button" | "card" | "color";
  dark?: boolean;
};

/** One interactive target. The visual state always follows the current input. */
export function ActionSurface({
  style,
  children,
  disabled,
  feedbackMode = "button",
  dark,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  ...rest
}: Props) {
  const reduced = useReducedMotion();
  const [focused, focus] = useState(false);
  const [hovered, hover] = useState(false);
  const [pressed, press] = useState(false);
  useEffect(() => {
    if (disabled) {
      press(false);
      hover(false);
    }
  }, [disabled]);
  const state = {
    pressed: pressed && !disabled,
    hovered: hovered && !disabled,
    focused,
  };
  const card = feedbackMode === "card";
  return (
    <Target
      // React Native Web maps individual ARIA attributes, not accessibilityState.
      {...(Platform.OS === "web" && {
        "aria-checked": rest.accessibilityState?.checked,
        "aria-expanded": rest.accessibilityState?.expanded,
        "aria-selected": rest.accessibilityState?.selected,
        "aria-busy": rest.accessibilityState?.busy,
      })}
      {...rest}
      disabled={disabled}
      onFocus={(e) => {
        // Keep programmatic focus after navigation without drawing a keyboard ring after a tap.
        const target = e.currentTarget;
        focus(
          !focusVisibleSupported ||
            !(target instanceof Element) ||
            target.matches(":focus-visible"),
        );
        onFocus?.(e);
      }}
      onBlur={(e) => {
        focus(false);
        press(false);
        onBlur?.(e);
      }}
      onHoverIn={(e) => {
        hover(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        hover(false);
        onHoverOut?.(e);
      }}
      onPressIn={(e) => {
        press(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press(false);
        onPressOut?.(e);
      }}
      style={[
        typeof style === "function" ? style(state) : style,
        focused && !disabled && styles.focus,
        focused && !disabled && dark && styles.darkFocus,
        !reduced && feedback,
        !reduced &&
          feedbackMode !== "color" && {
            transform: [
              {
                translateY:
                  card && state.hovered && !state.pressed ? -motion.lift : 0,
              },
              {
                scale: state.pressed
                  ? card
                    ? motion.cardScale
                    : motion.pressScale
                  : 1,
              },
            ],
          },
      ]}
    >
      {typeof children === "function" ? children(state) : children}
    </Target>
  );
}

const styles = StyleSheet.create({
  focus: {
    outlineColor: colors.focus,
    outlineWidth: 2,
    outlineOffset: 2,
    outlineStyle: "solid",
  },
  darkFocus: { outlineColor: colors.primaryLight },
});
