import { Capacitor, registerPlugin } from "@capacitor/core";
import { encodeRoute } from "../../supabase/functions/_shared/activityRoute.ts";

export type Sample = [lat: number, lng: number, time: number, segment: number];
export type Recording = {
  id: string;
  type: string;
  status: "recording" | "paused" | "finished";
  startedAt: number;
  lastFix: number;
  receivingGps?: boolean;
  hasRoute?: boolean;
  durationMs: number;
  meters: number;
  gps?: boolean;
  interrupted?: boolean;
};
type Snapshot = { warmFix?: number; warmPosition?: [lat: number, lng: number]; session?: Recording; points?: Sample[]; otherAccount?: boolean };
type SessionCommand = { owner: string; id: string };
export const recording = registerPlugin<{
  warmup(input: { owner: string }): Promise<void>;
  cancelWarmup(input: { owner: string }): Promise<void>;
  snapshot(input: { owner: string; all?: boolean }): Promise<Snapshot>;
  start(input: { owner: string; type: string; gps: boolean }): Promise<Snapshot>;
  resume(input: SessionCommand): Promise<Snapshot>;
  pause(input: SessionCommand): Promise<Snapshot>;
  finish(input: SessionCommand): Promise<Snapshot>;
  discard(input: SessionCommand): Promise<Snapshot>;
}>("MoveNotesRecorder");

export const canRecord = () => Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("MoveNotesRecorder");

export function routeSegments(points: Sample[]) {
  const segments = new Map<number, Sample[]>();
  for (const point of points) {
    if (!segments.has(point[3])) segments.set(point[3], []);
    segments.get(point[3])!.push(point);
  }
  return [...segments.values()];
}

export function previewRoute(points: Sample[]) {
  // Existing Journal polylines have no segment separator. Never draw a false
  // connection across a pause. The complete route is available in GPX.
  let longest: Sample[] = [];
  for (const segment of routeSegments(points)) {
    if (segment.length > longest.length) longest = segment;
  }
  return encodeRoute(longest.map(([lat, lng]) => [lat, lng]));
}

export function makeGpx(points: Sample[]) {
  const segments = routeSegments(points).map(segment =>
    "<trkseg>" + segment.map(([lat, lon, timestamp]) =>
      `<trkpt lat="${lat}" lon="${lon}"><time>${new Date(timestamp).toISOString()}</time></trkpt>`
    ).join("") + "</trkseg>"
  );
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="MoveNotes" xmlns="http://www.topografix.com/GPX/1/1"><trk>' +
    segments.join("") + "</trk></gpx>";
}


export function elapsedRecordingTime(milliseconds: number) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const fields = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return (fields[0] ? fields : fields.slice(1)).map(value => String(value).padStart(2, "0")).join(":");
}


export function defaultRecordingGps(activityType: string) {
  return ["run", "ride", "walk", "hike"].includes(activityType);
}
