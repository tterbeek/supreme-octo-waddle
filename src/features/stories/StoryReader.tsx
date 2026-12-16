import { useEffect, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import GalleryLightbox from "../../components/GalleryLightbox";
import ModalSheet from "../../components/ModalSheet";
import { useGalleryLightbox } from "../../hooks/useGalleryLightbox";
import type { ActivityPreference } from "../../lib/resolveActivityFields";
import { NOTE_STORAGE_BUCKET, signStorageValues } from "../../services/storage.service";
import { supabase } from "../../supabaseClient";
import { formatStoryDate, observationEvidence, resolveStorySources, storyCompositions, storyKey, type Story, type StorySource } from "./storyService";
import { observationChapters, savedHistoryIds, storyObservations, type ObservationActivity } from "./storyObservations";
import StoryMemory, { StoryPhoto } from "./StoryMemory";

export function StoryDates({ story }: { story: Story }) {
  if (!story.starts_on) return null;
  return <p className="text-sm">{formatStoryDate(story.starts_on)}
    {story.ends_on && story.ends_on !== story.starts_on && ` – ${formatStoryDate(story.ends_on)}`}
  </p>;
}

export default function StoryReader({ story, owner, canEdit, onClose, onEdit, onDelete }: {
  story: Story;
  owner: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit?: (sources: Map<string, StorySource>) => void;
  onDelete?: () => void;
}) {
  const [value, setValue] = useState<{ sources: Map<string, StorySource>; urls: Record<string, string>; preferences: ActivityPreference[]; history: ObservationActivity[] }>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const gallery = useGalleryLightbox(NOTE_STORAGE_BUCKET);
  useEffect(() => {
    let current = true;
    setError(false);
    void Promise.all([
      resolveStorySources(owner, [...story.items, ...(story.cover ? [story.cover] : [])]),
      supabase.from("activity_preferences").select("activity_type,default_metric").eq("user_id", owner),
      observationEvidence(owner, savedHistoryIds(story.items)).catch(() => []),
    ]).then(async ([sources, preferences, history]) => {
      const paths = [...sources.values()].flatMap(source => [source, ...(source.photos ?? [])].flatMap(photo => photo.image ? [photo.image] : []));
      const urls = await signStorageValues(paths).catch(() => ({} as Record<string, string>));
      if (current) setValue({
        sources, urls, history, preferences: (preferences.data ?? []).filter((row): row is ActivityPreference =>
          row.default_metric === "distance" || row.default_metric === "duration"),
      });
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [owner, story, retry]);

  const cover = story.cover ? value?.sources.get(storyKey(story.cover)) : undefined;
  const chapters = observationChapters(story.items, reference => value?.sources.get(storyKey(reference)));
  const observations = new Map(storyObservations(chapters, value?.history, true).map(observation => [observation.id, observation.text]));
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

  const routeOnly = ordered.map(([, memory]) => {
    const activity = memory.source.activity ?? memory.source.parent;
    return memory.photos.length === 0 && !memory.presentation.hideRoute &&
      !!(activity?.route_polyline || activity?.external_source === "polar" || activity?.source === "polar");
  });
  const readerTitle = onDelete ? "Back to Stories" : "Story preview";
  return <ModalSheet title={readerTitle} presentation="fullscreen" sheetClassName="mn-story-reader w-full" onClose={onClose}
    headerActions={onDelete && <details className="relative ml-auto">
      <summary className="mn-close list-none cursor-pointer" aria-label="Story actions"><MoreHorizontal size={22} aria-hidden /></summary>
      <div className="absolute right-0 z-10 grid w-36 rounded-xl border border-movenotes-border bg-movenotes-surface p-1 shadow">
        {canEdit && value && onEdit && <button className="min-h-11 px-3 text-left text-sm" type="button" onClick={() => onEdit(value.sources)}>Edit Story</button>}
        <button className="min-h-11 px-3 text-left text-sm" type="button" onClick={onDelete}>Delete Story</button>
      </div>
    </details>}>
    <div className="mx-auto max-w-[70rem] pb-10">
      <header className={`grid items-start gap-5 pb-8 sm:pb-12 ${cover && photoUrl(cover) ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10" : ""}`}>
        {cover && photoUrl(cover) && <div className="flex justify-start">
          <StoryPhoto url={photoUrl(cover)} alt={cover.title} eager large label="Open cover photograph" onOpen={() => openPhoto(cover)} />
        </div>}
        <div className="space-y-4 md:py-5">
          <StoryDates story={story} />
          <h2 className="break-words font-playfair text-4xl leading-tight sm:text-6xl">{story.title}</h2>
          {cover?.parent && <p className="text-sm not-italic text-movenotes-muted">
            {cover.parent.title || cover.title.replace(/^Photo \d+ · /, "")} · {formatStoryDate(cover.date)}
          </p>}
          {story.introduction && <p className="max-w-[60ch] whitespace-pre-wrap break-words font-playfair text-xl leading-relaxed sm:text-2xl">{story.introduction}</p>}
        </div>
      </header>
      {!value && !error && <p role="status">Opening Story…</p>}
      {error && <p role="alert">Couldn't open the memories in this Story. <button className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
      {value && !ordered.length && !error && <p className="text-movenotes-muted">There are no available memories in this Story.</p>}
      <div>
        {ordered.map(([key, memory], index) => {
          const compact = !!routeOnly[index] && (routeOnly[index - 1] || routeOnly[index + 1]);
          const photos = memory.photos.filter(photo => !cover?.image || cover.image !== photo.image || !photoUrl(cover));
          return <div key={key} className={index === 0 ? "" : compact && routeOnly[index - 1] ? "mt-2" : "mt-9 sm:mt-14"}>
            <StoryMemory memory={{ ...memory, photos }} photoUrl={photoUrl} openPhoto={openPhoto}
              showDate={index === 0 || ordered[index - 1][1].source.date.slice(0, 10) !== memory.source.date.slice(0, 10)}
              compactRoute={compact}
              observation={observations.get((memory.source.activity ?? memory.source.parent)?.id ?? "")}
              preference={value?.preferences.find(pref => pref.activity_type === (memory.source.activity ?? memory.source.parent)?.type)} />
          </div>;
        })}
      </div>
    </div>
    <GalleryLightbox open={gallery.open} items={gallery.items} activeIndex={gallery.activeIndex}
      onActiveIndexChange={gallery.setActiveIndex} onClose={gallery.closeGallery} signedImages={gallery.signedImages} signedThumbs={gallery.signedThumbs} />
  </ModalSheet>;
}
