import React from "react";
import { ActivityIndicator, View, StyleSheet, Text } from "react-native";
import { ArrowRight } from "lucide-react-native";
import { AndeanTheme } from "../../theme";
import { ActionSurface } from "./ActionSurface";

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
  const isDisabled = disabled || loading;
  const isPrimary = variant === "primary";
  return (
    <ActionSurface
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed, hovered }) => [
        styles.base,
        styles[variant],
        hovered && (isPrimary ? styles.hoverPrimary : styles.hoverOutline),
        pressed && (isPrimary ? styles.pressedPrimary : styles.pressed),
        disabled && !loading && styles.disabled,
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon}
        <Text style={[styles.text, styles[`${variant}Text` as const]]}>
          {title}
        </Text>
        {isPrimary && !icon && (
          <ArrowRight size={17} color={AndeanTheme.colors.white} />
        )}
      </View>
      {loading && (
        <ActivityIndicator
          style={StyleSheet.absoluteFill}
          color={isPrimary ? AndeanTheme.colors.white : AndeanTheme.colors.cta}
          size="small"
        />
      )}
    </ActionSurface>
  );
};

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: AndeanTheme.borderRadius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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
  content: {
    maxWidth: "100%",
    flexDirection: "row",
    gap: AndeanTheme.spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  hidden: { opacity: 0 },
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
