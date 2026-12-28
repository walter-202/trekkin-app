import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

// All controls share one OS subscription. No per-card queries or stale async reads.
const query =
  Platform.OS === "web" && typeof globalThis.matchMedia === "function"
    ? globalThis.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
const subscribers = new Set<() => void>();
let reduced = query?.matches ?? true;
let unsubscribe: (() => void) | undefined;

function connect() {
  let current = true;
  const update = (next: boolean) => {
    if (!current || reduced === next) return;
    reduced = next;
    subscribers.forEach((notify) => notify());
  };
  if (query) {
    const read = () => update(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }
  let changed = false;
  const listener = AccessibilityInfo.addEventListener(
    "reduceMotionChanged",
    (value) => {
      changed = true;
      update(value);
    },
  );
  void AccessibilityInfo.isReduceMotionEnabled()
    .then((value) => {
      if (!changed) update(value);
    })
    .catch(() => {
      if (!changed) update(true);
    });
  return () => {
    current = false;
    listener.remove();
  };
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (subscribers.size === 1) unsubscribe = connect();
  return () => {
    subscribers.delete(notify);
    if (!subscribers.size) {
      unsubscribe?.();
      unsubscribe = undefined;
    }
  };
}
const snapshot = () => query?.matches ?? reduced;
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
