import React, { useState } from "react";
import { View, Text } from "react-native";
import { Flag } from "lucide-react-native";
import { listOpenReports, closeReport } from "../../../infrastructure/database/routeReports";
import { reportTypes, type OpenReport } from "../../../core/domain/routeReport";
import { Button, Banner } from "../../components/ui";
import { FieldSheet, ui, c } from "../../components/field/FieldKit";

export function ReportInbox() {
  const [open, show] = useState(false);
  const [reports, set] = useState<OpenReport[]>([]);
  const [error, fail] = useState(false);
  const [busy, pending] = useState(false);
  const [confirm, select] = useState("");
  async function refresh(id?: string) {
    fail(false);
    pending(true);
    try {
      if (id) await closeReport(id);
      select("");
      set(await listOpenReports());
    } catch {
      fail(true);
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <Button
        title="Reportes de rutas"
        variant="outline-muted"
        icon={<Flag size={16} color={c.cta} />}
        onPress={() => {
          show(true);
          void refresh();
        }}
      />
      {open && (
        <FieldSheet
          title="Reportes de rutas"
          close={() => {
            show(false);
            select("");
          }}
          locked={busy}
        >
          {error && (
            <Banner
              tone="error"
              message="No se pudo actualizar la bandeja. Comprueba tu conexión y permisos."
            />
          )}
          {!busy && !error && (
            <Text style={ui.body} accessibilityLiveRegion="polite">
              {reports.length
                ? "Hasta 25 pendientes. Revisa el contenido antes de cerrar cada aviso. Cerrar no modifica la ruta."
                : "No hay reportes pendientes."}
            </Text>
          )}
          {reports.map((r) => (
            <View key={r.id} style={ui.panel}>
              <Text style={ui.over}>{reportTypes[r.kind]}</Text>
              <Text style={ui.label}>{r.title}</Text>
              <Text style={ui.body} selectable>
                {r.note}
              </Text>
              {confirm === r.id ? (
                <>
                  <Button
                    title="Confirmar cierre"
                    disabled={busy}
                    onPress={() => void refresh(r.id)}
                  />
                  <Button
                    title="Cancelar"
                    disabled={busy}
                    onPress={() => select("")}
                    variant="outline-muted"
                  />
                </>
              ) : (
                <Button
                  title="Marcar revisado"
                  variant="outline-green"
                  disabled={busy}
                  onPress={() => select(r.id)}
                />
              )}
            </View>
          ))}
          <Button
            title="Actualizar reportes"
            loading={busy}
            onPress={() => void refresh()}
            variant="outline-muted"
          />
        </FieldSheet>
      )}
    </>
  );
}
