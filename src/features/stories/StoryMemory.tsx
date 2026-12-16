import { useState } from "react";
import ActivityRouteMap from "../../components/ActivityRouteMap";
import { useUnitSystem } from "../../contexts/UnitContext";
import { mapboxToken } from "../../lib/mapbox";
import { resolveActivityFields, type ActivityPreference } from "../../lib/resolveActivityFields";
import { formatDistance, formatDurationMinutes } from "../../lib/units";
import { formatStoryDate, storyKey, type StoryComposition, type StorySource } from "./storyService";

export function StoryPhoto({ url, alt, label, onOpen, large = false, eager = false }: {
  url?: string; alt: string; label?: string; onOpen?: () => void; large?: boolean; eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  if (!url || failed === url) return <p className="px-3 py-6 text-sm text-movenotes-muted">Photo unavailable.</p>;
  // Round the image itself. A full-width object-fit box leaves a portrait's
  // narrower pixels inside the rounded edges, so its visible corners stay square.
  const image = <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(url)}
    className={`mn-story-media block h-auto w-auto max-w-full ${large ? "max-h-[70dvh]" : "max-h-[40dvh]"}`} />;
  return onOpen ? <button type="button" aria-label={label}
    className="mn-story-media inline-flex max-w-full align-top focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
    onClick={onOpen}>{image}</button> : image;
}

export default function StoryMemory({ memory, preference, photoUrl, openPhoto }: {
  memory: StoryComposition;
  preference?: ActivityPreference;
  photoUrl: (photo: StorySource) => string | undefined;
  openPhoto: (photo: StorySource) => void;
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
  const hasPhotos = photos.length > 0;
  const layout = hasPhotos
    ? hasRoute ? "photo-route" : photos.length > 1 ? "collage" : "photo"
    : hasRoute ? "route" : original || commentary.length ? "reflection" : "minimal";

  function photo(photo: StorySource, large = false) {
    return <StoryPhoto key={storyKey(photo.reference)} url={photoUrl(photo)} alt={photo.title}
      label={`Open ${photo.title}`} onOpen={() => openPhoto(photo)} large={large} />;
  }

  const heading = <header className={`min-w-0 ${layout === "minimal" ? "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1" : "space-y-1"}`}>
    <p className="text-xs tracking-wide text-movenotes-muted">{activity ? date : `Journal entry · ${date}`}</p>
    {activity && <h3 className={`break-words font-playfair leading-tight ${layout === "minimal" ? "text-lg" : "text-2xl sm:text-3xl"}`}>{title}</h3>}
  </header>;
  const map = hasRoute && activity && <div className={`mn-story-map min-w-0 ${hasPhotos ? "ml-auto w-full max-w-[16rem] sm:max-w-none" : ""}`}>
    <ActivityRouteMap activityId={activity.id} source={provider} animatePreview
      polyline={activity.route_polyline} checkedAt={activity.route_checked_at} />
  </div>;

  return <article data-story-composition={layout} className={
    layout === "minimal" ? "mx-auto max-w-2xl border-t border-movenotes-border/70 pt-3" :
      layout === "reflection" ? "mx-auto max-w-2xl border-l-2 border-movenotes-primary/35 pl-4 sm:pl-7" : ""
  }>
    {hasPhotos ? <div className={hasRoute ? "grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.42fr)] sm:gap-6" : "space-y-3"}>
      <figure className="min-w-0 space-y-3">
        {photos.length === 1 ? <div className="flex justify-center">{photo(photos[0], true)}</div>
          : <div className={`grid items-start gap-2 sm:gap-4 ${hasRoute
            ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.34fr)]"
            : "sm:grid-cols-[minmax(0,1fr)_minmax(0,0.34fr)]"}`}>
            <div className="flex min-w-0 justify-center">{photo(photos[0], true)}</div>
            <div className={`grid grid-cols-2 items-start justify-items-center gap-2 sm:gap-4 ${hasRoute ? "lg:grid-cols-1" : "sm:grid-cols-1"}`}>
              {photos.slice(1).map(item => photo(item))}
            </div>
          </div>}
        <figcaption className="mx-auto max-w-2xl">{heading}</figcaption>
      </figure>
      {map}
    </div> : <div className={hasRoute ? "mx-auto max-w-3xl space-y-3" : ""}>{heading}{map}</div>}
    {(original || commentary.length > 0 || showMetrics) && <div className={`mx-auto max-w-2xl space-y-3 ${layout === "minimal" ? "mt-1" : "mt-4"} ${hasPhotos && hasRoute ? "sm:ml-0 sm:w-[70%]" : ""}`}>
      {original && <p className="whitespace-pre-wrap break-words font-playfair text-lg leading-relaxed sm:text-[1.35rem]">{original}</p>}
      {commentary.map((text, index) => <p key={index} className="whitespace-pre-wrap break-words font-playfair text-lg italic leading-relaxed">{text}</p>)}
      {showMetrics && <p className="text-xs tracking-wide text-movenotes-muted">{metrics.join(" · ")}</p>}
    </div>}
  </article>;
}
