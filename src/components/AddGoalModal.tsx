// src/components/AddGoalModal.tsx
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseClient";
import ModalSheet from "./ModalSheet";
import { FormActions } from "./forms/FormLayout";
import type { Goal } from "../types";
import {
  ACTIVITY_TYPES,
  isCreatableActivityType,
  supportsActivityField,
} from "../config/activityTypes";
import { useUnitSystem } from "../contexts/UnitContext";
import { kmToMiles, milesToKm } from "../lib/units";
import { moveMilesToVirtualKm, virtualKmToMoveMiles } from "../lib/virtualDistance";
import MoveMarksIcon from "./MoveMarksIcon";
import {
  getCachedUserActivityTypes,
  normalizeUserActivityTypes,
  subscribeUserActivityTypes,
  type UserActivityTypeRow,
} from "../lib/userActivityTypesCache";

interface AddGoalModalProps {
  onClose: () => void;
  onAdded: () => void; 
  existingGoals: Goal[];
  onDuplicate: (goal: Goal) => void;
}

export default function AddGoalModal({ onClose, onAdded, onDuplicate, existingGoals }: AddGoalModalProps) {
  const getDefaultMetric = (typeId: string): Goal["metric"] | "duration" => {
    if (supportsActivityField(typeId, "distance_km")) return "distance";
    if (supportsActivityField(typeId, "duration_min")) return "duration";
    return "count";
  };

  const [activityType, setActivityType] = useState<string>("run");
  const [initialActivityType, setInitialActivityType] = useState("run");
  const [metric, setMetric] = useState<Goal["metric"] | "duration">(
    getDefaultMetric("run")
  );
  const [period, setPeriod] = useState<Goal["period"]>("week");
  const [target, setTarget] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userActivityTypes, setUserActivityTypes] = useState<UserActivityTypeRow[]>(
    []
  );
  const { unitSystem } = useUnitSystem();
  const [hasUserPickedType, setHasUserPickedType] = useState(false);
  const [needsMetricReplacement, setNeedsMetricReplacement] = useState(false);

  const autoName = () => {
    const per = period === "week" ? "Weekly" : period === "month" ? "Monthly" : "Yearly";
    if (metric === "move_miles") return `${per} MoveMarks`;
    const typeLabel = ACTIVITY_TYPES[activityType]?.label || "Activity";
    const what = metric === "distance" ? "Distance" : metric === "duration" ? "Duration" : "Count";
    return `${per} ${typeLabel} ${what}`;
  };

  const targetDisplay =
    metric === "move_miles"
      ? target ? String(Math.round((unitSystem === "imperial" ? virtualKmToMoveMiles(Number(target)) : Number(target)) * 10) / 10) : ""
      : metric === "distance"
      ? target
        ? String(
            Math.round(
              (unitSystem === "imperial"
                ? kmToMiles(Number(target))
                : Number(target)) * 10
            ) / 10
          )
        : ""
      : target;

  const handleTargetChange = (value: string) => {
    if (metric !== "distance" && metric !== "move_miles") {
      setTarget(value);
      return;
    }
    if (value === "") {
      setTarget("");
      return;
    }
    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
      setTarget("");
      return;
    }
    const kmValue = metric === "move_miles"
      ? (unitSystem === "imperial" ? moveMilesToVirtualKm(numeric) : numeric)
      : (unitSystem === "imperial" ? milesToKm(numeric) : numeric);
    setTarget(String(kmValue));
  };

  const getMetricsForType = (typeId: string) => {
    if (typeId === "any") return ["count", "move_miles"] as Array<Goal["metric"]>;
    const metrics: Array<Goal["metric"] | "duration"> = [];
    if (supportsActivityField(typeId, "distance_km")) metrics.push("distance");
    if (supportsActivityField(typeId, "duration_min")) {
      metrics.push("duration" as Goal["metric"]);
    }
    metrics.push("count");
    return metrics;
  };

  useEffect(() => {
    let cancelled = false;
    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled) return;
      setUserId(user?.id ?? null);
    };
    loadUser();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const cached = getCachedUserActivityTypes(userId);
    if (cached?.length) {
      setUserActivityTypes(normalizeUserActivityTypes(cached));
    }
    const unsubscribe = subscribeUserActivityTypes(userId, setUserActivityTypes);
    return () => {
      unsubscribe();
    };
  }, [userId]);

  const orderedActivityTypes = useMemo(() => {
    const anyType = ACTIVITY_TYPES["any"];
    if (!userActivityTypes.length) {
      const defaults = Object.values(ACTIVITY_TYPES).filter(
        (t) => t.id !== "any" && isCreatableActivityType(t.id)
      );
      return anyType ? [anyType, ...defaults] : defaults;
    }
    const enabled = userActivityTypes
      .filter(
        (row) => row.is_enabled && isCreatableActivityType(row.activity_type)
      )
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((row) => ACTIVITY_TYPES[row.activity_type])
      .filter(Boolean);
    return anyType ? [anyType, ...enabled] : enabled;
  }, [userActivityTypes]);

  useEffect(() => {
    if (hasUserPickedType) return;
    if (!orderedActivityTypes.length) return;
    const preferred =
      orderedActivityTypes.length > 1
        ? orderedActivityTypes[1]
        : orderedActivityTypes[0];
    if (!preferred || preferred.id === activityType) return;
    setActivityType(preferred.id);
    setInitialActivityType(preferred.id);
    const metricsForNewType = getMetricsForType(preferred.id);
    if (!metricsForNewType.includes(metric) && metric !== "move_miles") {
      setMetric(metricsForNewType[0]);
    }
  }, [orderedActivityTypes, hasUserPickedType, activityType, metric]);

const save = async () => {
  if (!target) { setError("Add a target."); return; }
  setError(null);

  // 🔍 Check for duplicate BEFORE saving
  const duplicate = existingGoals.find(
    (g) =>
      g.activity_type === activityType &&
      g.metric === metric &&
      g.period === period
  );

  if (duplicate) {
    // 🚫 Prevent saving — open edit modal instead
    onDuplicate(duplicate);
    onClose(); 
    return;
  }

  setSaving(true);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) { setSaving(false); setError("Please sign in again."); return; }
  const { error: saveError } = await supabase.from("goals").insert({
    user_id: user.id,
    activity_type: activityType,
    metric,
    period,
    target: Number(target),
    name: name.trim() || autoName(),
    effective_from: new Date().toISOString(),
  });

  setSaving(false);
  if (saveError) { setError(saveError.message); return; }
  onAdded();
  onClose();
};


  return (
    <ModalSheet title="Set direction" onClose={onClose} busy={saving} dirty={Boolean(target || name || activityType !== initialActivityType || period !== "week" || metric !== getDefaultMetric(initialActivityType))}>

      {/* Activity type selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3 mb-3" role="group" aria-label="Activity type">
        {orderedActivityTypes.map((t) => {
          const Icon = t.Icon;
          return (
            <button
              key={t.id}
              aria-pressed={activityType === t.id}
              onClick={() => {
                setHasUserPickedType(true);
                setActivityType(t.id);
                const metricsForNewType = getMetricsForType(t.id);
                if (metric === "move_miles" && t.id !== "any") {
                  setNeedsMetricReplacement(true);
                } else if (t.id === "any") {
                  setNeedsMetricReplacement(false);
                } else if (!metricsForNewType.includes(metric)) {
                  setMetric(metricsForNewType[0]);
                  setNeedsMetricReplacement(false);
                }
              }}
              className={`flex flex-col items-center p-2 rounded-xl border ${
                activityType === t.id
                  ? "border-amber-400 bg-amber-100"
                  : "border-gray-200 bg-white"
              }`}
            >
              <Icon size={22} />
              <span className="text-xs mt-1">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Metric selector */}
      <label className="block text-sm mb-1">Metric</label>
      <div className="flex gap-2 mb-3">
        {getMetricsForType(activityType).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMetric(m); setNeedsMetricReplacement(false); }}
              className={`px-3 py-2 rounded-md border ${
                metric === m ? "bg-amber-200 border-amber-400" : "bg-white border-gray-300"
              }`}
            >
              {m === "distance" && "Distance"}
              {m === "move_miles" && <span className="inline-flex items-center gap-1"><MoveMarksIcon size={15}/>MoveMarks</span>}
              {m === "duration" && "Duration"}
              {m === "count" && "Count"}
            </button>
          ))}
      </div>

      <label className="text-sm text-gray-600">Period</label>
      <select
        aria-label="Period"
        className="w-full border rounded p-2 mb-3"
        value={period}
        onChange={(e) => setPeriod(e.target.value as Goal["period"])}
      >
        <option value="week">Week</option>
        <option value="month">Month</option>
        <option value="year">Year</option>
      </select>

      <label className="text-sm text-gray-600">
        Target{" "}
        {metric === "distance" || metric === "move_miles"
          ? `(${unitSystem === "imperial" ? "mi" : "km"})`
          : metric === "duration"
          ? "(min)"
          : "(count)"}
      </label>
      <input
        aria-label="Target"
        className="w-full border rounded p-2 mb-3"
        value={metric === "distance" || metric === "move_miles" ? targetDisplay : target}
        onChange={(e) => handleTargetChange(e.target.value)}
        type="number"
      />
      {metric === "move_miles" && <p className="flex items-center gap-1 text-xs text-movenotes-muted -mt-2 mb-3"><MoveMarksIcon size={14}/>MoveMarks combine all activity types using the existing conversion rules. One MoveMark equals one virtual mile. Targets and progress use your preferred distance units and describe virtual progress, not physical distance.</p>}
      {needsMetricReplacement && <p role="alert" className="text-sm text-movenotes-muted">MoveMarks is available only for All activities. Choose a replacement metric before saving this Direction.</p>}

      <label className="text-sm text-gray-600">
        Name (optional)
      </label>
      <input
        aria-label="Name (optional)"
        className="w-full border rounded p-2 mb-5"
        placeholder={autoName()}
        value={name}
        onChange={(e) => setName(e.target.value)}
        type="text"
      />

      {error && <p role="alert" className="mn-error">{error}</p>}
      <FormActions><button
        onClick={save}
        disabled={saving || needsMetricReplacement}
        className="w-full py-3 rounded-full bg-amber-300 border border-amber-400 text-primary-text font-medium"
      >
        {saving ? "Saving…" : "Set direction"}
      </button></FormActions>
    </ModalSheet>
  );
}
