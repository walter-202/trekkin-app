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

export const routeCardId = (id: string) => "trekkin-card-" + id;
export const routeBackId = "trekkin-route-back";
