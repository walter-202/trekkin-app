import type { EditableWaypoint } from "../../../infrastructure/map/mapBridge";
import { AndeanTheme as theme } from "../../theme";

/** A delayed drag event must never move a different point after switching selection. */
export function sameWaypoint(a?: EditableWaypoint, b?: EditableWaypoint): boolean {
  return !!a && !!b && a.index === b.index && a.lat === b.lat && a.lng === b.lng;
}

export const WAYPOINT_CSS = `
.trekkin-waypoint {
  width: ${theme.touchTarget}px;
  height: ${theme.touchTarget}px;
  display: grid;
  place-items: center;
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.trekkin-waypoint:active { cursor: grabbing; }
.trekkin-waypoint::before {
  content: attr(data-number);
  min-width: 22px;
  padding: 0 3px;
  border-radius: 18px;
  background: ${theme.colors.cta};
  color: ${theme.colors.white};
  font: 700 12px/28px system-ui, sans-serif;
  text-align: center;
  border: 2px solid ${theme.colors.white};
  box-shadow: 0 1px 4px ${theme.colors.inkSecondary};
}
`;
