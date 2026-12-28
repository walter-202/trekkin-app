import React, { memo, useId, useMemo, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import Svg, {
  Path,
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Rect,
} from "react-native-svg";
import { splitTrackSegments } from "../../../core/domain/trackFormats";
import type { Coordinates, RouteModel } from "../../../core/domain/types";
import { AndeanTheme } from "../../theme";

const { colors: c } = AndeanTheme;

/** Decorative ridge shared by the catalog masthead and the missing-photo state. */
export const Ridge = memo(function Ridge() {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 280 92"
      preserveAspectRatio="xMaxYMax meet"
    >
      <Circle cx={208} cy={37} r={29} fill={c.amberLight} opacity={0.09} />
      <Circle cx={208} cy={37} r={21} fill={c.warningSoft} />
      <Path
        d="M0 92L40 83 86 55 107 61 133 41 152 51 176 37 214 65 247 39 280 54V92Z"
        fill={c.cta}
      />
      <Path
        d="M45 92L99 74 124 53 136 50 166 18 183 38 193 42 204 54 230 62 251 71 280 65V92Z"
        fill={c.successText}
      />
      <Path d="M104 91L157 36 166 18 174 47 201 79Z" fill={c.primaryDark} />
      <Path
        d="M145 41L166 18 183 38 193 42 205 55 185 45 174 38 180 52 167 32 163 42 161 35 143 51 151 38Z"
        fill={c.successBorder}
      />
      <Path
        d="M46 92L95 84 116 76 139 79 163 71 183 74 210 60 218 61 251 44 269 28 280 31V92Z"
        fill={c.cardElevated}
      />
      <Path
        d="M34 92L103 86 163 84 187 79 209 80 253 62 280 60V92Z"
        fill={c.cta}
      />
      <Path
        d="M139 90Q164 85 189 84T211 77Q211 75 221 74L267 53"
        stroke={c.primaryLight}
        strokeWidth={1.6}
        strokeDasharray="4 4"
        fill="none"
      />
      <Circle cx={267} cy={53} r={3.2} fill={c.primaryLight} />
      <Path
        d="M98 33h32m-10 -5h19M223 22h31m-22 -6h12"
        stroke={c.textSecondary}
        strokeWidth={1.4}
        strokeLinecap="round"
        opacity={0.5}
      />
    </Svg>
  );
});

export function RouteImage({
  route,
  shade = false,
}: {
  route: Pick<RouteModel, "title" | "coverImageUrl" | "photos">;
  shade?: boolean;
}) {
  const [broken, setBroken] = useState<string>();
  const src = route.coverImageUrl || route.photos?.[0];
  const id = "scrim" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: c.backgroundSecondary, overflow: "hidden" },
      ]}
      pointerEvents="none"
    >
      {src && src !== broken ? (
        <Image
          style={StyleSheet.absoluteFill}
          source={{ uri: src }}
          resizeMode="cover"
          fadeDuration={0}
          accessibilityLabel={`Foto de ${route.title}`}
          onError={() => setBroken(src)}
        />
      ) : (
        <Ridge />
      )}
      {shade && (
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={c.background} stopOpacity={0.59} />
              <Stop offset="100%" stopColor={c.background} stopOpacity={0.96} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      )}
    </View>
  );
}

/** Scale the actual GPX to the thumbnail while preserving pauses and aspect ratio. */
export function TrailThumbnail({ points }: { points: Coordinates[] }) {
  const path = useMemo(() => {
    if (points.length < 2) return "";
    const xs = points.map(
      (p) => p.lng * Math.cos((points[0].lat * Math.PI) / 180),
    );
    const ys = points.map((p) => -p.lat);
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (let i = 0; i < xs.length; i++) {
      left = Math.min(xs[i], left);
      top = Math.min(ys[i], top);
      right = Math.max(xs[i], right);
      bottom = Math.max(ys[i], bottom);
    }
    const width = right - left,
      height = bottom - top;
    const scale = 48 / (Math.max(width, height) || 1);
    let i = 0;
    return splitTrackSegments(points)
      .map((segment) =>
        segment
          .map((_, idx) => {
            const x = 32 + (xs[i] - left - width / 2) * scale;
            const y = 32 + (ys[i] - top - height / 2) * scale;
            i++;
            return (idx ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
          })
          .join(""),
      )
      .join("");
  }, [points]);
  return path ? (
    <Svg width="100%" height="100%" viewBox="0 0 64 64">
      <Path
        stroke={c.successText}
        fill="none"
        strokeWidth={1}
        d="M0 20H64M0 40H64M20 0V64M40 0V64"
      />
      <Path
        d={path}
        stroke={c.primaryLight}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  ) : (
    <Ridge />
  );
}
