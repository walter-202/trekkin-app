import React, { useState } from "react";
import { Text, View } from "react-native";
import { usePlanStore } from "../../../infrastructure/persistence/usePlanStore";
import { FieldSheet, ui } from "../../components/field/FieldKit";
import { Button } from "../../components/ui";

export function ResolveDraft({ done }: { done: () => void }) {
  const { conflict, plan, dismissConflict, resolveConflict, saving } = usePlanStore();
  const [confirm, ask] = useState(false);
  if (!conflict || !plan || conflict.id !== plan.id || conflict.creatorId !== plan.creatorId)
    return null;
  async function choose(choice: "cloud" | "copy") {
    if (await resolveConflict(choice)) done();
  }
  return (
    <FieldSheet title="Dos versiones del borrador" close={dismissConflict} locked={saving}>
      <Text style={ui.body}>
        La versión de la nube cambió mientras editabas. Elige cómo continuar.
      </Text>
      {(
        [
          ["En este dispositivo", plan],
          ["En la nube", conflict],
        ] as const
      ).map(([label, item]) => (
        <View key={label} style={ui.soft}>
          <Text style={ui.over}>{label}</Text>
          <Text style={ui.label}>{item.title}</Text>
          <Text style={ui.body}>
            {item.waypoints.length + 2} puntos · {new Date(item.updatedAt).toLocaleString("es-BO")}
          </Text>
        </View>
      ))}
      {confirm ? (
        <>
          <Text style={ui.body}>
            Se descartarán los cambios locales sin guardar. La ruta de la nube se conservará.
          </Text>
          <Button
            variant="outline-danger"
            title="Descartar cambios locales"
            loading={saving}
            onPress={() => void choose("cloud")}
          />
          <Button
            variant="outline-muted"
            title="Cancelar"
            disabled={saving}
            onPress={() => ask(false)}
          />
        </>
      ) : (
        <>
          <Button
            title="Guardar mi versión como copia"
            loading={saving}
            onPress={() => void choose("copy")}
          />
          <Button
            variant="outline-green"
            title="Usar versión de la nube"
            disabled={saving}
            onPress={() => ask(true)}
          />
          <Button
            variant="outline-muted"
            title="Seguir editando"
            disabled={saving}
            onPress={dismissConflict}
          />
        </>
      )}
    </FieldSheet>
  );
}
