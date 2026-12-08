import { useCallback, useEffect, useRef, useState } from "react";
import { previousCompletedWeek } from "../../supabase/functions/_shared/companion";
import {
  COMPANION_PREFERENCES_CHANGED, ensureWeeklyCompanion, fetchCompanionPosts,
  fetchCompanionPreferences, fetchCompanionAccess, type CompanionPost,
} from "../services/companion.service";

const FOREGROUND_INTERVAL = 30_000;

export function useWeeklyCompanion(userId: string | null, since: string | null | undefined) {
  const [posts, setPosts] = useState<CompanionPost[]>([]);
  const [settled, setSettled] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const preferencesEpoch = useRef(0);
  const changes = useRef(0);
  const generation = useRef<{ epoch: number; attemptedAt: number; running: boolean } | null>(null);
  const lastForeground = useRef(0);
  const savedRead = useRef<object | null>(null);

  const prepare = useCallback(async (week: string, epoch: number) => {
    if (!userId) return;
    const previous = generation.current;
    if (previous?.epoch === epoch && (previous.running || Date.now() - previous.attemptedAt < FOREGROUND_INTERVAL)) return;
    const attempt = { epoch, attemptedAt: Date.now(), running: true };
    generation.current = attempt;
    const revision = changes.current;
    const current = () => preferencesEpoch.current === epoch;
    setPreparing(true);
    try {
      const result = await ensureWeeklyCompanion();
      if (!current()) return;
      if (result.status === "preferences_changed" || result.status === "disabled") {
        setPosts([]);
        if (result.status === "preferences_changed") setReload(value => value + 1);
        return;
      }
      if (result.status === "ready") {
        const [updated] = await fetchCompanionPosts(userId, { week });
        if (current() && revision === changes.current && updated?.week_start === week) {
          changes.current++;
          setPosts(existing => [updated, ...existing.filter(post => post.week_start !== week)]
            .sort((a, b) => b.created_at.localeCompare(a.created_at)));
        }
      }
      if (current()) setMessage(result.message ?? null);
    } catch (error) {
      if (current()) setMessage(error instanceof Error ? error.message : "Couldn't prepare your weekly thought.");
    } finally {
      attempt.running = false;
      if (current()) setPreparing(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const epoch = preferencesEpoch.current;
    const revision = changes.current;
    const read = {};
    savedRead.current = read;
    const current = () => !cancelled && epoch === preferencesEpoch.current;
    void (async () => {
      try {
        const [allowed, prefs] = await Promise.all([fetchCompanionAccess(), fetchCompanionPreferences(userId)]);
        if (!current()) return;
        const eligible = allowed && prefs.enabled;
        if (!eligible) {
          preferencesEpoch.current++;
          setPosts([]);
          setPreparing(false);
          setMessage(null);
          setSettled(true);
          return;
        }
        if (!prefs.allow_activity_notes) {
          setPosts(currentPosts => currentPosts.some(post => post.includes_activity_notes)
            ? currentPosts.filter(post => !post.includes_activity_notes)
            : currentPosts);
        }
        // Open with only the newest saved thought, then read the visible history.
        const existing = await fetchCompanionPosts(userId, since === undefined ? { newest: true } : { since: since ?? undefined });
        if (!current()) return;
        if (revision !== changes.current) {
          setReload(value => value + 1);
          return;
        }
        setPosts(existing);
        setSettled(true);
        const week = previousCompletedWeek(new Date(), prefs.time_zone).start;
        if (!existing.some(post => post.week_start === week && post.status === "ready")) void prepare(week, epoch);
        else setMessage(null);
      } catch {
        if (current()) setMessage("Couldn't load your weekly thought just now.");
      } finally {
        if (savedRead.current === read) savedRead.current = null;
        if (current()) setSettled(true);
      }
    })();
    return () => { cancelled = true; };
  }, [prepare, reload, since, userId]);

  useEffect(() => {
    const onPreferences = () => {
      preferencesEpoch.current++;
      setPosts([]);
      setMessage(null);
      setPreparing(false);
      setSettled(false);
      setReload(value => value + 1);
    };
    const onStorage = (event: StorageEvent) => { if (event.key === COMPANION_PREFERENCES_CHANGED) onPreferences(); };
    const onVisible = () => {
      const now = Date.now();
      if (savedRead.current || document.visibilityState !== "visible" || now - lastForeground.current < FOREGROUND_INTERVAL) return;
      lastForeground.current = now;
      setReload(value => value + 1);
    };
    window.addEventListener(COMPANION_PREFERENCES_CHANGED, onPreferences);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      preferencesEpoch.current++;
      window.removeEventListener(COMPANION_PREFERENCES_CHANGED, onPreferences);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const updatePost = useCallback((post: CompanionPost) => {
    changes.current++;
    setPosts(current => current.map(item => item.id === post.id ? post : item));
  }, []);
  const removePost = useCallback((postId: string) => {
    changes.current++;
    setPosts(current => current.filter(post => post.id !== postId));
  }, []);
  const retry = useCallback(() => {
    if (generation.current?.running) return;
    generation.current = null;
    setMessage(null);
    setReload(value => value + 1);
  }, []);
  return { posts, settled: settled || !userId, preparing, message, retry, updatePost, removePost };
}
