// src/components/EditGoalModal.tsx
import { useState } from "react";
import ModalSheet from "./ModalSheet";
import { FormActions } from "./forms/FormLayout";
import { supabase } from "../supabaseClient";
import type { Goal } from "../types";
import { Target, CalendarDays, Ruler, Hash } from "lucide-react";
import { ACTIVITY_TYPES, supportsActivityField } from "../config/activityTypes";
import { useUnitSystem } from "../contexts/UnitContext";
import { kmToMiles, milesToKm } from "../lib/units";
import { moveMilesToVirtualKm, virtualKmToMoveMiles } from "../lib/virtualDistance";
import MoveMarksIcon from "./MoveMarksIcon";

interface EditGoalModalProps {
  goal: Goal;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: (id: string) => void;
}

export default function EditGoalModal({
  goal,
  onClose,
  onUpdated,
  onDeleted,
}: EditGoalModalProps) {
  const [target, setTarget] = useState(String(goal.target));
  const [name, setName] = useState(goal.name || "");
  const [metric] = useState<Goal["metric"] | "duration">(
    (goal.metric as Goal["metric"] | "duration") || "count"
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const safeActivityType = goal.activity_type || "any";
  const typeConfig = ACTIVITY_TYPES[safeActivityType] ?? ACTIVITY_TYPES["any"];
  const { unitSystem } = useUnitSystem();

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

  const save = async () => {
    setSaving(true);

    const newTarget = Number(target);
    const targetChanged = newTarget !== goal.target;
    const { error: saveError } = await supabase
      .from("goals")
      .update({
        metric,
        target: newTarget,
        name: name.trim() || goal.name,
        ...(targetChanged ? { effective_from: new Date().toISOString() } : {}),
      })
      .eq("id", goal.id);

    setSaving(false);
    if (saveError) { setError(saveError.message); return; }
    onUpdated();
    onClose();
  };

  const del = async () => {
    setDeleting(true);
    const { error: deleteError } = await supabase.from("goals").delete().eq("id", goal.id);
    setDeleting(false);
    if (deleteError) { setError(deleteError.message); return; }
    onDeleted(goal.id);
    onClose();
  };

  return (
    <ModalSheet title="Edit direction" onClose={onClose} busy={saving || deleting} dirty={target !== String(goal.target) || name !== (goal.name || "")}>

{/* Display type / period with icons */}
<div className="flex flex-col gap-3 mb-4 text-gray-700">

  {/* Activity type */}
  <div className="flex items-center gap-2">
    {(() => {
      const Icon = typeConfig?.Icon;
      return Icon ? <Icon size={18} /> : <Target className="w-5 h-5" />;
    })()}

    <span className="font-medium">
      Activity: {typeConfig?.label || goal.activity_type}
    </span>
  </div>

  {/* Period — ALWAYS CalendarDays */}
  <div className="flex items-center gap-2">
    <CalendarDays className="w-5 h-5" />
    <span className="font-medium capitalize">
      Period: {goal.period}
    </span>
  </div>

  {/* Metric (distance / count / duration) */}
  <div className="flex items-center gap-2">
    {(metric === "distance" || metric === "move_miles") && <Ruler className="w-5 h-5" />}
    {metric === "count" && <Hash className="w-5 h-5" />}
    {metric === "duration" && <Target className="w-5 h-5" />}

    <span className="font-medium">
      Metric: {metric === "move_miles" ? <span className="inline-flex items-center gap-1"><MoveMarksIcon size={15}/>MoveMarks</span> : metric}
    </span>
  </div>
</div>


      {/* Metric selector (view-only per requirements) */}
      <label className="block text-sm mb-1">Metric</label>
      <div className="flex gap-2 mb-3">
        {(() => {
          let metricsForType: Array<Goal["metric"] | "duration"> = [];
          if (safeActivityType === "any") {
            metricsForType = ["count", "move_miles"];
          } else {
            if (supportsActivityField(safeActivityType, "distance_km")) {
              metricsForType.push("distance");
            }
            if (supportsActivityField(safeActivityType, "duration_min")) {
              metricsForType.push("duration" as Goal["metric"]);
            }
            metricsForType.push("count");
          }
          if (metricsForType.length === 0) {
            metricsForType = ["count"];
          }
          return metricsForType.map((m) => (
            <button
              key={m}
              type="button"
              disabled
              className={`px-3 py-2 rounded-md border opacity-50 ${
                metric === m ? "bg-amber-200 border-amber-400" : "bg-white border-gray-300"
              }`}
            >
              {m === "distance" && "Distance"}
              {m === "move_miles" && <span className="inline-flex items-center gap-1"><MoveMarksIcon size={15}/>MoveMarks</span>}
              {m === "duration" && "Duration"}
              {m === "count" && "Count"}
            </button>
          ));
        })()}
      </div>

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
        type="number"
        className="w-full border rounded p-2 mb-3"
        value={metric === "distance" || metric === "move_miles" ? targetDisplay : target}
        onChange={(e) => handleTargetChange(e.target.value)}
      />
      {metric === "move_miles" && <p className="flex items-center gap-1 text-xs text-movenotes-muted -mt-2 mb-3"><MoveMarksIcon size={14}/>MoveMarks combine all activity types using the existing conversion rules. One MoveMark equals one virtual mile. Targets and progress use your preferred distance units and describe virtual progress, not physical distance.</p>}

      <label className="text-sm text-gray-600">Name</label>
      <input
        aria-label="Name"
        type="text"
        className="w-full border rounded p-2 mb-5"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      {error && <p role="alert" className="mn-error">{error}</p>}
      <FormActions><button
        onClick={save}
        disabled={saving}
        className="w-full py-3 rounded-full bg-amber-300 border border-amber-400 text-primary-text font-medium"
      >
        {saving ? "Saving…" : "Save Changes"}
      </button></FormActions>

      <button
        onClick={del}
        className="w-full py-3 mt-3 rounded-full border border-red-400 text-red-600 font-medium"
      >
        Delete Goal
      </button>
    </ModalSheet>
  );
}
