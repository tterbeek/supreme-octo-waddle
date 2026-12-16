import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import ActivityRouteMap from "../../components/ActivityRouteMap";
import GalleryLightbox from "../../components/GalleryLightbox";
import ModalSheet from "../../components/ModalSheet";
import { useUnitSystem } from "../../contexts/UnitContext";
import { useGalleryLightbox } from "../../hooks/useGalleryLightbox";
import { resolveActivityFields, type ActivityPreference } from "../../lib/resolveActivityFields";
import { formatDistance, formatDurationMinutes } from "../../lib/units";
import { NOTE_STORAGE_BUCKET, signStorageValues } from "../../services/storage.service";
import { supabase } from "../../supabaseClient";
import { albumMemories, formatStoryDate, resolveStorySources, storyKey, type MemoryPresentation, type Story, type StorySource } from "./storyService";

export function StoryDates({ story }: { story: Story }) {
  if (!story.starts_on) return null;
  return <p className="text-sm">{formatStoryDate(story.starts_on)}
    {story.ends_on && story.ends_on !== story.starts_on && ` – ${formatStoryDate(story.ends_on)}`}
  </p>;
}

export function StoryCover({ story, image, reader = false }: { story: Story; image?: string; reader?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const showImage = !!image && failed !== image;
  return <div className={`relative isolate flex flex-col justify-end overflow-hidden rounded-2xl p-5 sm:p-7 ${showImage
    ? `bg-neutral-800 text-white ${reader ? "min-h-72 sm:min-h-96" : "min-h-48"}`
    : "border border-movenotes-border bg-movenotes-primary/10 text-movenotes-primary"}`}>
    {showImage && <>
      <img src={image} alt="" loading={reader ? "eager" : "lazy"} className="absolute inset-0 -z-20 h-full w-full object-cover" onError={() => setFailed(image)} />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
    </>}
    {!showImage && <BookOpen size={24} strokeWidth={1.5} className="mb-3" aria-hidden />}
    <h2 className={`break-words font-playfair font-medium leading-tight ${reader ? "text-3xl sm:text-5xl" : "text-2xl"}`}>{story.title}</h2>
    <div className={story.starts_on ? "mt-2" : ""}><StoryDates story={story} /></div>
  </div>;
}

function StoryActivity({ source, preference, presentation, photos, renderPhoto, includeRoute }: {
  source: StorySource;
  preference?: ActivityPreference;
  presentation?: MemoryPresentation;
  photos: StorySource[];
  renderPhoto: (photo: StorySource) => React.ReactNode;
  includeRoute: boolean;
}) {
  const { unitSystem } = useUnitSystem();
  const activity = source.activity ?? source.parent!;
  const fields = resolveActivityFields(activity.type, preference).defaultFields;
  const metrics = [
    fields.includes("distance_km") && activity.distance_km != null ? formatDistance(activity.distance_km, unitSystem) : null,
    fields.includes("duration_min") && activity.duration_min != null ? formatDurationMinutes(activity.duration_min) : null,
  ].filter(Boolean);
  const title = source.activity ? source.title : activity.title || source.title.replace(/^Photo \d+ · /, "");
  const provider = activity.external_source || activity.source || "manual";
  const route = includeRoute && !presentation?.hideRoute && (activity.route_polyline || provider === "polar");
  const note = !presentation?.hideNote && activity.notes;
  const feature = photos.length === 1 && !route;
  return <article className="space-y-3">
    {feature ? <div className="relative isolate overflow-hidden rounded-2xl bg-movenotes-primary/10">
      {renderPhoto(photos[0])}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-4 pb-4 pt-12 text-white">
        <h3 className="break-words font-playfair text-xl">{title}</h3>
        <p className="text-sm">{formatStoryDate(source.date)}</p>
      </div>
    </div> : <header className="space-y-1">
      <p className="text-sm text-movenotes-muted">{formatStoryDate(source.date)}</p>
      <h3 className="break-words font-playfair text-xl">{title}</h3>
    </header>}
    {route && <ActivityRouteMap activityId={activity.id} source={provider} animatePreview
      polyline={activity.route_polyline} checkedAt={activity.route_checked_at} />}
    {!feature && photos.length > 0 && <div className={photos.length > 1 ? "grid grid-cols-2 items-start gap-2 sm:gap-4" : ""}>
      {photos.map(photo => renderPhoto(photo))}
    </div>}
    {note && <p className="whitespace-pre-wrap break-words leading-relaxed">{note}</p>}
    {!presentation?.hideMetrics && source.activity && !!metrics.length && <p className="text-sm text-movenotes-muted">{metrics.join(" · ")}</p>}
    {presentation?.commentary && <p className="whitespace-pre-wrap break-words font-playfair italic leading-relaxed">{presentation.commentary}</p>}
  </article>;
}

function ReaderPhoto({ source, url, onOpen }: { source: StorySource; url?: string; onOpen: () => void }) {
  const [failed, setFailed] = useState<string>();
  if (!url || failed === url) return <p className="rounded-xl border border-movenotes-border p-3 text-sm text-movenotes-muted">Photo unavailable.</p>;
  return <button type="button" className="block w-full overflow-hidden rounded-2xl" aria-label={`Open ${source.title}`} onClick={onOpen}>
    <img src={url} alt={source.title} className="max-h-[70dvh] w-full object-contain" loading="lazy" decoding="async" onError={() => setFailed(url)} />
  </button>;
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

  const cover = story.cover && value?.sources.get(storyKey(story.cover))?.image;
  const ordered = albumMemories(story.items, value?.sources ?? new Map());
  // A full activity owns its route. If only its photos were added, show it once.
  const routeOwners = new Map(ordered.flatMap(({source, reference}) =>
    source.activity ? [[source.activity.id, storyKey(reference)] as const] : []));
  for (const { source, reference } of ordered) {
    if (source.parent && !reference.presentation?.hideRoute && !routeOwners.has(source.parent.id))
      routeOwners.set(source.parent.id, storyKey(reference));
  }
  const pictures = ordered.flatMap(({source, photos}) => source.image ? [source] : photos);
  const galleryPhotos = [...new Map(pictures.map(source => [storyKey(source.reference), source])).values()].map(source => ({
    key: storyKey(source.reference), imagePath: source.image ?? null, thumbPath: source.thumb ?? source.image ?? null,
    photoId: source.reference.kind === "legacy_photo" ? `legacy-${source.reference.source_id}` : source.reference.source_id, activity: source.parent,
  }));
  function renderPhoto(source: StorySource) {
    const key = storyKey(source.reference);
    return <ReaderPhoto key={key} source={source} url={source.image ? value?.urls[source.image] : undefined}
      onOpen={() => gallery.openGallery(galleryPhotos, galleryPhotos.findIndex(photo => photo.key === key))} />;
  }

  return <ModalSheet title={onDelete ? "Story" : "Story preview"} presentation="fullscreen" sheetClassName="w-full" onClose={onClose}>
    <div className="mx-auto max-w-3xl space-y-6 pb-4">
      <StoryCover story={story} image={cover ? value?.urls[cover] : undefined} reader />
      {story.introduction && <p className="whitespace-pre-wrap break-words text-base leading-relaxed sm:text-lg">{story.introduction}</p>}
      {!value && !error && <p role="status">Opening Story…</p>}
      {error && <p role="alert">Couldn't open the memories in this Story. <button className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
      <div className="space-y-7">
        {ordered.map(({source, reference, photos}) => {
          const key = storyKey(reference);
          const activity = source.activity ?? source.parent;
          if (activity) return <StoryActivity key={key} source={source} photos={source.image ? [source] : photos}
            renderPhoto={renderPhoto} presentation={reference.presentation} includeRoute={routeOwners.get(activity.id) === key}
            preference={value?.preferences.find(pref => pref.activity_type === activity.type)} />;
          return <article key={key} className="space-y-2">
            <p className="text-sm text-movenotes-muted">Journal entry · {formatStoryDate(source.date)}</p>
            <p className="whitespace-pre-wrap break-words">{source.text}</p>
            {reference.presentation?.commentary && <p className="whitespace-pre-wrap font-playfair italic">{reference.presentation.commentary}</p>}
          </article>;
        })}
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
