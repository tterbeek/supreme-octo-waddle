import { useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import ModalSheet from "../../components/ModalSheet";
import { signStorageValues } from "../../services/storage.service";
import { appendStoryItem, listStories, resolveStorySources, saveStory, storyKey, type Story, type StoryReference } from "./storyService";

export default function AddStorySheet({ owner, reference, depth, close, done }: {
  owner: string; reference: StoryReference; depth: number; close: () => void; done: () => void;
}) {
  const [stories, setStories] = useState<Story[]>([]);
  const [images, setImages] = useState<Record<string, string>>({});
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newTitle, setNewTitle] = useState<string>();
  const newId = useRef<string>(undefined);
  const saving = useRef(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    async function load() {
      const result: Story[] = [];
      while (current) {
        const page = await listStories(result.length);
        result.push(...page);
        if (page.length < 20) break;
      }
      if (!current) return;
      const refs = [reference, ...result.flatMap(story => story.cover ? [story.cover] : [])];
      const sources = await resolveStorySources(owner, refs);
      const parent = sources.get(storyKey(reference))?.parent;
      const key = storyKey(reference);
      setIncluded(new Set(result.filter(story => story.items.some(item => storyKey(item) === key ||
        (parent && item.kind === "activity" && item.source_id === parent.id &&
          !item.presentation?.excludedPhotos?.includes(reference.legacy_path ?? reference.source_id)))).map(story => story.id)));
      setStories(result);
      const paths = [...sources.values()].flatMap(source => source.thumb ? [source.thumb] : []);
      const urls = await signStorageValues(paths).catch(() => ({} as Record<string, string>));
      if (!current) return;
      setImages(Object.fromEntries(result.flatMap(story => {
        const path = story.cover && sources.get(storyKey(story.cover))?.thumb;
        return path && urls[path] ? [[story.id, urls[path]]] : [];
      })));
    }
    void load().catch(() => { if (current) setError("Couldn't open Stories."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [owner, reference, retry]);

  async function submit() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    let destination: string | undefined;
    try {
      if (newTitle?.trim()) {
        newId.current ??= crypto.randomUUID();
        destination = newId.current;
        await saveStory({
          id: destination, title: newTitle, introduction: "", starts_on: null, ends_on: null, cover: null, items: [reference],
        });
        setNewTitle(undefined);
        newId.current = undefined;
      }
      const ids = [...selected];
      const results = await Promise.allSettled(ids.map(id => appendStoryItem(id, reference)));
      const failed = ids.filter((_, index) => results[index].status === "rejected");
      if (failed.length) {
        setSelected(new Set(failed));
        setIncluded(previous => new Set([...previous, ...ids.filter(id => !failed.includes(id))]));
        setError("Couldn't add the memory to every selected Story. Please retry.");
      } else {
        done();
      }
    } catch {
      setError("Couldn't create the Story. Please retry.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <ModalSheet title="Add to Story" layerDepth={depth} onClose={close} busy={busy}
    footer={<button className="mn-primary w-full" disabled={busy || loading || (selected.size === 0 && !newTitle?.trim())}
      type="button" onClick={() => void submit()}>{busy ? "Adding…" : "Add to selected Stories"}</button>}>
    {loading && <p role="status">Opening Stories…</p>}
    {error && <p role="alert" className="mb-2">{error} {!stories.length && newTitle === undefined &&
      <button type="button" className="min-h-11 underline" onClick={() => setRetry(value => value + 1)}>Retry</button>}</p>}
    <ul className="space-y-2">
      {stories.map(story => <li key={story.id}>
        <label className="flex items-center gap-3 rounded-xl border border-movenotes-border p-2">
          {images[story.id] ? <img src={images[story.id]} alt="" loading="lazy" className="size-12 rounded-lg object-cover" /> : <BookOpen size={24} aria-hidden />}
          <span className="min-w-0 flex-1 break-words">{story.title}{included.has(story.id) && <span className="block text-xs text-movenotes-muted">Already included</span>}</span>
          <input type="checkbox" checked={included.has(story.id) || selected.has(story.id)} disabled={busy || included.has(story.id)}
            onChange={event => {
              const next = new Set(selected);
              if (event.target.checked) next.add(story.id); else next.delete(story.id);
              setSelected(next);
            }} />
        </label>
      </li>)}
    </ul>
    {!loading && (newTitle === undefined
      ? <button type="button" className="min-h-11 font-medium underline" onClick={() => setNewTitle("")}>Create a new Story</button>
      : <label className="mt-3 block">New Story title
        <input value={newTitle} disabled={busy} maxLength={160} onChange={event => setNewTitle(event.target.value)} className="mt-1 w-full rounded-xl border border-movenotes-border p-2" />
      </label>)}
  </ModalSheet>;
}
