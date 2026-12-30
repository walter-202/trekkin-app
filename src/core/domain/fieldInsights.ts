import type { Coordinates, RouteDifficulty, TrekkinActivity } from "./types";
import { haversineKm, suggestRouteDifficulty } from "./calculations";

/** Keep a margin around the warning distance so GPS jitter does not repeat alerts. */
export function deviationAlert(meters: number, alreadyOutside: boolean): boolean {
  return meters > (alreadyOutside ? 35 : 50);
}

/** Isolated samples can report a measured high without inventing a continuous profile. */
export function highestObservedAltitude(points: readonly Coordinates[]): number | undefined {
  let highest: number | undefined;
  for (const { altitude } of points) {
    if (altitude != null && Number.isFinite(altitude) && (highest == null || altitude > highest)) {
      highest = altitude;
    }
  }
  return highest;
}

type TraceSample = { km: number; altitude: number; start: boolean };

/** Distances follow the track. A pause or missing altitude breaks the profile. */
export function elevationProfile(points: readonly Coordinates[]) {
  const samples: TraceSample[] = [];
  let km = 0,
    low = Infinity,
    high = -Infinity,
    peakGrade = 0,
    measured = 0;
  let anchor: TraceSample | undefined;
  for (const [index, point] of points.entries()) {
    const previous = points[index - 1];
    const start = !previous || !!point.segmentStart;
    const delta = start ? 0 : haversineKm(previous, point);
    km += delta;
    if (!Number.isFinite(point.altitude)) {
      anchor = undefined;
      continue;
    }
    const altitude = point.altitude!;
    const sample = { km, altitude, start: start || !anchor };
    low = Math.min(low, altitude);
    high = Math.max(high, altitude);
    if (!sample.start) measured += delta;
    // Ignore short GPS oscillations. The grade is a signed average over at least 100 m.
    if (sample.start || !anchor) anchor = sample;
    else if (km - anchor.km >= 0.1) {
      const grade = (altitude - anchor.altitude) / ((km - anchor.km) * 10);
      if (Math.abs(grade) > Math.abs(peakGrade)) peakGrade = grade;
      anchor = sample;
    }
    samples.push(sample);
  }
  if (!measured || !km) return null;
  // Retain both extremes of each bucket without drawing across a missing segment.
  const plot: TraceSample[] = [];
  const stride = Math.ceil(samples.length / 120);
  for (let i = 0; i < samples.length; i += stride) {
    const group = samples.slice(i, i + stride);
    const min = group.reduce((a, b) => (a.altitude < b.altitude ? a : b));
    const max = group.reduce((a, b) => (a.altitude > b.altitude ? a : b));
    const split = group.some((p) => p.start);
    for (const p of group) {
      if (p === min || p === max || p === group[0] || p === group.at(-1)) {
        plot.push(split && stride > 1 ? { ...p, start: true } : p);
      }
    }
  }
  return {
    plot,
    low,
    high,
    km,
    coverage: Math.round((100 * measured) / km),
    peakGrade: Math.round(peakGrade),
  };
}

/** Terrain effort is advisory. It never replaces a route's published rating. */
export function trailEffort(distanceKm: number, gain?: number, minutes = 0, grade = 0) {
  const ascent = Math.max(0, gain ?? 0);
  const equivalent = Math.max(0, distanceKm) + ascent / 100;
  const base = suggestRouteDifficulty(distanceKm, ascent);
  const levels: RouteDifficulty[] = ["facil", "moderado", "dificil", "experto"];
  const effort =
    equivalent >= 30 || minutes >= 600
      ? 3
      : equivalent >= 16 || minutes >= 360
        ? 2
        : equivalent >= 7 || minutes >= 180
          ? 1
          : 0;
  const slope = Math.abs(grade) >= 25 ? 2 : Math.abs(grade) >= 15 ? 1 : 0;
  return { equivalent, level: levels[Math.max(effort, levels.indexOf(base), slope)] };
}

export const terrainLabels = { trail: "Sendero", rock: "Roca", snow: "Nieve" } as const;
export type Terrain = keyof typeof terrainLabels;
export function gearFor(
  minutes: number,
  terrain: Terrain,
  overnight: boolean,
  level: RouteDifficulty,
) {
  const list = [
    "Agua y comida",
    "Abrigo e impermeable",
    "Botiquín y protección solar",
    "Mapa descargado y batería",
  ];
  if (minutes >= 240 || overnight)
    list.push("Frontal y pilas de repuesto", "Reserva de agua y energía");
  if (terrain === "rock" || level === "dificil" || level === "experto")
    list.push("Calzado de buen agarre y bastones");
  if (terrain === "snow")
    list.push("Guantes térmicos y gafas de nieve", "Equipo de tracción adecuado al terreno");
  if (overnight) list.push("Carpa, aislante y saco de dormir", "Agua segura para el campamento");
  return list;
}

export function personalStats(
  records: readonly TrekkinActivity[],
  userId: string,
  days: number,
  now: number,
) {
  const valid = records.filter(
    (a) =>
      a.userId === userId &&
      (a.status === "completed" || a.status === "incomplete") &&
      a.startedAt <= now,
  );
  const since = now - days * 86400000;
  const current = valid.filter((a) => !days || a.startedAt >= since);
  const previous = valid.filter(
    (a) => days && a.startedAt < since && a.startedAt >= since - days * 86400000,
  );
  const distance = (rows: TrekkinActivity[]) =>
    rows.reduce((sum, r) => sum + r.distanceCoveredKm, 0);
  const km = distance(current);
  const seconds = current.reduce((s, r) => s + r.durationSeconds, 0);
  return {
    total: current.length,
    completed: current.filter((r) => r.status === "completed").length,
    km,
    seconds,
    longest: current.reduce((v, r) => Math.max(v, r.distanceCoveredKm), 0),
    speed: seconds > 0 ? (km * 3600) / seconds : null,
    change: previous.length ? km - distance(previous) : null,
    recent: current
      .slice()
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 5)
      .reverse(),
  };
}
