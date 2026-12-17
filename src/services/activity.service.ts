import type { ActivityStart } from "../lib/activityStart";
import type { FeelingDuring } from "../lib/feelings";
import { supabase } from "../supabaseClient";

export type UpdateActivityInput = {
  id: string;
  start?: Partial<ActivityStart>;
  title?: string;
  distance_km?: number | null;
  duration_min?: number | null;
  date?: string;
  feeling_during?: FeelingDuring | null;
  effort?: number | null;
  feeling?: number | null;
  notes?: string;
  note_image_url?: string | null;
  note_thumb_image_url?: string | null;
};

export async function updateActivity(input: UpdateActivityInput) {
  const { error } = await supabase
    .from("activities")
    .update({
      title: input.title,
      ...input.start,
      distance_km: input.distance_km,
      duration_min: input.duration_min,
      date: input.date,
      feeling_during: input.feeling_during,
      feeling: input.feeling,
      effort: input.effort,
      notes: input.notes,
      note_updated_at: new Date().toISOString(),
      note_image_url: input.note_image_url,
      note_thumb_image_url: input.note_thumb_image_url,
    })
    .eq("id", input.id);

  return { error };
}

export async function deleteActivity(id: string) {
  const { error } = await supabase.from("activities").delete().eq("id", id);
  return { error };
}

export async function readActivityStart(id: string) {
  return supabase.from("activities").select("started_at,weather_start_lat,weather_start_lon").eq("id", id).single();
}
