import { useState } from "react";
import { observationEvidence, observationHistory, storyKey, type StoryReference, type StorySource } from "./storyService";
import {
  observationChapters, savedHistoryIds, storyObservations, type ObservationActivity, type ObservationChoice, type ObservationKind,
} from "./storyObservations";

export default function StoryObservationEditor({ owner, items, sources, onChange }: {
  owner: string; items: StoryReference[]; sources: Map<string, StorySource>;
  onChange: (items: StoryReference[]) => void;
}) {
  const [allowHistory, setAllowHistory] = useState(() => savedHistoryIds(items).length > 0);
  const [history, setHistory] = useState<ObservationActivity[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [hidden, setHidden] = useState<Record<string, { choice: ObservationChoice; saved: boolean } | undefined>>({});
  const chapters = observationChapters(items, reference => sources.get(storyKey(reference)));
  const candidates = storyObservations(chapters, allowHistory ? history : [], !reviewed);

  async function review() {
    setBusy(true);
    setError(false);
    try {
      if (allowHistory && chapters.length) {
        const types = [...new Set(chapters.map(({ activity }) => activity.type))];
        const latest = chapters.map(({ activity }) => activity.date).sort().at(-1)!;
        const [earlier, saved] = await Promise.all([
          observationHistory(owner, types, latest),
          observationEvidence(owner, savedHistoryIds(items)),
        ]);
        setHistory([...earlier, ...saved]);
      }
    } catch {
      setHistory([]);
      setError(true);
    } finally {
      setReviewed(true);
      setBusy(false);
    }
  }

  function update(key: string, choice: ObservationChoice | undefined, dismiss?: ObservationKind, undo?: ObservationKind) {
    onChange(items.map(item => {
      if (storyKey(item) !== key) return item;
      const dismissed = item.presentation?.dismissedObservations ?? [];
      return {
        ...item, presentation: {
          ...item.presentation,
          observation: choice,
          dismissedObservations: dismiss ? [...new Set([...dismissed, dismiss])] : dismissed.filter(kind => kind !== undo),
        },
      };
    }));
  }

  return <details className="space-y-2 border-t border-movenotes-border pt-3">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold">Optional details</summary>
    <p className="text-sm text-movenotes-muted">A Story can be complete without added details. Review suggestions before choosing any.</p>
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={allowHistory} disabled={busy} onChange={event => {
        setAllowHistory(event.target.checked);
        if (!event.target.checked) {
          setHistory([]);
          onChange(items.map(item => item.presentation?.observation?.scope === "history"
            ? { ...item, presentation: { ...item.presentation, observation: undefined } } : item));
        }
      }} />Include earlier activities for effort comparisons
    </label>
    <button type="button" className="min-h-11 text-sm underline" disabled={busy || !chapters.length} onClick={() => void review()}>
      {busy ? "Checking details…" : "Review details"}
    </button>
    {error && <p role="status" className="text-sm">Earlier activities were unavailable. You can still review the activities in this Story.</p>}
    {reviewed && !candidates.length && <p role="status" className="text-sm text-movenotes-muted">No details to suggest for this Story.</p>}
    {candidates.map(candidate => {
      const chapter = chapters[candidate.index];
      const key = storyKey(chapter.reference);
      return <div key={key} className="space-y-1 py-2 text-sm">
        <p>{candidate.text}</p>
        <details><summary className="cursor-pointer py-1 underline">Why this detail?</summary><p>{candidate.reason}</p></details>
        {!candidate.saved && <button type="button" className="min-h-11 pr-4 underline" onClick={() => update(key, candidate.choice)}>Show detail</button>}
        <button type="button" className="min-h-11 underline" onClick={() => {
          setHidden(previous => ({ ...previous, [key]: { choice: candidate.choice, saved: candidate.saved } }));
          update(key, undefined, candidate.choice.kind);
        }}>Hide</button>
      </div>;
    })}
    {Object.entries(hidden).map(([key, previous]) => previous && <p key={key} className="text-sm">
      Detail hidden. <button className="min-h-11 underline" type="button" onClick={() => {
        update(key, previous.saved && (previous.choice.scope === "story" || allowHistory) ? previous.choice : undefined, undefined, previous.choice.kind);
        setHidden(previous => ({ ...previous, [key]: undefined }));
      }}>Undo</button>
    </p>)}
    {!reviewed && items.some(item => item.presentation?.observation?.scope === "history") &&
      <p className="text-sm text-movenotes-muted">Review details to verify saved comparisons from earlier activities.</p>}
  </details>;
}
