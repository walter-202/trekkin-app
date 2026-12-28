import React, { useState } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import type { LocationAccuracyOptions } from "../../../infrastructure/location/locationService";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { ACTIVITY_CONFIG } from "../../../core/domain/activity";
import { Button } from "../../components/ui";
import { AndeanTheme as T } from "../../theme";

export function BackgroundRecording({ options }: { options?: LocationAccuracyOptions }) {
  const active = useActivityStore((s) => s.backgroundWatchActive);
  const approximate = useActivityStore((s) => s.approximateLocation);
  const access = useActivityStore((s) => s.backgroundAccess);
  const error = useActivityStore((s) => s.backgroundWatchError);
  const loading = useActivityStore((s) => s.watchStarting);
  const [settingsFailed, setSettingsFailed] = useState(false);

  if (active && !approximate) {
    return <Text style={styles.active}>GPS en segundo plano activado.</Text>;
  }
  if (access === "unavailable" && !approximate) {
    return (
      <Text style={styles.info}>
        {Platform.OS === "web"
          ? "En el navegador, mantén esta pestaña visible y la pantalla encendida."
          : "Solo en primer plano. Mantén la app abierta y la pantalla encendida."}
      </Text>
    );
  }
  const settings = approximate || access === "settings";
  const retry = access === "granted";
  return (
    <View style={styles.prompt}>
      {active && <Text style={styles.active}>GPS en segundo plano activado.</Text>}
      <Text style={styles.info} accessibilityLiveRegion="polite">
        {approximate
          ? `Ubicación aproximada. Activa la ubicación precisa en Ajustes. Se descartan las lecturas con un margen de error mayor a ${ACTIVITY_CONFIG.MAX_ACCURACY_M} m.`
          : settingsFailed
            ? "Abre Ajustes del dispositivo y permite a Trekkin usar tu ubicación siempre."
            : (error ??
              "Para registrar con la pantalla bloqueada, permite usar la ubicación siempre. Puedes seguir grabando con la app abierta.")}
      </Text>
      <Button
        title={
          settings
            ? "Abrir ajustes de ubicación"
            : retry
              ? "Reintentar segundo plano"
              : "Activar segundo plano"
        }
        variant="outline-green"
        loading={loading}
        onPress={() => {
          if (settings) void Linking.openSettings().catch(() => setSettingsFailed(true));
          else void useActivityStore.getState().startWatch(options, "enable-background");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { gap: T.spacing.sm },
  info: { color: T.colors.inkSecondary, fontSize: 13, lineHeight: 18 },
  active: { color: T.colors.successText, fontSize: 13, lineHeight: 18 },
});
