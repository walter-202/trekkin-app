import React, { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Text } from "react-native";
import { locationService } from "../../../infrastructure/location/locationService";
import { Button } from "../../components/ui";
import { AndeanTheme } from "../../theme";

/** iOS cannot repeat a denied location prompt. Recheck without prompting
 * only after the user has opened Settings from this screen. */
export function ForegroundLocationSettings({ onGranted }: { onGranted?: () => void }) {
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  const opened = useRef(false);
  const retry = useRef(onGranted);
  useEffect(() => { retry.current = onGranted; }, [onGranted]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let current = true;
    const check = async (returning: boolean) => {
      const allowed = await locationService.hasForegroundPermission().catch(() => null);
      if (!current || allowed === null) return;
      setDenied(!allowed);
      if (returning && allowed) retry.current?.();
    };
    void check(false);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !opened.current) return;
      opened.current = false;
      void check(true);
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);

  if (!denied) return null;
  return (
    <>
      <Button
        title="Abrir ajustes de ubicación"
        variant="outline-green"
        onPress={() => {
          opened.current = true;
          setFailed(false);
          void Linking.openSettings().catch(() => {
            opened.current = false;
            setFailed(true);
          });
        }}
      />
      {failed && (
        <Text accessibilityRole="alert" style={{ color: AndeanTheme.colors.errorText }}>
          Abre Ajustes del teléfono y permite a Trekkin usar tu ubicación al usar la app.
        </Text>
      )}
    </>
  );
}
