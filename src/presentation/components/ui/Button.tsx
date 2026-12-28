import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";
import { ArrowRight } from "lucide-react-native";
import { AndeanTheme } from "../../theme";
import { useReducedMotion } from "./useReducedMotion";

const USE_NATIVE_DRIVER = Platform.OS !== "web";

/**
 * CTA andino reusable (hoja clara): primaria esmeralda + variantes outline.
 * `icon` líder reemplaza la flecha (p. ej. logout/guardar); sin `icon`,
 * la primaria muestra ArrowRight. Casa: `presentation/components/ui/`.
 */
interface ButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "outline-green" | "outline-danger" | "outline-muted";
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
  icon,
  accessibilityLabel,
}) => {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();
  const pressScale = useRef(new Animated.Value(1)).current;
  const arrowNudge = useRef(new Animated.Value(0)).current;
  const isDisabled = disabled || loading;
  const isPrimary = variant === "primary";

  const animatePress = (toValue: number) => {
    if (reduced || isDisabled) return;
    Animated.spring(pressScale, {
      toValue,
      speed: 44,
      bounciness: 3,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const animateArrow = (toValue: number) => {
    if (reduced || isDisabled || !isPrimary || icon) return;
    Animated.timing(arrowNudge, {
      toValue,
      duration: 150,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: pressScale }] }}>
      <Pressable
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onHoverIn={() => {
          setHovered(true);
          animateArrow(3);
        }}
        onHoverOut={() => {
          setHovered(false);
          animateArrow(0);
        }}
        onPressIn={() => animatePress(0.985)}
        onPressOut={() => animatePress(1)}
        onPress={onPress}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.base,
          styles[variant],
          hovered && !isDisabled && (isPrimary ? styles.hoverPrimary : styles.hoverOutline),
          focused && styles.focused,
          pressed && (isPrimary ? styles.pressedPrimary : styles.pressed),
          isDisabled && styles.disabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
      >
        {loading ? (
          <ActivityIndicator
            color={
              isPrimary
                ? AndeanTheme.colors.white
                : AndeanTheme.colors.primaryDark
            }
            size="small"
          />
        ) : (
          <>
            {icon}
            <Text style={[styles.text, styles[`${variant}Text` as const]]}>
              {title}
            </Text>
            {isPrimary && !icon ? (
              <Animated.View style={{ transform: [{ translateX: arrowNudge }] }}>
                <ArrowRight size={17} color={AndeanTheme.colors.white} />
              </Animated.View>
            ) : null}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: AndeanTheme.borderRadius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: AndeanTheme.spacing.sm,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderColor: "transparent",
  },
  primary: {
    backgroundColor: AndeanTheme.colors.cta,
    shadowColor: AndeanTheme.colors.cta,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  "outline-green": {
    backgroundColor: "transparent",
    borderColor: AndeanTheme.colors.primaryDark,
  },
  "outline-danger": {
    backgroundColor: "transparent",
    borderColor: AndeanTheme.colors.errorBorder,
  },
  "outline-muted": {
    backgroundColor: "transparent",
    borderColor: AndeanTheme.colors.fieldBorder,
  },
  hoverPrimary: {
    backgroundColor: AndeanTheme.colors.ctaHover,
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  hoverOutline: {
    backgroundColor: AndeanTheme.colors.fieldHover,
  },
  pressed: {
    backgroundColor: AndeanTheme.colors.fieldBorder,
  },
  pressedPrimary: {
    backgroundColor: AndeanTheme.colors.ctaPressed,
  },
  focused: { borderColor: AndeanTheme.colors.primary },
  disabled: {
    opacity: 0.5,
  },
  text: {
    flexShrink: 1,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.25,
  },
  primaryText: {
    color: AndeanTheme.colors.white,
  },
  "outline-greenText": {
    color: AndeanTheme.colors.successText,
    letterSpacing: 0.3,
  },
  "outline-dangerText": {
    color: AndeanTheme.colors.errorText,
    letterSpacing: 0.3,
  },
  "outline-mutedText": {
    color: AndeanTheme.colors.inkSecondary,
    letterSpacing: 0.3,
  },
});
