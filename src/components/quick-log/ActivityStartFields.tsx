import { useId } from "react";
import type { ActivityStartDraft } from "../../lib/activityStart";

export default function ActivityStartFields({ draft, onChange }: {
  draft: ActivityStartDraft;
  onChange: (value: ActivityStartDraft) => void;
}) {
  const id = useId();
  return <div className="space-y-3">
    <div className="space-y-1">
      <label htmlFor={id + "-time"}>Start date and time (optional)</label>
      <input id={id + "-time"} type="datetime-local" value={draft.time}
        onChange={event => onChange({ ...draft, time: event.target.value })} />
      <p className="mn-help">Leave blank for a date-only activity.</p>
    </div>
    <div className="space-y-1">
      <label htmlFor={id + "-offset"}>UTC offset at the start (optional)</label>
      <input id={id + "-offset"} type="text" placeholder="+02:00" value={draft.offset}
        onChange={event => onChange({ ...draft, offset: event.target.value })} />
      <p className="mn-help">With no offset, MoveNotes uses your device’s time zone. Enter the offset if you were elsewhere or if the clock changed that day.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor={id + "-lat"}>Start latitude (optional)</label>
        <input id={id + "-lat"} type="text" inputMode="decimal" value={draft.latitude}
          onChange={event => onChange({ ...draft, latitude: event.target.value })} />
      </div>
      <div className="space-y-1">
        <label htmlFor={id + "-lon"}>Start longitude (optional)</label>
        <input id={id + "-lon"} type="text" inputMode="decimal" value={draft.longitude}
          onChange={event => onChange({ ...draft, longitude: event.target.value })} />
      </div>
    </div>
    <p className="mn-help">Enter coordinates for where the activity started. When a GPS route is available, its start takes precedence.</p>
  </div>;
}
