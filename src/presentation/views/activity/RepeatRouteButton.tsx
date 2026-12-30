import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react-native";
import type { Coordinates, TrekkinActivity } from "../../../core/domain/types";
import { useAuth } from "../../../infrastructure/auth/AuthContext";
import { tileCacheDB } from "../../../infrastructure/persistence/tileCacheDB";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";
import { Banner, Button } from "../../components/ui";
import { AndeanTheme } from "../../theme";

interface Props {
  activity: TrekkinActivity;
  track: Coordinates[];
  onReady: () => void;
}

/** Prepare a fresh session without starting GPS or replacing an active recording. */
export function RepeatRouteButton({ activity, track, onReady }: Props) {
  const { currentUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, [currentUser?.uid, activity.id]);
  const personal = activity.origin === "free" || activity.origin === "plan" ||
    activity.routeId.startsWith("free-") || activity.routeId.startsWith("draft-");
  if (!currentUser || currentUser.uid !== activity.userId || (personal && track.length < 2)) return null;

  const repeat = async () => {
    if (busy) return;
    const token = ++request.current;
    setBusy(true);
    setError(null);
    const store = useActivityStore.getState();
    try {
      if (await store.restoreLiveSession()) {
        throw new Error("Ya hay una grabación en curso. Vuelve a Actividad GPS para retomarla.");
      }
      const pack = personal ? null : await tileCacheDB.get(activity.routeId).catch(() => null);
      if (token !== request.current) return;
      const source = personal
        ? { recording: { ...activity, recordedPoints: track } }
        : pack ?? activity.routeId;
      const ready = await store.startRoute(currentUser.uid, currentUser.displayName ?? "", source);
      if (token !== request.current) return;
      if (!ready) throw new Error(useActivityStore.getState().error || "No se pudo preparar el recorrido.");
      onReady();
    } catch (cause) {
      if (token === request.current) {
        setError(cause instanceof Error ? cause.message : "Revisa tu conexión e inténtalo otra vez.");
      }
    } finally {
      if (token === request.current) setBusy(false);
    }
  };

  return (
    <>
      <Button
        title={personal ? "Repetir mi trazado" : "Repetir ruta"}
        icon={<RotateCcw size={17} color={AndeanTheme.colors.cta} />}
        variant="outline-green"
        loading={busy}
        onPress={repeat}
      />
      {error && <Banner tone="error" message={error} />}
    </>
  );
}
