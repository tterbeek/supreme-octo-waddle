import { useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import ActivityRouteMap from "../../components/ActivityRouteMap";
import ModalSheet from "../../components/ModalSheet";
import { ACTIVITY_TYPES } from "../../config/activityTypes";
import { useUnitSystem } from "../../contexts/UnitContext";
import { resolveActivityFields, type ActivityPreference } from "../../lib/resolveActivityFields";
import { formatDurationMinutes, kmToMiles } from "../../lib/units";
import { signStorageValues } from "../../services/storage.service";
import { supabase } from "../../supabaseClient";
import {
  allStories, formatStoryDate, photoIdentity, resolveStorySources, saveStory, selectedStoryPhotos, storyKey,
  type MemoryPresentation, type Story, type StoryReference, type StorySource,
} from "./storyService";

type Selection = { photos: string[]; note: boolean; route: boolean; metrics: boolean };

export default function AddStorySheet({ owner, reference, depth, close, done }: {
  owner: string; reference: StoryReference; depth: number; close: () => void; done: (undo: () => Promise<void>) => void;
}) {
  const { unitSystem } = useUnitSystem();
  const [value, setValue] = useState<{ stories: Story[]; source: StorySource; sources: Map<string, StorySource>; urls: Record<string, string>; preference?: ActivityPreference }>();
  const [destinations, setDestinations] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection>({ photos: [], note: false, route: false, metrics: false });
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newTitle, setNewTitle] = useState<string>();
  const newId = useRef<string>(undefined);
  const saving = useRef(false);
  const activity = value?.source.activity;
  const hasRoute = !!(activity?.route_polyline || activity?.external_source === "polar" || activity?.source === "polar");
  const measures = activity ? resolveActivityFields(activity.type, value?.preference).defaultFields : [];
  const metrics = activity && [
    measures.includes("distance_km") && activity.distance_km != null
      ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(unitSystem === "imperial" ? kmToMiles(activity.distance_km) : activity.distance_km)} ${unitSystem === "imperial" ? "mi" : "km"}` : null,
    measures.includes("duration_min") && activity.duration_min != null ? formatDurationMinutes(activity.duration_min) : null,
  ].filter(Boolean);

  useEffect(() => {
    let current = true;
    setError("");
    async function load() {
      const stories = await allStories();
      const refs = [reference, ...stories.flatMap(story => [...story.items, ...(story.cover ? [story.cover] : [])])];
      const sources = await resolveStorySources(owner, refs);
      const original = sources.get(storyKey(reference));
      if (!original) throw Error("This memory is no longer available.");
      const parentReference: StoryReference | null = original.parent ? { kind: "activity", source_id: original.parent.id } : null;
      const source = parentReference
        ? (await resolveStorySources(owner, [parentReference])).get(storyKey(parentReference))
        : original;
      if (!source) throw Error("This memory is no longer available.");
      sources.set(storyKey(source.reference), source);
      const paths = [...stories.flatMap(story => {
        const path = story.cover && sources.get(storyKey(story.cover))?.thumb;
        return path ? [path] : [];
      }), ...source.photos?.flatMap(photo => photo.thumb ? [photo.thumb] : []) ?? []];
      const [urls, preferences] = await Promise.all([
        signStorageValues(paths).catch(() => ({} as Record<string, string>)),
        source.activity ? supabase.from("activity_preferences").select("activity_type,default_metric")
          .eq("user_id", owner).eq("activity_type", source.activity.type).maybeSingle() : null,
      ]);
      if (!current) return;
      const preference = preferences?.data;
      setValue({ stories, source, sources, urls, preference: preference && (preference.default_metric === "distance" || preference.default_metric === "duration")
        ? { activity_type: preference.activity_type, default_metric: preference.default_metric } : undefined });
      setSelection(defaultSelection(source, reference));
    }
    void load().catch(() => { if (current) setError("Couldn't open this memory or its Stories."); });
    return () => { current = false; };
  }, [owner, reference, retry]);

  function choose(story: Story) {
    if (!value) return;
    if (destinations.includes(story.id)) {
      setDestinations(destinations.filter(id => id !== story.id));
      setSelection(defaultSelection(value.source, reference));
      return;
    }
    setNewTitle(undefined);
    setDestinations(activity ? [story.id] : [...destinations, story.id]);
    const previous = story.items.find(item => storyKey(item) === storyKey(value.source.reference));
    const existingPhotos = story.items.filter(item => value.sources.get(storyKey(item))?.parent?.id === activity?.id && activity);
    if (previous && activity) {
      const photos = selectedStoryPhotos(value.source, previous.presentation).map(photo => photoIdentity(photo.reference));
      const requested = defaultSelection(value.source, reference);
      setSelection({
        photos: [...new Set([...photos, ...existingPhotos.map(photoIdentity), ...(reference.kind !== "activity" ? requested.photos : [])])],
        note: !previous.presentation?.hideNote, route: !previous.presentation?.hideRoute, metrics: !previous.presentation?.hideMetrics,
      });
    } else if (existingPhotos.length) {
      const base = defaultSelection(value.source, reference);
      setSelection({
        photos: [...new Set([...existingPhotos.map(photoIdentity), ...base.photos.filter(id => reference.kind !== "activity" || existingPhotos.some(item => photoIdentity(item) === id))])],
        note: existingPhotos.some(item => !item.presentation?.hideNote),
        route: existingPhotos.some(item => !item.presentation?.hideRoute),
        metrics: existingPhotos.some(item => item.presentation?.hideMetrics === false),
      });
    } else {
      setSelection(defaultSelection(value.source, reference));
    }
  }

  async function submit() {
    if (!value || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    const changes: { before: Story; items: StoryReference[] }[] = [];
    try {
      const destinationsToSave = value.stories.filter(story => destinations.includes(story.id));
      if (newTitle?.trim()) {
        newId.current ??= crypto.randomUUID();
        destinationsToSave.push({ id: newId.current, title: newTitle, introduction: "", starts_on: null, ends_on: null, cover: null, items: [] });
      }
      for (const story of destinationsToSave) {
        const key = storyKey(value.source.reference);
        const previous = story.items.find(item => storyKey(item) === key);
        const related = activity ? story.items.filter(item => value.sources.get(storyKey(item))?.parent?.id === activity.id) : [];
        const commentary = [previous, ...related].flatMap(item => item?.presentation?.commentary ? [item.presentation.commentary] : []).join("\n\n");
        const presentation: MemoryPresentation | undefined = activity ? {
          ...previous?.presentation,
          includedPhotos: selection.photos,
          excludedPhotos: (value.source.photos ?? []).map(photo => photoIdentity(photo.reference)).filter(id => !selection.photos.includes(id)),
          hideNote: !selection.note, hideRoute: !selection.route, hideMetrics: !selection.metrics,
          ...(commentary ? { commentary } : {}),
        } : previous?.presentation;
        const item = { ...value.source.reference, ...(presentation ? { presentation } : {}) };
        const position = story.items.findIndex(entry => storyKey(entry) === key || related.includes(entry));
        const items = story.items.filter(entry => storyKey(entry) !== key && !related.includes(entry));
        if (position >= 0) items.splice(position, 0, item);
        else {
          const dates = items.map(entry => value.sources.get(storyKey(entry))?.date);
          const chronological = dates.every((date, index) => !!date && (index === 0 || dates[index - 1]! <= date));
          const insertion = chronological ? dates.findIndex(date => date! > value.source.date) : -1;
          items.splice(insertion < 0 ? items.length : insertion, 0, item);
        }
        await saveStory({ ...story, items });
        changes.push({ before: story, items });
      }
      done(async () => {
        const latest = await allStories();
        for (const { before, items } of changes) {
          const story = latest.find(entry => entry.id === before.id);
          // JSONB key order differs from the submitted object.
          if (!story || stableJson(story.items) !== stableJson(items)) throw Error("The Story has changed.");
          await saveStory({ ...story, items: before.items });
        }
      });
    } catch {
      setError(changes.length ? "Some Stories were updated. Reopen this sheet to review them." : "Couldn't save the Story. Reopen the picker if it changed elsewhere.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const destination = value?.stories.filter(story => destinations.includes(story.id)).map(story => story.title).join(", ");
  return <ModalSheet title="Add to Story" layerDepth={depth} onClose={close} busy={busy}
    footer={<div className="space-y-2">
      {(destination || newTitle?.trim()) && <p className="truncate text-sm text-movenotes-muted">Adding to {newTitle?.trim() || destination}</p>}
      <button className="mn-primary w-full" disabled={busy || !value || (!destinations.length && !newTitle?.trim())}
        type="button" onClick={() => void submit()}>{busy ? "Saving…" : activity ? "Save activity to Story" : "Add to selected Stories"}</button>
    </div>}>
    {!value && !error && <p role="status">Opening Stories…</p>}
    {error && <p role="alert" className="mb-2">{error} {!value &&
      <button type="button" className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button>}</p>}
    {value && <>
      <p className="mb-2 text-sm text-movenotes-muted">Choose a Story</p>
      <ul className="divide-y divide-movenotes-border/70">
        {value.stories.map(story => {
          const path = story.cover && value.sources.get(storyKey(story.cover))?.thumb;
          const included = story.items.some(item => storyKey(item) === storyKey(value.source.reference) ||
            (activity && value.sources.get(storyKey(item))?.parent?.id === activity.id));
          return <li key={story.id}>
            <label className="flex items-center gap-3 py-2">
              {path && value.urls[path] ? <img src={value.urls[path]} alt="" loading="lazy" className="size-12 rounded-lg object-cover" /> : <BookOpen size={24} aria-hidden />}
              <span className="min-w-0 flex-1 break-words">{story.title}
                {included && <span className="block text-xs text-movenotes-muted">Already included</span>}</span>
              <input type="checkbox" checked={destinations.includes(story.id)} disabled={busy} onChange={() => choose(story)} />
            </label>
          </li>;
        })}
      </ul>
      {newTitle === undefined
        ? <button type="button" className="min-h-11 font-medium underline" onClick={() => {
          setDestinations([]); setNewTitle(""); setSelection(defaultSelection(value.source, reference));
        }}>New Story</button>
        : <label className="mt-3 block">New Story title
          <input value={newTitle} disabled={busy} maxLength={160} onChange={event => setNewTitle(event.target.value)} className="mt-1 w-full rounded-xl border border-movenotes-border p-2" />
        </label>}
      <section className="mt-4 space-y-3 border-t border-movenotes-border pt-4">
        <h3 className="font-playfair text-xl">{value.source.title}</h3>
        <p className="text-sm text-movenotes-muted">{[
          formatStoryDate(value.source.date), activity ? ACTIVITY_TYPES[activity.type]?.label : null, ...(metrics ?? []),
        ].filter(Boolean).join(" · ")}</p>
        {!!value.source.photos?.length && <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-2 text-sm font-medium">Include photographs</legend>
          {value.source.photos.map(photo => {
            const id = photoIdentity(photo.reference);
            return <label key={id} className="relative block min-h-16 overflow-hidden rounded-xl border border-movenotes-border">
              {photo.thumb && value.urls[photo.thumb] ? <img src={value.urls[photo.thumb]} alt="" className="aspect-square w-full object-cover" loading="lazy" /> : <span className="block px-2 py-4 text-xs">{photo.title}</span>}
              <input className="absolute right-2 top-2 size-5" type="checkbox" aria-label={`Include ${photo.title}`}
                checked={selection.photos.includes(id)} onChange={event => setSelection({
                  ...selection, photos: event.target.checked ? [...selection.photos, id] : selection.photos.filter(item => item !== id),
                })} />
            </label>;
          })}
        </fieldset>}
        {activity?.notes && <details open={activity.notes.length < 240}>
          <summary className="min-h-11 cursor-pointer py-2 text-sm">Original note</summary>
          <p className="whitespace-pre-wrap break-words font-playfair text-lg">{activity.notes}</p>
        </details>}
        {value.source.text && <p className="whitespace-pre-wrap break-words">{value.source.text}</p>}
        {activity?.notes && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={selection.note} onChange={event => setSelection({ ...selection, note: event.target.checked })} />Include note</label>}
        {activity && hasRoute && <div>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={selection.route} onChange={event => setSelection({ ...selection, route: event.target.checked })} />Include route</label>
          <details><summary className="min-h-11 cursor-pointer py-2 text-sm">Preview route</summary>
            <ActivityRouteMap activityId={activity.id} source={activity.external_source || activity.source || "manual"}
              polyline={activity.route_polyline} checkedAt={activity.route_checked_at} maskEndpoints animatePreview />
          </details>
        </div>}
        {!!metrics?.length && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={selection.metrics} onChange={event => setSelection({ ...selection, metrics: event.target.checked })} />Include measures</label>}
      </section>
    </>}
  </ModalSheet>;
}

function defaultSelection(source: StorySource, reference: StoryReference): Selection {
  const full = reference.kind === "activity";
  return {
    photos: full ? (source.photos ?? []).map(photo => photoIdentity(photo.reference)) : (source.photos ?? []).filter(photo => storyKey(photo.reference) === storyKey(reference) ||
      (reference.legacy_path && photo.image === reference.legacy_path)).map(photo => photoIdentity(photo.reference)),
    note: full, route: full, metrics: full,
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a],[b]) => a.localeCompare(b))
    .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  return JSON.stringify(value);
}
