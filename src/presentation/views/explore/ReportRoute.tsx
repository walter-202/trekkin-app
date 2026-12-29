import React, { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Flag } from "lucide-react-native";
import { reportSchema, reportTypes, type RouteReport } from "../../../core/domain/routeReport";
import { submitReport } from "../../../infrastructure/database/routeReports";
import { Banner, Button } from "../../components/ui";
import { FieldSheet, Option, ui, c } from "../../components/field/FieldKit";

export function ReportRoute({
  routeId,
  title,
  login,
}: {
  routeId: string;
  title: string;
  login?: () => void;
}) {
  const [open, show] = useState(false);
  const [kind, choose] = useState<RouteReport["kind"]>("trail");
  const [note, write] = useState("");
  const [error, fail] = useState("");
  const [saving, busy] = useState(false);
  const [sent, confirm] = useState(false);

  async function send() {
    const result = reportSchema.safeParse({ routeId, kind, note });
    if (!result.success) {
      fail(result.error.issues[0].message);
      return;
    }
    busy(true);
    fail("");
    try {
      await submitReport(result.data);
      show(false);
      write("");
      confirm(true);
    } catch {
      fail(
        "No se pudo enviar. Comprueba tu conexión y los permisos de la cuenta. Puedes reintentar sin perder el texto.",
      );
    } finally {
      busy(false);
    }
  }
  return (
    <>
      {sent && <Banner tone="success" message="Reporte enviado al equipo de Trekkin." />}
      <Button
        title={login ? "Inicia sesión para reportar" : "Reportar información incorrecta"}
        icon={<Flag size={17} color={c.inkSecondary} />}
        variant="outline-muted"
        onPress={
          login ??
          (() => {
            show(true);
            confirm(false);
          })
        }
      />
      {open && (
        <FieldSheet title="Reportar un problema" close={() => show(false)} locked={saving}>
          <Text style={ui.label}>{title}</Text>
          <View style={ui.wrap}>
            {(Object.keys(reportTypes) as RouteReport["kind"][]).map((key) => (
              <Option
                key={key}
                label={reportTypes[key]}
                active={key === kind}
                onPress={() => {
                  if (!saving) choose(key);
                }}
              />
            ))}
          </View>
          <Text style={ui.body}>
            Indica qué dato está mal y dónde. Evita datos personales. Este canal no atiende
            emergencias.
          </Text>
          <TextInput
            accessibilityLabel="Describe el problema"
            placeholder="Por ejemplo, el acceso norte está cerrado."
            placeholderTextColor={c.fieldHint}
            style={ui.input}
            maxLength={500}
            multiline
            editable={!saving}
            value={note}
            onChangeText={(value) => {
              write(value);
              fail("");
            }}
          />
          <Text style={ui.body}>{note.length}/500 · Solo visible para administración</Text>
          {!!error && <Banner tone="error" message={error} />}
          <Button title="Enviar reporte" loading={saving} onPress={() => void send()} />
        </FieldSheet>
      )}
    </>
  );
}
