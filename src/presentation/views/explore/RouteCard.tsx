import React, { memo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Clock,
  MapPin,
  Ruler,
  User,
  Users,
  ArrowUpRight,
} from "lucide-react-native";
import type { RouteModel, RouteDifficulty } from "../../../core/domain/types";
import { formatModalityLabel } from "../../../core/domain/routeCatalog";
import { formatDurationMinutes } from "../../utils/format";
import { AndeanTheme } from "../../theme";
import { RouteImage } from "./RouteArtwork";

const {
  colors,
  spacing,
  borderRadius,
  typography: { sizes },
} = AndeanTheme;
export const difficultyLabels: Record<RouteDifficulty, string> = {
  facil: "Fácil",
  moderado: "Moderado",
  dificil: "Difícil",
  experto: "Experto",
};
export const difficultyColor: Record<RouteDifficulty, string> = {
  facil: colors.successText,
  moderado: colors.warningText,
  dificil: colors.errorText,
  experto: colors.errorText,
};

export const RouteCard = memo(function RouteCard({
  route,
  onPress,
  compact = true,
}: {
  route: RouteModel;
  onPress: (routeId: string) => void;
  compact?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const modality = formatModalityLabel(route.modality);
  const Mode = route.modality === "solo" ? User : Users;
  const difficulty = difficultyLabels[route.difficulty];
  const color = difficultyColor[route.difficulty];
  const distance = Number.isFinite(route.distanceKm)
    ? route.distanceKm.toFixed(1) + " km"
    : "Distancia sin datos";
  const duration = Number.isFinite(route.durationMinutes)
    ? formatDurationMinutes(route.durationMinutes)
    : "Duración sin datos";
  const endpoints = [route.startPoint?.name, route.endPoint?.name]
    .filter(Boolean)
    .join(" → ");
  const level = (
    <View style={s.badge}>
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={[s.value, { color }]}>{difficulty}</Text>
    </View>
  );
  return (
    <Pressable
      accessibilityLabel={`Ver detalle de ${route.title}`}
      accessibilityRole="button"
      accessibilityHint={[
        route.region,
        difficulty,
        distance,
        duration,
        modality,
        endpoints,
      ]
        .filter(Boolean)
        .join(". ")}
      onPress={() => onPress(route.id)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={({ pressed }) => [
        s.card,
        (hover || focus) && s.active,
        pressed && s.pressed,
      ]}
    >
      <View style={[s.main, compact && s.compact]}>
        <View style={compact ? s.thumb : s.photo}>
          <RouteImage route={route} />
          {!compact && level}
        </View>
        <View style={s.copy}>
          {compact && level}
          <View style={s.heading}>
            <Text style={[s.title, compact && s.small]}>{route.title}</Text>
            <ArrowUpRight
              size={19}
              color={hover || focus ? colors.cta : colors.focus}
            />
          </View>
          {route.region ? (
            <View style={s.row}>
              <MapPin size={14} color={colors.successText} />
              <Text style={s.secondary}>{route.region}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={s.metrics}>
        <View style={s.row}>
          <Ruler size={15} color={colors.focus} />
          <Text style={s.value}>{distance}</Text>
        </View>
        <View style={s.row}>
          <Clock size={15} color={colors.focus} />
          <Text style={s.value}>{duration}</Text>
        </View>
        <View style={s.row}>
          <Mode size={15} color={colors.focus} />
          <Text
            style={s.value}
            accessibilityLabel={`Modalidad sugerida: ${modality}`}
          >
            {modality}
          </Text>
        </View>
      </View>
      {compact && endpoints ? (
        <Text style={[s.secondary, s.ends]}>{endpoints}</Text>
      ) : null}
    </Pressable>
  );
});

const s = StyleSheet.create({
  card: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.sheet,
    borderRadius: borderRadius.lg,
    overflow: "hidden",
  },
  active: { borderColor: colors.focus },
  pressed: { backgroundColor: colors.successBg, borderColor: colors.cta },
  main: { flexGrow: 1 },
  compact: {
    flexDirection: "row",
    paddingLeft: spacing.md,
    alignItems: "center",
  },
  photo: { width: "100%", height: 135, padding: spacing.md },
  thumb: {
    width: "24%",
    height: 78,
    overflow: "hidden",
    borderRadius: borderRadius.md,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.sheet,
  },
  dot: { width: 7, height: 7, borderRadius: borderRadius.full },
  copy: { flexGrow: 1, flexShrink: 1, padding: spacing.md, gap: spacing.xs },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  title: {
    flex: 1,
    fontSize: sizes.lg,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.25,
  },
  small: { fontSize: sizes.md },
  row: {
    flexDirection: "row",
    gap: spacing.xs,
    alignItems: "center",
    maxWidth: "100%",
  },
  secondary: { fontSize: sizes.sm, color: colors.inkSecondary, flexShrink: 1 },
  ends: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  value: {
    fontSize: sizes.sm,
    fontWeight: "700",
    color: colors.ink,
    flexShrink: 1,
  },
  metrics: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: spacing.md,
    rowGap: spacing.xs,
    marginHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.fieldBorder,
  },
});
