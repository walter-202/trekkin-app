import React, { memo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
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
import {
  ROUTE_TRANSITION_IDS,
  useReducedMotion,
} from "../../components/ui";
import { RouteImage } from "./RouteArtwork";

const USE_NATIVE_DRIVER = Platform.OS !== "web";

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
  transitionActive = false,
}: {
  route: RouteModel;
  onPress: (routeId: string) => void;
  compact?: boolean;
  transitionActive?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const reduced = useReducedMotion();
  const hoverAnim = useRef(new Animated.Value(0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;

  const animateHover = (toValue: number) => {
    if (reduced) return;
    Animated.timing(hoverAnim, {
      toValue,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const animatePress = (toValue: number) => {
    if (reduced) return;
    Animated.spring(pressScale, {
      toValue,
      speed: 44,
      bounciness: 3,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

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
    <View
      style={s.badge}
      testID={transitionActive ? ROUTE_TRANSITION_IDS.badge : undefined}
    >
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={[s.value, { color }]}>{difficulty}</Text>
    </View>
  );

  return (
    <Animated.View
      style={[
        s.outer,
        {
          transform: [
            {
              translateY: hoverAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -2],
              }),
            },
            { scale: pressScale },
          ],
        },
      ]}
    >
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
        onHoverIn={() => {
          setHover(true);
          animateHover(1);
        }}
        onHoverOut={() => {
          setHover(false);
          animateHover(0);
        }}
        onPressIn={() => animatePress(0.988)}
        onPressOut={() => animatePress(1)}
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
            <View
              style={StyleSheet.absoluteFill}
              testID={transitionActive ? ROUTE_TRANSITION_IDS.hero : undefined}
            >
              <RouteImage route={route} />
            </View>
            {!compact && level}
          </View>
          <View style={s.copy}>
            {compact && level}
            <View style={s.heading}>
              <View style={s.titleSlot}>
                <Text
                  style={[s.title, compact && s.small]}
                  testID={
                    transitionActive ? ROUTE_TRANSITION_IDS.title : undefined
                  }
                >
                  {route.title}
                </Text>
              </View>
              <Animated.View
                style={{
                  transform: [
                    {
                      translateX: hoverAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 2],
                      }),
                    },
                    {
                      translateY: hoverAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, -2],
                      }),
                    },
                  ],
                }}
              >
                <ArrowUpRight
                  size={19}
                  color={hover || focus ? colors.cta : colors.focus}
                />
              </Animated.View>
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
    </Animated.View>
  );
});

const s = StyleSheet.create({
  outer: { flexGrow: 1 },
  card: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.sheet,
    borderRadius: borderRadius.lg,
    overflow: "hidden",
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  active: {
    borderColor: colors.focus,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 3,
  },
  pressed: { backgroundColor: colors.successBg, borderColor: colors.cta },
  main: { flexGrow: 1 },
  compact: {
    flexDirection: "row",
    paddingLeft: spacing.md,
    alignItems: "center",
  },
  photo: { width: "100%", height: 140, padding: spacing.md },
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
  titleSlot: { flex: 1, minWidth: 0, alignItems: "flex-start" },
  title: {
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
    fontVariant: ["tabular-nums"],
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
