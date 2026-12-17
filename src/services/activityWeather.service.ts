import { supabase } from "../supabaseClient";
import type { WeatherSnapshot } from "../../supabase/functions/_shared/activityWeather";

export type ActivityWeather = WeatherSnapshot & {
  activityStart: string;
  sourceType: "route" | "recorded_location";
};
export type WeatherSettings = {
  enabled: boolean;
  visible: boolean;
  backfill: "idle" | "running" | "paused" | "complete";
  eligible: number;
};
export type WeatherAction = "read" | "enable" | "disable" | "show" | "hide" | "count" | "start" | "pause";

export async function activityWeatherSettings(action: WeatherAction = "read") {
  const { data, error } = await supabase.rpc("activity_weather_settings", { p_action: action });
  if (error) throw error;
  return data as WeatherSettings;
}

/** Read-only access for private activity consumers, including a future Story composer. */
export async function readActivityWeather(ids: string[]) {
  const rows = new Map<string, ActivityWeather>();
  for (let offset = 0; offset < ids.length; offset += 200) {
    const { data, error } = await supabase.rpc("read_activity_weather", { p_ids: ids.slice(offset, offset + 200) });
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.status === "estimated" && row.weather) rows.set(row.activity_id, row.weather as unknown as ActivityWeather);
    }
  }
  return rows;
}
