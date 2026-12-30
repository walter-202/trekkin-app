import { localMapRuntime } from "../../../infrastructure/map/localMapRuntime";
import {
  DEFAULT_CENTER,
  DEFAULT_MAP_THEME,
  DEFAULT_ZOOM,
  buildOfflineVectorStyle,
  resolveOnlineMapStyle,
  type OnlineMapTheme,
} from "../../../infrastructure/map/mapStyle";
import { AndeanTheme } from "../../theme";
import { WAYPOINT_CSS } from "./waypointHandle";
import { CALLOUT_CSS, MARKER_ROLE_LABEL } from "./markerCallout";

/**
 * HTML autocontenido para MapLibre GL JS dentro de react-native-webview (Expo Go).
 * El pack HU-04 (PMTiles) se enchufa al mismo documento vía scene.offlinePack.
 * `mapTheme` fija la variante online (dark/light/satellite); default light.
 */
export function buildTrekMapHtml(
  mapTheme: OnlineMapTheme = DEFAULT_MAP_THEME,
  initialPack: string | null = null,
): string {
  const scriptString = (value: string | null) => JSON.stringify(value).replace(/</g, "\\u003c");
  const online = resolveOnlineMapStyle(mapTheme);
  const onlineStyleJson = JSON.stringify(
    online.kind === "url" ? online.url : online.style,
  );
  const bg = AndeanTheme.colors.backgroundSecondary;
  const trail = AndeanTheme.colors.primaryLight;
  const track = AndeanTheme.colors.trackOrange;
  const start = AndeanTheme.colors.primary;
  const end = AndeanTheme.colors.amberLight;
  const checkpoint = AndeanTheme.colors.amber;
  const text = AndeanTheme.colors.text;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <style>${localMapRuntime.css}</style>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${bg}; }
    .maplibregl-ctrl-attrib { font-size: 10px; }
    ${CALLOUT_CSS}
    ${WAYPOINT_CSS}
    .trekkin-user-puck {
      position: relative;
      width: 48px;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .user-cone-wrap {
      position: absolute;
      width: 96px;
      height: 96px;
      top: -24px;
      left: -24px;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      transition: transform 0.25s cubic-bezier(0.2, 0, 0.2, 1);
      transform-origin: 50% 50%;
    }
    .user-cone-svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .user-halo {
      position: absolute;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: rgba(37, 99, 235, 0.28);
      animation: trekkin-pulse 2s infinite ease-out;
      pointer-events: none;
    }
    .user-dot {
      position: relative;
      width: 15px;
      height: 15px;
      border-radius: 50%;
      background: ${AndeanTheme.mapPalette.userPuck};
      border: 2.5px solid ${AndeanTheme.mapPalette.userPuckBorder};
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
    .user-halo { animation: none; }
    .user-cone-wrap { transition: none; }
  }
  @keyframes trekkin-pulse {
      0% { transform: scale(1); opacity: 0.85; }
      70% { transform: scale(2.4); opacity: 0; }
      100% { transform: scale(2.4); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>${localMapRuntime.pmtiles.replace(/<\/script/gi, "<\\/script")}</script>
  <script type="module">
    (async function bootstrap() {
    const asModule = source => URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    const mapLibreUrl = asModule(${scriptString(localMapRuntime.module)});
    let maplibregl;
    try {
      maplibregl = await import(mapLibreUrl);
    } finally {
      URL.revokeObjectURL(mapLibreUrl);
    }
    maplibregl.setWorkerUrl(asModule(${scriptString(localMapRuntime.worker)}));
    window.maplibregl = maplibregl;
    (function () {
      var STYLE = ${onlineStyleJson};
      var currentTheme = ${JSON.stringify(mapTheme)};
      var OFFLINE_STYLE_TEMPLATE = ${JSON.stringify(buildOfflineVectorStyle("pmtiles://__PACK__"))};
      var COLORS = {
        trail: ${JSON.stringify(trail)},
        track: ${JSON.stringify(track)},
        start: ${JSON.stringify(start)},
        end: ${JSON.stringify(end)},
        checkpoint: ${JSON.stringify(checkpoint)},
        user: ${JSON.stringify(track)},
        text: ${JSON.stringify(text)}
      };
      var ROLES = ${JSON.stringify(MARKER_ROLE_LABEL)};
      var emptyFeatures = { type: "FeatureCollection", features: [] };
      var popup = null;
      var currentPackUrl = ${scriptString(initialPack)};
      var protocol = new pmtiles.Protocol();
      if (currentPackUrl && currentPackUrl.startsWith("pmtiles://file://")) {
        // Native owns the path. The WebView can request byte ranges only.
        var fileKey = currentPackUrl.slice("pmtiles://".length);
        var rangeRequests = new Map();
        var sequence = 0;
        window.__TREKKIN_RANGE = function (id, encoded) {
          var request = rangeRequests.get(id);
          if (!request) return;
          rangeRequests.delete(id);
          clearTimeout(request.timeout);
          if (!encoded) return request.reject(new Error("No se pudo leer el mapa guardado."));
          var binary = atob(encoded);
          var bytes = new Uint8Array(binary.length);
          for (var i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
          request.resolve({data:bytes.buffer});
        };
        protocol.add(new pmtiles.PMTiles({
          getKey: function() { return fileKey; },
          getBytes: function(offset, length) {
            return new Promise(function(resolve,reject) {
              var requestId = ++sequence;
              var timeout = setTimeout(function() { window.__TREKKIN_RANGE(requestId,null); },10000);
              rangeRequests.set(requestId, {resolve:resolve, reject:reject, timeout:timeout});
              post({type:"packRange",payload:{requestId:requestId,offset:offset,length:length}});
            });
          }
        }));
      }
      maplibregl.addProtocol("pmtiles", protocol.tile);
      var map = new maplibregl.Map({
        container: "map",
        style: currentPackUrl ? offlineStyle(currentPackUrl) : STYLE,
        center: [${DEFAULT_CENTER[0]}, ${DEFAULT_CENTER[1]}],
        zoom: ${DEFAULT_ZOOM},
        attributionControl: {}
      });
      var ready = false;
      var pending = null;
      var switchingStyle = false;
      var checkedPack = null;
      var failedPack = null;
      var pendingStyleLoad = null;
      var warnedMbtiles = false;
      var firstFitDone = false;

      function isTransientMapError(e) {
        if (currentPackUrl) return false;
        if (e && e.tile) return true;
        var msg = String((e && e.error && e.error.message) || (e && e.error) || "").toLowerCase();
        if (!msg) return false;
        if (
          msg.indexOf("glyph") !== -1 ||
          msg.indexOf("sprite") !== -1 ||
          msg.indexOf("font") !== -1 ||
          msg.indexOf("pbf") !== -1
        ) {
          return true;
        }
        if (
          !currentPackUrl &&
          e &&
          (e.sourceId === "esri-imagery" || e.sourceId === "openmaptiles") &&
          msg.indexOf("pmtiles") === -1 &&
          (msg.indexOf("failed to fetch") !== -1 ||
            msg.indexOf("ajaxerror") !== -1 ||
            msg.indexOf("status of 404") !== -1 ||
            msg.indexOf("status of 0") !== -1 ||
            msg.indexOf("tile") !== -1)
        ) {
          return true;
        }
        return false;
      }

      function offlineStyle(url) {
        var style = JSON.parse(JSON.stringify(OFFLINE_STYLE_TEMPLATE));
        if (style.sources && style.sources.openmaptiles) {
          style.sources.openmaptiles.url = url;
        }
        return style;
      }

      function packUrlOf(scene) {
        if (!scene || !scene.offlinePack) return null;
        if (scene.offlinePack.kind !== "pmtiles") return null;
        return scene.offlinePack.protocolUrl || null;
      }

      function post(msg) {
        try {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify(msg));
          }
        } catch (e) {}
      }

      function markerData(markers) {
        if (!markers || !markers.length) return emptyFeatures;
        var nonUser = markers.filter(function (m) { return m.kind !== "user"; });
        return {
          type: "FeatureCollection",
          features: nonUser.map(function (m) {
            return {
              type: "Feature",
              properties: {
                kind: m.kind,
                label: m.label || "",
                notes: m.notes || "",
                id: m.id
              },
              geometry: { type: "Point", coordinates: [m.lng, m.lat] }
            };
          })
        };
      }

      var userPuckMarker = null;
      var userConeWrap = null;

      function ensureUserPuck() {
        if (userPuckMarker) return;
        var container = document.createElement("div");
        container.className = "trekkin-user-puck";

        var coneWrap = document.createElement("div");
        coneWrap.className = "user-cone-wrap";
        coneWrap.style.display = "none";
        coneWrap.innerHTML = '<svg class="user-cone-svg" viewBox="0 0 96 96">' +
          '<defs>' +
            '<radialGradient id="puck-cone-grad" cx="50%" cy="50%" r="50%">' +
              '<stop offset="0%" stop-color="${AndeanTheme.mapPalette.userPuck}" stop-opacity="0.55"/>' +
              '<stop offset="45%" stop-color="${AndeanTheme.mapPalette.userPuckCone}" stop-opacity="0.25"/>' +
              '<stop offset="100%" stop-color="${AndeanTheme.mapPalette.userPuckCone}" stop-opacity="0"/>' +
            '</radialGradient>' +
          '</defs>' +
          '<path d="M 48 48 L 25 8.16 A 46 46 0 0 1 71 8.16 Z" fill="url(#puck-cone-grad)"/>' +
        '</svg>';
        container.appendChild(coneWrap);
        userConeWrap = coneWrap;

        var halo = document.createElement("div");
        halo.className = "user-halo";
        container.appendChild(halo);

        var dot = document.createElement("div");
        dot.className = "user-dot";
        container.appendChild(dot);

        userPuckMarker = new maplibregl.Marker({ element: container, anchor: "center" });
      }

      function updateUserPuck(userLoc) {
        if (!userLoc || typeof userLoc.lat !== "number" || typeof userLoc.lng !== "number") {
          if (userPuckMarker) userPuckMarker.remove();
          return;
        }
        ensureUserPuck();
        userPuckMarker.setLngLat([userLoc.lng, userLoc.lat]);
        if (!userPuckMarker._map) {
          userPuckMarker.addTo(map);
        }
        if (userConeWrap) {
          if (typeof userLoc.heading === "number" && !isNaN(userLoc.heading)) {
            userConeWrap.style.display = "flex";
            userConeWrap.style.transform = "rotate(" + userLoc.heading + "deg)";
          } else {
            userConeWrap.style.display = "none";
          }
        }
      }

      function circleColor() {
        return [
          "match", ["get", "kind"],
          "start", COLORS.start,
          "end", COLORS.end,
          "user", COLORS.user,
          COLORS.checkpoint
        ];
      }

      function escapeHtml(value) {
        return String(value || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      function calloutHtml(kind, name, notes) {
        var role = ROLES[kind] || ROLES.checkpoint;
        var title = (name && String(name).trim()) || role;
        var extra = notes && String(notes).trim();
        var extraHtml = extra ? '<p class="trekkin-popup-notes">' + escapeHtml(extra) + "</p>" : "";
        var roleHtml = title !== role ? '<p class="trekkin-popup-role">' + escapeHtml(role) + "</p>" : "";
        return '<div class="trekkin-popup-card">' + roleHtml +
          '<p class="trekkin-popup-title">' + escapeHtml(title) + "</p>" + extraHtml + "</div>";
      }

      function markerHits(point) {
        try {
          var pad = 18;
          return map.queryRenderedFeatures(
            [
              [point.x - pad, point.y - pad],
              [point.x + pad, point.y + pad]
            ],
            { layers: ["trekkin-markers-circle"] }
          );
        } catch (e) {
          return [];
        }
      }

      function openCallout(feature) {
        if (!feature || !feature.geometry) return;
        var coords = feature.geometry.coordinates.slice();
        var props = feature.properties || {};
        if (popup) popup.remove();
        popup = new maplibregl.Popup({
          closeButton: true,
          closeOnClick: true,
          offset: 14,
          className: "trekkin-popup",
          maxWidth: "240px"
        })
          .setLngLat(coords)
          .setHTML(calloutHtml(props.kind, props.label, props.notes))
          .addTo(map);
      }

      function addLayers() {
        if (!map.getSource("trekkin-trail")) {
          map.addSource("trekkin-trail", { type: "geojson", data: emptyFeatures });
          map.addLayer({
            id: "trekkin-trail-line",
            type: "line",
            source: "trekkin-trail",
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": COLORS.trail, "line-width": 4 }
          });
        }
        if (!map.getSource("trekkin-track")) {
          map.addSource("trekkin-track", { type: "geojson", data: emptyFeatures });
          map.addLayer({
            id: "trekkin-track-line",
            type: "line",
            source: "trekkin-track",
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": COLORS.track, "line-width": 4 }
          });
        }
        if (!map.getSource("trekkin-markers")) {
          map.addSource("trekkin-markers", { type: "geojson", data: emptyFeatures });
          map.addLayer({
            id: "trekkin-markers-circle",
            type: "circle",
            source: "trekkin-markers",
            paint: {
              "circle-radius": 10,
              "circle-color": circleColor(),
              "circle-stroke-width": 2,
              "circle-stroke-color": ${JSON.stringify(AndeanTheme.mapPalette.markerStroke)}
            }
          });
        }
      }

      var waypointPin = null;
      var waypointOrigin = null;
      function updateWaypoint(from) {
        if (from && waypointOrigin && from.index === waypointOrigin.index &&
            from.lat === waypointOrigin.lat && from.lng === waypointOrigin.lng) return;
        if (waypointPin) waypointPin.remove();
        waypointPin = null;
        waypointOrigin = from;
        if (!from) return;
        var el = document.createElement("div");
        el.className = "trekkin-waypoint";
        el.dataset.number = String(from.index + 1);
        el.setAttribute("aria-label", "Punto intermedio " + el.dataset.number);
        el.addEventListener("click", function (event) { event.stopPropagation(); });
        var pin = new maplibregl.Marker({ element: el, draggable: true, clickTolerance: 6 });
        pin.setLngLat([from.lng, from.lat]).addTo(map);
        pin.on("dragend", function () {
          var coord = pin.getLngLat().wrap();
          post({ type: "waypointMove", payload: { from: from, lat: coord.lat, lng: coord.lng } });
        });
        waypointPin = pin;
      }

      function paintScene(scene) {
        if (!scene) return;
        addLayers();
        map.getSource("trekkin-trail").setData(scene.trail);
        map.getSource("trekkin-track").setData(scene.track);
        map.getSource("trekkin-markers").setData(markerData(scene.markers));
        var userLoc = scene.userLocation || null;
        if (!userLoc && scene.markers) {
          for (var i = 0; i < scene.markers.length; i++) {
            if (scene.markers[i].kind === "user") {
              userLoc = scene.markers[i];
              break;
            }
          }
        }
        updateUserPuck(userLoc);
        updateWaypoint(scene.editableWaypoint);
        map.dragPan.enable();
        map.scrollZoom.enable();
        map.touchZoomRotate.enable();
        if (scene.interactive === false) {
          map.dragPan.disable();
          map.scrollZoom.disable();
          map.touchZoomRotate.disable();
        }
        if (scene.bounds && (scene.followUser !== false || !firstFitDone)) {
          try {
            map.fitBounds(scene.bounds, {
              padding: 40,
              duration: scene.followUser === true ? 0 : 400,
              maxZoom: 15,
            });
            if (scene.followUser === false) {
              firstFitDone = true;
            }
          } catch (e) {}
        }
      }

      function onlineStyleOf(scene) {
        if (scene && scene.mapTheme === "satellite" && scene.satelliteStyle) return scene.satelliteStyle;
        if (scene && scene.styleUrl) return scene.styleUrl;
        return STYLE;
      }

      function applyScene(scene) {
        if (!scene) return;
        pending = scene;
        if (scene.offlinePack && scene.offlinePack.kind === "mbtiles" && scene.offlinePack.message && !warnedMbtiles) {
          warnedMbtiles = true;
          post({ type: "error", payload: { message: scene.offlinePack.message } });
        }
        if (!ready || switchingStyle) return;
        var nextUrl = packUrlOf(scene);
        var nextTheme = scene.mapTheme || currentTheme;
        if (nextUrl === currentPackUrl && (nextUrl || nextTheme === currentTheme)) {
          paintScene(scene);
          if (nextUrl && checkedPack !== nextUrl) {
            checkedPack = nextUrl;
            map.once("idle", function () {
              // A failed range can still be followed by idle with partial tiles.
              if (nextUrl !== currentPackUrl || failedPack === nextUrl) return;
              var layers = map.getStyle().layers.filter(function(layer) { return layer.source === "openmaptiles"; }).map(function(layer) { return layer.id; });
              if (map.queryRenderedFeatures({layers:layers}).length) {
                post({type:"mapReady", payload:{offlinePackReady:true}});
              } else {
                post({type:"error", payload:{message:"El mapa guardado no cubre este recorrido."}});
              }
            });
          }
          return;
        }
        switchingStyle = true;
        pendingStyleLoad = function () {
          pendingStyleLoad = null;
          currentPackUrl = nextUrl;
          currentTheme = nextTheme;
          switchingStyle = false;
          firstFitDone = false;
          checkedPack = null;
          failedPack = null;
          applyScene(pending);
          if (!nextUrl && !switchingStyle) post({ type: "mapReady", payload: { offlinePackReady: false } });
        };
        map.once("style.load", pendingStyleLoad);
        try {
          map.setStyle(nextUrl ? offlineStyle(nextUrl) : onlineStyleOf(scene), { diff: false });
        } catch (e) {
          if (pendingStyleLoad) {
            map.off("style.load", pendingStyleLoad);
            pendingStyleLoad = null;
          }
          switchingStyle = false;
          paintScene(pending);
        }
      }

      map.on("load", function () {
        if (currentPackUrl && failedPack === currentPackUrl) return;
        ready = true;
        if (pending) applyScene(pending);
        else addLayers();
        // Local coverage can only be verified after fitting the host's route.
        if (currentPackUrl) post({ type: "requestScene" });
        else post({ type: "mapReady", payload: { offlinePackReady: false } });
      });
      map.on("error", function (e) {
        if (isTransientMapError(e)) return;
        if (currentPackUrl) {
          if (failedPack === currentPackUrl) return;
          failedPack = currentPackUrl;
        }
        if (switchingStyle) {
          if (pendingStyleLoad) {
            map.off("style.load", pendingStyleLoad);
            pendingStyleLoad = null;
          }
          switchingStyle = false;
        }
        post({ type: "error", payload: { message: (e && e.error && e.error.message) || "map error" } });
      });
      map.on("click", function (e) {
        var hits = markerHits(e.point);
        if (hits.length) {
          openCallout(hits[0]);
          return;
        }
        post({ type: "mapPress", payload: { lat: e.lngLat.lat, lng: e.lngLat.lng } });
      });

      window.__TREKKIN_APPLY = function (scene) {
        if (!ready) { pending = scene; return; }
        applyScene(scene);
      };

      function onHostMessage(ev) {
        try {
          var data = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
          if (data && data.type === "applyScene") window.__TREKKIN_APPLY(data.payload);
        } catch (e) {}
      }
      window.addEventListener("message", onHostMessage);
      document.addEventListener("message", onHostMessage);
    })();
    })().catch(function () {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: "error", payload: { message: "Este dispositivo no pudo iniciar el mapa interactivo." }
        }));
      }
    });
  </script>
</body>
</html>`;
}
