import React, { useMemo } from "react";
import { Text, View } from "react-native";
import Svg, { Path, Line } from "react-native-svg";
import { Mountain } from "lucide-react-native";
import type { Coordinates } from "../../../core/domain/types";
import { elevationProfile, highestObservedAltitude, trailEffort } from "../../../core/domain/fieldInsights";
import { calculateElevationDeltaM } from "../../../core/domain/calculations";
import { difficultyLabels } from "../plan/planSummary";
import { ui, c } from "./FieldKit";

export function TrailProfile({
  points,
  distance,
  minutes,
  gain,
}: {
  points: Coordinates[];
  distance: number;
  minutes: number;
  gain?: number;
}) {
  const profile = useMemo(() => elevationProfile(points), [points]);
  const isolatedHigh = useMemo(
    () => profile ? undefined : highestObservedAltitude(points),
    [points, profile],
  );
  const ascent = gain ?? (profile ? calculateElevationDeltaM(points).gainM : undefined);
  const effort = trailEffort(distance, ascent, minutes, profile?.peakGrade);
  const path = profile?.plot
    .map((p, i) => {
      const x = 2 + (296 * p.km) / profile.km;
      const y =
        profile.high === profile.low
          ? 43
          : 78 - (70 * (p.altitude - profile.low)) / (profile.high - profile.low);
      return (p.start || !i ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    })
    .join(" ");
  return (
    <View style={ui.panel}>
      <View style={ui.row}>
        <Mountain size={19} color={c.cta} />
        <Text accessibilityRole="header" style={[ui.label, ui.fill]}>
          Perfil de elevación
        </Text>
      </View>
      {profile ? (
        <>
          <View style={ui.soft}>
            <Text style={ui.link}>
              {Math.round(profile.low)} – {Math.round(profile.high)} m de altitud
            </Text>
            <Svg
              width="100%"
              height={88}
              viewBox="0 0 300 88"
              preserveAspectRatio="none"
              aria-hidden
            >
              {[8, 43, 78].map((y) => (
                <Line
                  key={y}
                  x1="0"
                  x2="300"
                  y1={y}
                  y2={y}
                  stroke={c.successBorder}
                  strokeDasharray="4 4"
                />
              ))}
              <Path
                d={path}
                fill="none"
                stroke={c.cta}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <View style={ui.row}>
              <Text style={[ui.body, ui.fill]}>Inicio</Text>
              <Text style={ui.body}>{profile.km.toFixed(2)} km</Text>
            </View>
          </View>
          <Text style={ui.body}>
            Altitud en el {profile.coverage}% del recorrido.
            {profile.peakGrade !== 0
              ? " Mayor pendiente media observada en tramos de al menos 100 m: " +
                (profile.peakGrade > 0 ? "+" : "") +
                profile.peakGrade +
                "%."
              : ""}
          </Text>
        </>
      ) : (
        <Text style={ui.body}>
          {isolatedHigh != null && (
            <Text style={ui.link}>Máxima observada de {Math.round(isolatedHigh)} m. </Text>
          )}
          Sin muestras suficientes para dibujar el perfil.
          {ascent != null ? " Ascenso registrado de " + Math.round(ascent) + " m." : ""}
        </Text>
      )}
      <Text style={ui.label}>Esfuerzo orientativo · {difficultyLabels[effort.level]}</Text>
      <Text style={ui.body}>
        {effort.equivalent.toFixed(1)} km de esfuerzo
        {ascent == null
          ? " según la distancia disponible."
          : " al sumar 1 km por cada 100 m de ascenso."}{" "}
        El nivel considera también la duración y las pendientes disponibles. Evalúa por separado el
        terreno y la altura.
      </Text>
    </View>
  );
}
