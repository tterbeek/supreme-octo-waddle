import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { journalRowKey, mergeJournalRows, reconcileJournalKeys } from "../lib/journalPagination";
import { fetchFeedPage } from "../services/activities.service";
import {
  ACTIVITY_LOCATION_UPDATED_EVENT,
  type ActivityLocationUpdatedDetail,
} from "../services/activityLocation.service";

const FEED_PAGE_SIZE = 20;

// Feed consumers also merge Memory reader updates and Companion cards.
type Row = any;
type Phase = "initial" | "ready" | "refreshing" | "appending";
type RefreshMode = "join" | "changed" | "rebuild";

const readPage = async (limit: number, offset: number) => {
  const page = await fetchFeedPage(limit, offset);
  if (page.error) throw page.error;
  return page;
};

export function useHomeFeed(userId: string | null) {
  const [snapshot, setSnapshot] = useState<{ owner: string | null; rows: Row[] }>({owner: null, rows: []});
  const activities = useMemo(() => snapshot.owner === userId ? snapshot.rows : [], [snapshot, userId]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [hasMoreFeed, setHasMoreFeed] = useState(true);
  const [hasJournalRows, setHasJournalRows] = useState(false);
  const [initialFeedLoaded, setInitialFeedLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>("initial");
  const [error, setError] = useState<"initial" | "refresh" | "append" | null>(null);
  const session = useMemo(() => ({
    generation: 0, loaded: false, keys: [] as string[], more: true, needsRebuild: false,
    deleted: new Set<string>(), queued: null as RefreshMode | null,
    running: null as Promise<boolean> | null, kind: null as "refresh" | "append" | null,
  }), [userId]);
  const anchor = useRef<{ key: string; top: number } | null>(null);

  const setActivities = useCallback((update: (rows: Row[]) => Row[]) => {
    setSnapshot(previous => ({owner: userId, rows: update(previous.owner === userId ? previous.rows : [])}));
  }, [userId]);

  const captureAnchor = useCallback(() => {
    if (window.scrollY <= 0) return;
    for (const element of document.querySelectorAll<HTMLElement>("[data-journal-row]")) {
      const rect = element.getBoundingClientRect();
      if (rect.bottom > 72 && rect.top < window.innerHeight && element.dataset.journalRow) {
        anchor.current = {key: element.dataset.journalRow, top: rect.top};
        return;
      }
    }
  }, []);

  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    if (!saved) return;
    const element = Array.from(document.querySelectorAll<HTMLElement>("[data-journal-row]"))
      .find(node => node.dataset.journalRow === saved.key);
    if (element) window.scrollBy(0, element.getBoundingClientRect().top - saved.top);
  });

  const refresh = useCallback((mode: RefreshMode = "join"): Promise<boolean> => {
    if (!userId) return Promise.resolve(false);
    if (session.running) {
      if (mode === "rebuild" || (session.queued !== "rebuild" && mode === "changed") ||
          (!session.queued && session.kind === "append")) {
        session.queued = mode;
      }
      return session.kind === "append"
        ? session.running.then(() => session.running ?? false)
        : session.running;
    }

    const generation = session.generation;
    const current = () => session.generation === generation;
    session.kind = "refresh";
    session.running = (async () => {
      let nextMode: RefreshMode | null = mode;
      let success = false;
      while (nextMode && current()) {
        setPhase(session.loaded ? "refreshing" : "initial");
        setError(null);
        try {
          const head = await readPage(FEED_PAGE_SIZE, 0);
          if (!current()) return false;
          let keys = head.pageKeys;
          let rows: Row[] = head.data;
          let more = keys.length === FEED_PAGE_SIZE;
          const previous = session.keys;
          if (more && nextMode === "rebuild") {
            while (more && keys.length < previous.length) {
              const page = await readPage(FEED_PAGE_SIZE, keys.length);
              if (!current()) return false;
              keys = [...keys, ...page.pageKeys];
              rows = mergeJournalRows(rows, page.data);
              more = page.pageKeys.length === FEED_PAGE_SIZE;
            }
          } else if (more && previous.length) {
            const reconciled = reconcileJournalKeys(keys, previous);
            if (reconciled) {
              keys = reconciled;
              more = session.needsRebuild || session.more || keys.length === FEED_PAGE_SIZE;
            } else if (previous.length > FEED_PAGE_SIZE || window.scrollY > 0) {
              // Keep the reading window until a deliberate refresh can rebuild it.
              session.needsRebuild = true;
              success = false;
              setError("refresh");
              nextMode = session.queued;
              session.queued = null;
              continue;
            }
          }

          session.needsRebuild = false;
          session.loaded = true;
          session.keys = keys;
          session.more = more;
          const keysInWindow = new Set(keys);
          const fresh = new Set(head.pageKeys);
          const nextModeForCommit = nextMode;
          captureAnchor();
          setActivities(previousRows => mergeJournalRows(rows, nextModeForCommit === "rebuild" ? [] :
            previousRows.filter(row => keysInWindow.has(journalRowKey(row)) && !fresh.has(journalRowKey(row))))
            .filter(row => !session.deleted.has(journalRowKey(row))));
          setHasMoreFeed(more);
          setHasJournalRows(keys.length > 0);
          setInitialFeedLoaded(true);
          success = true;
        } catch {
          if (!current()) return false;
          setError(session.loaded ? "refresh" : "initial");
          success = false;
        }
        nextMode = session.queued;
        session.queued = null;
      }
      return success;
    })().finally(() => {
      if (!current()) return;
      session.running = null;
      session.kind = null;
      setPhase("ready");
    });
    return session.running;
  }, [captureAnchor, session, setActivities, userId]);

  const loadMore = useCallback(async () => {
    if (!userId || session.running || !session.more || !session.keys.length || session.needsRebuild) return;
    const generation = session.generation;
    session.kind = "append";
    setPhase("appending");
    setError(null);
    const offset = session.keys.length;
    session.running = (async () => {
      try {
        const page = await readPage(FEED_PAGE_SIZE + 1, offset - 1);
        if (session.generation !== generation) return false;
        if (page.pageKeys[0] !== session.keys.at(-1)) {
          session.needsRebuild = true;
          setError("refresh");
          return false;
        }
        const appendedKeys = page.pageKeys.slice(1);
        session.keys = [...session.keys, ...appendedKeys];
        session.more = appendedKeys.length === FEED_PAGE_SIZE;
        setHasMoreFeed(session.more);
        setActivities(rows => mergeJournalRows(rows, page.data)
          .filter(row => !session.deleted.has(journalRowKey(row))));
        return true;
      } catch {
        if (session.generation === generation) setError("append");
        return false;
      }
    })();
    await session.running;
    if (session.generation !== generation) return;
    const queued = session.queued;
    session.queued = null;
    session.running = null;
    session.kind = null;
    setPhase("ready");
    if (queued) await refresh(queued);
  }, [refresh, session, setActivities, userId]);

  const removeRow = useCallback((kind: string, id: string) => {
    const key = journalRowKey({ entry_kind: kind, id });
    session.deleted.add(key);
    captureAnchor();
    setActivities(rows => rows.filter(row => journalRowKey(row) !== key));
  }, [captureAnchor, session, setActivities]);

  useEffect(() => {
    setInitialFeedLoaded(false);
    setHasJournalRows(false);
    setHasMoreFeed(true);
    setError(null);
    void refresh();
    return () => {
      session.generation++;
      session.running = null;
      session.kind = null;
      session.queued = null;
    };
  }, [refresh, session]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleLocationUpdate = (event: Event) => {
      const detail = (event as CustomEvent<ActivityLocationUpdatedDetail>).detail;
      if (!detail?.activityId) return;

      setActivities((prev) =>
        prev.map((item) =>
          item?.id === detail.activityId
            ? { ...item, locationTag: detail.locationTag }
            : item
        )
      );
    };

    window.addEventListener(
      ACTIVITY_LOCATION_UPDATED_EVENT,
      handleLocationUpdate as EventListener
    );
    return () => {
      window.removeEventListener(
        ACTIVITY_LOCATION_UPDATED_EVENT,
        handleLocationUpdate as EventListener
      );
    };
  }, [setActivities]);

  useEffect(() => {
    const handleScroll = () => {
      if (
        !error && window.innerHeight + window.scrollY >=
        document.body.offsetHeight - 200
      ) {
        loadMore();
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [error, loadMore]);

  const filteredActivities = useMemo(() => {
    const normalizedSearch = searchTerm.toLowerCase();
    if (!normalizedSearch) return activities;
    return activities.filter((a) => {
      const metadata =
        a.metadata && typeof a.metadata === "object" ? a.metadata : null;
      const metaText =
        metadata?.tiny_tweak_text || metadata?.tweak_text || metadata?.tweakText;
      const haystack = [
        a.title,
        a.notes,
        a.type,
        a.locationTag?.value,
        a.entry_text,
        a.text,
        metaText,
      ];
      return haystack.some(
        (value) =>
          typeof value === "string" &&
          value.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [activities, searchTerm]);

  return {
    activities,
    setActivities,
    filteredActivities,
    refresh,
    loadMore,
    hasMoreFeed,
    isLoading: phase !== "ready",
    phase,
    error,
    removeRow,
    captureAnchor,
    initialFeedLoaded,
    hasJournalRows,
    searchOpen,
    setSearchOpen,
    searchTerm,
    setSearchTerm,
  };
}
