import React from "react";
import { View, Text, Pressable, StyleSheet, Image } from "react-native";
import { Mountain, Clock, Ruler, User, Users } from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import { formatModalityLabel } from "../../../core/domain/routeCatalog";
import { formatDurationMinutes } from "../../utils/format";
import { AndeanTheme } from "../../theme";

const difficultyLabel: Record<RouteModel["difficulty"], string> = {
  facil: "Fácil",
  moderado: "Moderado",
  dificil: "Difícil",
  experto: "Experto",
};

const difficultyColor: Record<RouteModel["difficulty"], string> = {
  facil: AndeanTheme.colors.primaryDark,
  moderado: AndeanTheme.colors.amber,
  dificil: AndeanTheme.colors.difficultyHard,
  experto: AndeanTheme.colors.danger,
};

/**
 * HU-03 C5 + RF-07 — Tarjeta resumen (nombre, distancia, tiempo, dificultad,
 * modalidad sugerida, imagen si aplica). Colocalizada en explore (un solo
 * uso); sin lógica de negocio (la etiqueta sale del dominio).
 * Hoja clara: fondo sheet, bordes fieldBorder, acentos de dificultad.
 */
export const RouteCard: React.FC<{
  route: RouteModel;
  onPress: () => void;
}> = ({ route, onPress }) => {
  const modalityLabel = formatModalityLabel(route.modality);
  const ModalityIcon = route.modality === "solo" ? User : Users;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Ver detalle de ${route.title}`}
    >
      <View style={styles.header}>
        <View style={styles.thumb}>
          {route.coverImageUrl || route.photos?.[0] ? (
            <Image
              source={{ uri: route.coverImageUrl || route.photos[0] }}
              style={styles.thumbImage}
              accessibilityLabel={`Foto de ${route.title}`}
            />
          ) : (
            <Mountain size={18} color={AndeanTheme.colors.fieldIcon} />
          )}
        </View>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {route.title}
          </Text>
          <Text style={styles.region} numberOfLines={1}>
            {route.region ||
              `${route.startPoint.name} → ${route.endPoint.name}`}
          </Text>
        </View>
        <View style={styles.badge}>
          <Text
            style={[
              styles.badgeText,
              { color: difficultyColor[route.difficulty] },
            ]}
          >
            {difficultyLabel[route.difficulty]}
          </Text>
        </View>
      </View>
      <View style={styles.meta}>
        <View style={styles.metaItem}>
          <Ruler size={12} color={AndeanTheme.colors.fieldIcon} />
          <Text style={styles.metaText}>{route.distanceKm.toFixed(1)} km</Text>
        </View>
        <View style={styles.metaItem}>
          <Clock size={12} color={AndeanTheme.colors.fieldIcon} />
          <Text style={styles.metaText}>
            {formatDurationMinutes(route.durationMinutes)}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <ModalityIcon size={12} color={AndeanTheme.colors.fieldIcon} />
          <Text
            style={styles.metaText}
            accessibilityLabel={`Modalidad sugerida: ${modalityLabel}`}
          >
            {modalityLabel}
          </Text>
        </View>
        <Text style={styles.routeLine} numberOfLines={1}>
          {route.startPoint.name} → {route.endPoint.name}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: AndeanTheme.colors.sheet,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: AndeanTheme.borderRadius.lg,
    padding: AndeanTheme.spacing.md,
    gap: AndeanTheme.spacing.sm,
  },
  pressed: { opacity: 0.85 },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImage: { width: 40, height: 40, borderRadius: 12 },
  titleWrap: { flex: 1 },
  title: { color: AndeanTheme.colors.ink, fontSize: 14, fontWeight: "800" },
  region: { color: AndeanTheme.colors.fieldLabel, fontSize: 11 },
  badge: {
    backgroundColor: AndeanTheme.colors.field,
    borderWidth: 1,
    borderColor: AndeanTheme.colors.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  meta: { flexDirection: "row", alignItems: "center", gap: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: {
    color: AndeanTheme.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  routeLine: {
    flex: 1,
    color: AndeanTheme.colors.fieldHint,
    fontSize: 10,
    textAlign: "right",
  },
});
