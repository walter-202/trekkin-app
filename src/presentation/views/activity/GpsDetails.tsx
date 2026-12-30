import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  calculatePaceMinPerKm,
  calculateSpeedKmh,
  measuredElevationDeltaM,
} from "../../../core/domain/calculations";
import type { Coordinates } from "../../../core/domain/types";
import { useActivityStore, type GpsStats } from "../../../infrastructure/persistence/useActivityStore";
import { AndeanTheme as theme } from "../../theme";

const reasons: Record<NonNullable<GpsStats["lastReason"]>, string> = {
  accepted: "Aceptada",
  invalid_phase: "Sin grabación activa",
  invalid_schema: "Posición inválida",
  low_accuracy: "Baja precisión",
  jitter: "Muy cerca del punto anterior",
  jump: "Salto de posición",
  stale: "Repetida o antigua",
};

interface Props {
  distance: number;
  seconds: number;
  track: readonly Coordinates[];
}

/** Se monta al desplegar. Usa el trazado completo y el tiempo activo, sin pausas. */
export function GpsDetails({ distance, seconds, track }: Props) {
  const stats = useActivityStore((s) => s.gpsStats);
  const event = useActivityStore((s) => s.gpsEvents.at(-1));
  const elevation = useMemo(() => measuredElevationDeltaM(track), [track]);
  const moving = distance > 0 && seconds > 0;
  const metrics = [
    ["Ritmo promedio", moving ? calculatePaceMinPerKm(distance, seconds) + " min/km" : "Sin datos"],
    ["Velocidad promedio", moving ? calculateSpeedKmh(distance, seconds) + " km/h" : "Sin datos"],
    ["Desnivel estimado", elevation ? `+${elevation.gainM} / −${elevation.lossM} m` : "Sin datos"],
  ];

  return (
    <View style={styles.details}>
      {metrics.map(([label, value]) => (
        <View key={label} style={styles.row} accessible accessibilityLabel={label + ", " + value}>
          <Text style={styles.text}>{label}</Text>
          <Text style={[styles.text, styles.value]}>{value}</Text>
        </View>
      ))}
      <View style={styles.diagnostics}>
        <Text style={[styles.text, styles.value]}>
          Última lectura · {stats.lastReason ? reasons[stats.lastReason] : "Esperando señal"}
        </Text>
        {event && (
          <Text style={styles.text}>
            {event.type === "paused" ? "Pausa" : "Reanudación"} · {event.t}
          </Text>
        )}
        <Text style={styles.text}>
          Lecturas GPS · {stats.received} recibidas, {stats.accepted} aceptadas.
          {"\n"}
          Descartadas por baja precisión · {stats.discardedAccuracy}
          {"\n"}
          Muy cerca · {stats.discardedTooClose} · Saltos · {stats.discardedTooFar} · Inválidas · {stats.discardedInvalid}
          {"\n"}
          Repetidas o antiguas · {stats.discardedStale}
          {"\n"}
          Puntos guardados · {track.length}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  details: { gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  row: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", columnGap: theme.spacing.sm },
  text: { color: theme.colors.inkSecondary, fontSize: theme.typography.sizes.sm, lineHeight: 19, fontVariant: ["tabular-nums"] },
  value: { color: theme.colors.ink, fontWeight: "700" },
  diagnostics: { marginTop: theme.spacing.xs, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.fieldBorder },
});
