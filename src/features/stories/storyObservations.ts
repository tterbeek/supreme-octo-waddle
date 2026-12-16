import type { StoryReference, StorySource } from "./storyService";

export const observationRules = {
  minimumEarlierRatings: 8,
  effortScale: 5,
  ambiguousDefaultEffort: 3,
  effortDifference: 1,
  metricTolerance: 0.2,
  equipmentGapDays: 90,
  thresholds: [5, 10],
} as const;

export type ObservationKind = "feeling" | "effort" | "equipment";
export type ObservationActivity = {
  id: string;
  type: string;
  date: string;
  distance_km: number | null;
  duration_min: number | null;
  effort: number | null;
  feeling_during: string | null;
  feeling_after: string | null;
  notes: string | null;
  activity_equipment?: { equipment: { id: string; name: string } | null }[];
};
export type ObservationChoice = {
  kind: ObservationKind;
  evidence: string[];
  scope: "story" | "history";
  revision: string;
};
type Chapter = { activity: ObservationActivity; reference: StoryReference };
export type StoryObservation = { id: string; choice: ObservationChoice; text: string; reason: string };

const duringLabels = { sad: "Struggling", neutral: "Neutral", smile: "Flowing", happy: "Energized" } as const;
const afterLabels = { sad: "Drained", smile: "Relaxed", happy: "Good", spark: "Uplifted" } as const;

export function observationLimit(count: number) {
  return count < 1 ? 0 : count <= observationRules.thresholds[0] ? 1 : count <= observationRules.thresholds[1] ? 2 : 3;
}

export function observationChapters(items: StoryReference[], sourceFor: (reference: StoryReference) => StorySource | undefined): Chapter[] {
  const chapters: Chapter[] = [];
  const seen = new Set<string>();
  for (const reference of items) {
    const source = sourceFor(reference);
    const id = (source?.activity ?? source?.parent)?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const full = reference.kind === "activity" ? reference : items.find(item => item.kind === "activity" && item.source_id === id);
    const activity = full && sourceFor(full)?.activity;
    if (activity) chapters.push({ activity, reference: full });
    else if (source?.parent) chapters.push({ activity: source.parent, reference });
  }
  return chapters;
}

function feeling(activity: ObservationActivity): StoryObservation | null {
  const first = activity.feeling_during as keyof typeof duringLabels;
  const last = activity.feeling_after as keyof typeof afterLabels;
  if (!Object.hasOwn(duringLabels, first) || !Object.hasOwn(afterLabels, last)) return null;
  const change = Object.keys(afterLabels).indexOf(last) - Object.keys(duringLabels).indexOf(first);
  if (Math.abs(change) < 2) return null;
  const during = duringLabels[first];
  const after = afterLabels[last];
  const note = activity.notes?.toLowerCase() ?? "";
  if ([during, after].some(label => note.includes(label.toLowerCase()))) return null;
  return { id: activity.id, choice: { kind: "feeling", scope: "story", evidence: [], revision: JSON.stringify([first, last]) },
    text: `You marked “${during}” during the activity and “${after}” afterwards.`,
    reason: "Both feelings were explicitly recorded for this activity, with a clear difference between the two selections." };
}

function effort(activity: ObservationActivity, comparison: ObservationActivity[], scope: ObservationChoice["scope"]): StoryObservation | null {
  const valid = (value: number | null) => value != null && Number.isInteger(value) && value >= 1
    && value <= observationRules.effortScale && value !== observationRules.ambiguousDefaultEffort;
  if (!valid(activity.effort) || /\beffort\b|\d\s*\/\s*(5|10)\b/i.test(activity.notes ?? "")) return null;
  const hasDistance = (activity.distance_km ?? 0) > 0;
  const metric = hasDistance ? "distance_km" : "duration_min";
  const magnitude = activity[metric];
  if (!magnitude || magnitude <= 0) return null;
  const matched = [...new Map(comparison.map(row => [row.id, row])).values()].filter(row =>
    row.id !== activity.id && row.type === activity.type && row.date < activity.date && valid(row.effort)
    && (hasDistance || !(row.distance_km && row.distance_km > 0))
    && row[metric] != null && Math.abs(row[metric]! - magnitude) <= magnitude * observationRules.metricTolerance)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (matched.length < observationRules.minimumEarlierRatings) return null;
  const ratings = matched.map(row => row.effort!).sort((a, b) => a - b);
  const mid = Math.floor(ratings.length / 2);
  const median = ratings.length % 2 ? ratings[mid] : (ratings[mid - 1] + ratings[mid]) / 2;
  if (Math.abs(activity.effort! - median) < observationRules.effortDifference) return null;
  return {
    id: activity.id,
    choice: {
      kind: "effort", scope, evidence: matched.map(row => row.id),
      revision: JSON.stringify([activity.effort, magnitude, activity.date, matched.map(row => [row.effort, row[metric], row.date])]),
    },
    text: `You rated this activity ${activity.effort}/5. The median for ${matched.length} similar earlier activities ${scope === "story" ? "in this Story " : ""}was ${median}/5.`,
    reason: `Same activity type and within 20% by ${hasDistance ? "distance" : "duration"}. Ratings of 3/5 are excluded because older records may contain that default.`,
  };
}

function equipment(activity: ObservationActivity, comparison: ObservationActivity[]): StoryObservation | null {
  const links = activity.activity_equipment ?? [];
  if (links.length !== 1 || !links[0].equipment) return null;
  const gear = links[0].equipment;
  if (!gear.name.trim() || activity.notes?.toLowerCase().includes(gear.name.toLowerCase())) return null;
  const previous = comparison.filter(row => row.date < activity.date
    && row.activity_equipment?.some(link => link.equipment?.id === gear.id))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))[0];
  if (!previous) return null;
  const days = (Date.parse(activity.date) - Date.parse(previous.date)) / 86400000;
  if (!Number.isFinite(days) || days < observationRules.equipmentGapDays) return null;
  return { id: activity.id, choice: {
    kind: "equipment", scope: "story", evidence: [previous.id],
    revision: JSON.stringify([gear.id, gear.name, previous.date, activity.date]),
  }, text: `You used ${gear.name} again, ${days} days after its previous outing in this Story.`,
  reason: "Both activities have the same explicitly linked equipment. The gap describes the selected Story only." };
}

export function validateObservation(chapters: Chapter[], chapter: Chapter, choice: ObservationChoice, history: ObservationActivity[] = []) {
  if (chapter.reference.presentation?.dismissedObservations?.includes(choice.kind)) return null;
  if (choice.kind === "effort" && chapter.reference.presentation?.hideMetrics) return null;
  const local = chapters.filter(entry => entry.reference.kind === "activity" && !entry.reference.presentation?.hideMetrics).map(entry => entry.activity);
  const selectedIds = new Set(chapters.map(entry => entry.activity.id));
  const eligibleHistory = history.filter(row => !selectedIds.has(row.id));
  const candidate = choice.kind === "feeling" ? feeling(chapter.activity)
    : choice.kind === "equipment" ? equipment(chapter.activity, chapters.filter(entry => entry.reference.kind === "activity").map(entry => entry.activity))
    : effort(chapter.activity, (choice.scope === "history" ? [...local, ...eligibleHistory] : local).filter(row => choice.evidence.includes(row.id)), choice.scope);
  return candidate?.choice.revision === choice.revision &&
    candidate.choice.evidence.join(",") === choice.evidence.join(",") ? candidate : null;
}

export function storyObservations(chapters: Chapter[], history: ObservationActivity[] = [], savedOnly = false) {
  const local = chapters.filter(chapter => !chapter.reference.presentation?.hideMetrics && chapter.reference.kind === "activity").map(chapter => chapter.activity);
  const selectedIds = new Set(chapters.map(chapter => chapter.activity.id));
  const eligibleHistory = history.filter(row => !selectedIds.has(row.id));
  const candidates = chapters.flatMap((chapter, index) => {
    const { activity, reference } = chapter;
    const saved = reference.presentation?.observation;
    const dismissed = reference.presentation?.dismissedObservations ?? [];
    const detail = saved ? validateObservation(chapters, chapter, saved, history) : !savedOnly && reference.kind === "activity"
      ? ((!dismissed.includes("feeling") && feeling(activity)) ||
        (!reference.presentation?.hideMetrics && !dismissed.includes("effort") && (effort(activity, local, "story") ||
          (eligibleHistory.length ? effort(activity, [...local, ...eligibleHistory], "history") : null))) ||
        (!dismissed.includes("equipment") && equipment(activity, chapters.filter(entry => entry.reference.kind === "activity").map(entry => entry.activity)))) : null;
    return detail ? [{ ...detail, index, saved: !!saved }] : [];
  }).sort((a, b) => Number(b.saved) - Number(a.saved) ||
    ["feeling", "effort", "equipment"].indexOf(a.choice.kind) - ["feeling", "effort", "equipment"].indexOf(b.choice.kind) || a.index - b.index);
  const selected: typeof candidates = [];
  for (const candidate of candidates) {
    if (selected.length >= observationLimit(chapters.length)) break;
    if (!selected.some(previous => previous.choice.kind === candidate.choice.kind || Math.abs(previous.index - candidate.index) <= 1))
      selected.push(candidate);
  }
  return selected;
}

export function savedHistoryIds(items: StoryReference[]) {
  return [...new Set(items.flatMap(item => {
    const choice = item.presentation?.observation;
    return choice?.kind === "effort" && choice.scope === "history" && !item.presentation?.hideMetrics && !item.presentation?.dismissedObservations?.includes("effort") ? choice.evidence : [];
  }))];
}
