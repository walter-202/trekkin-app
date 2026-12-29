import React from "react";
import { StyleSheet, Text } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { ScreenShell } from "../../components/layout";
import { ActionSurface, FadeSlideIn } from "../../components/ui";
import { AndeanTheme as theme } from "../../theme";

interface Props {
  title: string;
  step: string;
  onBack: () => void;
  children: React.ReactNode;
}

/** Mantiene el botón de regreso en el mismo lugar al pasar de la guía al resumen. */
export function ActivityShell({ title, step, onBack, children }: Props) {
  return (
    <ScreenShell
      body="none"
      darkZoneStyle={styles.header}
      sheetStyle={styles.sheet}
      header={
        <>
          <ActionSurface
            dark
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={onBack}
            style={styles.back}
          >
            <ArrowLeft size={18} color={theme.colors.text} />
          </ActionSurface>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        </>
      }
    >
      {/* El detalle tiene su propia entrada al terminar de leer el recorrido. */}
      {step === "detail" ? children : (
        <FadeSlideIn key={step} style={styles.body}>{children}</FadeSlideIn>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  back: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  title: { flex: 1, color: theme.colors.text, fontSize: theme.typography.sizes.lg, fontWeight: "800" },
  sheet: { overflow: "hidden" },
  body: { flex: 1 },
});
