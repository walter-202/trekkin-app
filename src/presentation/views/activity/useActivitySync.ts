import { useEffect } from "react";
import { AppState } from "react-native";
import { useActivityStore } from "../../../infrastructure/persistence/useActivityStore";

/** Retry only the current user's queue. Storage work never holds the GPS queue. */
export function useActivitySync(uid?: string) {
  const due = useActivityStore(({ unsynced, syncRetryState }) => {
    let earliest = Infinity;
    for (const activity of unsynced) {
      if (activity.userId !== uid || !activity.recordedPoints.length) continue;
      const retry = syncRetryState[activity.id];
      if (retry && !retry.permanent)
        earliest = Math.min(earliest, retry.nextRetryAt);
    }
    return earliest;
  });

  useEffect(() => {
    if (!uid) return;
    const resume = () => {
      if (AppState.currentState !== "active") return;
      void useActivityStore
        .getState()
        .processSyncQueue({ uid })
        .catch(() => {
          // The archive remains on disk. Opening history will retry and surface any local read error.
        });
    };
    resume();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") resume();
    });
    return () => sub.remove();
  }, [uid]);

  useEffect(() => {
    if (!uid || !Number.isFinite(due)) return;
    const timer = setTimeout(
      () => {
        if (AppState.currentState !== "active") return;
        void useActivityStore
          .getState()
          .processSyncQueue({ uid })
          .catch(() => {});
      },
      Math.max(0, due - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [due, uid]);
}
