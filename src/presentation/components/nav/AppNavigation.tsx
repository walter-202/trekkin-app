import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Compass,
  FolderDown,
  History,
  LocateFixed,
  MapPinned,
  LockKeyhole,
  ArrowRight,
  Pause,
  Radio,
} from "lucide-react-native";
import Svg, { Path } from "react-native-svg";
import type { DrawerRoute } from "./Drawer";
import { AndeanTheme as T } from "../../theme";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { formatKm } from "../../utils/format";

import { ActionSurface } from "../ui/ActionSurface";

const c = T.colors;
const shortcuts = [
  ["inicio", "Explorar", Compass],
  ["record", "Planificar", MapPinned],
  ["free-record", "Grabar", LocateFixed],
  ["historial", "Historial", History],
  ["descargas", "Descargas", FolderDown],
] as const;

export const tabId = (route: DrawerRoute) => "trekkin-tab-" + route;

interface NavigationProps {
  active?: DrawerRoute;
  guest: boolean;
  onNavigate: (route: DrawerRoute) => void;
  wide?: boolean;
}

/** Both the desktop header and the mobile tab bar use the same destinations and auth gate. */
export function AppNavigation({
  active,
  guest,
  onNavigate,
  wide,
}: NavigationProps) {
  return (
    <View
      style={[s.bar, wide ? s.desktop : s.mobile]}
      accessibilityRole="tablist"
      accessibilityLabel="Secciones principales"
    >
      {shortcuts.map(([id, label, Icon]) => {
        const selected = id === active;
        const locked = guest && id !== "inicio" && id !== "descargas";
        const color = wide
          ? selected
            ? c.primaryLight
            : c.textSecondary
          : selected
            ? c.cta
            : c.inkSecondary;
        return (
          <ActionSurface
            key={id}
            nativeID={tabId(id)}
            dark={wide}
            feedbackMode="color"
            onPress={() => {
              if (!selected) onNavigate(id);
            }}
            accessibilityLabel={label}
            accessibilityHint={locked ? "Requiere iniciar sesión" : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={({ pressed, hovered }) => [
              s.tab,
              wide ? s.largeTab : s.smallTab,
              hovered && !selected && (wide ? s.darkHover : s.lightHover),
              selected && wide && s.darkSelection,
              pressed && (wide ? s.darkSelection : s.lightHover),
            ]}
          >
            <View
              style={[!wide && s.iconSlot, !wide && selected && s.selectedSlot]}
            >
              <Icon
                color={color}
                size={wide ? 17 : 20}
                strokeWidth={selected ? 2.4 : 2}
              />
              {locked && (
                <View style={[s.lock, wide && s.lockDark]}>
                  <LockKeyhole size={10} color={color} />
                </View>
              )}
            </View>
            <Text style={[s.label, wide && s.wideLabel, { color }]}>
              {label}
            </Text>
          </ActionSurface>
        );
      })}
    </View>
  );
}

export function Brand() {
  return (
    <View style={s.brand} accessible accessibilityLabel="Trekkin Bolivia">
      <Svg width={35} height={33} viewBox="0 0 36 34" aria-hidden>
        <Path d="M2 28 16 4 22 14 26 10 35 28Z" fill={c.primaryLight} />
        <Path
          d="m6 26 10-17 3.8 6.5-3.4-1.3-4.8 8 4.3-2.5 3.9 6.3zm15 0 5.8-10 5 10-5.6-6.2z"
          fill={c.backgroundSecondary}
        />
      </Svg>
      <View>
        <Text style={s.wordmark}>TREKKIN</Text>
        <Text style={s.country}>BOLIVIA</Text>
      </View>
    </View>
  );
}

/** A live or paused session must remain discoverable after leaving the map. */
export function RecordingShortcut({
  uid,
  onReturn,
}: {
  uid?: string;
  onReturn: () => void;
}) {
  const live = useActivityStore((state) =>
    state.live?.userId === uid ? state.live : null,
  );
  if (
    !uid ||
    !live ||
    (live.phase !== "paused" && live.phase !== "in_progress")
  )
    return null;
  const paused = live.phase === "paused";
  const Icon = paused ? Pause : Radio;
  const title = paused ? "Grabación en pausa" : "Grabación en curso";
  const color = paused ? c.warningText : c.cta;
  return (
    <ActionSurface
      onPress={onReturn}
      accessibilityRole="button"
      accessibilityLabel={title + ". Volver al recorrido"}
      style={({ pressed }) => [
        s.recording,
        paused && s.paused,
        pressed && s.dim,
      ]}
    >
      <Icon size={18} color={color} />
      <Text style={[s.recordingTitle, { color }]}>
        {title} · {formatKm(live.totalDistanceKm ?? 0)}
      </Text>
      <Text style={[s.link, { color }]}>Volver</Text>
      <ArrowRight size={16} color={color} />
    </ActionSurface>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 7 },
  wordmark: {
    color: c.text,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1.2,
    lineHeight: 18,
  },
  country: {
    color: c.primaryLight,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 3.3,
    lineHeight: 13,
  },
  bar: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "center",
    gap: 2,
  },
  desktop: { gap: 4, flex: 1 },
  mobile: {
    backgroundColor: c.sheet,
    borderTopWidth: 1,
    borderColor: c.fieldBorder,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  tab: {
    minHeight: T.touchTarget,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: T.borderRadius.md,
    borderWidth: 1,
    borderColor: "transparent",
  },
  smallTab: { flex: 1, gap: 2, paddingVertical: 2 },
  iconSlot: {
    width: 50,
    height: 29,
    borderRadius: T.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedSlot: { backgroundColor: c.successBorder },
  largeTab: { flexDirection: "row", gap: 8, paddingHorizontal: 13 },
  lock: {
    position: "absolute",
    top: -3,
    right: 3,
    backgroundColor: c.sheet,
    borderRadius: 8,
    padding: 1,
  },
  lockDark: { backgroundColor: c.backgroundSecondary, right: -6 },
  darkHover: { backgroundColor: c.card, borderColor: c.border },
  lightHover: { backgroundColor: c.fieldHover },
  darkSelection: {
    backgroundColor: c.cardElevated,
    borderColor: c.borderLight,
  },
  label: { fontWeight: "700", fontSize: 11, textAlign: "center" },
  wideLabel: { fontSize: 14 },
  recording: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 46,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: c.successBg,
  },
  paused: { backgroundColor: c.warningBg },
  recordingTitle: { flex: 1, fontSize: 13, fontWeight: "700" },
  link: { fontSize: 13, fontWeight: "800" },
  dim: { opacity: 0.8 },
});
