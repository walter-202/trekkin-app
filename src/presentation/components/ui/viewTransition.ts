export const ROUTE_TRANSITION_IDS = {
  header: "vt-app-header",
  hero: "vt-route-hero",
  title: "vt-route-title",
  badge: "vt-route-badge",
} as const;

export interface SharedViewTransitionOptions {
  reducedMotion?: boolean;
  direction?: "forward" | "back";
  prepare?: () => void;
  onFinished?: () => void;
}

/** Native platforms use React Native Animated transitions inside views. */
export function supportsNativeViewTransition(): boolean {
  return false;
}

export function runSharedViewTransition(
  update: () => void,
  options?: SharedViewTransitionOptions,
): boolean {
  options?.prepare?.();
  update();
  options?.onFinished?.();
  return false;
}
