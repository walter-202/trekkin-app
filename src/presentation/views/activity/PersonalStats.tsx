import React, { useState } from "react";
import { Text, View } from "react-native";
import { ChartNoAxesColumnIncreasing } from "lucide-react-native";
import type { TrekkinActivity } from "../../../core/domain/types";
import { personalStats } from "../../../core/domain/fieldInsights";
import { formatDate, formatDuration, formatKm } from "../../utils/format";
import { ui, c, Option, radius } from "../../components/field/FieldKit";
export function PersonalStats({ records, uid }: { records: TrekkinActivity[]; uid: string }) {
  const [days, filter] = useState(0);
  const s = personalStats(records, uid, days, Date.now());
  return (
    <View style={ui.panel}>
      <View style={ui.row}>
        <ChartNoAxesColumnIncreasing color={c.cta} size={21} />
        <Text style={ui.title} accessibilityRole="header">
          Mi progreso
        </Text>
      </View>
      <View style={ui.wrap}>
        {[0, 7, 30].map((n) => (
          <Option
            key={n}
            active={n === days}
            label={n ? n + " días" : "Todo"}
            onPress={() => filter(n)}
          />
        ))}
      </View>
      {s.total ? (
        <View style={ui.soft} accessibilityLiveRegion="polite">
          <Text style={ui.over}>DISTANCIA ACUMULADA</Text>
          <Text style={ui.title}>
            {formatKm(s.km)} · {formatDuration(s.seconds)}
          </Text>
          <Text style={ui.body}>
            {s.completed} de {s.total} recorridos completos ·{" "}
            {s.speed === null ? "Sin velocidad media" : s.speed.toFixed(1) + " km/h de media"}
          </Text>
          <Text style={ui.body}>Mayor distancia · {formatKm(s.longest)}</Text>
          {s.change !== null && (
            <Text style={ui.link}>
              {s.change > 0 ? "+" : ""}
              {formatKm(s.change)} frente a los {days} días anteriores
            </Text>
          )}
          {s.recent.length > 1 && (
            <>
              <Text style={ui.over}>ÚLTIMAS SALIDAS · KM</Text>
              {s.recent.map((a) => (
                <View key={a.id} style={ui.row}>
                  <Text style={ui.body}>{formatDate(a.startedAt).slice(0, 5)}</Text>
                  <View style={ui.fill}>
                    <View
                      style={{
                        height: 8,
                        borderRadius: radius.full,
                        backgroundColor: c.successText,
                        width: s.longest
                          ? (((100 * a.distanceCoveredKm) / s.longest + "%") as `${number}%`)
                          : "0%",
                      }}
                    />
                  </View>
                  <Text style={ui.link}>{a.distanceCoveredKm.toFixed(2)}</Text>
                </View>
              ))}
            </>
          )}
        </View>
      ) : (
        <Text style={ui.body}>No hay recorridos en este periodo.</Text>
      )}
      <Text style={ui.body}>
        Calculado con las actividades disponibles en el historial. La lista de abajo incluye todas
        las fechas.
      </Text>
    </View>
  );
}
