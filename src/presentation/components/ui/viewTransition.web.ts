import { flushSync } from "react-dom";
import {
  ROUTE_TRANSITION_IDS,
  type SharedViewTransitionOptions,
} from "./transitionContract";
export * from "./transitionContract";

export function focusRouteTarget(id: string) {
  const element = document.getElementById(id);
  element?.focus({ preventScroll: true });
}

interface BrowserViewTransition {
  ready: Promise<void>;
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
let cancelActive: (() => void) | undefined;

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
  animation-duration: 280ms;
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
  animation-duration: 280ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

::view-transition-group(trekkin-route-title) {
  animation-duration: 260ms;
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
  animation-duration: 240ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

::view-transition-group(trekkin-route-badge) {
  animation-duration: 260ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 9;
}
::view-transition-old(trekkin-route-badge),
::view-transition-new(trekkin-route-badge) {
  width: 100%;
  height: 100%;
  object-fit: contain;
  animation-duration: 240ms;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes trekkin-vt-fade-out-scale {
  from { opacity: 1; transform: scale(1); }
  to { opacity: 0; transform: scale(0.985); }
}
@keyframes trekkin-vt-rise-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes trekkin-vt-drop-out {
  from { opacity: 1; transform: translateY(0); }
  to { opacity: 0; transform: translateY(6px); }
}
@keyframes trekkin-vt-settle-in {
  from { opacity: 0; transform: scale(0.988); }
  to { opacity: 1; transform: scale(1); }
}

html.${FORWARD_CLASS}::view-transition-old(root) {
  animation: 150ms cubic-bezier(0.4, 0, 1, 1) both trekkin-vt-fade-out-scale;
}
html.${FORWARD_CLASS}::view-transition-new(root) {
  animation: 250ms cubic-bezier(0.22, 1, 0.36, 1) both trekkin-vt-rise-in;
}

html.${BACK_CLASS}::view-transition-old(root) {
  animation: 140ms cubic-bezier(0.4, 0, 1, 1) both trekkin-vt-drop-out;
}
html.${BACK_CLASS}::view-transition-new(root) {
  animation: 240ms cubic-bezier(0.22, 1, 0.36, 1) both trekkin-vt-settle-in;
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
  return (
    typeof (document as ViewTransitionDocument).startViewTransition ===
    "function"
  );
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

  const doc =
    typeof document !== "undefined"
      ? (document as ViewTransitionDocument)
      : null;
  cancelActive?.();
  if (reducedMotion || !doc || typeof doc.startViewTransition !== "function") {
    update();
    onFinished?.();
    return false;
  }

  ensureTransitionStyles();
  const root = doc.documentElement;
  const directionClass = direction === "back" ? BACK_CLASS : FORWARD_CLASS;
  let transition: BrowserViewTransition | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let completed = false;
  let committed = false;

  function commit() {
    if (committed || completed) return;
    committed = true;
    flushSync(update);
  }

  function finish() {
    if (completed) return;
    completed = true;
    clearTimeout(deadline);
    root.classList.remove(ACTIVE_CLASS, directionClass);
    cancelActive = undefined;
    onFinished?.();
  }

  function skip() {
    transition?.skipTransition?.();
    finish();
  }

  root.classList.add(ACTIVE_CLASS, directionClass);
  if (prepare) flushSync(prepare);
  try {
    transition = doc.startViewTransition(commit);
  } catch (error) {
    finish();
    if (committed) throw error;
    update();
    return false;
  }

  cancelActive = skip;
  // A skipped animation can reject ready even though navigation succeeded.
  void transition.ready.catch(() => {});
  void transition.finished.then(finish, finish);
  deadline = setTimeout(() => {
    commit();
    skip();
  }, 900);
  return true;
}
