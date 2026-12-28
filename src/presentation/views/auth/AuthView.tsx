import React, { useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Compass, Mountain } from "lucide-react-native";
import { AndeanTheme as theme } from "../../theme";
import { Contour } from "./Contour";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import { Banner, Button } from "../../components/ui";

interface AuthViewProps {
  onBack: () => void;
  onSuccess: () => void;
  sharing: boolean;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onBack,
  onSuccess,
  sharing,
}) => {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [initialEmail, setInitialEmail] = useState("");
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollToTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const switchMode = (register: boolean, created = false) => {
    setRegistering(register);
    setAccountCreated(created);
    scrollToTop();
  };
  const cancel = () => {
    if (!busy) onBack();
  };
  const subheading = registering
    ? "Guarda tus rutas y registra tus caminatas."
    : sharing
      ? "Inicia sesión para compartir esta ruta."
      : "Accede a tus recorridos y rutas guardadas.";
  const formProps = { onBusyChange: setBusy, onFailure: scrollToTop };

  return (
    <Modal
      onRequestClose={cancel}
      accessibilityLabel={registering ? "Crear cuenta" : "Iniciar sesión"}
    >
      <SafeAreaView style={styles.frame} onAccessibilityEscape={cancel}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.frame}
        >
          <ScrollView
            ref={scroll}
            contentContainerStyle={[styles.content, wide && styles.desktop]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.header, wide && styles.side]}>
              <Contour />
              <View style={styles.bar}>
                <Pressable
                  disabled={busy}
                  onPress={cancel}
                  style={({ pressed }) => [
                    styles.back,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Volver"
                >
                  <ChevronLeft size={22} color={colors.text} />
                </Pressable>
                <View style={styles.brand}>
                  <Mountain size={19} color={colors.primaryLight} />
                  <Text style={styles.brandText}>TREKKIN BOLIVIA</Text>
                </View>
              </View>
              <Text accessibilityRole="header" style={[styles.title, wide && styles.desktopTitle]}>
                {registering ? "Crear Cuenta" : "Iniciar Sesión"}
              </Text>
              <Text style={styles.subtitle}>{subheading}</Text>
            </View>

            <View style={[styles.sheet, wide && styles.card]}>
              <View style={styles.form}>
                {accountCreated ? (
                  <Banner
                    tone="success"
                    message="Cuenta creada. Inicia sesión para continuar."
                  />
                ) : null}
                {registering ? (
                  <RegisterForm
                    {...formProps}
                    onRegistered={setInitialEmail}
                    onSuccess={() => switchMode(false, true)}
                  />
                ) : (
                  <LoginForm {...formProps} initialEmail={initialEmail} onChange={() => setAccountCreated(false)} onSuccess={onSuccess} />
                )}
                {registering ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.link,
                      pressed && styles.highlight,
                    ]}
                    onPress={() => switchMode(false)}
                    disabled={busy}
                    accessibilityRole="link"
                    accessibilityLabel="Ir a iniciar sesión"
                  >
                    <Text style={styles.question}>¿Ya tienes cuenta?</Text>
                    <Text style={styles.linkText}>Iniciar Sesión</Text>
                  </Pressable>
                ) : (
                  <View style={styles.secondary}>
                    <Button
                      title="Crear una cuenta nueva"
                      variant="outline-green"
                      disabled={busy}
                      onPress={() => switchMode(true)}
                      accessibilityLabel="Crear una cuenta nueva"
                    />
                  </View>
                )}
                <Pressable
                  onPress={cancel}
                  disabled={busy}
                  accessibilityRole="link"
                  accessibilityLabel="Explorar como invitado sin crear cuenta"
                  style={({ pressed }) => [
                    styles.link,
                    pressed && styles.highlight,
                  ]}
                >
                  <Compass size={17} color={colors.successText} />
                  <Text style={styles.linkText}>Explorar como invitado</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = theme;
const column = {
  width: "100%",
  maxWidth: 520,
  alignSelf: "center",
  paddingHorizontal: spacing.xl,
} as const;
const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  desktop: { flexDirection: "row", alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.xl },
  side: { flex: 1, maxWidth: 420, paddingVertical: spacing.xxl, borderRadius: borderRadius.xl },
  desktopTitle: { fontSize: 36, marginTop: spacing.xxl },
  card: { width: "50%", maxWidth: 480, flexGrow: 0, borderRadius: borderRadius.xl },
  header: {
    ...column,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexShrink: 1,
  },
  brandText: {
    color: colors.text,
    fontSize: sizes.sm,
    fontWeight: "800",
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  back: {
    height: theme.touchTarget,
    width: theme.touchTarget,
    borderRadius: borderRadius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: colors.cardElevated },
  title: {
    fontSize: sizes.xxl,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: sizes.md,
    lineHeight: sizes.xl,
    color: colors.textSecondary,
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.sheet,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  form: { ...column, paddingVertical: spacing.xl },
  secondary: { marginTop: spacing.md, marginBottom: spacing.sm },
  link: {
    minHeight: theme.touchTarget,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  question: { color: colors.inkSecondary, fontSize: sizes.sm },
  linkText: {
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.successText,
  },
  highlight: { backgroundColor: colors.successBg },
});
