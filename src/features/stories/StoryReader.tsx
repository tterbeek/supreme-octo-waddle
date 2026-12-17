import { useEffect, useState } from "react";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import GalleryLightbox from "../../components/GalleryLightbox";
import ModalSheet from "../../components/ModalSheet";
import { useGalleryLightbox } from "../../hooks/useGalleryLightbox";
import type { ActivityPreference } from "../../lib/resolveActivityFields";
import { NOTE_STORAGE_BUCKET, signStorageValues } from "../../services/storage.service";
import { supabase } from "../../supabaseClient";
import { observationEvidence, resolveStorySources, storyCompositions, storyKey, type Story, type StorySource } from "./storyService";
import { observationChapters, savedHistoryIds, storyObservations, type ObservationActivity } from "./storyObservations";
import StoryMemory from "./StoryMemory";
import StoryOpening from "./StoryOpening";
import { companionPhoto, planStoryScenes } from "./storyReaderLayout";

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

  const openingPhoto = cover && photoUrl(cover) ? cover : undefined;
  const companion = openingPhoto ? companionPhoto(ordered.map(([, memory]) => ({ photos: memory.photos.filter(photo => photoUrl(photo)) })),
    openingPhoto, source => source.image ?? "") : undefined;
  const [unusableCover, setUnusableCover] = useState<string>();
  const openingUrl = openingPhoto ? photoUrl(openingPhoto) : undefined;
  const openingVisible = !!openingUrl && openingUrl !== unusableCover;
  const scenePhotos = ordered.map(([, memory]) => memory.photos.filter(photo => !openingVisible || photo.image !== openingPhoto?.image));
  const scenes = planStoryScenes(ordered.map(([, memory], index) => {
    const activity = memory.source.activity ?? memory.source.parent;
    return {
      photoCount: scenePhotos[index].length, hasNote: !!(memory.source.text || (!memory.presentation.hideNote && activity?.notes)),
      hasRoute: !memory.presentation.hideRoute && !!(activity?.route_polyline || activity?.external_source === "polar" || activity?.source === "polar"),
      route: memory.presentation.hideRoute ? null : activity?.route_polyline,
    };
  }));
  const readerTitle = onDelete ? "Back to Stories" : "Story preview";
  return <ModalSheet title={readerTitle} titleContent={<span className="sr-only">{readerTitle}</span>}
    closeIcon={<ArrowLeft size={22} aria-hidden />} presentation="fullscreen" sheetClassName="mn-story-reader w-full" onClose={onClose}
    headerActions={onDelete && <details className="relative ml-auto">
      <summary className="mn-close list-none cursor-pointer" aria-label="Story actions"><MoreHorizontal size={22} aria-hidden /></summary>
      <div className="absolute right-0 z-10 grid w-36 rounded-xl border border-movenotes-border bg-movenotes-surface p-1 shadow">
        {canEdit && value && onEdit && <button className="min-h-11 px-3 text-left text-sm" type="button" onClick={() => onEdit(value.sources)}>Edit Story</button>}
        <button className="min-h-11 px-3 text-left text-sm" type="button" onClick={onDelete}>Delete Story</button>
      </div>
    </details>}>
    <StoryOpening key={openingUrl} story={story} image={openingVisible ? openingUrl : undefined}
      companion={companion ? photoUrl(companion) : undefined}
      onOpen={openingPhoto ? () => openPhoto(openingPhoto) : undefined}
      onOpenCompanion={companion ? () => openPhoto(companion) : undefined}
      onImageError={() => setUnusableCover(openingUrl)} />
    <div className="mx-auto max-w-[72rem] px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8">
      {story.introduction && <p className="mb-9 mt-6 max-w-[60ch] whitespace-pre-wrap break-words font-serif text-xl not-italic leading-relaxed sm:mb-14 sm:text-2xl">{story.introduction}</p>}
      {!value && !error && <p role="status">Opening Story…</p>}
      {error && <p role="alert">Couldn't open the memories in this Story. <button className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
      {value && !ordered.length && !error && <p className="text-movenotes-muted">There are no available memories in this Story.</p>}
      <div>
        {ordered.map(([key, memory], index) => {
          const compact = scenes[index].compactRoute;
          const sourceCover = openingVisible && memory.photos.some(photo => photo.image === openingPhoto?.image) ? openingPhoto : undefined;
          return <div key={key} className={index === 0 ? "" : compact && scenes[index - 1].compactRoute ? "mt-4" : "mt-10 sm:mt-16"}>
            <StoryMemory memory={{ ...memory, photos: scenePhotos[index] }} photoUrl={photoUrl} openPhoto={openPhoto}
              openingPhoto={sourceCover}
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
