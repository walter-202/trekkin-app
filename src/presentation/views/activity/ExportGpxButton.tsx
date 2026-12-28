import React, { useState } from "react";
import { Platform, View, StyleSheet } from "react-native";
import { Download, Share2 } from "lucide-react-native";
import type { TrekkinActivity } from "../../../core/domain/types";
import { ExportTrackFileUseCase } from "../../../core/application/activity/ExportTrackFile.usecase";
import { shareService } from "../../../infrastructure/share/shareService";
import { Button, Banner } from "../../components/ui";
import { AndeanTheme as theme } from "../../theme";

export function ExportGpxButton({ activity }: { activity: TrekkinActivity }) {
  const [state, setState] = useState<"idle" | "busy" | "download" | "error">("idle");
  const web = Platform.OS === "web";
  const Icon = web ? Download : Share2;
  const handleExport = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      const file = ExportTrackFileUseCase(activity);
      await shareService.shareGpxFile(file.fileName, file.content);
      setState(web ? "download" : "idle");
    } catch {
      setState("error");
    }
  };
  return (
    <View style={styles.wrap}>
      <Button
        title="Exportar GPX"
        onPress={handleExport}
        loading={state === "busy"}
        disabled={!activity.recordedPoints.length}
        icon={<Icon size={18} color={theme.colors.white} />}
        accessibilityLabel="Exportar recorrido GPX"
      />
      {state === "download" && <Banner tone="success" message="Descarga iniciada. Busca el archivo GPX en las descargas del navegador." />}
      {state === "error" && <Banner tone="error" message="No se pudo exportar el GPX. Revisa el espacio disponible e inténtalo otra vez." />}
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { gap: theme.spacing.sm } });
