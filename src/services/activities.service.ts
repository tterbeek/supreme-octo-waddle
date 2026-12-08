import { supabase } from "../supabaseClient";
import { attachLocationTagsToActivities } from "./activityLocation.service";
import { journalRowKey } from "../lib/journalPagination";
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
  const pageKeys = rows.map(journalRowKey);
  if (error) return { data: [], error, pageKeys };

  const activityRows = rows.filter(row => row.entry_kind === "activity");
  if (!activityRows.length) return {
    data: rows.map(row => ({ ...row, locationTag: null, move_miles: null })),
    error: null,
    pageKeys,
  };

  const [statuses, tags, metrics] = await Promise.allSettled([
    supabase.from("activities")
      .select("id, user_enrichment_status, route_polyline, route_checked_at, import_status, import_updated_at, imported_at, external_source")
      .in("id", activityRows.map(row => row.id)),
    attachLocationTagsToActivities(rows),
    attachMoveMiles(activityRows),
  ]);
  if (statuses.status === "rejected") throw statuses.reason;
  if (statuses.value.error) return { data: [], error: statuses.value.error, pageKeys };

  const statusById = new Map(statuses.value.data.map(row => [row.id, row]));
  const tagById = new Map(
    (tags.status === "fulfilled" ? tags.value : []).map(row => [row.id, row.locationTag]),
  );
  const milesById = new Map(
    (metrics.status === "fulfilled" ? metrics.value : []).map(row => [row.id, row.move_miles]),
  );
  return {
    data: rows.flatMap(row => {
      const status = row.entry_kind === "activity" ? statusById.get(row.id) : undefined;
      // An imported row with an unknown status must never be editable.
      if (row.entry_kind === "activity" &&
          (row.source !== "manual" || row.external_source) && !status?.import_status) return [];
      return [{
        ...row,
        import_status: status?.import_status ?? "ready",
        import_updated_at: status?.import_updated_at ?? null,
        imported_at: status?.imported_at ?? null,
        external_source: status?.external_source ?? row.external_source,
        user_enrichment_status: status?.user_enrichment_status ?? "completed",
        route_polyline: status?.route_polyline ?? null,
        route_checked_at: status?.route_checked_at ?? null,
        locationTag: tagById.get(row.id) ?? null,
        move_miles: row.entry_kind === "activity" ? milesById.get(row.id) ?? null : null,
      }];
    }),
    error: null,
    pageKeys,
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
