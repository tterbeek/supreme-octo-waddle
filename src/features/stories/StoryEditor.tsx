import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Camera, MapPin, X } from "lucide-react";
import { ACTIVITY_TYPES } from "../../config/activityTypes";
import StoryReader from "./StoryReader";
import StoryCover from "./StoryCover";
import StoryObservationEditor from "./StoryObservationEditor";
import ModalSheet from "../../components/ModalSheet";
import { signStorageValues } from "../../services/storage.service";
import {
  albumMemories, centeredCover, formatStoryDate, isStoryPhoto, photoIdentity, selectedStoryPhotos, PICKER_PAGE_SIZE, saveStory, storyChoices, storyKey,
  type MemoryPresentation, type Story, type StorySource,
} from "./storyService";

const itemButton = "flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-movenotes-primary/10 disabled:opacity-30";
const inputClass = "w-full rounded-xl border border-movenotes-border bg-movenotes-bg p-2.5";

export default function StoryEditor({ owner, original, sources, canSave, onClose, onSaved }: {
  owner: string;
  original?: Story;
  sources: Map<string, StorySource>;
  canSave: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Story>(() => original ? {
    ...original,
    items: original.items.filter(item => sources.has(storyKey(item))),
    cover: original.cover && sources.has(storyKey(original.cover)) ? original.cover : null,
  } : {
    id: crypto.randomUUID(), title: "", introduction: "", starts_on: null, ends_on: null, cover: null, items: [],
  });
  const [known, setKnown] = useState(sources);
  const [kind, setKind] = useState<"activity" | "journal">("activity");
  const [filters, setFilters] = useState({ from: "", to: "", type: "" });
  const [preview, setPreview] = useState(false);
  const [dragged, setDragged] = useState<number>();
  const [choices, setChoices] = useState<StorySource[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const offset = useRef(0);
  const ticket = useRef(0);
  const savingRef = useRef(false);
  const manuallyReordered = useRef(false);

  const load = useCallback(async (page: number) => {
    const current = ++ticket.current;
    setLoading(true);
    setLoadError(false);
    if (!page) { setMore(false); setChoices([]); }
    try {
      const result = await storyChoices(owner, kind, page, filters);
      if (current !== ticket.current) return;
      offset.current = page;
      setMore(result.more);
      setChoices(previous => page ? [...previous, ...result.choices] : result.choices);
      const signed = await signStorageValues([...result.choices, ...sources.values()]
        .flatMap(choice => [choice, ...(choice.photos ?? [])].flatMap(photo => photo.thumb ? [photo.thumb] : []))).catch(() => ({}));
      if (current === ticket.current) setUrls(previous => ({ ...previous, ...signed }));
    } catch {
      if (current === ticket.current) setLoadError(true);
    } finally {
      if (current === ticket.current) setLoading(false);
    }
  }, [kind, owner, filters, sources]);

  useEffect(() => {
    void load(0);
    return () => { ticket.current++; };
  }, [load]);

  const selected = new Set(draft.items.map(storyKey));
  function add(source: StorySource) {
    setKnown(previous => new Map(previous).set(storyKey(source.reference), source));
    setDraft(previous => {
      const items = [...previous.items];
      const dates = items.map(item => known.get(storyKey(item))?.date);
      const chronological = !manuallyReordered.current && dates.every((date, index) => !!date && (index === 0 || dates[index - 1]! <= date));
      const position = chronological ? dates.findIndex(date => date! > source.date) : -1;
      items.splice(position < 0 ? items.length : position, 0, source.reference);
      return { ...previous, items };
    });
  }
  function remove(index: number) {
    setDraft(previous => {
      return {
        ...previous,
        items: previous.items.filter((_, position) => position !== index),
      };
    });
  }
  function reorder(from: number, to: number) {
    if (from === to) return;
    manuallyReordered.current = true;
    setDraft(previous => {
      const items = [...previous.items];
      const [item] = items.splice(from, 1);
      items.splice(to, 0, item);
      return { ...previous, items };
    });
  }
  function customise(index: number, update: Partial<MemoryPresentation>) {
    setDraft(previous => ({
      ...previous,
      items: previous.items.map((item, position) => position === index
        ? { ...item, presentation: { ...item.presentation, ...update } }
        : item),
    }));
  }
  const coverPhotos = new Map([...known.values(), ...choices].flatMap(source =>
    (source.image ? [source] : source.photos ?? []).map(photo => [storyKey(photo.reference), photo] as const)));
  const coverPhoto = draft.cover && coverPhotos.get(storyKey(draft.cover));
  const coverPreview = coverPhoto?.thumb ? urls[coverPhoto.thumb] : undefined;
  const visible = new Set(albumMemories(draft.items, known).map(({reference}) => storyKey(reference)));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave || savingRef.current || !draft.title.trim()) return;
    if (draft.ends_on && (!draft.starts_on || draft.ends_on < draft.starts_on)) {
      setError("Choose a start date before the end date.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await saveStory(draft);
      onSaved();
    } catch (failure) {
      const code = failure && typeof failure === "object" && "code" in failure ? failure.code : null;
      setError(code === "42501"
        ? "An active MoveNotes Plus membership is required to save this Story."
        : code === "40001"
          ? "This Story changed while you were editing. Reopen it before saving so new memories are kept."
          : "Couldn't save the Story. If a cover or item was deleted, remove it and try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <><ModalSheet title={original ? "Edit Story" : "New Story"} draft={draft} busy={saving} onClose={onClose}
    footer={<button className="mn-primary w-full" form="story-editor" type="submit" disabled={!canSave || saving || !draft.title.trim()}>
      {saving ? "Saving…" : "Save Story"}
    </button>}>
    <form id="story-editor" onSubmit={submit} className="space-y-5">
      <fieldset disabled={saving} className="min-w-0 space-y-4">
        <label className="block space-y-1">Title
          <input className={inputClass} required maxLength={160} value={draft.title}
            onChange={event => setDraft({ ...draft, title: event.target.value })} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0 space-y-1">Date (optional)
            <input className={inputClass} type="date" value={draft.starts_on ?? ""}
              onChange={event => setDraft({ ...draft, starts_on: event.target.value || null, ends_on: event.target.value ? draft.ends_on : null })} />
          </label>
          <label className="block min-w-0 space-y-1">End date (optional)
            <input className={inputClass} type="date" disabled={!draft.starts_on} min={draft.starts_on ?? undefined} value={draft.ends_on ?? ""}
              onChange={event => setDraft({ ...draft, ends_on: event.target.value || null })} />
          </label>
        </div>
        <label className="block space-y-1">Introduction (optional)
          <textarea className={inputClass} rows={3} maxLength={10000} value={draft.introduction}
            onChange={event => setDraft({ ...draft, introduction: event.target.value })} />
        </label>
        {draft.items.length > 0 && <section className="space-y-2">
          <h3 className="font-semibold">In your Story</h3>
          <ol className="space-y-3">
            {draft.items.map((item, index) => {
              const key = storyKey(item);
              const source = known.get(key);
              const photo = source?.photos?.[0] ?? source;
              const name = source?.title ?? "Unavailable item";
              const options = item.presentation ?? {};
              return <li key={key} className="rounded-xl border border-movenotes-border p-3"
                onDragOver={event => event.preventDefault()} onDrop={event => {
                  event.preventDefault();
                  if (dragged !== undefined) reorder(dragged, index);
                  setDragged(undefined);
                }}>
                <div className="flex flex-wrap items-center gap-1">
                  {photo?.thumb && urls[photo.thumb] && <img src={urls[photo.thumb]} className="size-12 rounded-lg object-cover" alt="" loading="lazy" />}
                  <span draggable onDragStart={event => { event.dataTransfer.setData("text/plain", key); setDragged(index); }}
                    onDragEnd={() => setDragged(undefined)} className="min-w-[7rem] flex-1 cursor-grab text-sm font-medium">{name}</span>
                  <button type="button" className={itemButton} aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => reorder(index, index - 1)}><ArrowUp size={16} aria-hidden /></button>
                  <button type="button" className={itemButton} aria-label={`Move ${name} down`} disabled={index === draft.items.length - 1} onClick={() => reorder(index, index + 1)}><ArrowDown size={16} aria-hidden /></button>
                  <button type="button" className={itemButton} aria-label={`Remove ${name}`} onClick={() => remove(index)}><X size={16} aria-hidden /></button>
                </div>
                {!visible.has(key) && source && <p className="text-xs text-movenotes-muted">Already shown with its activity.</p>}
                {source && <details className="mt-1 text-sm">
                  <summary className="cursor-pointer py-2">Customise memory</summary>
                  {(source.activity || source.parent) && <div className="flex flex-wrap gap-x-4 gap-y-2 pb-2">
                    {(["hideNote", "hideRoute", "hideMetrics"] as const).map((field, position) => <label key={field} className="flex items-center gap-2">
                      <input type="checkbox" checked={!(options[field] ?? (field === "hideMetrics" && !source.activity))} onChange={event => customise(index, { [field]: !event.target.checked })} />
                      {["Original note", "Route", "Preferred metrics"][position]}
                    </label>)}
                  </div>}
                  {!!source.photos?.length && <div className="flex flex-wrap gap-2 pb-2">
                    {source.photos.map(photo => {
                      const identity = photoIdentity(photo.reference);
                      const included = selectedStoryPhotos(source, options).map(item => photoIdentity(item.reference));
                      return <label key={identity} className="flex items-center gap-1 rounded-lg border border-movenotes-border p-2">
                        <input type="checkbox" aria-label={`Include ${photo.title}`} checked={included.includes(identity)}
                          onChange={event => {
                            const next = event.target.checked ? [...included, identity] : included.filter(id => id !== identity);
                            customise(index, { includedPhotos: next, excludedPhotos: (source.photos ?? [])
                              .map(item => photoIdentity(item.reference)).filter(id => !next.includes(id)) });
                          }} />
                        {photo.thumb && urls[photo.thumb] ? <img src={urls[photo.thumb]} className="size-12 rounded object-cover" alt="" /> : <Camera size={20} aria-hidden />}
                      </label>;
                    })}
                  </div>}
                  <label className="block space-y-1">Story commentary (optional)
                    <textarea className={inputClass} rows={2} maxLength={4000} value={options.commentary ?? ""}
                      onChange={event => customise(index, { commentary: event.target.value })} />
                  </label>
                </details>}
              </li>;
            })}
          </ol>
        </section>}
        <section className="space-y-2">
          <h3 className="font-semibold">Cover photograph</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-lg border border-movenotes-border px-2 text-sm" aria-pressed={!draft.cover} onClick={() => setDraft({ ...draft, cover: null })}>No cover</button>
            {[...coverPhotos.values()].map(photo => <button key={storyKey(photo.reference)} type="button"
              aria-label={`Use ${photo.title} as cover`} aria-pressed={!!draft.cover && storyKey(draft.cover) === storyKey(photo.reference)}
              className={`min-h-11 min-w-11 rounded-lg border p-1 ${draft.cover && storyKey(draft.cover) === storyKey(photo.reference) ? "border-movenotes-primary ring-2 ring-movenotes-primary" : "border-movenotes-border"}`}
              onClick={() => {
                setKnown(previous => new Map(previous).set(storyKey(photo.reference), photo));
                setDraft(previous => ({ ...previous, cover: previous.cover && storyKey(previous.cover) === storyKey(photo.reference) ? previous.cover : photo.reference }));
              }}>
              {photo.thumb && urls[photo.thumb] ? <img src={urls[photo.thumb]} alt="" loading="lazy" className="size-12 rounded object-cover" /> : <Camera size={20} aria-hidden />}
            </button>)}
          </div>
          {draft.cover && coverPreview && <details className="rounded-xl border border-movenotes-border p-3">
            <summary className="cursor-pointer py-2 text-sm font-medium">Reposition cover</summary>
            <div className="space-y-3">
              <div className="mx-auto max-w-56" aria-hidden="true"><StoryCover story={draft} image={coverPreview} /></div>
              {(["x", "y"] as const).map(axis => <label key={axis} className="block text-sm">
                {axis === "x" ? "Horizontal position" : "Vertical position"}
                <input type="range" min={0} max={100} value={(draft.cover?.position ?? centeredCover)[axis]}
                  className="block min-h-11 w-full accent-movenotes-primary"
                  onChange={event => {
                    const value = Number(event.currentTarget.value);
                    setDraft(previous => previous.cover ? { ...previous, cover: {
                      ...previous.cover, position: { ...(previous.cover.position ?? centeredCover), [axis]: value },
                    } } : previous);
                  }} />
              </label>)}
            </div>
          </details>}
        </section>
        <StoryObservationEditor owner={owner} items={draft.items} sources={known}
          onChange={items => setDraft(previous => ({ ...previous, items }))} />
        <button type="button" className="min-h-11 font-medium underline" onClick={() => setPreview(true)}>Preview Story</button>
        <details open={!original} className="space-y-2">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Add memories</summary>
          <div className="flex gap-2" role="group" aria-label="Memory type">
            {(["activity", "journal"] as const).map(option => <button key={option} type="button"
              aria-pressed={kind === option} className={`min-h-11 rounded-full border border-movenotes-border px-3 text-sm ${kind === option ? "bg-movenotes-primary/15" : ""}`}
              onClick={() => { if (kind !== option) { setChoices([]); setMore(false); setKind(option); } }}>
              {option === "activity" ? "Activities & photos" : "Journal entries"}
            </button>)}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label>From <input type="date" className={inputClass} value={filters.from}
              onChange={event => setFilters({ ...filters, from: event.target.value })} /></label>
            <label>To <input type="date" className={inputClass} value={filters.to}
              onChange={event => setFilters({ ...filters, to: event.target.value })} /></label>
            {kind === "activity" && <label>Activity type <select className={inputClass} value={filters.type}
              onChange={event => setFilters({ ...filters, type: event.target.value })}>
              <option value="">All activities</option>
              {Object.entries(ACTIVITY_TYPES).map(([type, config]) => <option key={type} value={type}>{config.label}</option>)}
            </select></label>}
          </div>
          <ul className="space-y-2">
            {choices.filter(choice => !isStoryPhoto(choice.reference)).map(choice => {
              const key = storyKey(choice.reference);
              const photo = choice.photos?.[0];
              const type = choice.activity && ACTIVITY_TYPES[choice.activity.type];
              return <li key={key} className="rounded-xl border border-movenotes-border p-2">
                <div className="flex items-center gap-2">
                  {photo?.thumb && urls[photo.thumb]
                    ? <img src={urls[photo.thumb]} className="size-14 rounded-lg object-cover" alt="" loading="lazy" />
                    : type && <type.Icon size={25} aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{choice.title}</p>
                    <p className="text-xs text-movenotes-muted">{type && `${type.label} · `}{formatStoryDate(choice.date)}</p>
                    {choice.activity?.notes && <p className="line-clamp-2 text-xs">{choice.activity.notes}</p>}
                    {choice.activity?.route_polyline && <span className="inline-flex items-center gap-1 text-xs"><MapPin size={13} aria-hidden />Route</span>}
                  </div>
                  <button type="button" className="min-h-11 px-2 text-sm font-medium" aria-pressed={selected.has(key)}
                    aria-label={`${selected.has(key) ? "Remove" : "Add"} ${choice.title}`}
                    onClick={() => selected.has(key) ? remove(draft.items.findIndex(item => storyKey(item) === key)) : add(choice)}>
                    {selected.has(key) ? "Selected" : "Add"}
                  </button>
                </div>
                {!!choice.photos?.length && <details className="mt-1 text-xs">
                  <summary className="cursor-pointer p-2">Select individual photos</summary>
                  <div className="flex flex-wrap gap-2">{choice.photos.map(photo => {
                    const photoKey = storyKey(photo.reference);
                    const included = draft.items.find(item => storyKey(item) === key);
                    const bundled = included && selectedStoryPhotos(choice, included.presentation).some(item => storyKey(item.reference) === photoKey);
                    return <button key={photoKey} type="button" className="min-h-11 min-w-11 rounded-lg border border-movenotes-border p-1 disabled:opacity-60"
                      aria-label={`Add ${photo.title}`} aria-pressed={!!bundled || selected.has(photoKey)} disabled={!!bundled || selected.has(photoKey)} onClick={() => add(photo)}>
                      {photo.thumb && urls[photo.thumb] ? <img src={urls[photo.thumb]} alt="" loading="lazy" className="size-12 rounded object-cover" /> : <Camera size={20} aria-hidden />}
                    </button>;
                  })}</div>
                </details>}
              </li>;
            })}
          </ul>
          {loading && <p role="status">Loading memories…</p>}
          {loadError && <p role="alert">Couldn't load memories. <button type="button" className="min-h-11 underline" onClick={() => void load(choices.length ? offset.current + PICKER_PAGE_SIZE : 0)}>Retry</button></p>}
          {!loading && !loadError && !choices.length && <p className="text-sm text-movenotes-muted">There are no memories of this type yet.</p>}
          {more && !loadError && <button type="button" disabled={loading} className="min-h-11 underline" onClick={() => void load(offset.current + PICKER_PAGE_SIZE)}>More memories</button>}
        </details>
      </fieldset>
      {!canSave && <p role="status">Editing is available with MoveNotes Plus.</p>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
    </form>
    {preview && <StoryReader story={draft} owner={owner} canEdit={false} onClose={() => setPreview(false)} />}
  </ModalSheet></>;
}
