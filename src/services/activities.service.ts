import { supabase } from "../supabaseClient";
import { attachLocationTagsToActivities } from "./activityLocation.service";
import { attachMoveMiles } from "./moveMiles.service";
import type { FeelingAfter, FeelingDuring } from "../lib/feelings";

/** Calendar months must not stop at PostgREST's default row limit. */
export async function fetchCalendarActivities(userId: string, start: string, end: string) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const result = await supabase.from('activities').select(
      'id, user_id, type, source, external_source, import_status, import_updated_at, imported_at, route_polyline, route_checked_at, user_enrichment_status, raw_sport_type, raw_type, date, started_at, title, notes, distance_km, duration_min, feeling, feeling_during, feeling_after, effort, note_image_url, note_thumb_image_url, created_at, photos:activity_photos(id, image_path, thumb_path, sort_order, created_at), activity_equipment:activity_equipment(equipment:equipment_id (id, name, notes, is_active))'
    ).eq('user_id', userId).gte('date', start).lt('date', end)
      .order('date', { ascending: true }).order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(offset, offset + 499);
    if (result.error) return { data: [], error: result.error };
    rows.push(...result.data);
    if (result.data.length < 500) return { data: rows, error: null };
  }
}

export async function fetchActivitiesForGoals(userId: string, cutoffStr: string) {
  const { data, error } = await supabase
    .from("activities")
    .select("id, user_id, type, date, distance_km, feeling, effort")
    .eq("user_id", userId)
    .gte("date", cutoffStr)
    .order("date", { ascending: false });

  return { data: data || [], error };
}

export async function fetchFeedPage(
  limit: number,
  offset = 0
) {
  const { data, error } = await supabase.rpc("get_journal_feed_page_v2", {
    p_limit: limit,
    p_offset: offset,
  });

  const rows = data || [];
  if (error) {
    return { data: rows, error };
  }

  const activityIds = rows
    .filter((row) => row.entry_kind === "activity")
    .map((row) => row.id);
  let enrichedRows = rows;
  if (activityIds.length > 0) {
    const statusResult = await supabase
      .from("activities")
      .select("id, user_enrichment_status, route_polyline, route_checked_at, import_status, import_updated_at, imported_at, external_source")
      .in("id", activityIds);
    // Never expose an editable imported card when its completion state is unknown.
    if (statusResult.error) return {
      data: rows.filter(row => row.entry_kind !== 'activity' || row.source === 'manual'),
      error: statusResult.error,
    };
    const statuses = new Map(statusResult.data.map((row) => [row.id, row]));
    enrichedRows = rows.map((row) => ({
      ...row,
      import_status: statuses.get(row.id)?.import_status ?? 'ready',
      import_updated_at: statuses.get(row.id)?.import_updated_at ?? null,
      imported_at: statuses.get(row.id)?.imported_at ?? null,
      external_source: statuses.get(row.id)?.external_source ?? row.external_source,
      user_enrichment_status: statuses.get(row.id)?.user_enrichment_status ?? "completed",
      route_polyline: statuses.get(row.id)?.route_polyline ?? null,
      route_checked_at: statuses.get(row.id)?.route_checked_at ?? null,
    }));
  }
  const taggedRows = await attachLocationTagsToActivities(enrichedRows);
  const activityRows = taggedRows.filter((row) => row.entry_kind === "activity");
  const withMoveMiles = await attachMoveMiles(activityRows);
  const moveMiles = new Map(withMoveMiles.map((row) => [row.id, row.move_miles ?? null]));
  return {
    data: taggedRows.map((row) => row.entry_kind === "activity"
      ? { ...row, move_miles: moveMiles.get(row.id) ?? null }
      : row),
    error,
  };
}

export async function restoreActivity(activity: any) {
  const { error } = await supabase.from("activities").insert(activity);
  return { error };
}

export async function updateActivityFeeling(
  activityId: string,
  feeling: {
    during?: FeelingDuring | null;
    after?: FeelingAfter | null;
  }
) {
  const { error } = await supabase
    .from("activities")
    .update({
      ...(feeling.during !== undefined ? { feeling_during: feeling.during } : {}),
      ...(feeling.after !== undefined ? { feeling_after: feeling.after } : {}),
      note_updated_at: new Date().toISOString(),
    })
    .eq("id", activityId);
  return { error };
}

export async function updateActivityEffort(activityId: string, effort: number) {
  const { error } = await supabase
    .from("activities")
    .update({
      effort,
      note_updated_at: new Date().toISOString(),
    })
    .eq("id", activityId);
  return { error };
}
