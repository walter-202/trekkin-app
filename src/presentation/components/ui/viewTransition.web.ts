function syncCommit(fn: () => void): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const reactDom = require("react-dom") as {
      flushSync?: (callback: () => void) => void;
    };
    if (typeof reactDom?.flushSync === "function") {
      reactDom.flushSync(fn);
      return;
    }
  } catch {
    // Fall back to regular state update when react-dom is unavailable.
  }
  fn();
}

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

interface BrowserViewTransition {
  finished: Promise<void>;
  skipTransition?: () => void;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => BrowserViewTransition;
};

const STYLE_ELEMENT_ID = "trekkin-view-transitions";
const ACTIVE_CLASS = "trekkin-vt";
const FORWARD_CLASS = "trekkin-vt-forward";
const BACK_CLASS = "trekkin-vt-back";

let styleInjected = false;
let activeTransition: BrowserViewTransition | null = null;
let transitionSeq = 0;

function ensureTransitionStyles(): void {
  if (styleInjected || typeof document === "undefined") return;
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    styleInjected = true;
    return;
  }
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
html.${ACTIVE_CLASS} [data-testid="${ROUTE_TRANSITION_IDS.header}"] {
  view-transition-name: trekkin-app-header;
}
html.${ACTIVE_CLASS} [data-testid="${ROUTE_TRANSITION_IDS.hero}"] {
  view-transition-name: trekkin-route-hero;
}
html.${ACTIVE_CLASS} [data-testid="${ROUTE_TRANSITION_IDS.title}"] {
  view-transition-name: trekkin-route-title;
}
html.${ACTIVE_CLASS} [data-testid="${ROUTE_TRANSITION_IDS.badge}"] {
  view-transition-name: trekkin-route-badge;
}

::view-transition {
  pointer-events: none;
}

::view-transition-group(trekkin-app-header) {
  animation: none;
  z-index: 20;
}
::view-transition-old(trekkin-app-header),
::view-transition-new(trekkin-app-header) {
  animation: none;
}

::view-transition-group(trekkin-route-hero) {
  animation-duration: 380ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  overflow: hidden;
  border-radius: 16px;
  z-index: 6;
}
::view-transition-old(trekkin-route-hero),
::view-transition-new(trekkin-route-hero) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation-duration: 380ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

::view-transition-group(trekkin-route-title) {
  animation-duration: 360ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 8;
}
::view-transition-old(trekkin-route-title),
::view-transition-new(trekkin-route-title) {
  height: 100%;
  width: auto;
  max-width: 100%;
  object-fit: contain;
  object-position: left center;
  animation-duration: 320ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

::view-transition-group(trekkin-route-badge) {
  animation-duration: 360ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 9;
}
::view-transition-old(trekkin-route-badge),
::view-transition-new(trekkin-route-badge) {
  width: 100%;
  height: 100%;
  object-fit: contain;
  animation-duration: 320ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes trekkin-vt-fade-out-scale {
  from { opacity: 1; transform: scale(1); }
  to { opacity: 0; transform: scale(0.985); }
}
@keyframes trekkin-vt-rise-in {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes trekkin-vt-drop-out {
  from { opacity: 1; transform: translateY(0); }
  to { opacity: 0; transform: translateY(12px); }
}
@keyframes trekkin-vt-settle-in {
  from { opacity: 0; transform: scale(0.988); }
  to { opacity: 1; transform: scale(1); }
}

html.${FORWARD_CLASS}::view-transition-old(root) {
  animation: 220ms cubic-bezier(0.4, 0, 1, 1) both trekkin-vt-fade-out-scale;
}
html.${FORWARD_CLASS}::view-transition-new(root) {
  animation: 340ms cubic-bezier(0.22, 1, 0.36, 1) both trekkin-vt-rise-in;
}

html.${BACK_CLASS}::view-transition-old(root) {
  animation: 210ms cubic-bezier(0.4, 0, 1, 1) both trekkin-vt-drop-out;
}
html.${BACK_CLASS}::view-transition-new(root) {
  animation: 320ms cubic-bezier(0.22, 1, 0.36, 1) both trekkin-vt-settle-in;
}

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation-duration: 1ms !important;
  }
}
`;
  document.head.appendChild(style);
  styleInjected = true;
}

export function supportsNativeViewTransition(): boolean {
  if (typeof document === "undefined") return false;
  return typeof (document as ViewTransitionDocument).startViewTransition === "function";
}

export function runSharedViewTransition(
  update: () => void,
  options?: SharedViewTransitionOptions,
): boolean {
  const {
    reducedMotion = false,
    direction = "forward",
    prepare,
    onFinished,
  } = options ?? {};

  const doc = typeof document !== "undefined" ? (document as ViewTransitionDocument) : null;
  if (reducedMotion || !doc || typeof doc.startViewTransition !== "function") {
    prepare?.();
    update();
    onFinished?.();
    return false;
  }

  ensureTransitionStyles();

  const token = ++transitionSeq;
  if (activeTransition) {
    try {
      activeTransition.skipTransition?.();
    } catch {
      // Ignore already-finished transition errors.
    }
    activeTransition = null;
  }

  const root = doc.documentElement;
  root.classList.remove(FORWARD_CLASS, BACK_CLASS);
  root.classList.add(
    ACTIVE_CLASS,
    direction === "back" ? BACK_CLASS : FORWARD_CLASS,
  );

  // Tag the source element synchronously BEFORE the browser captures the old snapshot.
  if (prepare) {
    syncCommit(() => {
      prepare();
    });
  }

  let transition: BrowserViewTransition;
  try {
    transition = doc.startViewTransition(() => {
      syncCommit(() => {
        update();
      });
    });
  } catch {
    root.classList.remove(ACTIVE_CLASS, FORWARD_CLASS, BACK_CLASS);
    update();
    onFinished?.();
    return false;
  }

  activeTransition = transition;
  const cleanup = () => {
    if (transitionSeq === token) {
      activeTransition = null;
      root.classList.remove(ACTIVE_CLASS, FORWARD_CLASS, BACK_CLASS);
      onFinished?.();
    }
  };
  const safetyTimer = setTimeout(cleanup, 900);
  void transition.finished
    .catch(() => {})
    .finally(() => {
      clearTimeout(safetyTimer);
      cleanup();
    });

  return true;
}
