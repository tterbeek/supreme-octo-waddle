import { DISCOVERY_ACTIVITY_MINIMUM } from "../features/onboarding/onboardingState";
import { DiscoveryHint } from "../features/onboarding/DiscoveryHint";
import MicroAdjustmentCreateModal from "../components/MicroAdjustmentCreateModal";
import { supabase } from "../supabaseClient";
import { useEffect, useState } from "react";
import HeaderLogo from "../components/HeaderLogo";
import AddGoalModal from "../components/AddGoalModal";
import EditGoalModal from "../components/EditGoalModal";
import GoalTrackingTab from "../components/stats/GoalTrackingTab";
import TrendsTab from "../components/stats/TrendsTab";
import { useGoalTrackingStats, type GoalStat } from "../hooks/useGoalTrackingStats";
import { useActivityTrends, type TrendPeriod } from "../hooks/useActivityTrends";
import type { Goal } from "../types";
import { useUnitSystem } from "../contexts/UnitContext";

const TAB_STORAGE_KEY = "stats_active_tab";

export default function StatsRpcPage() {
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [activeTab, setActiveTab] = useState<"goalTracking" | "trends">(() => {
    if (typeof window === "undefined") return "goalTracking";
    const saved = localStorage.getItem(TAB_STORAGE_KEY);
    if (saved === "trends") return "trends";
    return "goalTracking";
  });

  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>("week");

  const [openTweak, setOpenTweak] = useState(false);
  const [discovery, setDiscovery] = useState<{ owner: string; tweakUnused: boolean } | null>(null);
  const { unitSystem } = useUnitSystem();

  const {
    userId,
    goalStats,
    goals,
    goalHistoryDots,
    loading: goalLoading,
    error: goalError,
    refresh: refreshGoals,
    buildGoalForEditing,
    handleGoalDeleted,
  } = useGoalTrackingStats();

  const {
    metasWithDefault,
    selectedMetric,
    trendData,
    trendsLoading,
    error: trendError,
    onToggleMetric,
    hasTrendRows,
    getDefaultMetric,
    canToggle,
  } = useActivityTrends(userId, activeTab === "trends", trendPeriod);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(TAB_STORAGE_KEY, activeTab);
  }, [activeTab]);


  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void Promise.all([
      supabase.from("activities").select("id", { count: "exact", head: true }).eq("user_id", userId),
      supabase.from("micro_adjustments").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]).then(([movement, tweaks]) => {
      if (!cancelled && !movement.error && !tweaks.error && (movement.count ?? 0) >= DISCOVERY_ACTIVITY_MINIMUM) {
        setDiscovery({ owner: userId, tweakUnused: tweaks.count === 0 });
      }
    });
    return () => { cancelled = true; };
  }, [userId]);

  const handleEditGoal = (goalStat: GoalStat) => {
    setEditingGoal(buildGoalForEditing(goalStat));
  };

  return (
    <div className="min-h-screen bg-movenotes-bg">

      <div className="sticky top-0 z-40 -mt-2 bg-movenotes-bg/95 backdrop-blur border-b border-movenotes-border/60 mb-6">
        <div className="flex items-center gap-2 px-0 py-2">
          {[
            { id: "goalTracking", label: "Direction" },
            { id: "trends", label: "Trends" },
          ].map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id as "goalTracking" | "trends")}
                className="relative flex-1 text-center text-sm font-medium pb-2"
              >
                <span
                  className={
                    active ? "text-movenotes-text" : "text-movenotes-muted"
                  }
                >
                  {label}
                </span>

                {active && (
                  <span className="absolute left-4 right-4 -bottom-0.5 h-0.5 rounded-full bg-movenotes-text/70" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {discovery?.owner === userId && !goalLoading && !goalError && !showAddGoal && !editingGoal && !openTweak &&
        (activeTab === "goalTracking" && goals.length === 0
          ? <DiscoveryHint id="direction_discovery" onExplore={() => setShowAddGoal(true)} />
          : discovery?.tweakUnused && <DiscoveryHint id="tiny_tweak_discovery" onExplore={() => setOpenTweak(true)} />)}

      {openTweak && <MicroAdjustmentCreateModal open onClose={() => setOpenTweak(false)} />}

      {activeTab === "goalTracking" && (
          <GoalTrackingTab
            userId={userId}
            goalStats={goalStats}
            goalHistoryDots={goalHistoryDots}
            onEditGoal={handleEditGoal}
            onAddGoal={() => setShowAddGoal(true)}
            loading={goalLoading}
          />
      )}

      {activeTab === "trends" && (
        <TrendsTab
          period={trendPeriod}
          onPeriodChange={setTrendPeriod}
          metasWithDefault={metasWithDefault}
          selectedMetric={selectedMetric}
          trendData={trendData}
          getDefaultMetric={getDefaultMetric}
          onToggleMetric={onToggleMetric}
          canToggle={canToggle}
          hasTrendRows={hasTrendRows}
          trendsLoading={trendsLoading}
          error={trendError ?? goalError}
          unitSystem={unitSystem}
        />
      )}

      {showAddGoal && (
        <AddGoalModal
          onClose={() => setShowAddGoal(false)}
          onAdded={() => refreshGoals()}
          existingGoals={goals}
          onDuplicate={(goal) => setEditingGoal(goal)}
        />
      )}

      {editingGoal && (
        <EditGoalModal
          goal={editingGoal}
          onClose={() => setEditingGoal(null)}
          onUpdated={() => refreshGoals()}
          onDeleted={(id) => {
            setEditingGoal(null);
            handleGoalDeleted(id);
            refreshGoals();
          }}
        />
      )}

      <HeaderLogo withTagline />
    </div>
  );
}
