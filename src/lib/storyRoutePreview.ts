import { decodeRoute, type RoutePoint } from "../../supabase/functions/_shared/activityRoute";
import { mapboxStyle, mapboxToken } from "./mapbox";

export const STORY_ROUTE_WIDTH = 640;
export const STORY_ROUTE_HEIGHT = 360;
const PADDING = 35;
const TILE_SIZE = 512;
const MAX_MERCATOR_LAT = 85.0511;

function mercatorY(latitude: number) {
  const radians = latitude * Math.PI / 180;
  return (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
}

export function storyRoutePreview(polyline: unknown, token = mapboxToken, style = mapboxStyle, segments?: RoutePoint[][]) {
  if (!token.startsWith("pk.") || !/^[\w-]+\/[\w-]+$/.test(style)) return null;
  const parts = segments ?? [decodeRoute(polyline)];
  const points = parts.flat();
  if (points.length < 2 || points.some(([lat]) => Math.abs(lat) > MAX_MERCATOR_LAT)) return null;
  const projected = points.map(([lat, lng]) => [(lng + 180) / 360, mercatorY(lat)] as const);
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const [x, y] of projected) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  // Keep the existing Mapbox preview for routes that cross the antimeridian.
  if (maxX - minX > 0.5) return null;
  const width = STORY_ROUTE_WIDTH;
  const height = STORY_ROUTE_HEIGHT;
  const fit = Math.min((width - PADDING * 2) / (maxX - minX), (height - PADDING * 2) / (maxY - minY));
  const zoom = Math.max(0, Math.min(16, Math.floor(Math.log2(fit / TILE_SIZE) * 100) / 100));
  const longitude = Number(((minX + maxX) / 2 * 360 - 180).toFixed(7));
  const latitude = Number((Math.atan(Math.sinh(Math.PI * (1 - minY - maxY))) * 180 / Math.PI).toFixed(7));
  const centerX = (longitude + 180) / 360;
  const centerY = mercatorY(latitude);
  const world = TILE_SIZE * 2 ** zoom;
  // Project the trace against exactly the same camera as the basemap image.
  const project = ([lat, lng]: RoutePoint) => ({
    x: width / 2 + ((lng + 180) / 360 - centerX) * world,
    y: height / 2 + (mercatorY(lat) - centerY) * world,
  });
  const path = parts.map(part => part.map((point, index) => {
    const { x, y } = project(point);
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ")).join(" ");
  const url = new URL(`https://api.mapbox.com/styles/v1/${style}/static/${longitude},${latitude},${zoom}/${width}x${height}@2x`);
  url.searchParams.set("access_token", token);
  return { image: url.toString(), path, project };
}

// Only explicit coordinates close to the visible track qualify for a photo marker.
export function isAlongVisibleRoute([lat, lng]: RoutePoint, segments: RoutePoint[][], tolerance = 25) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > MAX_MERCATOR_LAT || Math.abs(lng) > 180) return false;
  const longitudeScale = 111320 * Math.cos(lat * Math.PI / 180);
  return segments.some(part => part.some(([endLat, endLng], index) => {
    if (!index) return false;
    const [startLat, startLng] = part[index - 1];
    const x = (startLng - lng) * longitudeScale;
    const y = (startLat - lat) * 111320;
    const dx = (endLng - startLng) * longitudeScale;
    const dy = (endLat - startLat) * 111320;
    const fraction = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x + fraction * dx, y + fraction * dy) <= tolerance;
  }));
}
