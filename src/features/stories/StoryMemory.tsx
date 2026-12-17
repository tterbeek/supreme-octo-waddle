import { useState } from "react";
import ActivityRouteMap from "../../components/ActivityRouteMap";
import { useUnitSystem } from "../../contexts/UnitContext";
import { mapboxToken } from "../../lib/mapbox";
import { resolveActivityFields, type ActivityPreference } from "../../lib/resolveActivityFields";
import { formatDistance, formatDurationMinutes } from "../../lib/units";
import { formatStoryDate, storyKey, type StoryComposition, type StorySource } from "./storyService";

export function StoryPhoto({ url, alt, label, onOpen, large = false, eager = false, onOrientation }: {
  url?: string; alt: string; label?: string; onOpen?: () => void; large?: boolean; eager?: boolean; onOrientation?: (orientation: "portrait" | "landscape") => void;
}) {
  const [failed, setFailed] = useState<string>();
  if (!url || failed === url) return <p className="px-3 py-6 text-sm text-movenotes-muted">Photo unavailable.</p>;
  // Round the image itself. A full-width object-fit box leaves a portrait's
  // narrower pixels inside the rounded edges, so its visible corners stay square.
  const image = <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onLoad={event => {
      const image = event.currentTarget;
      onOrientation?.(image.naturalHeight > image.naturalWidth ? "portrait" : "landscape");
    }} onError={() => setFailed(url)}
    className={`mn-story-media block h-auto w-auto max-w-full ${large ? "max-h-[70dvh]" : "max-h-[40dvh]"}`} />;
  return onOpen ? <button type="button" aria-label={label}
    className="mn-story-media inline-flex max-w-full align-top focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
    onClick={onOpen}>{image}</button> : image;
}

export default function StoryMemory({ memory, preference, photoUrl, openPhoto, showDate, compactRoute, observation, openingPhoto }: {
  memory: StoryComposition;
  preference?: ActivityPreference;
  photoUrl: (photo: StorySource) => string | undefined;
  openPhoto: (photo: StorySource) => void;
  showDate: boolean;
  compactRoute: boolean;
  observation?: string;
  openingPhoto?: StorySource;
}) {
  const { unitSystem } = useUnitSystem();
  const { source, photos, presentation, commentary } = memory;
  const activity = source.activity ?? source.parent;
  const fields = activity ? resolveActivityFields(activity.type, preference).defaultFields : [];
  const metrics = activity && [
    fields.includes("distance_km") && activity.distance_km != null ? formatDistance(activity.distance_km, unitSystem) : null,
    fields.includes("duration_min") && activity.duration_min != null ? formatDurationMinutes(activity.duration_min) : null,
  ].filter(Boolean);
  const title = activity?.title || (source.parent ? source.title.replace(/^Photo \d+ · /, "") : source.title);
  const provider = activity?.external_source || activity?.source || "manual";
  const hasRoute = mapboxToken.startsWith("pk.") && !!activity && !presentation.hideRoute && (activity.route_polyline || provider === "polar");
  const original = activity ? (!presentation.hideNote ? activity.notes : null) : source.text;
  const showMetrics = !!metrics && metrics.length > 0 && !presentation.hideMetrics;
  const date = formatStoryDate(source.date);
  const [photoOrientation, setPhotoOrientation] = useState<"portrait" | "landscape">();
  const hasPhotos = photos.length > 0;
  const layout = hasPhotos
    ? hasRoute ? "photo-route" : photos.length > 1 ? "collage" : "photo"
    : hasRoute ? "route" : original || commentary.length ? "reflection" : "minimal";

  function photo(photo: StorySource, large = false) {
    return <StoryPhoto key={storyKey(photo.reference)} url={photoUrl(photo)} alt={photo.title}
      label={`Open ${photo.title}`} onOpen={() => openPhoto(photo)} large={large} onOrientation={large ? setPhotoOrientation : undefined} />;
  }

  const heading = <header className={`min-w-0 ${layout === "minimal" ? "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1" : "space-y-1"}`}>
    {showDate && <p className="text-sm not-italic text-movenotes-muted">{activity ? date : `Journal entry · ${date}`}</p>}
    {!showDate && !activity && <p className="text-sm not-italic text-movenotes-muted">Journal entry</p>}
    {activity && <h3 className={`break-words font-serif not-italic leading-tight ${layout === "minimal" ? "text-lg" : "text-2xl sm:text-3xl"}`}>{title}</h3>}
  </header>;
  const map = hasRoute && activity && <div className={`mn-story-map min-w-0 ${!compactRoute && photos.length ? "max-w-xl" : ""}`}>
    {compactRoute ? <details>
      <summary aria-label={`View route for ${title}`} className="min-h-11 cursor-pointer py-2 text-sm text-movenotes-primary">View route</summary>
      <ActivityRouteMap activityId={activity.id} source={provider} animatePreview maskEndpoints
        polyline={activity.route_polyline} checkedAt={activity.route_checked_at} />
    </details> : <ActivityRouteMap activityId={activity.id} source={provider} animatePreview maskEndpoints
      polyline={activity.route_polyline} checkedAt={activity.route_checked_at}
      photoMarkers={photos.flatMap(item => {
        const url = photoUrl(item);
        return item.coordinates && url ? [{ id: storyKey(item.reference), label: `Open ${item.title} on route`, url, point: item.coordinates, open: () => openPhoto(item) }] : [];
      })} />}
  </div>;
  const words = (original || commentary.length > 0 || showMetrics || observation) && <div className="max-w-[65ch] space-y-3">
    {original && <p className="whitespace-pre-wrap break-words font-serif text-lg not-italic leading-relaxed sm:text-[1.35rem]">{original}</p>}
    {commentary.map((text, index) => <p key={index} className="whitespace-pre-wrap break-words font-serif text-lg not-italic leading-relaxed">{text}</p>)}
    {observation && <p className="text-sm not-italic text-movenotes-muted">{observation}</p>}
    {showMetrics && <p className="text-sm not-italic text-movenotes-muted">{metrics.join(" · ")}</p>}
  </div>;

  return <article data-story-composition={layout} className={compactRoute || layout === "minimal"
    ? "space-y-2 border-t border-movenotes-border/70 pt-3" : layout === "reflection"
    ? "space-y-3 border-l-2 border-movenotes-primary/35 pl-4 sm:pl-7" : ""}>
    {hasPhotos ? <div className={`grid items-start gap-4 md:gap-8 ${photos.length > 1 || photoOrientation === "portrait" ? "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
      <figure className="min-w-0 space-y-3">
        {photos.length === 2 ? <div className="grid grid-cols-2 items-start gap-3">
          {photos.map((item, index) => photo(item, index === 0))}
        </div> : <>
          <div className="flex justify-start">{photo(photos[0], true)}</div>
          {photos.length > 2 && <div className="grid grid-cols-2 items-start gap-3">
            {photos.slice(1).map(item => photo(item))}
          </div>}
        </>}
      </figure>
      <div className="min-w-0 space-y-3 md:space-y-5">
        {heading}{words}{map}
        {openingPhoto && <button type="button" className="min-h-11 text-sm underline" onClick={() => openPhoto(openingPhoto)}>View opening photo</button>}
      </div>
    </div> : <div className="space-y-3">{heading}{words}{map}
      {openingPhoto && <button type="button" className="min-h-11 text-sm underline" onClick={() => openPhoto(openingPhoto)}>View opening photo</button>}
    </div>}
  </article>;
}
