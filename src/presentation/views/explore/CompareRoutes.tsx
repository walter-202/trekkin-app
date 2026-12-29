import React, { useState } from "react";
import { Text, View } from "react-native";
import { Check, Plus } from "lucide-react-native";
import type { RouteModel } from "../../../core/domain/types";
import { trailEffort } from "../../../core/domain/fieldInsights";
import { formatModalityLabel } from "../../../core/domain/routeCatalog";
import { formatDurationMinutes, formatElevation, formatKm } from "../../utils/format";
import { ActionSurface, Button } from "../../components/ui";
import { FieldSheet, ui, c, g, radius } from "../../components/field/FieldKit";
import { difficultyLabels } from "./RouteCard";
import { RouteImage } from "./RouteArtwork";

type Props = {
  routes: RouteModel[];
  close: () => void;
  onOpen: (id: string) => void;
  more?: () => void;
  loading: boolean;
};
const metrics: [string, (r: RouteModel) => string][] = [
  ["Distancia", (r) => formatKm(r.distanceKm)],
  ["Tiempo", (r) => formatDurationMinutes(r.durationMinutes)],
  ["Desnivel positivo", (r) => formatElevation(r.elevationGainM)],
  ["Dificultad publicada", (r) => difficultyLabels[r.difficulty]],
  ["Modalidad sugerida", (r) => formatModalityLabel(r.modality)],
  [
    "Esfuerzo orientativo",
    (r) => difficultyLabels[trailEffort(r.distanceKm, r.elevationGainM, r.durationMinutes).level],
  ],
];

export function CompareRoutes({ routes, close, onOpen, more, loading }: Props) {
  const [ids, setIds] = useState<string[]>([]);
  const selected = ids
    .map((id) => routes.find((r) => r.id === id))
    .filter((r): r is RouteModel => !!r);
  return (
    <FieldSheet
      title="Comparar rutas"
      close={close}
      contentKey={selected.length === 2 ? "comparison" : "selection"}
    >
      {selected.length === 2 ? (
        <View style={{ gap: g.md }}>
          <View style={ui.row}>
            {selected.map((route, i) => (
              <View key={route.id} style={[ui.fill, { alignSelf: "flex-start", gap: g.sm }]}>
                <View style={{ height: 92, overflow: "hidden", borderRadius: radius.md }}>
                  <RouteImage route={route} />
                </View>
                <Text style={ui.over}>RUTA {i === 0 ? "A" : "B"}</Text>
                <Text style={ui.label}>{route.title}</Text>
              </View>
            ))}
          </View>
          {metrics.map(([label, value], i) => (
            <View key={label} style={[ui.soft, i % 2 === 1 && { backgroundColor: c.field }]}>
              <Text style={[ui.body, { textAlign: "center" }]}>{label}</Text>
              <View style={ui.row}>
                {selected.map((r) => (
                  <Text key={r.id} style={[ui.label, ui.fill, { textAlign: "center" }]}>
                    {value(r)}
                  </Text>
                ))}
              </View>
            </View>
          ))}
          <View style={ui.row}>
            {selected.map((r, i) => (
              <View style={ui.fill} key={r.id}>
                <Button
                  title={i ? "Ver B" : "Ver A"}
                  variant="outline-green"
                  onPress={() => onOpen(r.id)}
                />
              </View>
            ))}
          </View>
          <Button title="Cambiar selección" variant="outline-muted" onPress={() => setIds([])} />
        </View>
      ) : (
        <>
          <Text style={ui.body} accessibilityLiveRegion="polite">
            Elige dos rutas de los resultados para comparar. {selected.length} de 2 elegidas.
          </Text>
          {routes.map((route) => {
            const active = ids.includes(route.id);
            const Icon = active ? Check : Plus;
            return (
              <ActionSurface
                key={route.id}
                onPress={() =>
                  setIds(active ? ids.filter((id) => id !== route.id) : [...ids, route.id])
                }
                accessibilityLabel={"Comparar " + route.title}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                style={[
                  ui.panel,
                  ui.row,
                  active && { backgroundColor: c.successBg, borderColor: c.focus },
                ]}
              >
                <View
                  style={{ width: 56, height: 58, overflow: "hidden", borderRadius: radius.sm }}
                >
                  <RouteImage route={route} />
                </View>
                <View style={ui.fill}>
                  <Text style={ui.label}>{route.title}</Text>
                  <Text style={ui.body}>
                    {formatKm(route.distanceKm)} · {formatDurationMinutes(route.durationMinutes)}
                  </Text>
                </View>
                <Icon size={19} color={c.cta} />
              </ActionSurface>
            );
          })}
          {more && (
            <Button
              title="Cargar más rutas para comparar"
              onPress={more}
              loading={loading}
              variant="outline-green"
            />
          )}
        </>
      )}
    </FieldSheet>
  );
}
