import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseClient";

type TinyTweak = {
  id: string;
  text: string;
  started_at: string | null;
  ended_at?: string | null;
  end_flow_state?: string | null;
};
type Tweaks = { activeTweak: TinyTweak | null; endFlowTweak: TinyTweak | null };
const empty: Tweaks = { activeTweak: null, endFlowTweak: null };

async function readTinyTweak(userId: string, isCurrent: () => boolean): Promise<Tweaks> {
  const { data: active, error } = await supabase.from("micro_adjustments")
    .select("id, text, started_at").eq("user_id", userId).eq("status", "active")
    .order("started_at", { ascending: false }).limit(1);
  if (error) throw error;
  if (!isCurrent()) return empty;

  const tweak = active?.[0];
  const started = Date.parse(tweak?.started_at ?? "");
  if (tweak && Number.isFinite(started)) {
    if (Date.now() - started <= 7 * 86400_000) return { ...empty, activeTweak: tweak };
    const { count, error: countError } = await supabase.from("activities")
      .select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", tweak.started_at);
    if (countError || (count ?? 0) < 7) return { ...empty, activeTweak: tweak };
    if (!isCurrent()) return empty;
    const { error: endError } = await supabase.from("micro_adjustments")
      .update({ status: "ended", ended_at: new Date().toISOString(), end_flow_state: "prompt_reflection" })
      .eq("id", tweak.id).eq("user_id", userId).eq("status", "active");
    if (endError) throw endError;
  }

  if (!isCurrent()) return empty;
  const { data: ended, error: endedError } = await supabase.from("micro_adjustments")
    .select("id, text, started_at, ended_at, end_flow_state").eq("user_id", userId)
    .eq("status", "ended").in("end_flow_state", ["prompt_reflection", "prompt_renew"])
    .order("ended_at", { ascending: false }).limit(1);
  if (endedError) throw endedError;
  const endFlowTweak = ended?.[0] ?? null;
  if (endFlowTweak?.end_flow_state !== "prompt_reflection") return { ...empty, endFlowTweak };

  const { data: reflections } = await supabase.from("journal_entries").select("id")
    .eq("user_id", userId).eq("entry_type", "tiny_tweak_reflection")
    .eq("related_tiny_tweak_id", endFlowTweak.id).limit(1);
  if (!isCurrent() || !reflections?.length) return { ...empty, endFlowTweak };
  await supabase.from("micro_adjustments").update({ end_flow_state: "prompt_renew" })
    .eq("id", endFlowTweak.id).eq("user_id", userId).eq("end_flow_state", "prompt_reflection");
  return { ...empty, endFlowTweak: { ...endFlowTweak, end_flow_state: "prompt_renew" } };
}

export function useTinyTweak(userId: string | null) {
  const [value, setValue] = useState<Tweaks>(empty);
  const [settled, setSettled] = useState(false);
  const request = useMemo(() => ({ revision: 0, pending: null as Promise<void> | null }), [userId]);

  const reload = useCallback(async (afterMutation = true) => {
    if (!userId) return;
    if (request.pending && !afterMutation) return request.pending;
    if (request.pending) {
      const queued = ++request.revision;
      await request.pending;
      if (request.revision !== queued) return;
    }
    const version = ++request.revision;
    const current = () => version === request.revision;
    const pending = readTinyTweak(userId, current).then(tweaks => {
      if (current()) setValue(tweaks);
    }).catch(() => {
      // Keep the last known tweak on a transient read failure.
    }).finally(() => {
      if (request.pending === pending) request.pending = null;
      if (current()) setSettled(true);
    });
    request.pending = pending;
    await pending;
  }, [request, userId]);

  useEffect(() => {
    void reload(false);
    const onVisible = () => { if (document.visibilityState === "visible") void reload(false); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      request.revision++;
      request.pending = null;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload, request]);

  const setEndFlowTweak = useCallback((tweak: TinyTweak | null) => {
    request.revision++;
    setValue(previous => ({ ...previous, endFlowTweak: tweak }));
  }, [request]);

  return { ...value, settled, reload, setEndFlowTweak };
}

export type TinyTweakState = ReturnType<typeof useTinyTweak>;
