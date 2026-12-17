import ActivityStartFields from "../../components/quick-log/ActivityStartFields";
import { DiscoveryHint } from "../onboarding/DiscoveryHint";
import EquipmentSuggestions from "../../components/EquipmentSuggestions";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import ModalSheet from "../../components/ModalSheet";
import ActivityRouteMap from "../../components/ActivityRouteMap";
import { FormActions } from "../../components/forms/FormLayout";
import PresetsBar from "../../components/quick-log/PresetsBar";
import SavePresetFooter from "../../components/quick-log/SavePresetFooter";
import { useUnitSystem } from "../../contexts/UnitContext";
import { formatDistance, formatDurationMinutes } from "../../lib/units";
import { useQuickLogForm } from "../../hooks/useQuickLogForm";
import EquipmentDialog from "../../components/EquipmentDialog";
import ActivityFormFields from "../../components/ActivityFormFields";
import ActivityFieldsDisclosure from "../../components/quick-log/ActivityFieldsDisclosure";
import DistanceDurationFields from "../../components/quick-log/DistanceDurationFields";
import type { ImportedActivity } from "../../lib/importedActivity";
import { ACTIVITY_TYPES } from "../../config/activityTypes";

type QuickLogFormProps = {
  initialType?: string;
  initialDate?: string;
  returnTo?: string;
  onClose: () => void;
  onLogged: (activityId: string) => void; // ✅ returns activity id
  existingActivity?: ImportedActivity;
  recordedMetrics?: { distance: number | null; duration: number | null };
};

export default function AddActivityForm({
  initialType = "run",
  initialDate,
  returnTo,
  onClose,
  onLogged,
  existingActivity,
  recordedMetrics,
}: QuickLogFormProps) {
  const navigate = useNavigate();
  const { unitSystem } = useUnitSystem();
  const ding = new Audio("/sounds/ding.mp3");
  const [showMorePresets, setShowMorePresets] = useState(false);
  const [showEquipmentDialog, setShowEquipmentDialog] = useState(false);

  const {
    activePreset,
    duration,
    date,
    title,
    effort,
    saveAsPreset,
    presetName,
    presetNameTouched,
    showOptionalDistance,
    showOptionalDuration,
    activityType,
    defaultFields,
    optionalFields,
    filteredPresets,
    equipment,
    selectedEquipmentIds,
    setSelectedEquipmentIds,
    displayDistance,
    handleDistanceChange,
    addEquipment,
    setTitle,
    setDate,
    setDuration,
    setEffort,
    setSaveAsPreset,
    setPresetName,
    setPresetNameTouched,
    setShowOptionalDistance,
    setShowOptionalDuration,
    usePreset: applyPreset,
    useCustom: resetToCustom,
    save,
    keepImportedData,
    saveError,
    ready,
    saving,
    activityStart,
    setActivityStart,
  } = useQuickLogForm({
    initialType: existingActivity?.type ?? initialType,
    initialDate,
    returnTo,
    unitSystem,
    onClose,
    onLogged,
    navigate,
    ding,
    existingActivity,
  });

  const equipmentSummary = (() => {
    if (selectedEquipmentIds.length === 0) return "";
    const first = equipment.find((item) => item.id === selectedEquipmentIds[0]);
    if (!first) return "";
    const maxLen = 26;
    let label = first.name;
    if (label.length > maxLen) {
      label = `${label.slice(0, maxLen - 3)}...`;
    }
    if (selectedEquipmentIds.length > 1) {
      label = `${label}...`;
    }
    return label;
  })();

  const recorded = recordedMetrics ?? (existingActivity ? {
    distance: existingActivity.distance_km, duration: existingActivity.duration_min,
  } : undefined);
  const populated = [
    ...(recorded?.distance != null ? ["distance_km"] : []),
    ...(recorded?.duration != null ? ["duration_min"] : []),
  ];
  const missing = [...new Set([...defaultFields, ...optionalFields])].filter(field =>
    (field === "distance_km" || field === "duration_min") && !populated.includes(field));
  const metricProps = {
    displayDistance, duration, unitSystem, onDistanceChange: handleDistanceChange, onDurationChange: setDuration,
    showOptionalDistance, showOptionalDuration,
    onShowDistance: () => setShowOptionalDistance(true), onShowDuration: () => setShowOptionalDuration(true),
  };

  return (
    <>
      {/* MAIN QUICKLOG SHEET */}
      <ModalSheet
        title={existingActivity || recordedMetrics ? "Add activity details" : `Log ${ACTIVITY_TYPES[activityType]?.label ?? "activity"}`}
        onClose={onClose}
        ready={ready}
        busy={saving}
        draft={{ title, date, activityStart, displayDistance, duration, effort, selectedEquipmentIds, saveAsPreset, presetName: saveAsPreset ? presetName : null }}
      >
        <div className="space-y-4">
          {existingActivity && (
            <div className="mb-4 rounded-xl border border-warm-200 bg-warm-100 p-3 text-sm text-gray-700">
              <p className="font-medium">Imported from {existingActivity.source === "polar" ? "Polar" : existingActivity.source === "strava" ? "Strava" : existingActivity.source}</p>
              <p>{ACTIVITY_TYPES[activityType]?.label ?? activityType} · Add your own details, or keep the imported workout as-is.</p>
            </div>
          )}
          {!existingActivity && <PresetsBar
            presets={filteredPresets}
            activePreset={activePreset}
            onSelectPreset={applyPreset}
            onSelectCustom={resetToCustom}
            onOpenMore={() => setShowMorePresets(true)}
          />}

          {!existingActivity && activePreset?.type === activityType && activePreset.route_polyline && (
            <section aria-label="Preset route">
              <p className="text-sm text-movenotes-muted">Route from {activePreset.name}</p>
              <ActivityRouteMap key={activePreset.id} activityId={activePreset.id} source="manual" polyline={activePreset.route_polyline} />
            </section>
          )}

          <ActivityFormFields
            values={{
              title,
              date,
              distanceDisplay: displayDistance,
              duration,
              effort,
              activityType,
              defaultFields,
              optionalFields,
              showOptionalDistance,
              showOptionalDuration,
            }}
            unitSystem={unitSystem}
            metricMode="primaryOnly"
            hideMetrics={!!recorded}
            onTitleChange={setTitle}
            onDateChange={setDate}
            onDistanceChange={handleDistanceChange}
            onDurationChange={setDuration}
            onShowDistance={() => setShowOptionalDistance(true)}
            onShowDuration={() => setShowOptionalDuration(true)}
            onEffortChange={setEffort}
            equipmentSummary={equipmentSummary}
            hideEquipment
            onEquipmentClick={() => setShowEquipmentDialog(true)}
          />

          <div>
            {recorded ? <>
              {missing.length > 0 && <DistanceDurationFields {...metricProps} defaultFields={missing} optionalFields={[]}
                showOptionalDistance={false} showOptionalDuration={false} onDistanceChange={value => {
                  setShowOptionalDistance(true); handleDistanceChange(value);
                }} onDurationChange={value => { setShowOptionalDuration(true); setDuration(value); }} />}
              {populated.length > 0 && <ActivityFieldsDisclosure label="Recorded metrics"
                summary={[
                  populated.includes("distance_km") && displayDistance && `${displayDistance} ${unitSystem === "imperial" ? "mi" : "km"}`,
                  populated.includes("duration_min") && duration && `${duration} min`,
                ].filter(Boolean).join(" · ")}>
                <DistanceDurationFields {...metricProps} defaultFields={populated} optionalFields={[]}
                  showOptionalDistance={false} showOptionalDuration={false} />
              </ActivityFieldsDisclosure>}
            </> : <DistanceDurationFields {...metricProps} defaultFields={defaultFields} optionalFields={optionalFields} mode="optionalOnly" />}

            {!existingActivity && !recordedMetrics && <ActivityFieldsDisclosure label="Start time and location">
              <ActivityStartFields draft={activityStart} onChange={setActivityStart} />
            </ActivityFieldsDisclosure>}

            <EquipmentSuggestions activityType={activityType} equipment={equipment}
              selected={selectedEquipmentIds} onChange={setSelectedEquipmentIds}
              onOpenAll={()=>setShowEquipmentDialog(true)}/>

          </div>
        </div>

        <div>
          {ready && !saving && !showEquipmentDialog && equipment.length === 0 &&
            <DiscoveryHint id="equipment_discovery" allowInDialog onExplore={() => setShowEquipmentDialog(true)} />}
          <SavePresetFooter
            className="mb-4 space-y-3"
            saveAsPreset={saveAsPreset}
            presetName={presetName}
            onToggleSaveAsPreset={() => {
              const next = !saveAsPreset;
              setSaveAsPreset(next);
              if (next && !presetNameTouched && !presetName) {
                setPresetName(title || "");
              }
            }}
            onPresetNameChange={setPresetName}
            onPresetNameTouched={() => setPresetNameTouched(true)}
            onSave={save}
            hideSave
          />
          {existingActivity && !saveAsPreset && (
            <div className="space-y-2 pb-3">
              <button type="button" onClick={keepImportedData} className="w-full py-2 text-sm text-movenotes-primary underline">Keep imported details as-is</button>
            </div>
          )}
          {saveError && <p role="alert" className="mn-error">{saveError}</p>}
          <FormActions><button type="button" onClick={save} disabled={saving || !ready}>{saving ? "Saving…" : existingActivity ? "Save details" : "Save activity"}</button></FormActions>
        </div>
      </ModalSheet>

      {showEquipmentDialog && (
        <EquipmentDialog
          activityType={activityType}
          equipment={equipment}
          selectedEquipmentIds={selectedEquipmentIds}
          onChange={(ids) => setSelectedEquipmentIds(ids)}
          onAddEquipment={addEquipment}
          onClose={() => setShowEquipmentDialog(false)}
        />
      )}

      {/* SECOND SHEET: ALL PRESETS */}
      {!existingActivity && showMorePresets && (
        <ModalSheet title="All presets" onClose={() => setShowMorePresets(false)}>
          <div className="flex flex-col gap-2">
            {/* Custom goes FIRST */}
            <button
              onClick={() => {
                resetToCustom();
                setShowMorePresets(false);
              }}
              className="p-3 border rounded-md text-left bg-amber-50"
            >
              <div className="font-medium text-gray-800">Custom</div>
              <div className="text-sm text-gray-500">
                Create your own manual entry
              </div>
            </button>

            {filteredPresets.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  applyPreset(p);
                  setShowMorePresets(false);
                }}
                className="p-3 border rounded-md text-left"
              >
                <div className="font-medium text-gray-800">{p.name}</div>
                <div className="text-sm text-gray-500">
                  {p.distance_km != null && formatDistance(p.distance_km, unitSystem)}
                  {p.duration_min != null &&
                    `${p.distance_km != null ? " · " : ""}${formatDurationMinutes(
                      Number(p.duration_min)
                    )}`}
                  {p.effort != null && ` · Effort ${p.effort}`}
                </div>
              </button>
            ))}
          </div>
        </ModalSheet>
      )}
    </>
  );
}
