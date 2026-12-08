import { useEffect, useRef, useState, type ReactNode } from "react";
import * as mapboxgl from "mapbox-gl/esm";
import "mapbox-gl/dist/mapbox-gl.css";
import { mapboxStyle, mapboxToken } from "../../src/lib/mapbox";
import { routeSegments, type Sample } from "./recording-service";

type RouteData = Extract<Parameters<mapboxgl.GeoJSONSource["setData"]>[0], { type: "FeatureCollection" }>;

function routeData(points: Sample[]): RouteData {
  const features: RouteData["features"] = routeSegments(points)
    .filter(segment => segment.length >= 2)
    .map(segment => ({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: segment.map(([lat, lng]) => [lng, lat]) },
    }));
  const last = points.at(-1);
  if (last) features.push({
    type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [last[1], last[0]] },
  });
  return { type: "FeatureCollection", features };
}

function updateRoute(map: mapboxgl.Map, points: Sample[]) {
  const source = map.getSource<mapboxgl.GeoJSONSource>("recorded-movement");
  const latest = points.at(-1);
  if (!source || !latest) return;
  source.setData(routeData(points));
  const [lat, lng] = latest;
  map.jumpTo({ center: [lng, lat], zoom: 16 });
}

/** One basemap per online viewing session. Route samples stay in a local source. */
export default function LiveRecordingMap({ points, fallback, blurred = false }: { points: Sample[]; fallback: ReactNode; blurred?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<mapboxgl.Map | null>(null);
  const currentPoints = useRef(points);
  currentPoints.current = points;
  const [online, setOnline] = useState(() => navigator.onLine);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [locationReady, setLocationReady] = useState(false);
  const hasFix = points.length > 0;
  const configured = mapboxToken.startsWith("pk.") && /^[\w-]+\/[\w-]+$/.test(mapboxStyle);
  const wantsMap = online && configured;

  useEffect(() => {
    const changed = () => setOnline(navigator.onLine);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);

  useEffect(() => {
    const host = container.current;
    if (!wantsMap || !host) return;
    const latest = currentPoints.current.at(-1);
    let map: mapboxgl.Map | undefined;
    let resize: ResizeObserver | undefined;
    let ready = false;
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => {
      clearTimeout(timer);
      resize?.disconnect();
      instance.current = null;
      const previous = map;
      map = undefined;
      previous?.remove();
    };
    const fail = () => {
      cleanup();
      setStatus("unavailable");
    };
    setStatus("loading");
    setLocationReady(false);
    try {
      map = new mapboxgl.Map({
        container: host, accessToken: mapboxToken,
        style: `mapbox://styles/${mapboxStyle}`,
        center: latest ? [latest[1], latest[0]] : [4.3517, 50.8503],
        zoom: latest ? 16 : 11,
        interactive: false, maxPitch: 0,
        attributionControl: true,
      });
      const sessionMap = map;
      instance.current = sessionMap;
      resize = new ResizeObserver(() => map?.resize());
      resize.observe(host);
      sessionMap.on("idle", () => {
        if (map === sessionMap && ready && currentPoints.current.length > 0) setLocationReady(true);
      });
      sessionMap.on("load", () => {
        if (map !== sessionMap) return;
        try {
          sessionMap.addSource("recorded-movement", { type: "geojson", data: routeData(currentPoints.current) });
          sessionMap.addLayer({
            id: "recorded-movement-line", source: "recorded-movement", type: "line",
            filter: ["==", ["geometry-type"], "LineString"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#E48A6C", "line-width": 5 },
          });
          sessionMap.addLayer({
            id: "recorded-movement-position", source: "recorded-movement", type: "circle",
            filter: ["==", ["geometry-type"], "Point"],
            paint: { "circle-color": "#5A7A69", "circle-radius": 6, "circle-stroke-width": 2, "circle-stroke-color": "#fff" },
          });
          updateRoute(sessionMap, currentPoints.current);
          ready = true;
          clearTimeout(timer);
          setStatus("ready");
        } catch { fail(); }
      });
      sessionMap.on("error", event => {
        const error = event.error as Error & { status?: number };
        if (map === sessionMap && (!ready || error?.status === 401 || error?.status === 403)) fail();
      });
      sessionMap.on("webglcontextlost", () => { if (map === sessionMap) fail(); });
      timer = setTimeout(fail, 12000);
    } catch { fail(); }
    return cleanup;
  }, [wantsMap]);

  const last = points.at(-1);
  const sampleCount = points.length;
  useEffect(() => {
    const map = instance.current;
    if (map && status === "ready") updateRoute(map, currentPoints.current);
  }, [last?.[0], last?.[1], last?.[2], sampleCount, status]);

  const visible = wantsMap && status === "ready";
  const showLiveLocation = hasFix && locationReady && !blurred;
  return <div className="relative min-h-0 flex-1 overflow-hidden bg-warm-100">
    <div ref={container} className={`absolute inset-0 ${visible ? "" : "invisible"} ${showLiveLocation ? "" : "mn-recorder-map-blurred"}`}
      aria-label={hasFix ? "Live movement map" : "Blurred map preview of Brussels"} aria-hidden={!visible} />
    {!visible && <div className="absolute inset-0 flex flex-col items-center justify-center">
      <div className={blurred ? "mn-recorder-fallback-blurred" : "contents"}>{fallback}</div>
      {hasFix && <p className="absolute left-3 top-3 rounded-lg bg-movenotes-bg px-3 py-2 text-sm text-movenotes-muted">
        {wantsMap && status === "loading" ? "Loading map…" : "Route preview"}
      </p>}
    </div>}
  </div>;
}
