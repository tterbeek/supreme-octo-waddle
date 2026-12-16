import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import ModalSheet from "../../components/ModalSheet";
import { usePlus } from "../../plus/context";
import { PlusSheet } from "../../plus/PlusSheet";
import { signStorageValues } from "../../services/storage.service";
import StoryEditor from "./StoryEditor";
import StoryReader from "./StoryReader";
import StoryCover from "./StoryCover";
import { deleteStory, listStories, resolveStorySources, STORY_PAGE_SIZE, storyKey, type Story, type StorySource } from "./storyService";

export default function StoriesCollection({ owner }: { owner: string }) {
  const { status, refresh } = usePlus();
  const canEdit = status?.user === owner && status.enabled && status.active;
  const [stories, setStories] = useState<Story[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  const [reader, setReader] = useState<Story>();
  const [editor, setEditor] = useState<{ original?: Story; sources: Map<string, StorySource> }>();
  const [confirm, setConfirm] = useState<Story>();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [plus, setPlus] = useState(false);
  const ticket = useRef(0);
  const offset = useRef(0);
  const deletingRef = useRef(false);

  const load = useCallback(async (page: number) => {
    const current = ++ticket.current;
    setLoading(true);
    setError(false);
    try {
      const result = await listStories(page);
      if (current !== ticket.current) return;
      offset.current = page;
      setMore(result.length === STORY_PAGE_SIZE);
      setStories(previous => page ? [...previous, ...result.filter(story => !previous.some(existing => existing.id === story.id))] : result);
      const references = result.flatMap(story => story.cover ? [story.cover] : []);
      const sources = await resolveStorySources(owner, references);
      const paths = result.flatMap(story => {
        const source = story.cover && sources.get(storyKey(story.cover));
        return source?.thumb ? [source.thumb] : [];
      });
      const urls = await signStorageValues(paths);
      if (current !== ticket.current) return;
      const next = Object.fromEntries(result.map(story => {
        const source = story.cover && sources.get(storyKey(story.cover));
        return [story.id, source?.thumb ? urls[source.thumb] : ""];
      }));
      setCovers(previous => page ? { ...previous, ...next } : next);
    } catch {
      if (current === ticket.current) setError(true);
    } finally {
      if (current === ticket.current) setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    void load(0);
    return () => { ticket.current++; };
  }, [load]);

  async function remove() {
    if (!confirm || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deleteStory(confirm.id);
      setStories(previous => previous.filter(story => story.id !== confirm.id));
      setConfirm(undefined);
      setReader(undefined);
      void load(0);
    } catch {
      setDeleteError(true);
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  return <section className="space-y-5 pb-4" aria-labelledby="stories-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="stories-title" className="flex items-center gap-2 font-playfair text-2xl"><BookOpen size={23} strokeWidth={1.5} aria-hidden />Stories</h2>
      {canEdit && <button type="button" className="mn-primary" onClick={() => setEditor({ sources: new Map() })}>New Story</button>}
    </div>
    {loading && !stories.length && <p role="status">Opening Stories…</p>}
    {error && <p role="alert">Couldn't load Stories. <button className="min-h-11 underline" onClick={() => void load(0)}>Retry</button></p>}
    {!loading && !error && !stories.length && canEdit && <p className="text-movenotes-muted">Bring a few memories together in your first Story.</p>}
    {!canEdit && status?.enabled && !plus && <div className="rounded-2xl border border-movenotes-border bg-movenotes-primary/10 p-4 text-center">
      <h3 className="font-playfair text-xl italic">Some memories belong together.</h3>
      <p className="mx-auto mt-2 max-w-md text-sm">Bring your photographs, activities and reflections together into personal Stories with MoveNotes Plus.</p>
      <button className="min-h-11 px-3 text-sm font-semibold text-movenotes-primary underline" onClick={() => setPlus(true)}>Explore MoveNotes Plus</button>
    </div>}
    {!status && !loading && <button className="min-h-11 text-sm underline" onClick={refresh}>Refresh membership status</button>}
    {!!stories.length && <ul className="grid gap-4 sm:grid-cols-2">
      {stories.map(story => <li key={story.id} className="min-w-0">
        <button type="button" className="block w-full rounded-2xl text-left focus-visible:outline focus-visible:outline-offset-2"
          onClick={() => setReader(story)}>
          <StoryCover story={story} image={covers[story.id]} />
        </button>
      </li>)}
    </ul>}
    {more && <button className="min-h-11 underline" disabled={loading} onClick={() => void load(offset.current + STORY_PAGE_SIZE)}>More Stories</button>}
    {reader && !editor && !confirm && <StoryReader key={reader.id} story={reader} owner={owner} canEdit={!!canEdit}
      onClose={() => setReader(undefined)} onEdit={sources => setEditor({ original: reader, sources })}
      onDelete={() => { setDeleteError(false); setConfirm(reader); }} />}
    {editor && <StoryEditor owner={owner} original={editor.original} sources={editor.sources} canSave={!!canEdit}
      onClose={() => setEditor(undefined)} onSaved={() => {
        setEditor(undefined);
        setReader(undefined);
        setCovers({});
        void load(0);
      }} />}
    {confirm && <ModalSheet title="Delete Story?" presentation="dialog" busy={deleting} onClose={() => setConfirm(undefined)}
      footer={<div className="flex flex-wrap justify-end gap-3">
        <button className="min-h-11 px-3" disabled={deleting} onClick={() => setConfirm(undefined)}>Keep Story</button>
        <button className="min-h-11 rounded-full bg-red-700 px-4 font-medium text-white" disabled={deleting} onClick={() => void remove()}>
          {deleting ? "Deleting…" : "Delete Story"}
        </button>
      </div>}>
      <p>Delete “{confirm.title}”? Your original activities, photos and Journal entries will stay in MoveNotes.</p>
      {deleteError && <p role="alert" className="mt-2">Couldn't delete the Story. Please try again.</p>}
    </ModalSheet>}
    {plus && <PlusSheet close={() => setPlus(false)} />}
  </section>;
}
