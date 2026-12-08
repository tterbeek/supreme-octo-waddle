import FloatingAddButton from '../components/FloatingAddButton';
import PullToRefresh from '../components/PullToRefresh';
import { useActivityImports } from '../hooks/useActivityImports';
import ImportingActivityCard from '../components/ImportingActivityCard';
// src/pages/Home.tsx
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import AddActivityModal from "../features/activities/AddActivityModal";
import AddBottomSheet from "../components/AddBottomSheet";
import Toast from "../components/Toast";
import AddNoteModal from "../components/AddNoteModal";
import EditActivityModal from "../features/activities/EditActivityModal";
import RecentActivityCard from "../components/RecentActivityCard";
import SearchBar from "../components/SearchBar";
import LogCTA from "../components/LogCTA";
import PostLogNoteFlow from "../components/PostLogNoteFlow";
import { TinyTweakView } from "../components/TinyTweakStrip";
import WeeklyCompanionCard from "../components/WeeklyCompanionCard";
import { useTinyTweak } from "../hooks/useTinyTweak";
import { useWeeklyCompanion } from "../hooks/useWeeklyCompanion";
import JournalEntryCard from "../components/JournalEntryCard";
import JournalEntryModal from "../components/JournalEntryModal";
import { useTooltipManager } from "../hooks/useTooltipManager";
import { useUnitSystem } from "../contexts/UnitContext";
import { useFeedUserId } from "../hooks/useFeedUserId";
import { journalRowKey } from "../lib/journalPagination";
import { restoreActivity } from "../services/activities.service";
import { useHomeFeed } from "../hooks/useHomeFeed";
import { useNoteImages } from "../hooks/useNoteImages";
import GalleryLightbox from "../components/GalleryLightbox";
import { useGalleryLightbox } from "../hooks/useGalleryLightbox";
import { buildGalleryItemsForActivity } from "../lib/photos";
import { usePostLogNoteFlow } from "../hooks/usePostLogNoteFlow";
import { useHomeModals } from "../hooks/useHomeModals";
import { refreshJournalWithImports } from "../services/journalRefresh.service";
import { STRAVA_SYNC_COMPLETED_EVENT } from "../services/strava.service";
import { POLAR_SYNC_COMPLETED_EVENT, syncPolarIfStale } from "../services/polar.service";
import { NOTE_STORAGE_BUCKET } from "../services/storage.service";
import { useCircleAccessState } from "../hooks/useCircleAccessState";
import { needsImportedEnrichment, type ImportedActivity } from "../lib/importedActivity";

const ActivityImageSheet = lazy(() => import("../components/ActivityImageSheet"));

export default function Home({ userId }: { userId?: string } = {}) {
  if (userId) return <Journal key={userId} userId={userId} />;
  return <SessionJournal />;
}

function SessionJournal() {
  const userId = useFeedUserId();
  return <Journal key={userId} userId={userId} />;
}

function Journal({ userId }: { userId: string | null }) {
  const { unitSystem } = useUnitSystem();

  // --------------------------------------------------
  // STATE
  // --------------------------------------------------
  const [imageActivityId, setImageActivityId] = useState<string | null>(null);

  const { visible, hideTooltip, showTooltip, hasSeen } = useTooltipManager();
  const gallery = useGalleryLightbox(NOTE_STORAGE_BUCKET);

  // Quick log / edit modals
  const {
    showAddSheet,
    setShowAddSheet,
    selectedType,
    setSelectedType,
    showQuickLog,
    setShowQuickLog,
    editActivity,
    setEditActivity,
  } = useHomeModals();

  // Toasts
  const [showUndoToast, setShowUndoToast] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [reflectionActivity, setReflectionActivity] = useState<any | null>(null);
  const [importedActivity, setImportedActivity] = useState<ImportedActivity | null>(null);
  const [noteOnlyActivityId, setNoteOnlyActivityId] = useState<string | null>(null);
  const [journalEntryDraftOpen, setJournalEntryDraftOpen] = useState(false);
  const [editingJournalEntry, setEditingJournalEntry] = useState<any | null>(null);
  const noteFlow = usePostLogNoteFlow();

  // Sidebar
  // Delete / undo
  const lastDeletedRef = useRef<any | null>(null);

  // Infinite scroll feed
  const {
    activities,
    filteredActivities,
    refresh: refreshFeed,
    loadMore,
    phase,
    error: feedError,
    removeRow,
    captureAnchor,
    initialFeedLoaded,
    hasJournalRows,
    hasMoreFeed,
    searchOpen,
    setSearchOpen,
    searchTerm,
    setSearchTerm,
  } = useHomeFeed(userId);
  const backgroundTimer = useRef<number | undefined>(undefined);
  const pulling = useRef(false);
  const scheduleRefresh = useCallback(() => {
    window.clearTimeout(backgroundTimer.current);
    backgroundTimer.current = window.setTimeout(() => { void refreshFeed("changed"); }, 80);
  }, [refreshFeed]);
  useEffect(() => () => window.clearTimeout(backgroundTimer.current), []);

  const importing = useActivityImports(userId, scheduleRefresh, true, false);
  const knownReadyImports = useRef(new Set<string>());
  useEffect(() => {
    if (!initialFeedLoaded || !importing.readyRows.length) return;
    const visibleIds = new Set(activities.filter(row => row.import_status === "ready").map(row => row.id));
    const missing = importing.readyRows.some(row => !knownReadyImports.current.has(row.id) && !visibleIds.has(row.id));
    importing.readyRows.forEach(row => knownReadyImports.current.add(row.id));
    if (missing) scheduleRefresh();
  }, [activities, initialFeedLoaded, importing.readyRows, scheduleRefresh]);
  const oldestDay = useMemo(() => activities.reduce<string | undefined>((oldest, row) => {
    const day = row.day ?? row.date;
    return day && (!oldest || day < oldest) ? day : oldest;
  }, undefined), [activities]);
  const companion = useWeeklyCompanion(userId, !initialFeedLoaded ? undefined : hasMoreFeed ? oldestDay : null);
  const tweak = useTinyTweak(userId);
  const hasTweak = Boolean(tweak.activeTweak || tweak.endFlowTweak);
  const [openingReady, setOpeningReady] = useState(false);
  const [showTweak, setShowTweak] = useState(false);
  const [shownThoughts, setShownThoughts] = useState<Set<string>>(new Set());
  const [visibleImports, setVisibleImports] = useState(importing.pending);
  const eligibleThoughts = useMemo(() => companion.posts.filter(post =>
    !hasMoreFeed || (oldestDay ? post.created_at.slice(0, 10) >= oldestDay : post.id === companion.posts[0]?.id)
  ), [companion.posts, hasMoreFeed, oldestDay]);

  const revealExtras = useCallback(() => {
    setShownThoughts(new Set(eligibleThoughts.map(post => post.id)));
    setShowTweak(hasTweak);
    setOpeningReady(true);
  }, [eligibleThoughts, hasTweak]);

  useLayoutEffect(() => {
    if (openingReady || !initialFeedLoaded || !tweak.settled || !companion.settled) return;
    revealExtras();
  }, [companion.settled, initialFeedLoaded, openingReady, revealExtras, tweak.settled]);

  const revealOnDeadline = useRef(revealExtras);
  useLayoutEffect(() => { revealOnDeadline.current = revealExtras; }, [revealExtras]);
  useEffect(() => {
    if (openingReady || !initialFeedLoaded) return;
    // Keep a single deadline even when optional reads finish at different times.
    const timer = window.setTimeout(() => revealOnDeadline.current(), 150);
    return () => window.clearTimeout(timer);
  }, [initialFeedLoaded, openingReady]);

  useLayoutEffect(() => {
    if (!openingReady) return;
    const visible = Array.from(document.querySelectorAll<HTMLElement>("[data-journal-day]"))
      .filter(node => node.getBoundingClientRect().top < window.innerHeight);
    const last = visible.at(-1)?.dataset;
    const belowReader = eligibleThoughts.filter(post => !shownThoughts.has(post.id) && last &&
      (post.created_at.slice(0, 10) < last.journalDay! ||
        (post.created_at.slice(0, 10) === last.journalDay && post.created_at < last.journalTime!)));
    if (belowReader.length || [...shownThoughts].some(id => !companion.posts.some(post => post.id === id))) {
      setShownThoughts(previous => new Set([
        ...[...previous].filter(id => companion.posts.some(post => post.id === id)),
        ...belowReader.map(post => post.id),
      ]));
    }
  }, [companion.posts, eligibleThoughts, openingReady, shownThoughts]);

  useLayoutEffect(() => {
    if (!hasTweak && showTweak) setShowTweak(false);
  }, [hasTweak, showTweak]);
  useLayoutEffect(() => {
    if (visibleImports === importing.pending) return;
    captureAnchor();
    setVisibleImports(importing.pending);
  }, [captureAnchor, importing.pending, visibleImports]);

  const pendingExtras = openingReady && (
    (hasTweak && !showTweak) || eligibleThoughts.some(post => !shownThoughts.has(post.id))
  );
  const search = searchTerm.trim().toLowerCase();
  useEffect(() => {
    const logoEl = document.getElementById("layout-header-logo");
    if (!logoEl) return;
    logoEl.style.transition = "opacity 200ms ease";
    logoEl.style.opacity = searchOpen ? "0" : "1";
    logoEl.style.pointerEvents = searchOpen ? "none" : "auto";
  }, [searchOpen]);
  const toggleSearch = () => {
    if (searchOpen) {
      setSearchTerm("");
    }
    setSearchOpen(!searchOpen);
  };

  const openQuickLog = () => {
    hideTooltip();
    setSelectedType(null);
    setShowAddSheet(true);
  };

  async function refreshActivities(rebuild = false) {
    if (!userId) return;

    await refreshFeed(rebuild ? "rebuild" : "changed");
  }

  async function pullRefreshJournal() {
    if (!userId) return;
    pulling.current = true;
    revealExtras();
    const reload = async (mode: "rebuild" | "changed") => {
      if (!await refreshFeed(mode)) throw new Error("Could not reload the Journal.");
    };
    try {
      await refreshJournalWithImports(() => reload("rebuild"), () => reload("changed"));
    } finally { pulling.current = false; }
  }

  const shareableActivityIds = useMemo(
    () =>
      activities
        .filter((item) => item?.entry_kind !== "journal_entry")
        .map((item) => String(item.id)),
    [activities]
  );
  const { hasAcceptedCircleConnections } = useCircleAccessState(userId);


  // --------------------------------------------------
  // SIGNED URLS FOR NOTE IMAGES (feeds)
  // --------------------------------------------------
  const signedNoteThumbs = useNoteImages(NOTE_STORAGE_BUCKET, filteredActivities, openingReady);

  useEffect(() => {
    if (!userId) return;
    const handleStravaSyncComplete = () => {
      if (!pulling.current) scheduleRefresh();
    };
    window.addEventListener(STRAVA_SYNC_COMPLETED_EVENT, handleStravaSyncComplete);
    window.addEventListener(POLAR_SYNC_COMPLETED_EVENT, handleStravaSyncComplete);
    return () => {
      window.removeEventListener(
        STRAVA_SYNC_COMPLETED_EVENT,
        handleStravaSyncComplete
      );
      window.removeEventListener(POLAR_SYNC_COMPLETED_EVENT, handleStravaSyncComplete);
    };
  }, [scheduleRefresh, userId]);

  useEffect(() => {
    if (!userId) return;
    const run = () => { void syncPolarIfStale().catch((error) => console.warn("[Polar] Auto-sync failed:", error)); };
    run();
    const timer = window.setInterval(run, 30 * 60_000);
    return () => window.clearInterval(timer);
  }, [userId]);

  const hasDoneOnboarding =
    typeof window !== "undefined" &&
    localStorage.getItem("movenotes_onboarding_done") === "true";
  const showFirstLogPrompt = openingReady && !search && !hasJournalRows && importing.loaded &&
    visibleImports.length === 0 && companion.settled && !companion.message && !eligibleThoughts.length;

  useEffect(() => {
    if (!hasDoneOnboarding || !openingReady || !tweak.settled || hasTweak) return;
    if (
      hasAcceptedCircleConnections &&
      shareableActivityIds.length > 0 &&
      !hasSeen("circle_share_onboarding")
    ) {
      return;
    }
    if (activities.length >= 3) {
      showTooltip("tiny_tweak_prompt");
    }
  }, [
    activities.length,
    hasAcceptedCircleConnections,
    hasDoneOnboarding,
    hasSeen,
    openingReady,
    tweak.settled,
    hasTweak,
    shareableActivityIds.length,
    showTooltip,
  ]);

  useEffect(() => {
    if (!hasDoneOnboarding) return;
    if (!hasAcceptedCircleConnections) return;
    if (shareableActivityIds.length === 0) return;
    if (hasSeen("circle_share_onboarding")) return;
    if (visible !== null) return;
    showTooltip("circle_share_onboarding");
  }, [
    hasDoneOnboarding,
    hasAcceptedCircleConnections,
    hasSeen,
    shareableActivityIds.length,
    showTooltip,
    visible,
  ]);

  // --------------------------------------------------
  // DELETE / UNDO
  // --------------------------------------------------

  const undoDelete = async () => {
    if (!lastDeletedRef.current) return;
    const { error } = await restoreActivity(lastDeletedRef.current);
    if (error) {
      console.error("[Home] Undo delete failed:", error.message);
      return;
    }
    lastDeletedRef.current = null;
    setShowUndoToast(false);
    refreshActivities();
  };

  const playWritingSound = () => {
    const audio = new Audio("/sounds/writing.mp3");
    audio.play().catch(() => {
      // Ignore autoplay restrictions.
    });
  };

  const handleQuickAddNote = (activity: any) => {
    if (!activity?.id) return;
    setNoteOnlyActivityId(activity.id);
  };

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------
  const monthGroups = useMemo(() => {
    type DayGroup = {
      key: string;
      weekday: string;
      dayNumber: string;
      items: typeof filteredActivities;
    };
    type MonthGroup = {
      key: string;
      label: string;
      days: DayGroup[];
    };

    const months: MonthGroup[] = [];
    const monthMap = new Map<string, MonthGroup>();

    const toDayKey = (value: any) => {
      if (!value) return "";
      if (typeof value === "string" && value.length >= 10) {
        return value.slice(0, 10);
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      return date.toISOString().slice(0, 10);
    };

    const getEntryDayKey = (entry: any) => {
      if (entry.day) return toDayKey(entry.day);
      if (entry.date) return toDayKey(entry.date);
      if (entry.journal_created_at) return toDayKey(entry.journal_created_at);
      return "";
    };

    if (!openingReady) return months;
    const blockedIds = new Set(visibleImports.map(row => row.id));
    const companionRows = eligibleThoughts
      .filter(post => search ? `${post.thought ?? ""} ${post.user_reflection ?? ""}`.toLowerCase().includes(search) : shownThoughts.has(post.id))
      .map(post => ({ ...post, entry_kind: "companion", day: post.created_at.slice(0, 10), within_day_ts: post.created_at }));
    const feedRows = [...filteredActivities.filter(activity => !blockedIds.has(activity.id) && (!activity.import_status || activity.import_status === 'ready')), ...companionRows].sort((a, b) =>
      getEntryDayKey(b).localeCompare(getEntryDayKey(a)) ||
      String(b.within_day_ts ?? "").localeCompare(String(a.within_day_ts ?? "")) ||
      journalRowKey(b).localeCompare(journalRowKey(a))
    );
    feedRows.forEach((a) => {
      const dayKey = getEntryDayKey(a);
      if (!dayKey) return;
      const monthKey = dayKey.slice(0, 7); // YYYY-MM
      const dateObj = new Date(dayKey);

      let monthBucket = monthMap.get(monthKey);
      if (!monthBucket) {
        const monthLabel = dateObj.toLocaleDateString("en-GB", {
          month: "long",
          year: "numeric",
        });
        monthBucket = { key: monthKey, label: monthLabel, days: [] };
        monthMap.set(monthKey, monthBucket);
        months.push(monthBucket);
      }

      let dayBucket = monthBucket.days.find((d) => d.key === dayKey);
      if (!dayBucket) {
        dayBucket = {
          key: dayKey,
          weekday: dateObj.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase(),
          dayNumber: dateObj.toLocaleDateString("en-GB", { day: "2-digit" }),
          items: [],
        };
        monthBucket.days.push(dayBucket);
      }

      dayBucket.items.push(a);
    });

    return months;
  }, [eligibleThoughts, filteredActivities, openingReady, search, shownThoughts, visibleImports]);
  let activityRenderIndex = 0;

  return (
    <PullToRefresh onRefresh={pullRefreshJournal} disabled={!userId}>
    <div className="min-h-screen bg-movenotes-bg p-1">
      <div className="mt-2">

        {/* -------------------------------------------------- */}
        {/* RECENT HISTORY                                     */}
        {/* -------------------------------------------------- */}
        <SearchBar
          searchOpen={searchOpen}
          searchTerm={searchTerm}
          setSearchOpen={setSearchOpen}
          setSearchTerm={setSearchTerm}
          onToggle={toggleSearch}
          alignCenterOnOpen
          className="z-50 px-0"
          portalTargetId="layout-top-right-slot"
          centerPortalTargetId="layout-search-layer"
        />

        {userId && !openingReady && !feedError && <div role="status" className="space-y-3 px-3 py-4">
          <span className="sr-only">Loading Journal…</span>
          {[0, 1, 2].map(index => <div key={index} aria-hidden="true" className="h-28 rounded-xl border border-movenotes-border/40 bg-movenotes-surface/60" />)}
        </div>}
        {feedError && <div className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border bg-movenotes-surface p-3 text-sm shadow" role="status">
          <span>{feedError === "initial" ? "Could not load the Journal." : feedError === "append" ? "Could not load older entries." : "Could not refresh the Journal."}</span>
          <button type="button" className="min-h-11 underline" onClick={() => void (feedError === "append" ? loadMore() : refreshFeed("rebuild"))}>Retry Journal</button>
        </div>}
        {phase === "appending" && <span role="status" className="sr-only">Loading older entries…</span>}
        <div className="flex flex-col gap-8">
          {visibleImports.length > 0 && <section className="space-y-3" aria-label="Importing activities">
            {visibleImports.map(activity => <ImportingActivityCard key={activity.id} activity={activity} onMapLoaded={importing.mapLoaded} />)}
          </section>}
          {openingReady && !search && <div className={showTweak && hasTweak ? "px-3" : "relative h-0 -mb-8"}>
            <TinyTweakView
              userId={userId}
              state={showTweak ? tweak : { ...tweak, activeTweak: null, endFlowTweak: null }}
              tooltipVisible={!hasTweak && visible === "tiny_tweak_prompt"}
              onTooltipClose={hideTooltip}
              onChanged={() => setShowTweak(true)}
              onReflectionSaved={() => void refreshActivities()}
            />
          </div>}
          {search && openingReady && !monthGroups.length && <p className="px-3 text-sm text-movenotes-muted">No matches in the loaded Journal.</p>}
          {showFirstLogPrompt && (
            <LogCTA
              showFirstLogPrompt={showFirstLogPrompt}
            />
          )}

          {monthGroups.map((month, idx) => {
            const isFirstMonth = idx === 0;
            return (
              <div key={month.key} className="flex flex-col gap-3 -ml-2">
                <h3
                  className={`${
                    isFirstMonth ? "mt-1" : "mt-4"
                  } mb-1 text-sm md:text-base font-medium text-movenotes-text/60 ml-[-6px]`}
                >
                  {month.label}
                </h3>
                <div className="flex flex-col gap-5">
                  {month.days.map((day) => (
                    <div key={day.key} className="flex gap-1 items-start">
                      <div className="w-8 sm:w-9 md:w-10 flex-shrink-0 text-left text-movenotes-muted uppercase text-xs font-semibold leading-5 pt-1 ml-[-6px]">
                        <div>{day.weekday}</div>
                        <div className="text-base text-movenotes-text">{day.dayNumber}</div>
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col gap-3">
                        {day.items.map((a) => {
                          if (a.entry_kind === "companion") {
                            return <div key={journalRowKey(a)} data-journal-row={journalRowKey(a)} data-journal-day={day.key} data-journal-time={a.within_day_ts ?? ""}><WeeklyCompanionCard post={a} onSaved={companion.updatePost} onDeleted={() => companion.removePost(a.id)} /></div>;
                          }
                          if (a.entry_kind === "journal_entry") {
                            return (
                              <div key={journalRowKey(a)} data-journal-row={journalRowKey(a)} data-journal-day={day.key} data-journal-time={a.within_day_ts ?? ""}><JournalEntryCard
                                entry={a}
                                onClick={
                                  a.entry_type === "journal_note"
                                    ? () => setEditingJournalEntry(a)
                                    : undefined
                                }
                              /></div>
                            );
                          }

                          const currentActivityIndex = activityRenderIndex;
                          activityRenderIndex += 1;
                          const showAfterLogTooltip =
                            visible === "after_first_log" && currentActivityIndex === 0;
                          const showCircleShareOnboardingTooltip =
                            hasDoneOnboarding &&
                            visible === "circle_share_onboarding" &&
                            currentActivityIndex === 0;
                          return (
                            <div key={journalRowKey(a)} data-journal-row={journalRowKey(a)} data-journal-day={day.key} data-journal-time={a.within_day_ts ?? ""}><RecentActivityCard
                              activity={a}
                              onShareImage={userId ? activity => setImageActivityId(activity.id) : undefined}
                              onDeleted={userId ? () => { removeRow("activity", a.id); setToastMessage("Activity deleted"); void refreshActivities(true); } : undefined}
                              signedNoteThumbs={signedNoteThumbs}
                              onEdit={(activity) => {
                                hideTooltip();
                                if (needsImportedEnrichment(activity)) setImportedActivity(activity);
                                else setEditActivity(activity);
                              }}
                              unitSystem={unitSystem}
                              tooltipVisible={
                                showAfterLogTooltip ||
                                showCircleShareOnboardingTooltip
                              }
                              tooltipAnchor={
                                showCircleShareOnboardingTooltip ? "share" : "card"
                              }
                              tooltipContent={
                                showCircleShareOnboardingTooltip ? (
                                  <div>
                                    <div className="font-semibold text-gray-900">
                                      Share your way
                                    </div>
                                    <p className="mt-2 text-sm leading-5 text-gray-700">
                                      Share an activity with your Circle or a Community,
                                      or send an image with a photo or map. Your personal
                                      notes stay private. You can change or stop sharing
                                      with Circle and Communities at any time.
                                    </p>
                                    <button
                                      type="button"
                                      className="mt-3 inline-flex rounded-full bg-movenotes-primary px-3 py-1.5 text-sm font-medium text-primary-text"
                                      onClick={hideTooltip}
                                    >
                                      Got it
                                    </button>
                                  </div>
                                ) : undefined
                              }
                              onTooltipClose={hideTooltip}
                              onOpenGallery={(activity) => {
                                const items = buildGalleryItemsForActivity(activity);
                                gallery.openGallery(items, 0);
                              }}
                              onAddReflection={(activity) => setReflectionActivity(activity)}
                              onAddNoteOnly={handleQuickAddNote}
                              disableSwipe={gallery.open}
                              imageLoading={
                                currentActivityIndex < 4 ? "eager" : "lazy"
                              }
                            /></div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {openingReady && !search && !feedError && (pendingExtras || companion.message) &&
          <div className="fixed inset-x-4 bottom-36 z-20 mx-auto flex max-w-sm justify-center">
            {pendingExtras ? <button type="button" className="min-h-11 rounded-full border bg-movenotes-surface px-4 text-sm shadow" onClick={() => {
              revealExtras();
              window.scrollTo(0, 0);
            }}>Show Journal updates</button> : <button type="button" className="min-h-11 rounded-full border bg-movenotes-surface px-4 text-sm shadow"
              onClick={companion.retry} disabled={companion.preparing}>Retry Companion</button>}
          </div>}
        <FloatingAddButton onClick={openQuickLog} expanded={showAddSheet} />

        {/* -------------------------------------------------- */}
        {/* MODALS & TOASTS                                    */}
        {/* -------------------------------------------------- */}
        <AddBottomSheet
          open={showAddSheet}
          onClose={() => setShowAddSheet(false)}
          onSelectJournalEntry={() => {
            setShowAddSheet(false);
            setJournalEntryDraftOpen(true);
          }}
          onSelectActivity={(typeId) => {
            setSelectedType(typeId);
            setShowAddSheet(false);
            setShowQuickLog(true);
          }}
        />

        {imageActivityId && <Suspense fallback={<div role="status" className="fixed bottom-6 inset-x-4 z-50 rounded-xl bg-warm-100 p-4 text-center shadow-lg">Opening image preview…</div>}>
          <ActivityImageSheet activityId={imageActivityId} onClose={() => setImageActivityId(null)} />
        </Suspense>}

        <JournalEntryModal
          open={journalEntryDraftOpen || Boolean(editingJournalEntry)}
          entry={editingJournalEntry}
          onClose={() => {
            setJournalEntryDraftOpen(false);
            setEditingJournalEntry(null);
          }}
          onSaved={() => {
            setJournalEntryDraftOpen(false);
            setEditingJournalEntry(null);
            setToastMessage("Journal entry saved");
            void refreshActivities();
          }}
          onDeleted={() => {
            if (editingJournalEntry) removeRow("journal_entry", editingJournalEntry.id);
            setJournalEntryDraftOpen(false);
            setEditingJournalEntry(null);
            setToastMessage("Journal entry deleted");
            void refreshActivities(true);
          }}
        />

        <GalleryLightbox
          open={gallery.open}
          items={gallery.items}
          activeIndex={gallery.activeIndex}
          onActiveIndexChange={gallery.setActiveIndex}
          onClose={gallery.closeGallery}
          signedImages={gallery.signedImages}
          signedThumbs={gallery.signedThumbs}
        />

        {showQuickLog && (
          <AddActivityModal
            initialType={selectedType ?? "run"}
            onClose={() => {
              setShowQuickLog(false);
            }}
            onLogged={async (activityId) => {
              if (hasDoneOnboarding) {
                showTooltip("after_first_log");
              }
              noteFlow.handleLogged(activityId);
              await refreshActivities();
            }}
          />
        )}

        {importedActivity && (
          <AddActivityModal
            existingActivity={importedActivity}
            onClose={() => setImportedActivity(null)}
            onLogged={async (activityId) => {
              noteFlow.handleLogged(activityId);
              await refreshActivities();
            }}
          />
        )}

        {editActivity && (
          <EditActivityModal
            activity={editActivity}
            onClose={() => setEditActivity(null)}
            onUpdated={() => {
              setToastMessage("Activity updated ✅");
              setEditActivity(null);
              void refreshActivities(true);
            }}
            onDeleted={() => {
              removeRow("activity", editActivity.id);
              setToastMessage("Activity deleted 🗑️");
              setEditActivity(null);
              void refreshActivities(true);
            }}
          />
        )}

        {reflectionActivity && (
          <EditActivityModal
            activity={reflectionActivity}
            reflectionOnly
            onClose={() => setReflectionActivity(null)}
            onUpdated={() => {
              setReflectionActivity(null);
              setToastMessage("Reflection saved ✍️");
              playWritingSound();
              refreshActivities();
            }}
            onDeleted={() => {
              setReflectionActivity(null);
            }}
          />
        )}

        {noteOnlyActivityId && (
          <AddNoteModal
            activityId={noteOnlyActivityId}
            onSave={() => {
              setNoteOnlyActivityId(null);
              playWritingSound();
              refreshActivities();
              setToastMessage("Notes saved to journal");
            }}
            onSkip={() => {
              setNoteOnlyActivityId(null);
              setToastMessage("Notes skipped");
            }}
          />
        )}

        {toastMessage && (
          <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
        )}

        <PostLogNoteFlow
          flow={noteFlow}
          onRefreshAfterNote={refreshActivities}
        />

        {showUndoToast && (
          <Toast
            message={
              <>
                Activity deleted —
                <button onClick={undoDelete} className="underline ml-1">
                  Undo
                </button>
              </>
            }
            onClose={() => {
              setShowUndoToast(false);
              lastDeletedRef.current = null;
            }}
          />
        )}

      </div>
    </div>
    </PullToRefresh>
  );
}
