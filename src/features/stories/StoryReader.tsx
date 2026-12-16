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
import { formatStoryDate, resolveStorySources, storyKey, type Story, type StorySource } from "./storyService";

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

function StoryActivity({ source, preference }: { source: StorySource; preference?: ActivityPreference }) {
  const { unitSystem } = useUnitSystem();
  const activity = source.activity!;
  const fields = resolveActivityFields(activity.type, preference).defaultFields;
  const metrics = [
    fields.includes("distance_km") && activity.distance_km != null ? formatDistance(activity.distance_km, unitSystem) : null,
    fields.includes("duration_min") && activity.duration_min != null ? formatDurationMinutes(activity.duration_min) : null,
  ].filter(Boolean);
  return <article className="space-y-2">
    <p className="text-sm text-movenotes-muted">{formatStoryDate(source.date)}</p>
    <h3 className="font-playfair text-xl break-words">{source.title}</h3>
    {activity.notes && <p className="whitespace-pre-wrap break-words">{activity.notes}</p>}
    {!!metrics.length && <p className="text-sm text-movenotes-muted">{metrics.join(" · ")}</p>}
    {activity.route_polyline && <ActivityRouteMap activityId={activity.id} source={activity.source ?? "manual"}
      polyline={activity.route_polyline} checkedAt={activity.route_checked_at} />}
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
  onEdit: (sources: Map<string, StorySource>) => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState<{ sources: Map<string, StorySource>; urls: Record<string, string>; preferences: ActivityPreference[] }>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const gallery = useGalleryLightbox(NOTE_STORAGE_BUCKET);
  useEffect(() => {
    let current = true;
    setError(false);
    void Promise.all([
      resolveStorySources(owner, story.items),
      supabase.from("activity_preferences").select("activity_type,default_metric").eq("user_id", owner),
    ]).then(async ([sources, preferences]) => {
      const paths = [...sources.values()].flatMap(source => source.image ? [source.image] : []);
      const urls = await signStorageValues(paths).catch(() => ({} as Record<string, string>));
      if (current) setValue({
        sources, urls, preferences: (preferences.data ?? []).filter((row): row is ActivityPreference =>
          row.default_metric === "distance" || row.default_metric === "duration"),
      });
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [owner, story, retry]);

  const cover = story.cover && value?.sources.get(storyKey(story.cover))?.image;
  const ordered = story.items.flatMap(item => {
    const source = value?.sources.get(storyKey(item));
    return source ? [source] : [];
  });
  const photos = ordered.flatMap(source => source.image ? [{
    key: storyKey(source.reference), imagePath: source.image, thumbPath: source.thumb ?? source.image,
    photoId: source.reference.source_id, activity: null,
  }] : []);

  return <ModalSheet title="Story" presentation="fullscreen" sheetClassName="w-full" onClose={onClose}>
    <div className="mx-auto max-w-3xl space-y-6 pb-4">
      <StoryCover story={story} image={cover ? value?.urls[cover] : undefined} reader />
      {story.introduction && <p className="whitespace-pre-wrap break-words text-base leading-relaxed sm:text-lg">{story.introduction}</p>}
      {!value && !error && <p role="status">Opening Story…</p>}
      {error && <p role="alert">Couldn't open the memories in this Story. <button className="min-h-11 underline" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
      <div className="space-y-7">
        {ordered.map(source => {
          const key = storyKey(source.reference);
          if (source.activity) return <StoryActivity key={key} source={source}
            preference={value?.preferences.find(pref => pref.activity_type === source.activity?.type)} />;
          if (source.image) return <ReaderPhoto key={key} source={source} url={value?.urls[source.image]}
            onOpen={() => gallery.openGallery(photos, photos.findIndex(photo => photo.key === key))} />;
          return <article key={key} className="space-y-2">
            <p className="text-sm text-movenotes-muted">Journal entry · {formatStoryDate(source.date)}</p>
            <p className="whitespace-pre-wrap break-words">{source.text}</p>
          </article>;
        })}
      </div>
      {value && ordered.length < story.items.length && <p className="text-sm text-movenotes-muted">Some items are no longer available.</p>}
      <div className="flex flex-wrap gap-4 border-t border-movenotes-border pt-3">
        {canEdit && value && <button className="min-h-11 text-sm font-medium underline" type="button" onClick={() => onEdit(value.sources)}>Edit Story</button>}
        <button className="min-h-11 text-sm text-movenotes-muted underline" type="button" onClick={onDelete}>Delete Story</button>
      </div>
    </div>
    <GalleryLightbox open={gallery.open} items={gallery.items} activeIndex={gallery.activeIndex}
      onActiveIndexChange={gallery.setActiveIndex} onClose={gallery.closeGallery} signedImages={gallery.signedImages} signedThumbs={gallery.signedThumbs} />
  </ModalSheet>;
}
