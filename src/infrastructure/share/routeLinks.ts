import * as Linking from "expo-linking";

export function createRouteLink(id: string) {
  return Linking.createURL(`r/${id}`);
}

export function watchRouteLinks(open: (url: string) => void, _close: () => void) {
  const subscription = Linking.addEventListener("url", ({ url }) => open(url));
  return () => subscription.remove();
}

export function clearRouteLink() {
  // Native deep links are events. There is no address bar to update.
}
