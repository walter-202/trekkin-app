/**
 * Seed PROPUESTA de rutas HU-03 — SOLO PARA POBLAR DATOS DE PRUEBA.
 * Nunca importado por la app ni por servicios. Datos base del proyecto hermano,
 * adaptados a RouteModel + firestore.rules de trekkin-app.
 * Los devs de HU-03 refinan campos libremente: el script NUNCA sobrescribe docs existentes.
 *
 * Reglas que respeta: create exige status draft/in_review + creatorId == auth.uid;
 * la publicación la hace el mismo admin en segunda escritura.
 * Requiere: seed de admins previo (npm run seed:test) + SEED_PASSWORD.
 * Uso: SEED_PASSWORD="..." npm run seed:routes
 */
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import cfg from '../firebase-applet-config.json' with { type: 'json' };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FS = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
const OWNER_EMAIL = 'wfernando.aguilarm@gmail.com';
const PASSWORD = process.env.SEED_PASSWORD?.trim();
if (!PASSWORD) {
  console.error('Error: variable de entorno SEED_PASSWORD no definida. Ejecuta con SEED_PASSWORD="<clave>" npm run seed:routes');
  process.exit(1);
}

// --- Datos propuesta (los devs HU-03 refinan: campos, fotos, waypoints) ---
const ROUTES = [
  {
    id: 'route-takesi',
    title: 'Ruta del Takesi (Camino del Inca)',
    description: 'Travesía prehispánica pavimentada que une el altiplano andino a más de 4,600 msnm con los valles cálidos de los Yungas. Sendero empedrado incaico bien conservado con cascadas y flora tropical.',
    region: 'Mururata / Yungas, La Paz',
    startPoint: { name: 'Mina San Francisco (Ventilla)', lat: -16.5385, lng: -67.8924 },
    endPoint: { name: 'Yanacachi (Yungas)', lat: -16.3982, lng: -67.7421 },
    distanceKm: 42.5, durationMinutes: 1080, elevationGainM: 350, difficulty: 'moderado', modality: 'acompañado',
    waypoints: [
      { lat: -16.5385, lng: -67.8924, altitude: 4300 }, { lat: -16.5298, lng: -67.8812, altitude: 4650 },
      { lat: -16.5122, lng: -67.8643, altitude: 4100 }, { lat: -16.4854, lng: -67.8398, altitude: 3450 },
      { lat: -16.4521, lng: -67.8105, altitude: 2800 }, { lat: -16.4219, lng: -67.7784, altitude: 2200 },
      { lat: -16.3982, lng: -67.7421, altitude: 1850 },
    ],
    checkpoints: [
      { id: 'cp-takesi-1', name: 'Paso Cumbre Takesi (Abra)', category: 'vista', lat: -16.5298, lng: -67.8812, notes: 'Punto más alto (4,650 msnm). Viento gélido continuo y vista del glaciar Mururata.', createdAt: 1720000000000 },
      { id: 'cp-takesi-2', name: 'Campamento Comunidad Takesi', category: 'camping', lat: -16.4854, lng: -67.8398, notes: 'Zona de acampe segura con fuente de agua limpia proveniente de deshielo andino.', createdAt: 1720000000000 },
      { id: 'cp-takesi-3', name: 'Puente Colgante Río Kakapi', category: 'agua', lat: -16.4521, lng: -67.8105, notes: 'Punto de recarga de agua (filtrar recomendablemente). Entrada a la selva alta.', createdAt: 1720000000000 },
    ],
    photos: ['https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80'],
  },
  {
    id: 'route-choro',
    title: 'Ruta del Choro (La Cumbre - Coroico)',
    description: 'El trekking andino más famoso de Bolivia. Desciende desde los 4,850 msnm en La Cumbre hasta los 1,250 msnm en Chairo (inicio a Coroico; ~3,600 m de descenso neto y ~1,250 m de ascenso acumulado en tramos intermedios). Pavimento inca escalonado, selva húmeda de montaña y puentes rústicos.',
    region: 'Cordillera Real a Nor Yungas',
    startPoint: { name: 'La Cumbre (Carretera La Paz - Coroico)', lat: -16.3352, lng: -68.0418 },
    endPoint: { name: 'Chairo (Inicio a Coroico)', lat: -16.2084, lng: -67.7029 },
    distanceKm: 58.0, durationMinutes: 1800, elevationGainM: 1250, difficulty: 'experto', modality: 'acompañado',
    waypoints: [
      { lat: -16.3352, lng: -68.0418, altitude: 4850 }, { lat: -16.3015, lng: -68.0125, altitude: 3900 },
      { lat: -16.2741, lng: -67.9542, altitude: 3100 }, { lat: -16.2512, lng: -67.8943, altitude: 2350 },
      { lat: -16.2305, lng: -67.8124, altitude: 1750 }, { lat: -16.2084, lng: -67.7029, altitude: 1250 },
    ],
    checkpoints: [
      { id: 'cp-choro-1', name: 'Abra Apacheta La Cumbre', category: 'vista', lat: -16.3352, lng: -68.0418, notes: 'Punto de partida a 4,850 msnm. Ropa térmica obligatoria antes de iniciar descenso.', createdAt: 1720100000000 },
      { id: 'cp-choro-2', name: 'Campamento Challapampa', category: 'camping', lat: -16.2741, lng: -67.9542, notes: 'Refugio de acampe junto al río. Cuota local comunitaria de acampe.', createdAt: 1720100000000 },
      { id: 'cp-choro-3', name: 'Paso Colgante Río Coscapa', category: 'peligro', lat: -16.2512, lng: -67.8943, notes: 'Precaución durante temporada de lluvias (diciembre a marzo). Cruce con cables.', createdAt: 1720100000000 },
    ],
    photos: ['https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=800&q=80'],
  },
  {
    id: 'route-valle-animas',
    title: 'Cañón y Cresta del Valle de las Ánimas',
    description: 'Paseo geológico por agujas de arcilla gigantes esculpidas por la erosión en la cuenca sur de La Paz, con vista panorámica inigualable al nevado Illimani.',
    region: 'Zona Sur, La Paz',
    startPoint: { name: 'Entrada Apaña / Ovejuyo', lat: -16.5412, lng: -68.0345 },
    endPoint: { name: 'Mirador de los Órganos', lat: -16.5598, lng: -68.0121 },
    distanceKm: 7.2, durationMinutes: 160, elevationGainM: 270, difficulty: 'facil', modality: 'solo',
    waypoints: [
      { lat: -16.5412, lng: -68.0345, altitude: 3750 }, { lat: -16.5492, lng: -68.0261, altitude: 3880 },
      { lat: -16.5551, lng: -68.0195, altitude: 3950 }, { lat: -16.5598, lng: -68.0121, altitude: 4020 },
    ],
    checkpoints: [
      { id: 'cp-animas-1', name: 'Mirador Illimani Majestic', category: 'vista', lat: -16.5551, lng: -68.0195, notes: 'Punto ideal para fotografía al atardecer cuando el sol alumbra el Illimani.', createdAt: 1720200000000 },
    ],
    photos: ['https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80'],
  },
  {
    id: 'route-condoriri',
    title: 'Laguna Chiar Khota & Glaciares del Condoriri',
    description: 'Circuito andino de alta montaña por el macizo del Condoriri (Cordillera Real). Lagunas glaciares esmeralda, rebaños de llamas y aproximación al Ala Izquierda y Cabeza del Cóndor.',
    region: 'Cordillera Real, Tuni Condoriri',
    startPoint: { name: 'Represa Tuni', lat: -16.2112, lng: -68.2541 },
    endPoint: { name: 'Campamento Base Chiar Khota', lat: -16.1834, lng: -68.2432 },
    distanceKm: 14.8, durationMinutes: 340, elevationGainM: 300, difficulty: 'moderado', modality: 'solo',
    waypoints: [
      { lat: -16.2112, lng: -68.2541, altitude: 4400 }, { lat: -16.1998, lng: -68.2492, altitude: 4520 },
      { lat: -16.1895, lng: -68.2458, altitude: 4600 }, { lat: -16.1834, lng: -68.2432, altitude: 4700 },
    ],
    checkpoints: [
      { id: 'cp-condor-1', name: 'Laguna Tuni Desagüe', category: 'agua', lat: -16.2112, lng: -68.2541, notes: 'Inicio del sendero bordeando la represa.', createdAt: 1720300000000 },
      { id: 'cp-condor-2', name: 'Refugio Andino Base Chiar Khota', category: 'refugio', lat: -16.1834, lng: -68.2432, notes: 'Base para ascensiones al Pequeño Alpamayo y Condoriri.', createdAt: 1720300000000 },
    ],
    photos: ['https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=800&q=80'],
  },
  {
    id: 'route-unandes-ucb-obrajes',
    title: 'Conexión UNANDES — UCB Obrajes',
    description: 'Ruta corta de conexión urbana y trekking suave entre la Universidad de Los Andes (Av. Los Leones) y el campus de la Universidad Católica Boliviana San Pablo (Calle 2 de Obrajes). Ideal para caminata matutina, descenso panorámico y aclimatación.',
    region: 'Zona Sur / Miraflores, La Paz',
    startPoint: { name: 'Universidad de Los Andes (Av. Los Leones)', lat: -16.518784, lng: -68.114406 },
    endPoint: { name: 'Universidad Católica Boliviana San Pablo (Calle 2)', lat: -16.522639, lng: -68.111930 },
    distanceKm: 0.85, durationMinutes: 18, elevationGainM: 0, difficulty: 'facil', modality: 'solo',
    waypoints: [
      { lat: -16.518784, lng: -68.114406, altitude: 3640 },
      { lat: -16.519350, lng: -68.113980, altitude: 3625 },
      { lat: -16.520120, lng: -68.113420, altitude: 3610 },
      { lat: -16.520950, lng: -68.112850, altitude: 3595 },
      { lat: -16.521800, lng: -68.112350, altitude: 3585 },
      { lat: -16.522639, lng: -68.111930, altitude: 3580 },
    ],
    checkpoints: [
      { id: 'cp-unandes-1', name: 'Puerta Principal UNANDES', category: 'descanso', lat: -16.518784, lng: -68.114406, notes: 'Punto de partida en la Universidad de Los Andes sobre Av. Los Leones.', createdAt: 1720400000000 },
      { id: 'cp-unandes-2', name: 'Curva Panorámica Los Leones', category: 'vista', lat: -16.520120, lng: -68.113420, notes: 'Vista abierta hacia los puentes Trillizos y el valle de Obrajes.', createdAt: 1720400000000 },
      { id: 'cp-unandes-3', name: 'Entrada Campus UCB (Calle 2)', category: 'refugio', lat: -16.522639, lng: -68.111930, notes: 'Llegada al campus de la Universidad Católica Boliviana San Pablo.', createdAt: 1720400000000 },
    ],
    photos: ['https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80'],
  },
];

// --- Preview polyline6 compacto (mismo contrato que src/core/domain/routePreview.ts) ---
const MAX_PREVIEW_POINTS = 200;
const MAX_PREVIEW_ENCODED_LEN = 4096;
const MIN_PMTILES_BYTE_SIZE = 4096;

function encodeDelta(delta) {
  let value = delta < 0 ? -(delta * 2) - 1 : delta * 2;
  let encoded = '';
  while (value >= 0x20) {
    encoded += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
    value = Math.floor(value / 32);
  }
  return encoded + String.fromCharCode(value + 63);
}

function sampleEvenly(points, maxCount) {
  if (points.length <= maxCount) return points;
  const sampled = [];
  const lastIndex = points.length - 1;
  for (let i = 0; i < maxCount; i += 1) {
    sampled.push(points[Math.round((i * lastIndex) / (maxCount - 1))]);
  }
  return sampled;
}

function buildRoutePreview(points) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('Route preview requires at least two coordinates.');
  }
  const bounded = sampleEvenly(points, MAX_PREVIEW_POINTS);
  let prevLat = 0;
  let prevLng = 0;
  let polyline = '';
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const pt of bounded) {
    const qLat = Math.round(pt.lat * 1_000_000);
    const qLng = Math.round(pt.lng * 1_000_000);
    polyline += encodeDelta(qLat - prevLat);
    polyline += encodeDelta(qLng - prevLng);
    prevLat = qLat;
    prevLng = qLng;
    const lat = qLat / 1_000_000;
    const lng = qLng / 1_000_000;
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }

  if (polyline.length === 0 || polyline.length > MAX_PREVIEW_ENCODED_LEN) {
    throw new Error('Route preview polyline is outside the encoded size limit.');
  }

  return {
    version: 1,
    encoding: 'polyline6',
    polyline,
    pointCount: bounded.length,
    bbox: { minLng, minLat, maxLng, maxLat },
  };
}

function resolvePmtilesByteSize(routeId) {
  const localPath = join(ROOT, 'assets', 'offline-pmtiles', routeId, 'basemap.pmtiles');
  if (existsSync(localPath)) {
    const size = statSync(localPath).size;
    if (size >= MIN_PMTILES_BYTE_SIZE) return size;
  }
  return MIN_PMTILES_BYTE_SIZE;
}

// --- Codificador Firestore REST ---
const enc = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc).filter(Boolean) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]).filter(([, x]) => x)) } };
};
const mask = (fields, deleteFields = []) =>
  [...Object.keys(fields), ...deleteFields]
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join('&');
async function req(token, method, path, fields, deleteFields = []) {
  const maskQuery = fields || deleteFields.length > 0 ? mask(fields ?? {}, deleteFields) : '';
  const url = `${FS}/${path}?key=${cfg.apiKey}` + (maskQuery ? `&${maskQuery}` : '');
  const hasBody = fields !== undefined || deleteFields.length > 0;
  const r = await fetch(url, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(hasBody ? { body: JSON.stringify({ fields: fields ?? {} }) } : {}),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

(async () => {
  console.log('Seed PROPUESTA de rutas HU-03 (no sobrescribe existentes).\n');
  const app = initializeApp(cfg);
  const cred = await signInWithEmailAndPassword(getAuth(app), OWNER_EMAIL, PASSWORD).catch(() => null);
  if (!cred) throw new Error(`Sin sesión admin (${OWNER_EMAIL}). Corre primero: npm run seed:test`);
  const token = await cred.user.getIdToken();
  const uid = cred.user.uid;
  const now = Date.now();

  for (const route of ROUTES) {
    const existing = await req(token, 'GET', `routes/${route.id}`);
    const preview = buildRoutePreview(route.waypoints);
    const artifactsData = {
      version: 1,
      gpx: {
        kind: 'gpx',
        version: 1,
        storagePath: `routes/${route.id}/v1/route.gpx`,
        fileName: 'route.gpx',
        mimeType: 'application/gpx+xml',
        byteSize: Math.max(1024, (route.waypoints?.length || 2) * 140),
        status: 'uploaded',
        updatedAt: now,
      },
      pmtiles: {
        kind: 'pmtiles',
        version: 1,
        storagePath: `routes/${route.id}/v1/basemap.pmtiles`,
        fileName: 'basemap.pmtiles',
        mimeType: 'application/vnd.pmtiles',
        byteSize: resolvePmtilesByteSize(route.id),
        status: 'uploaded',
        updatedAt: now,
      },
    };

    if (existing) {
      const updates = {};
      const deleteFields = [];
      if (!existing.fields?.artifacts) {
        updates.artifacts = enc(artifactsData);
      }
      if (!existing.fields?.preview) {
        updates.preview = enc(preview);
      }
      if (existing.fields?.elevationGainM === undefined && typeof route.elevationGainM === 'number') {
        updates.elevationGainM = enc(route.elevationGainM);
      }
      if (existing.fields?.waypoints && existing.fields?.status?.stringValue === 'published') {
        deleteFields.push('waypoints');
      }
      if (Object.keys(updates).length > 0 || deleteFields.length > 0) {
        updates.updatedAt = { integerValue: String(now) };
        console.log(`  actualizando ruta existente (artifacts/preview/sin waypoints): ${route.id}`);
        await req(token, 'PATCH', `routes/${route.id}`, updates, deleteFields);
      } else {
        console.log(`  existe, al día: ${route.id}`);
      }
      continue;
    }
    // Fase 1: crear como borrador (único status permitido al crear por reglas).
    await req(token, 'PATCH', `routes/${route.id}`, {
      ...enc({ ...route, status: 'draft', isPrivate: false, creatorId: uid, creatorName: 'Fernando Aguilar', createdAt: now, updatedAt: now }).mapValue.fields,
    });
    // Fase 2: publicar como admin con preview compacto y omitiendo waypoints en el doc publicado.
    await req(
      token,
      'PATCH',
      `routes/${route.id}`,
      {
        status: { stringValue: 'published' },
        reviewedBy: { stringValue: uid },
        reviewedAt: { integerValue: String(now) },
        moderationNotes: { stringValue: 'Seed propuesta inicial (pendiente refinamiento HU-03).' },
        preview: enc(preview),
        artifacts: enc(artifactsData),
        updatedAt: { integerValue: String(now) },
      },
      ['waypoints'],
    );
    console.log(`  publicada (propuesta): ${route.id} — ${route.title}`);
  }
  console.log('\nListo. Guest verá el catálogo cuando HU-03 lo lea (status published, públicas).');
})();
