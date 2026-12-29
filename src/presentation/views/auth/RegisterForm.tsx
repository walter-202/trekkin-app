import React from "react";
import { View, Text, StyleSheet } from "react-native";
import {
  User,
  Mail,
  AtSign,
  Lock,
  ShieldCheck,
  AlertCircle,
} from "lucide-react-native";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { RegisterSchema } from "../../../core/domain/auth.schemas";
import { ActionSurface, Field, Button, Banner } from "../../components/ui";

import { type AuthFormProps, useAuthForm } from "./useAuthForm";

function describeRegistrationError(error: unknown) {
  return error instanceof Error && !error.message.includes("Firebase")
    ? error.message
    : "No se pudo crear la cuenta. Verifica tus datos e inténtalo de nuevo.";
}

export const RegisterForm: React.FC<AuthFormProps & {
  wide: boolean;
  onRegistered: (email: string) => void;
}> = (props) => {
  const { wide } = props;
  const { register } = useAuth();
  const { field, controlRef, values, busy, handleSubmit, message, change, errors } =
    useAuthForm(
      RegisterSchema,
      {
        displayName: "",
        username: "",
        email: "",
        password: "",
        confirmPassword: "",
        acceptTerms: false,
      },
      props,
      async (data) => { await register(data); props.onRegistered(data.email); },
      describeRegistrationError,
    );
  const { acceptTerms } = values;

  return (
    <View>
      {message ? <Banner tone="error" message={message} /> : null}
      <View style={wide && styles.row}>
        <View style={wide && styles.col}>
          <Field
            label="Nombre completo"
            {...field("displayName", "username")}
            autoComplete="name"
            placeholder="Ej. Mateo Condori"
            icon={<User size={17} color={AndeanTheme.colors.fieldIcon} />}
            autoCapitalize="words"
          />
        </View>
        <View style={wide && styles.col}>
          <Field
            label="Alias de usuario"
            {...field("username", "email")}
            autoComplete="username"
            placeholder="caminante_bolivia"
            icon={<AtSign size={17} color={AndeanTheme.colors.fieldIcon} />}
            autoCapitalize="none"
          />
        </View>
      </View>
      <Field
        label="Correo electrónico"
        {...field("email", "password")}
        autoComplete="email"
        placeholder="andino@trekbolivia.bo"
        icon={<Mail size={17} color={AndeanTheme.colors.fieldIcon} />}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <View style={wide && styles.row}>
        <View style={wide && styles.col}>
          <Field
            label="Contraseña"
            {...field("password", "confirmPassword")}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
            secureTextEntry
            autoCapitalize="none"
          />
        </View>
        <View style={wide && styles.col}>
          <Field
            label="Confirmar contraseña"
            {...field("confirmPassword")}
            autoComplete="new-password"
            placeholder="Repite tu contraseña"
            icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
            secureTextEntry
            autoCapitalize="none"
          />
        </View>
      </View>
      <View style={styles.termsGroup}>
        <ActionSurface
          ref={controlRef("acceptTerms")}
          feedbackMode="color"
          disabled={busy}
          onPress={() => change("acceptTerms", !acceptTerms)}
          style={({ pressed }) => [
            styles.termsCard,
            (pressed || acceptTerms) && styles.checkedCard,
            errors.acceptTerms ? styles.termsCardError : null,
          ]}
          accessibilityRole="checkbox"
          accessibilityLabel="Aceptar términos y normas de seguridad en montaña"
          accessibilityHint={errors.acceptTerms}
          aria-invalid={!!errors.acceptTerms}
          accessibilityState={{ checked: acceptTerms }}
        >
          <View
            style={[styles.checkbox, acceptTerms && styles.checkboxChecked]}
          >
            {acceptTerms ? <Text style={styles.checkMark}>✓</Text> : null}
          </View>
          <View style={styles.termsCopy}>
            <View style={styles.termsHeader}>
              <ShieldCheck size={13} color={AndeanTheme.colors.successText} />
              <Text style={styles.termsTitle}>
                Normas de Seguridad en Montaña
              </Text>
            </View>
            <Text style={styles.termsText}>
              Acepto las normas de seguridad y los términos de uso de Trekkin
              Bolivia.
            </Text>
          </View>
        </ActionSurface>
        {errors.acceptTerms ? (
          <View style={styles.termsErrorRow}>
            <AlertCircle size={11} color={AndeanTheme.colors.errorText} />
            <Text accessibilityRole="alert" style={styles.termsError}>
              {errors.acceptTerms}
            </Text>
          </View>
        ) : null}
      </View>
      <Button title="Crear cuenta" onPress={handleSubmit} loading={busy} />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: AndeanTheme.spacing.md,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  termsGroup: {
    marginBottom: 20,
  },
  termsCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 16,
    padding: AndeanTheme.spacing.md,
  },
  checkedCard: { backgroundColor: AndeanTheme.colors.successBg, borderColor: AndeanTheme.colors.successText },
  termsCardError: {
    borderColor: AndeanTheme.colors.errorText,
    backgroundColor: AndeanTheme.colors.errorBg,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: AndeanTheme.colors.fieldBorderStrong,
    backgroundColor: AndeanTheme.colors.sheet,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: AndeanTheme.colors.successText,
    borderColor: AndeanTheme.colors.successText,
  },
  checkMark: {
    color: AndeanTheme.colors.white,
    fontSize: 12,
    fontWeight: "900",
    lineHeight: 14,
  },
  termsCopy: {
    flex: 1,
    gap: 4,
  },
  termsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  termsTitle: {
    flexShrink: 1,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: AndeanTheme.colors.successText,
  },
  termsText: {
    fontSize: 13,
    lineHeight: 19,
    color: AndeanTheme.colors.inkSecondary,
  },
  termsErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
    paddingLeft: 4,
  },
  termsError: {
    fontSize: 12,
    color: AndeanTheme.colors.errorText,
    flex: 1,
  },
});
