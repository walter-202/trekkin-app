import React from "react";
import { View } from "react-native";
import { Mail, Lock } from "lucide-react-native";
import {
  isNetworkError,
  useAuth,
} from "../../../infrastructure/auth/AuthContext";
import { AndeanTheme } from "../../theme";
import { LoginSchema } from "../../../core/domain/auth.schemas";
import { Field, Button, Banner } from "../../components/ui";
import { type AuthFormProps, useAuthForm } from "./useAuthForm";

function describeLoginError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (isNetworkError(error) || message.includes("sin conexión"))
    return "Sin conexión. Vuelve a intentarlo cuando tengas señal.";
  if (message.includes("bloqueada") || message.includes("suspendida"))
    return "Tu cuenta está suspendida. Contacta al administrador.";
  return "Credenciales inválidas. Verifica tu correo y contraseña.";
}

export const LoginForm: React.FC<AuthFormProps & { initialEmail: string }> = (props) => {
  const { login } = useAuth();
  const { field, busy, handleSubmit, message } = useAuthForm(
    LoginSchema,
    { email: props.initialEmail, password: "" },
    props,
    ({ email, password }) => login(email, password),
    describeLoginError,
  );

  return (
    <View>
      {message ? <Banner tone="error" message={message} /> : null}
      <Field
        {...field("email", "password")}
        label="Correo Electrónico"
        placeholder="andino@trekbolivia.bo"
        icon={<Mail size={17} color={AndeanTheme.colors.fieldIcon} />}
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
      />
      <Field
        {...field("password")}
        label="Contraseña"
        placeholder="Tu contraseña"
        icon={<Lock size={17} color={AndeanTheme.colors.fieldIcon} />}
        secureTextEntry
        autoComplete="current-password"
        autoCapitalize="none"
      />
      <Button title="INICIAR SESIÓN" onPress={handleSubmit} loading={busy} />
    </View>
  );
};
