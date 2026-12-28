import type { TrackDbConnection } from "./activityTrackDb";

export function openNativeTrackDb(name: string): TrackDbConnection {
  const SQLite = require("expo-sqlite") as typeof import("expo-sqlite");
  return SQLite.openDatabaseSync(name);
}
