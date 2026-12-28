import { useActivityStore } from "../persistence/useActivityStore";
import { RECORDING_WATCH_OPTIONS } from "./locationService";

/** Foreground entry only. Never prompt on a cold launch or when changing account. */
export async function reconcileRecording(uid: string | undefined, current: () => boolean) {
  try {
    await useActivityStore.getState().restoreLiveSession(true);
    if (!current()) return;
    const store = useActivityStore.getState();
    const { live } = store;
    if (!live || live.phase !== "in_progress") {
      store.stopWatch();
      return;
    }
    if (live.userId !== uid) {
      if (!(await store.pauseActivity())) store.stopWatch();
      return;
    }
    const options = live.origin === "route" ? undefined : RECORDING_WATCH_OPTIONS;
    await store.startWatch(options, "restore");
  } catch {
    if (!current()) return;
    // A failed recovery must not keep a previous account's provider running.
    // Preserve unacknowledged positions for the owner's next successful retry.
    const store = useActivityStore.getState();
    if (!uid || store.live?.userId !== uid) store.stopWatch();
    useActivityStore.setState({
      error: "No se pudo recuperar la grabación. Abre Actividad GPS para reintentar.",
    });
  }
}
