import { type SharedViewTransitionOptions } from "./transitionContract";
export * from "./transitionContract";

export function focusRouteTarget(_id: string) {
  // Native accessibility follows the active view tree.
}

/** Native platforms use Reanimated for in-view motion. */
export function supportsNativeViewTransition(): boolean {
  return false;
}

export function runSharedViewTransition(
  update: () => void,
  options?: SharedViewTransitionOptions,
): boolean {
  update();
  options?.onFinished?.();
  return false;
}
