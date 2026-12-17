import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import DistanceDurationFields from "./quick-log/DistanceDurationFields";
import EffortSelector from "./quick-log/EffortSelector";
import { supportsEffort } from "../config/activityTypes";

export type ActivityFormValues = {
  title: string;
  date?: string;
  distanceDisplay: string;
  duration: string;
  effort: number | null;
  activityType: string;
  defaultFields: string[];
  optionalFields: string[];
  showOptionalDistance: boolean;
  showOptionalDuration: boolean;
};

type ActivityFormFieldsProps = {
  values: ActivityFormValues;
  unitSystem: string;
  showDate?: boolean;
  showTitle?: boolean;
  hideMetrics?: boolean;
  metricMode?: "all" | "primaryOnly" | "optionalOnly";
  equipmentSummary?: string;
  showEffort?: boolean;
  equipmentLabel?: string;
  hideEquipment?: boolean;
  onTitleChange: (value: string) => void;
  onDateChange?: (value: string) => void;
  onDistanceChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onShowDistance: () => void;
  onShowDuration: () => void;
  onEffortChange: (value: number) => void;
  onEquipmentClick?: () => void;
  renderAfterEquipment?: ReactNode;
};

export default function ActivityFormFields({
  values,
  unitSystem,
  showDate = true,
  showTitle = true,
  hideMetrics = false,
  metricMode = "all",
  equipmentSummary,
  showEffort = true,
  equipmentLabel = "Equipment",
  hideEquipment = false,
  onTitleChange,
  onDateChange,
  onDistanceChange,
  onDurationChange,
  onShowDistance,
  onShowDuration,
  onEffortChange,
  onEquipmentClick,
  renderAfterEquipment,
}: ActivityFormFieldsProps) {
  const {
    title,
    date,
    distanceDisplay,
    duration,
    effort,
    activityType,
    defaultFields,
    optionalFields,
    showOptionalDistance,
    showOptionalDuration,
  } = values;

  return (
    <>
      {(showTitle || showDate) && <div className="mb-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        {showTitle && <div className="min-w-0 flex-1">
          <label htmlFor="activity-title">Title</label>
          <input
            id="activity-title"
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Title"
            className="w-full rounded-lg border border-warm-200/70 bg-white/70 px-3 py-2.5 text-base text-gray-800 placeholder:text-gray-400 focus:border-movenotes-primary/30 focus:ring-2 focus:ring-movenotes-primary/20"
          />
        </div>}

        {showDate && onDateChange && (
          <div className="min-w-0">
            <label htmlFor="activity-date">Date</label>
            <div className="flex items-center gap-1 text-sm text-gray-500">
              <CalendarDays className="h-4 w-4 text-gray-400" />
              <input
                id="activity-date"
                type="date"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                className="min-w-0 w-full [color-scheme:light]"
              />
            </div>
          </div>
        )}
      </div>}

      {!hideMetrics && <DistanceDurationFields
        defaultFields={defaultFields}
        optionalFields={optionalFields}
        showOptionalDistance={showOptionalDistance}
        showOptionalDuration={showOptionalDuration}
        displayDistance={distanceDisplay}
        duration={duration}
        unitSystem={unitSystem}
        onDistanceChange={onDistanceChange}
        onDurationChange={onDurationChange}
        onShowDistance={onShowDistance}
        onShowDuration={onShowDuration}
        mode={metricMode}
      />}

      {onEquipmentClick && !hideEquipment && (
        <div className="mt-1 mb-4">
          {equipmentSummary ? (
            <button
              type="button"
              onClick={onEquipmentClick}
              className="block w-full text-left border border-warm-200 rounded-md p-3"
            >
              <div className="text-sm text-gray-600">{equipmentLabel}</div>
              <div className="text-base text-gray-900">{equipmentSummary}</div>
            </button>
          ) : (
            <button
              type="button"
              className="block text-movenotes-primary text-sm underline"
              onClick={onEquipmentClick}
            >
              + Add equipment
            </button>
          )}
        </div>
      )}

      {showEffort && supportsEffort(activityType) && (
        <div className="mb-4 flex flex-col items-center">
          <EffortSelector value={effort} onChange={onEffortChange} />
        </div>
      )}

      {renderAfterEquipment}
    </>
  );
}
