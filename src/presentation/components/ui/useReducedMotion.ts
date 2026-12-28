import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

type MatchMediaQuery = {
  matches: boolean;
  addEventListener?: (type: "change", listener: (e: { matches: boolean }) => void) => void;
  removeEventListener?: (type: "change", listener: (e: { matches: boolean }) => void) => void;
};

function readWebReducedMotion(): boolean | null {
  if (Platform.OS !== "web") return null;
  const matchMedia = (globalThis as { matchMedia?: (query: string) => MatchMediaQuery }).matchMedia;
  if (typeof matchMedia !== "function") return false;
  try {
    return Boolean(matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState<boolean>(() => readWebReducedMotion() ?? false);

  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (current) setReduced(value);
      })
      .catch(() => {});

    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);

    let mediaQuery: MatchMediaQuery | null = null;
    const onMediaChange = (event: { matches: boolean }) => {
      if (current) setReduced(Boolean(event.matches));
    };
    if (Platform.OS === "web") {
      const matchMedia = (globalThis as { matchMedia?: (query: string) => MatchMediaQuery }).matchMedia;
      if (typeof matchMedia === "function") {
        try {
          mediaQuery = matchMedia("(prefers-reduced-motion: reduce)");
          mediaQuery.addEventListener?.("change", onMediaChange);
        } catch {
          mediaQuery = null;
        }
      }
    }

    return () => {
      current = false;
      listener?.remove();
      mediaQuery?.removeEventListener?.("change", onMediaChange);
    };
  }, []);

  return reduced;
}
