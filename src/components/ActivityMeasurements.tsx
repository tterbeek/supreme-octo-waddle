import { useId, useState, type ReactNode } from "react";
import { formatDistance, formatDurationMinutes, type UnitSystem } from "../lib/units";
import { formatMoveMilesCount } from "../lib/virtualDistance";
import MoveMarksIcon from "./MoveMarksIcon";

function MoveMilesMeasurement({ distance, matchesActual }: { distance: string; matchesActual: boolean }) {
  const [open, setOpen] = useState(false);
  const explanationId = useId();
  const explanation = `This activity contributes ${distance} in MoveMarks.`;

  return (
    <span className="relative inline-flex" data-swipe-ignore onClick={event => event.stopPropagation()}>
      <button type="button" className="inline-flex items-center gap-1 rounded-sm"
        aria-label={matchesActual ? `${distance} actual distance and MoveMarks contribution` : `MoveMarks contribution ${distance}`}
        aria-expanded={open} aria-controls={open ? explanationId : undefined}
        onClick={() => setOpen(current => !current)} onBlur={() => setOpen(false)}
        onKeyDown={event => {
          if (open && event.key === "Escape") {
            event.stopPropagation();
            setOpen(false);
          }
        }}>
        <MoveMarksIcon size={15} />
        {distance}
      </button>
      {open && <span id={explanationId}
        className="absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-40 -translate-x-1/2 rounded-lg border border-movenotes-border bg-movenotes-surface px-2 py-1 text-center text-xs shadow-sm">
        {explanation}
      </span>}
    </span>
  );
}

export default function ActivityMeasurements({ distanceKm, durationMin, moveMiles, unitSystem, className, weather, distanceDecimals }: {
  distanceKm?: number | string | null;
  distanceDecimals?: 0 | 1;
  durationMin?: number | string | null;
  moveMiles?: number | string | null;
  unitSystem: UnitSystem;
  className: string;
  weather?: ReactNode;
}) {
  const actual = distanceKm == null ? null : formatDistance(Number(distanceKm), unitSystem, distanceDecimals);
  const duration = durationMin == null ? null : formatDurationMinutes(Number(durationMin));
  const contribution = moveMiles != null && Number(moveMiles) > 0
    ? formatMoveMilesCount(moveMiles, unitSystem) : null;
  const matchesActual = contribution !== null && contribution === actual;
  const moveMilesMeasurement = contribution && <MoveMilesMeasurement distance={contribution} matchesActual={matchesActual} />;
  const measurements = [
    { key: "distance", value: matchesActual ? moveMilesMeasurement : actual },
    { key: "duration", value: duration },
    { key: "move-miles", value: matchesActual ? null : moveMilesMeasurement },
    { key: "weather", value: weather ?? null },
  ].filter(({ value }) => value !== null);

  if (!measurements.length) return null;
  return (
    <div className={className}>
      {measurements.map(({ key, value }, index) => (
        <span key={key} className="inline-flex items-center gap-2">
          {index > 0 && <span aria-hidden="true">·</span>}
          {typeof value === "string" ? <span>{value}</span> : value}
        </span>
      ))}
    </div>
  );
}
