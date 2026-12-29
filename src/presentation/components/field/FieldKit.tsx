import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, X } from "lucide-react-native";
import { ActionSurface, Dialog } from "../ui";
import { AndeanTheme as T } from "../../theme";

export const {
  touchTarget,
  colors: c,
  spacing: g,
  typography: { sizes: f },
  borderRadius: radius,
} = T;
export const ui = StyleSheet.create({
  panel: {
    padding: g.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
    borderColor: c.fieldBorder,
    backgroundColor: c.sheet,
    gap: g.md,
  },
  soft: { padding: g.md, borderRadius: radius.md, backgroundColor: c.successBg, gap: g.sm },
  row: { flexDirection: "row", alignItems: "center", gap: g.sm },
  wrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: g.sm },
  fill: { flex: 1, minWidth: 0 },
  title: { fontSize: f.lg, fontWeight: "800", color: c.ink },
  label: { fontSize: f.md, fontWeight: "700", color: c.ink },
  body: { fontSize: f.sm, lineHeight: 19, color: c.inkSecondary },
  over: { fontSize: f.xs, letterSpacing: 1, fontWeight: "800", color: c.successText },
  link: { fontSize: f.sm, fontWeight: "700", color: c.cta },
  control: {
    minHeight: T.touchTarget,
    minWidth: T.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    paddingHorizontal: g.md,
    borderWidth: 1,
    borderColor: c.fieldBorder,
    backgroundColor: c.field,
  },
  selected: { backgroundColor: c.cta, borderColor: c.cta },
  white: { color: c.white },
  overlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sheet: {
    backgroundColor: c.sheet,
    maxHeight: "95%",
    width: "100%",
    maxWidth: 610,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: g.lg,
  },
  heading: {
    paddingHorizontal: g.lg,
    paddingBottom: g.md,
    borderBottomWidth: 1,
    borderColor: c.fieldBorder,
  },
  content: { padding: g.lg, paddingBottom: g.xxl, gap: g.md },
  input: {
    minHeight: 96,
    padding: g.md,
    color: c.ink,
    borderColor: c.fieldBorderStrong,
    borderWidth: 1,
    borderRadius: radius.md,
    fontSize: f.input,
    textAlignVertical: "top",
  },
});

export function Option({
  label,
  active,
  onPress,
  check = false,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  check?: boolean;
}) {
  return (
    <ActionSurface
      accessibilityLabel={label}
      accessibilityRole={check ? "checkbox" : "button"}
      accessibilityState={check ? { checked: active } : { selected: active }}
      onPress={onPress}
      style={[ui.control, ui.row, active && ui.selected]}
    >
      {active && <Check size={15} color={c.white} />}
      <Text style={[ui.link, { flexShrink: 1 }, active && ui.white]}>{label}</Text>
    </ActionSurface>
  );
}

export function FieldSheet({
  title,
  close,
  children,
  locked = false,
  contentKey,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  locked?: boolean;
  /** Remount only the scroll area when moving to a new step. */
  contentKey?: string;
}) {
  return (
    <Dialog
      visible
      transparent
      onRequestClose={() => {
        if (!locked) close();
      }}
    >
      <SafeAreaView style={ui.overlay}>
        <View accessibilityViewIsModal style={ui.sheet}>
          <View style={[ui.row, ui.heading]}>
            <Text accessibilityRole="header" style={[ui.title, ui.fill]}>
              {title}
            </Text>
            <ActionSurface
              accessibilityLabel={"Cerrar " + title}
              accessibilityRole="button"
              disabled={locked}
              onPress={close}
              style={ui.control}
            >
              <X size={18} color={c.ink} />
            </ActionSurface>
          </View>
          <ScrollView
            key={contentKey}
            contentContainerStyle={ui.content}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            {children}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Dialog>
  );
}
