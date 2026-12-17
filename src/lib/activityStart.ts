export type ActivityStart = {
  started_at: string | null;
  weather_start_lat: number | null;
  weather_start_lon: number | null;
  weather_start_is_gps?: boolean;
};

export type ActivityStartDraft = { time: string; offset: string; latitude: string; longitude: string };
export const emptyActivityStart: ActivityStartDraft = { time: "", offset: "", latitude: "", longitude: "" };

export function activityStartDraft(value: ActivityStart): ActivityStartDraft {
  const date = value.started_at ? new Date(value.started_at) : null;
  return {
    time: date && Number.isFinite(date.getTime())
      ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "",
    offset: "",
    latitude: value.weather_start_lat == null ? "" : String(value.weather_start_lat),
    longitude: value.weather_start_lon == null ? "" : String(value.weather_start_lon),
  };
}

export function parseActivityStart(draft: ActivityStartDraft, previous?: ActivityStart): Partial<ActivityStart> {
  const initial = previous ? activityStartDraft(previous) : emptyActivityStart;
  const result: Partial<ActivityStart> = {};
  const offset = draft.offset.trim();
  if (draft.time !== initial.time || offset) {
    if (offset && (!draft.time || !/^[+-](?:0[0-9]|1[0-3]):[0-5][0-9]$|^[+-]14:00$/.test(offset))) {
      throw new Error("Enter a UTC offset such as +02:00 with the start time.");
    }
    const date = draft.time ? new Date(draft.time + offset) : null;
    if (date && (!Number.isFinite(date.getTime()) || (!offset && activityStartDraft({
      started_at: date.toISOString(), weather_start_lat: null, weather_start_lon: null,
    }).time !== draft.time))) {
      throw new Error("Choose a valid local start time.");
    }
    result.started_at = date?.toISOString() ?? null;
  }
  if (draft.latitude !== initial.latitude || draft.longitude !== initial.longitude) {
    result.weather_start_is_gps = false;
    const latitude = draft.latitude.trim();
    const longitude = draft.longitude.trim();
    if (!latitude && !longitude) {
      result.weather_start_lat = null;
      result.weather_start_lon = null;
      return result;
    }
    const lat = Number(latitude.replace(",", "."));
    const lon = Number(longitude.replace(",", "."));
    if (!latitude || !longitude || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new Error("Enter both coordinates for the recorded start location.");
    }
    result.weather_start_lat = lat;
    result.weather_start_lon = lon;
  }
  return result;
}
