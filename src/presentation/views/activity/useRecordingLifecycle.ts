import { useEffect } from "react";
import { AppState } from "react-native";
import { reconcileRecording } from "../../../infrastructure/location/reconcileRecording";

/** Check access again after returning from Settings, locking or changing users. */
export function useRecordingLifecycle(uid: string | undefined, loading: boolean) {
  useEffect(() => {
    if (loading) return;
    let current = true;
    const refresh = () => void reconcileRecording(uid, () => current);
    if (AppState.currentState == null || AppState.currentState === "active" || !uid) refresh();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      current = false;
      listener.remove();
    };
  }, [uid, loading]);
}
