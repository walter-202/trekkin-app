import React, { useState, useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { Backpack, Check, ChevronDown } from "lucide-react-native";
import { z } from "zod";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { appStorage } from "../../../infrastructure/persistence/storage";
import { terrainLabels, gearFor, trailEffort } from "../../../core/domain/fieldInsights";
import type { RouteModel } from "../../../core/domain/types";
import { ActionSurface, RotatingIcon, FadeSlideIn } from "../ui";
import { ui, c, g, radius, touchTarget, Option } from "./FieldKit";

const packing = z.object({
  terrain: z.enum(["trail", "rock", "snow"]),
  camp: z.boolean(),
  checked: z.array(z.string()),
});
type Packing = z.infer<typeof packing>;
type Props = {
  id: string;
  route: Pick<
    RouteModel,
    "difficulty" | "distanceKm" | "durationMinutes" | "elevationGainM" | "checkpoints"
  >;
};

export function PackingList({ id, route }: Props) {
  const { currentUser } = useAuth();
  const storageKey = "packing-v1:" + JSON.stringify([currentUser?.uid ?? null, id]);
  return <Pack key={storageKey} storageKey={storageKey} route={route} />;
}
function Pack({ storageKey, route }: { storageKey: string; route: Props["route"] }) {
  const [open, show] = useState(false);
  const [state, set] = useState<Packing | null>(null);
  const [error, fail] = useState(false);
  const writes = useRef(Promise.resolve());
  const minutes = route.durationMinutes;
  const camping = route.checkpoints.some((p) => p.category === "camping");
  useEffect(() => {
    let active = true;
    void appStorage.getItem(storageKey).then((raw) => {
      let previous;
      try {
        previous = packing.parse(JSON.parse(raw ?? "null"));
      } catch {
        previous = null;
      }
      if (active) set(previous ?? { checked: [], terrain: "trail", camp: minutes >= 1440 });
    });
    return () => {
      active = false;
    };
  }, [storageKey, minutes]);
  if (!state) return null;
  const inferred = trailEffort(route.distanceKm, route.elevationGainM, minutes).level;
  const items = gearFor(
    minutes,
    state.terrain,
    state.camp,
    ["dificil", "experto"].includes(route.difficulty) ? route.difficulty : inferred,
  );
  const count = items.filter((name) => state.checked.includes(name)).length;
  function edit(patch: Partial<Packing>) {
    const next = { ...state, ...patch } as Packing;
    set(next);
    writes.current = writes.current
      .then(() => appStorage.setItemStrict(storageKey, JSON.stringify(next)))
      .then(
        () => fail(false),
        () => fail(true),
      );
  }
  return (
    <View style={ui.panel}>
      <ActionSurface
        style={ui.row}
        onPress={() => show(!open)}
        accessibilityRole="button"
        accessibilityLabel="Equipo recomendado"
        accessibilityState={{ expanded: open }}
      >
        <Backpack size={21} color={c.cta} />
        <View style={[ui.fill, { minHeight: touchTarget, justifyContent: "center" }]}>
          <Text style={ui.label}>Equipo recomendado</Text>
          <Text style={ui.body}>
            {count} de {items.length} preparados
          </Text>
        </View>
        <RotatingIcon rotated={open}>
          <ChevronDown color={c.cta} size={18} />
        </RotatingIcon>
      </ActionSurface>
      {open && (
        <FadeSlideIn style={{ gap: g.md }}>
          <Text style={ui.body}>
            Adapta la lista a tu salida. Se guarda en este dispositivo.
            {camping ? " Hay una parada de camping en la ruta." : ""}
          </Text>
          <View style={ui.wrap}>
            {(Object.keys(terrainLabels) as Packing["terrain"][]).map((terrain) => (
              <Option
                key={terrain}
                label={terrainLabels[terrain]}
                active={terrain === state.terrain}
                onPress={() => edit({ terrain })}
              />
            ))}
            <Option
              check
              label="Pasaré la noche"
              active={state.camp}
              onPress={() => edit({ camp: !state.camp })}
            />
          </View>
          {items.map((name) => {
            const selected = state.checked.includes(name);
            return (
              <ActionSurface
                key={name}
                accessibilityRole="checkbox"
                accessibilityLabel={name}
                accessibilityState={{ checked: selected }}
                onPress={() =>
                  edit({
                    checked: selected
                      ? state.checked.filter((x) => x !== name)
                      : [...state.checked, name],
                  })
                }
                style={[ui.row, { minHeight: touchTarget }]}
              >
                <View
                  style={{
                    height: 22,
                    width: 22,
                    borderRadius: radius.sm,
                    borderWidth: 1,
                    borderColor: selected ? c.cta : c.fieldBorderStrong,
                    backgroundColor: selected ? c.cta : c.sheet,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {selected && <Check size={15} color={c.white} />}
                </View>
                <Text
                  style={[ui.body, ui.fill, selected && { textDecorationLine: "line-through" }]}
                >
                  {name}
                </Text>
              </ActionSurface>
            );
          })}
          <Text style={ui.body}>
            Lista orientativa. Confirma las condiciones y el material técnico con un guía local.
          </Text>
          {error && (
            <Text accessibilityRole="alert" style={ui.body}>
              No se pudo guardar la lista en el dispositivo.
            </Text>
          )}
        </FadeSlideIn>
      )}
    </View>
  );
}
