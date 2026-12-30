import { ActionSurface } from "./ActionSurface";
import React, { useId, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  type TextInputProps,
} from "react-native";
import { Eye, EyeOff, AlertCircle } from "lucide-react-native";
import { AndeanTheme as theme } from "../../theme";

interface FieldProps extends Pick<
  TextInputProps,
  | "maxLength"
  | "multiline"
  | "autoComplete"
  | "returnKeyType"
  | "onSubmitEditing"
  | "editable"
  | "keyboardType"
  | "autoCapitalize"
  | "placeholder"
  | "secureTextEntry"
  | "accessibilityLabel"
> {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  icon?: React.ReactNode;
  error?: string | null;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}

export const Field: React.FC<FieldProps> = ({
  label,
  icon,
  error,
  inputRef,
  secureTextEntry = false,
  accessibilityLabel,
  ...input
}) => {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  const Toggle = visible ? EyeOff : Eye;

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.container,
          focused && styles.focus,
          error && styles.invalid,
        ]}
      >
        {icon}
        <TextInput
          {...input}
          ref={inputRef}
          style={[styles.input, input.multiline && styles.multiline]}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor={theme.colors.fieldHint}
          secureTextEntry={secureTextEntry && !visible}
          autoCorrect={false}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={error ?? undefined}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
        />
        {secureTextEntry ? (
          <ActionSurface
            disabled={input.editable === false}
            onPress={() => setVisible((v) => !v)}
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={
              visible ? `Ocultar ${label}` : `Mostrar ${label}`
            }
          >
            <Toggle
              size={19}
              color={visible ? theme.colors.cta : theme.colors.fieldIcon}
            />
          </ActionSurface>
        ) : null}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <AlertCircle size={14} color={theme.colors.errorText} />
          <Text
            nativeID={errorId}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.error}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = theme;
const styles = StyleSheet.create({
  group: { marginBottom: spacing.lg },
  label: {
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.inkSecondary,
    marginBottom: spacing.sm,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.field,
    borderWidth: 2,
    borderColor: colors.fieldBorder,
    borderRadius: borderRadius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: theme.touchTarget + spacing.sm,
  },
  focus: { borderColor: colors.focus, backgroundColor: colors.sheet },
  invalid: { borderColor: colors.errorText, backgroundColor: colors.errorBg },
  input: {
    outlineStyle: "solid",
    outlineWidth: 0,
    flex: 1,
    minWidth: 0,
    minHeight: theme.touchTarget,
    fontSize: sizes.input,
    color: colors.ink,
    padding: 0,
  },
  multiline: { minHeight: 92, paddingVertical: spacing.sm, textAlignVertical: "top" },
  toggle: {
    minWidth: theme.touchTarget,
    minHeight: theme.touchTarget,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: borderRadius.sm,
  },
  pressed: { backgroundColor: colors.successBg },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  error: { fontSize: sizes.sm, color: colors.errorText, flex: 1 },
});
