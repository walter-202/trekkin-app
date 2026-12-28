import * as Linking from "expo-linking";

// A fresh visit must work on a static Expo export without server-side rewrites.
export function createRouteLink(id: string) {
  return Linking.createURL(`/#/r/${id}`);
}

export function watchRouteLinks(open: (url: string) => void, close: () => void) {
  const change = () => {
    if (window.location.hash.startsWith("#/r/")) open(window.location.href);
    else close();
  };
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export function clearRouteLink() {
  const current = new URL(window.location.href);
  if (!current.hash.startsWith("#/r/") && !current.pathname.startsWith("/r/")) return;
  current.hash = "";
  if (current.pathname.startsWith("/r/")) current.pathname = "/";
  window.history.replaceState(window.history.state, "", current.href);
}
