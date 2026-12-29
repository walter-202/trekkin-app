import React, { useRef, useState } from "react";
import { ActionSurface, Banner, Button, Dialog, FadeSlideIn } from "../../components/ui";
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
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

interface AuthViewProps {
  onBack: () => void;
  onSuccess: () => void;
  sharing: boolean;
  destinationHint?: string;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onBack,
  onSuccess,
  sharing,
  destinationHint,
}) => {
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= 820;
  const compactLandscape = wide && height / fontScale < 460;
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
      : destinationHint ?? "Accede a tus recorridos y rutas guardadas.";
  const formProps = { onBusyChange: setBusy, onFailure: scrollToTop };

  const headerPane = (
    <View style={[styles.header, wide && styles.side]}>
      <Contour />
      <View style={styles.bar}>
        <ActionSurface dark
          disabled={busy}
          onPress={cancel}
          style={({ pressed, hovered }) => [
            styles.back,
            hovered && styles.backHover,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <ChevronLeft size={22} color={colors.text} />
        </ActionSurface>
        <View style={styles.brand}>
          <Mountain size={19} color={colors.primaryLight} />
          <Text style={styles.brandText}>TREKKIN BOLIVIA</Text>
        </View>
      </View>

      <View style={wide ? styles.heroWideCopy : styles.heroCopy}>
        <Text
          accessibilityRole="header"
          style={[styles.title, wide && styles.desktopTitle]}
        >
          {registering ? "Crear Cuenta" : "Iniciar Sesión"}
        </Text>
        <Text style={styles.subtitle}>{subheading}</Text>
      </View>

      {wide ? (
        <View style={styles.alpineNote}>
          <Compass size={15} color={colors.primaryLight} />
          <Text style={styles.alpineNoteText}>
            Rutas verificadas, seguimiento GPS y mapas de montaña en Bolivia.
          </Text>
        </View>
      ) : null}
    </View>
  );

  const formPane = (
    <View style={[styles.sheet, wide && styles.card]}>
      <View style={[styles.form, wide && styles.formWide, compactLandscape && styles.compactForm]}>
        <FadeSlideIn
          key={registering ? "register" : "login"}
          duration={190}
          offset={6}
        >
          {accountCreated ? (
            <Banner
              tone="success"
              message="Cuenta creada. Inicia sesión para continuar."
            />
          ) : null}
          {registering ? (
            <RegisterForm
              {...formProps}
              wide={wide}
              onRegistered={setInitialEmail}
              onSuccess={() => switchMode(false, true)}
            />
          ) : (
            <LoginForm
              {...formProps}
              initialEmail={initialEmail}
              onChange={() => setAccountCreated(false)}
              onSuccess={onSuccess}
            />
          )}
          {registering ? (
            <ActionSurface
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
            </ActionSurface>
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
          <ActionSurface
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
          </ActionSurface>
        </FadeSlideIn>
      </View>
    </View>
  );

  return (
    <Dialog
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
            contentContainerStyle={[
              styles.content,
              wide && styles.desktop,
              compactLandscape && styles.compactDesktop,
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Conserva los campos, errores y foco al girar el dispositivo. */}
            <View style={wide ? styles.shell : styles.content}>
              {headerPane}
              {formPane}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Dialog>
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
  desktop: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  shell: {
    width: "100%",
    maxWidth: 960,
    flexDirection: "row",
    borderRadius: borderRadius.xl,
    overflow: "hidden",
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.32,
    shadowRadius: 36,
    elevation: 12,
  },
  header: {
    ...column,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  side: {
    flex: 0.82,
    maxWidth: undefined,
    width: undefined,
    alignSelf: "stretch",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    justifyContent: "space-between",
    backgroundColor: colors.backgroundSecondary,
    overflow: "hidden",
  },
  heroCopy: { gap: spacing.xs },
  heroWideCopy: { gap: spacing.sm, paddingVertical: spacing.xl },
  desktopTitle: { fontSize: 34, lineHeight: 40 },
  alpineNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  alpineNoteText: {
    flex: 1,
    fontSize: sizes.sm,
    lineHeight: 19,
    color: colors.textSecondary,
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
  backHover: {
    backgroundColor: colors.cardElevated,
    borderColor: colors.primaryLight,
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
  card: {
    flex: 1.18,
    flexGrow: 1.18,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    justifyContent: "center",
  },
  form: { ...column, paddingVertical: spacing.xl },
  formWide: {
    maxWidth: 560,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  compactDesktop: { paddingVertical: spacing.xs },
  compactForm: { paddingVertical: spacing.sm },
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
