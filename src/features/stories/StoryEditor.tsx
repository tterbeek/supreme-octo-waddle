import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import ModalSheet from "../../components/ModalSheet";
import { signStorageValues } from "../../services/storage.service";
import {
  formatStoryDate, isStoryPhoto, PICKER_PAGE_SIZE, saveStory, storyChoices, storyKey,
  type Story, type StorySource,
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

  const load = useCallback(async (page: number) => {
    const current = ++ticket.current;
    setLoading(true);
    setLoadError(false);
    try {
      const result = await storyChoices(owner, kind, page);
      if (current !== ticket.current) return;
      offset.current = page;
      setMore(result.more);
      setChoices(previous => page ? [...previous, ...result.choices] : result.choices);
      const signed = await signStorageValues(result.choices.flatMap(choice => choice.thumb ? [choice.thumb] : [])).catch(() => ({}));
      if (current === ticket.current) setUrls(previous => ({ ...previous, ...signed }));
    } catch {
      if (current === ticket.current) setLoadError(true);
    } finally {
      if (current === ticket.current) setLoading(false);
    }
  }, [kind, owner]);

  useEffect(() => {
    void load(0);
    return () => { ticket.current++; };
  }, [load]);

  const selected = new Set(draft.items.map(storyKey));
  function add(source: StorySource) {
    setKnown(previous => new Map(previous).set(storyKey(source.reference), source));
    setDraft(previous => ({ ...previous, items: [...previous.items, source.reference] }));
  }
  function remove(index: number) {
    setDraft(previous => {
      const removed = storyKey(previous.items[index]);
      return {
        ...previous,
        items: previous.items.filter((_, position) => position !== index),
        cover: previous.cover && storyKey(previous.cover) === removed ? null : previous.cover,
      };
    });
  }
  function move(index: number, step: number) {
    setDraft(previous => {
      const items = [...previous.items];
      [items[index], items[index + step]] = [items[index + step], items[index]];
      return { ...previous, items };
    });
  }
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
        : "Couldn't save the Story. If an item was deleted, remove it and try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <ModalSheet title={original ? "Edit Story" : "New Story"} draft={draft} busy={saving} onClose={onClose}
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
          <ol className="divide-y divide-movenotes-border">
            {draft.items.map((item, index) => {
              const key = storyKey(item);
              const name = known.get(key)?.title ?? "Unavailable item";
              return <li key={key} className="flex items-center gap-1">
                <span className="line-clamp-2 min-w-0 flex-1 text-sm">{name}</span>
                <button type="button" className={itemButton} aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} aria-hidden /></button>
                <button type="button" className={itemButton} aria-label={`Move ${name} down`} disabled={index === draft.items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} aria-hidden /></button>
                <button type="button" className={itemButton} aria-label={`Remove ${name}`} onClick={() => remove(index)}><X size={16} aria-hidden /></button>
              </li>;
            })}
          </ol>
          {draft.items.some(isStoryPhoto) && <label className="block space-y-1">Cover photo (optional)
            <select className={inputClass} value={draft.cover ? storyKey(draft.cover) : ""}
              onChange={event => setDraft({ ...draft, cover: draft.items.find(item => storyKey(item) === event.target.value) ?? null })}>
              <option value="">No cover photo</option>
              {draft.items.filter(isStoryPhoto).map(item => <option key={storyKey(item)} value={storyKey(item)}>{known.get(storyKey(item))?.title}</option>)}
            </select>
          </label>}
        </section>}
        <section className="space-y-2">
          <h3 className="font-semibold">Add memories</h3>
          <div className="flex gap-2" role="group" aria-label="Memory type">
            {(["activity", "journal"] as const).map(option => <button key={option} type="button"
              aria-pressed={kind === option} className={`min-h-11 rounded-full border border-movenotes-border px-3 text-sm ${kind === option ? "bg-movenotes-primary/15" : ""}`}
              onClick={() => { if (kind !== option) { setChoices([]); setMore(false); setKind(option); } }}>
              {option === "activity" ? "Activities & photos" : "Journal entries"}
            </button>)}
          </div>
          <ul className="divide-y divide-movenotes-border">
            {choices.map(choice => {
              const key = storyKey(choice.reference);
              return <li key={key} className="flex items-center gap-2 py-1">
                {choice.thumb && urls[choice.thumb] && <img src={urls[choice.thumb]} className="size-10 rounded-md object-cover" alt="" loading="lazy" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{choice.title}</p>
                  <p className="text-xs text-movenotes-muted">{formatStoryDate(choice.date)}</p>
                </div>
                <button type="button" className="min-h-11 px-2 text-sm font-medium disabled:opacity-60"
                  aria-label={`Add ${choice.title}`} disabled={selected.has(key)} onClick={() => add(choice)}>
                  {selected.has(key) ? "Added" : "Add"}
                </button>
              </li>;
            })}
          </ul>
          {loading && <p role="status">Loading memories…</p>}
          {loadError && <p role="alert">Couldn't load memories. <button type="button" className="min-h-11 underline" onClick={() => void load(choices.length ? offset.current + PICKER_PAGE_SIZE : 0)}>Retry</button></p>}
          {!loading && !loadError && !choices.length && <p className="text-sm text-movenotes-muted">There are no memories of this type yet.</p>}
          {more && !loadError && <button type="button" disabled={loading} className="min-h-11 underline" onClick={() => void load(offset.current + PICKER_PAGE_SIZE)}>More memories</button>}
        </section>
      </fieldset>
      {!canSave && <p role="status">Editing is available with MoveNotes Plus.</p>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
    </form>
  </ModalSheet>;
}
