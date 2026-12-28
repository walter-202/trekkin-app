import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { PMTiles, TileType } from "pmtiles";

type Bounds = { minLat: number; maxLat: number; minLng: number; maxLng: number };
type Point = { lat: number; lng: number };
const layers = ["earth", "landcover", "landuse", "water", "waterway", "transportation", "roads"] as const;
type Path = { layer: typeof layers[number]; d: string };

// Fixed budgets per native SVG frame on older phones. Do not fetch adjacent
// zoom levels or load an archive into memory if a tile is unavailable.
const MAX_TILES = 4;
const MAX_RANGE = 256 * 1024;
const MAX_TILE_BYTES = 512 * 1024;
const MAX_POINTS = 4800;
const MAX_FEATURES = 2400;
const PAD = 16;

function world({ lat, lng }: Point) {
  const radians = Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180;
  return { x: (lng + 180) / 360, y: (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 };
}

function fromWorld(x: number, y: number): Point {
  return {
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI,
    lng: x * 360 - 180,
  };
}

/** Same Mercator frame for local tiles, GPS, gestures and coordinate readout. */
export function localViewport(bounds: Bounds, width: number, height: number) {
  const nw = world({ lat: bounds.maxLat, lng: bounds.minLng });
  const se = world({ lat: bounds.minLat, lng: bounds.maxLng });
  const scale = Math.min(
    Math.max(1, width - 2 * PAD) / Math.max(1e-9, se.x - nw.x),
    Math.max(1, height - 2 * PAD) / Math.max(1e-9, se.y - nw.y),
  );
  const left = (nw.x + se.x - width / scale) / 2;
  const top = (nw.y + se.y - height / scale) / 2;
  const project = (x: number, y: number) => ({ x: (x - left) * scale, y: (y - top) * scale });
  const unproject = (x: number, y: number) => fromWorld(left + x / scale, top + y / scale);
  const point = (location: Point) => {
    const { x, y } = world(location);
    return project(x, y);
  };
  const frameAt = (center: Point, zoom: number): Bounds => {
    const target = world(center);
    const dx = Math.min(0.5, (width - 2 * PAD) / (2 * scale * 2 ** zoom));
    const dy = Math.min(0.5, (height - 2 * PAD) / (2 * scale * 2 ** zoom));
    const cx = Math.max(dx, Math.min(1 - dx, target.x));
    const cy = Math.max(dy, Math.min(1 - dy, target.y));
    const a = fromWorld(cx - dx, cy - dy);
    const b = fromWorld(cx + dx, cy + dy);
    return { minLat: b.lat, minLng: a.lng, maxLat: a.lat, maxLng: b.lng };
  };
  return { left, top, right: left + width / scale, bottom: top + height / scale,
    scale, project, point, unproject, frameAt };
}

export function projectStaticPoint(point: Point, bounds: Bounds, width: number, height: number) {
  return localViewport(bounds, width, height).point(point);
}

export async function readStaticBasemap(
  read: (offset: number, length: number) => Promise<ArrayBuffer>,
  bounds: Bounds,
  width: number,
  height: number,
  onExtent?: (extent: Bounds) => void,
): Promise<Path[]> {
  if (![width, height, ...Object.values(bounds)].every(Number.isFinite) ||
      width <= 2 * PAD || height <= 2 * PAD ||
      bounds.minLng < -180 || bounds.maxLng > 180 ||
      bounds.minLat < -90 || bounds.maxLat > 90 ||
      bounds.maxLat < bounds.minLat || bounds.maxLng < bounds.minLng) return [];
  try {
    let requests = 0;
    const pack = new PMTiles({
      getKey: () => "local-static",
      getBytes: async (offset, length) => {
        if (++requests > 12 || !Number.isSafeInteger(offset) || offset < 0 ||
            !Number.isSafeInteger(length) || length < 1 || length > MAX_RANGE) {
          throw new Error("El rango del mapa excede el límite local.");
        }
        const data = await read(offset, length);
        if (data.byteLength > length) throw new Error("Rango de mapa inválido.");
        return { data };
      },
    });
    const header = await pack.getHeader();
    if (header.tileType !== TileType.Mvt || header.minZoom > header.maxZoom ||
        bounds.maxLat < header.minLat || bounds.minLat > header.maxLat ||
        bounds.maxLng < header.minLon || bounds.minLng > header.maxLon) return [];

    onExtent?.({ minLat: header.minLat, maxLat: header.maxLat, minLng: header.minLon, maxLng: header.maxLon });
    const view = localViewport(bounds, width, height);
    const zoom = Math.max(header.minZoom, Math.ceil(Math.log2(view.scale / 256)));
    const tiles: { x: number; y: number; z: number }[] = [];
    for (let z = Math.min(22, header.maxZoom, zoom); z >= header.minZoom; z--) {
      const n = 2 ** z;
      const x0 = Math.max(0, Math.floor(view.left * n));
      const y0 = Math.max(0, Math.floor(view.top * n));
      const x1 = Math.min(n - 1, Math.floor(view.right * n));
      const y1 = Math.min(n - 1, Math.floor(view.bottom * n));
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_TILES) continue;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) tiles.push({ x, y, z });
      }
      break;
    }

    const paths: Path[] = [];
    for (const { x, y, z } of tiles) {
      const raw = await pack.getZxy(z, x, y);
      if (!raw || raw.data.byteLength > MAX_TILE_BYTES) continue;
      const tile = new VectorTile(new PbfReader(raw.data));
      const factor = view.scale / 2 ** z;
      const origin = view.project(x / 2 ** z, y / 2 ** z);
      let points = Math.floor(MAX_POINTS / tiles.length);
      let features = Math.floor(MAX_FEATURES / tiles.length);
      for (const layer of layers) {
        const source = tile.layers[layer];
        if (!source || !source.extent) continue;
        const unit = factor / source.extent;
        const polygon = layer === "earth" || layer === "landcover" || layer === "landuse" || layer === "water";
        const xmin = -origin.x / unit, xmax = (width - origin.x) / unit;
        const ymin = -origin.y / unit, ymax = (height - origin.y) / unit;
        let d = "";
        for (let i = 0; i < source.length && features > 0 && points >= 2; i++) {
          features--;
          const feature = source.feature(i);
          if (feature.type !== (polygon ? 3 : 2)) continue;
          const [west, north, east, south] = feature.bbox();
          if (east < xmin || west > xmax || south < ymin || north > ymax) continue;
          for (const ring of feature.loadGeometry()) {
            if (points < 3) break;
            // MultiLineString features can include hundreds of disconnected
            // roads. Keep off-screen parts from exhausting the visible budget.
            if (ring.length < 2 ||
                ring.every(p => p.x < xmin) || ring.every(p => p.x > xmax) ||
                ring.every(p => p.y < ymin) || ring.every(p => p.y > ymax)) continue;
            const samples = Math.min(400, points, ring.length);
            let subpath = "", last = "", count = 0;
            for (let j = 0; j < samples; j++) {
              const p = ring[Math.round(j * (ring.length - 1) / (samples - 1))];
              const xy = Math.round(origin.x + p.x * unit) + " " + Math.round(origin.y + p.y * unit);
              if (last === xy) continue;
              subpath += (count++ ? "L" : "M") + xy;
              last = xy;
            }
            if (count < (polygon ? 3 : 2)) continue;
            points -= count;
            d += subpath + (polygon ? "Z" : "");
          }
        }
        if (d) paths.push({ layer, d });
      }
    }
    return paths.sort((a, b) => layers.indexOf(a.layer) - layers.indexOf(b.layer));
  } catch {
    // An unreadable pack must leave the caller free to draw only the GPX.
    return [];
  }
}
