import { createContext, useContext } from "react";
import { supabase } from "../../src/supabaseClient";
import { replaceActivityEquipment } from "../../src/services/equipment.service";
import type { SaveQuickLogInput } from "../../src/services/quickLog.service";

export type RecordingDraft = {
  id: string;
  owner: string;
  distance: number | null;
  duration: number;
  startedAt: number;
  startPoint?: { lat: number; lon: number };
  route: string | null;
  title: string;
};

export const RecordingDraftContext = createContext<RecordingDraft | null>(null);
export const useRecordingDraft = () => useContext(RecordingDraftContext);

export async function saveRecording(draft: RecordingDraft, input: SaveQuickLogInput) {
  const { data: { session } } = await supabase.auth.getSession();
  if (draft.owner !== input.userId || session?.user.id !== draft.owner) {
    return { id: null, error: new Error("Sign in with the account that started this recording.") };
  }
  // The local session UUID is also the primary key. A lost response or a second
  // Save can never create another activity, including after a process restart.
  const insert = await supabase.from("activities").insert({
    id: draft.id, user_id: draft.owner, type: input.activityType, date: input.date,
    started_at: new Date(draft.startedAt).toISOString(),
    ...(draft.startPoint && { weather_start_lat: draft.startPoint.lat,
      weather_start_lon: draft.startPoint.lon, weather_start_is_gps: true }),
    distance_km: input.distanceValue ?? draft.distance, duration_min: input.durationValue ?? draft.duration,
    effort: input.effortValue,
    title: input.title, route_polyline: draft.route,
  });
  if (insert.error) {
    if (insert.error.code !== "23505") return { id: null, error: insert.error };
    const existing = await supabase.from("activities").select("id")
      .eq("id", draft.id).eq("user_id", draft.owner).maybeSingle();
    if (!existing.data) return { id: null, error: existing.error ?? insert.error };
  }
  if (input.equipmentIds.length) {
    const { error } = await replaceActivityEquipment(draft.id, input.equipmentIds);
    if (error) return { id: draft.id, error };
  }
  return { id: draft.id, error: null };
}
