import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';
import { routeMapUrl } from '../lib/mapbox';
import { IMPORT_SYNC_EVENT, importsAreSyncing, type ImportingActivity } from '../services/activityImport.service';

const RECENT_WINDOW_MS = 5 * 60_000;

/** Realtime gives immediate discovery; polling covers missed/disconnected events. */
export function useActivityImports(userId: string | null, onCompleted: () => unknown, waitForMap = true, notifyOnFirstSnapshot = true) {
  const [snapshot, setSnapshot] = useState<{ userId: string; rows: ImportingActivity[] } | null>(null);
  const [loadedMaps, setLoadedMaps] = useState<Set<string>>(new Set());
  const completed = useRef(onCompleted);
  const loadedMapsRef = useRef(loadedMaps);
  useEffect(() => { completed.current = onCompleted; }, [onCompleted]);
  useEffect(() => {
    if (!userId) return;
    let stopped = false, loading = false, reloadRequested = false;
    let timer: ReturnType<typeof setTimeout>;
    let lastReadStarted: number | undefined;
    let previous: ImportingActivity[] = [];
    const canRead = () => document.visibilityState === 'visible' && navigator.onLine;
    const baseQuery = () => supabase.from('activities')
      .select('id,external_source,import_status,import_updated_at,imported_at,route_polyline')
      .eq('user_id', userId).in('external_source', ['polar', 'strava']);

    const load = async () => {
      if (stopped || !canRead()) return;
      if (loading) { reloadRequested = true; return; }
      clearTimeout(timer);
      loading = true;
      const started = Date.now();
      // After a gap, catch up from the last successful read once, then resume the rolling window.
      const since = new Date(Math.min(started - RECENT_WINDOW_MS, lastReadStarted ?? started)).toISOString();
      try {
        const rows = new Map<string, ImportingActivity>();
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await baseQuery()
            .or(`import_status.neq.ready,import_updated_at.gte.${since}`)
            .order('imported_at', { ascending: false }).order('id').range(offset, offset + 499);
          if (error) throw error;
          for (const row of data as ImportingActivity[]) rows.set(row.id, row);
          if (data.length < 500) break;
        }
        // Recheck missing placeholders, including those still waiting for a map.
        const missing = previous.filter(row => {
          if (rows.has(row.id)) return false;
          if (row.import_status !== 'ready') return true;
          const map = waitForMap && routeMapUrl(row.route_polyline);
          return map && !loadedMapsRef.current.has(map);
        });
        for (let index = 0; index < missing.length; index += 100) {
          const { data, error } = await baseQuery().in('id', missing.slice(index, index + 100).map(row => row.id));
          if (error) throw error;
          for (const row of data as ImportingActivity[]) rows.set(row.id, row);
        }
        if (stopped) return;
        const all = [...rows.values()];
        const previouslyReady = new Set(previous.filter(row => row.import_status === 'ready').map(row => row.id));
        const changed = (notifyOnFirstSnapshot || lastReadStarted !== undefined) &&
          all.some(row => row.import_status === 'ready' && !previouslyReady.has(row.id));
        if (lastReadStarted === undefined || JSON.stringify(previous) !== JSON.stringify(all)) {
          setSnapshot({ userId, rows: all });
        }
        previous = all;
        lastReadStarted = started;
        if (changed) void completed.current();
      } catch {
        // Keep known templates locked during a temporary connection failure.
      } finally {
        loading = false;
        if (!stopped && canRead()) {
          const fast = previous.some(row => row.import_status === 'processing') || importsAreSyncing();
          timer = setTimeout(() => { void load(); }, reloadRequested ? 0 : fast ? 1000 : 15_000);
        }
        reloadRequested = false;
      }
    };
    const wake = () => {
      if (canRead()) void load();
      else clearTimeout(timer);
    };
    const channel = supabase.channel(`activity-imports:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities', filter: `user_id=eq.${userId}` }, wake)
      .subscribe();
    window.addEventListener(IMPORT_SYNC_EVENT, wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    window.addEventListener('offline', wake);
    document.addEventListener('visibilitychange', wake);
    wake();
    return () => {
      stopped = true; clearTimeout(timer);
      void supabase.removeChannel(channel);
      window.removeEventListener(IMPORT_SYNC_EVENT, wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [notifyOnFirstSnapshot, userId, waitForMap]);
  const mapLoaded = useCallback((url: string) => {
    const next = new Set(loadedMapsRef.current).add(url);
    loadedMapsRef.current = next;
    setLoadedMaps(next);
  }, []);
  return useMemo(() => {
    const loaded = snapshot?.userId === userId;
    const rows = loaded ? snapshot.rows : [];
    const pending = rows.filter(row => row.import_status !== "ready" || (
      waitForMap && routeMapUrl(row.route_polyline) && !loadedMaps.has(routeMapUrl(row.route_polyline)!)
    ));
    return { loaded, pending, readyRows: rows.filter(row => row.import_status === "ready"), blockedIds: new Set(pending.map(row => row.id)), mapLoaded };
  }, [loadedMaps, mapLoaded, snapshot, userId, waitForMap]);
}
