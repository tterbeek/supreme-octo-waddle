import { supabase } from "../supabaseClient";

type ActivityWithMoveMiles = { id: string; move_miles?: number | null };

export async function attachMoveMiles<T extends ActivityWithMoveMiles>(rows: T[]): Promise<Array<T & { move_miles: number | null }>> {
  const ids = [...new Set(rows.map((row) => row.id).filter(Boolean))];
  if (!ids.length) return rows.map((row) => ({ ...row, move_miles: null }));

  // The RPC can be absent while an older dev database is in use. In that case,
  // keep cards unchanged; never fail the feed because an optional metric is unavailable.
  const { data, error } = await (supabase.rpc as any)("activity_move_miles_cards", {
    p_activity_ids: ids,
  });
  if (error || !data) return rows.map((row) => ({ ...row, move_miles: null }));

  const values = new Map(
    (data as Array<{ activity_id: string; move_miles: number | string }>).map((item) => [
      item.activity_id,
      Number(item.move_miles),
    ]),
  );
  return rows.map((row) => ({
    ...row,
    move_miles: values.get(row.id) ?? null,
  }));
}

