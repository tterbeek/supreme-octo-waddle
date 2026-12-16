import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import GalleryLightbox from "../../components/GalleryLightbox";
import ModalSheet from "../../components/ModalSheet";
import { useGalleryLightbox } from "../../hooks/useGalleryLightbox";
import type { ActivityPreference } from "../../lib/resolveActivityFields";
import { NOTE_STORAGE_BUCKET, signStorageValues } from "../../services/storage.service";
import { supabase } from "../../supabaseClient";
import { formatStoryDate, resolveStorySources, storyCompositions, storyKey, type Story, type StorySource } from "./storyService";
import StoryMemory, { StoryPhoto } from "./StoryMemory";

export function StoryDates({ story }: { story: Story }) {
  if (!story.starts_on) return null;
  return <p className="text-sm">{formatStoryDate(story.starts_on)}
    {story.ends_on && story.ends_on !== story.starts_on && ` – ${formatStoryDate(story.ends_on)}`}
  </p>;
}

export function StoryCover({ story, image, reader = false, onOpen }: {
  story: Story; image?: string; reader?: boolean; onOpen?: () => void;
}) {
  return <div className={`mn-story-media overflow-hidden bg-movenotes-primary/10 ${reader ? "text-center" : ""}`}>
    {image && <div className="flex justify-center">
      <StoryPhoto url={image} alt="" eager={reader} large={reader} label="Open cover photograph" onOpen={onOpen} />
    </div>}
    <div className={`space-y-2 px-5 ${reader ? "py-5 sm:py-7" : "py-4"}`}>
      {!image && !reader && <BookOpen size={23} strokeWidth={1.5} aria-hidden />}
      <h2 className={`break-words font-playfair font-medium leading-tight ${reader ? "text-4xl sm:text-6xl" : "text-2xl"}`}>{story.title}</h2>
      <StoryDates story={story} />
    </div>
  </div>;
}

export default function StoryReader({ story, owner, canEdit, onClose, onEdit, onDelete }: {
  story: Story;
  owner: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit?: (sources: Map<string, StorySource>) => void;
  onDelete?: () => void;
}) {
  const [value, setValue] = useState<{ sources: Map<string, StorySource>; urls: Record<string, string>; preferences: ActivityPreference[] }>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const gallery = useGalleryLightbox(NOTE_STORAGE_BUCKET);
  useEffect(() => {
    let current = true;
    setError(false);
    void Promise.all([
      resolveStorySources(owner, [...story.items, ...(story.cover ? [story.cover] : [])]),
      supabase.from("activity_preferences").select("activity_type,default_metric").eq("user_id", owner),
    ]).then(async ([sources, preferences]) => {
      const paths = [...sources.values()].flatMap(source => [source, ...(source.photos ?? [])].flatMap(photo => photo.image ? [photo.image] : []));
      const urls = await signStorageValues(paths).catch(() => ({} as Record<string, string>));
      if (current) setValue({
        sources, urls, preferences: (preferences.data ?? []).filter((row): row is ActivityPreference =>
          row.default_metric === "distance" || row.default_metric === "duration"),
      });
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [owner, story, retry]);

  const cover = story.cover ? value?.sources.get(storyKey(story.cover)) : undefined;
  const ordered = storyCompositions(story.items, value?.sources ?? new Map());
  const pictures = ordered.flatMap(([, memory]) => memory.photos);
  const galleryPhotos = [...new Map([...(cover ? [cover] : []), ...pictures].map(source => [storyKey(source.reference), source])).values()].map(source => ({
    key: storyKey(source.reference), imagePath: source.image ?? null, thumbPath: source.thumb ?? source.image ?? null,
    photoId: source.reference.kind === "legacy_photo" ? `legacy-${source.reference.source_id}` : source.reference.source_id, activity: source.parent,
  }));
  function photoUrl(photo: StorySource) {
    return photo.image ? value?.urls[photo.image] : undefined;
  }
  function openPhoto(photo: StorySource) {
    gallery.openGallery(galleryPhotos, galleryPhotos.findIndex(item => item.key === storyKey(photo.reference)));
  }

  return <ModalSheet title={onDelete ? "Story" : "Story preview"} presentation="fullscreen" sheetClassName="mn-story-reader w-full" onClose={onClose}>
    <div className="mx-auto max-w-5xl space-y-8 pb-8 sm:space-y-12">
      <StoryCover story={story} image={cover ? photoUrl(cover) : undefined} reader onOpen={cover ? () => openPhoto(cover) : undefined} />
      {story.introduction && <p className="mx-auto max-w-2xl whitespace-pre-wrap break-words font-playfair text-xl leading-relaxed sm:text-[1.6rem]">{story.introduction}</p>}
      {!value && !error && <p role="status">Opening Story…</p>}
      {error && <p role="alert">Couldn't open the memories in this Story. <button className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
      <div className="space-y-10 sm:space-y-16">
        {ordered.map(([key, memory]) => <StoryMemory key={key} memory={memory} photoUrl={photoUrl} openPhoto={openPhoto}
          preference={value?.preferences.find(pref => pref.activity_type === (memory.source.activity ?? memory.source.parent)?.type)} />)}
      </div>
      {value && story.items.some(item => !value.sources.has(storyKey(item))) && <p className="text-sm text-movenotes-muted">Some items are no longer available.</p>}
      {onDelete && <div className="flex flex-wrap gap-4 border-t border-movenotes-border pt-3">
        {canEdit && value && onEdit && <button className="min-h-11 text-sm font-medium underline" type="button" onClick={() => onEdit(value.sources)}>Edit Story</button>}
        <button className="min-h-11 text-sm text-movenotes-muted underline" type="button" onClick={onDelete}>Delete Story</button>
      </div>}
    </div>
    <GalleryLightbox open={gallery.open} items={gallery.items} activeIndex={gallery.activeIndex}
      onActiveIndexChange={gallery.setActiveIndex} onClose={gallery.closeGallery} signedImages={gallery.signedImages} signedThumbs={gallery.signedThumbs} />
  </ModalSheet>;
}
