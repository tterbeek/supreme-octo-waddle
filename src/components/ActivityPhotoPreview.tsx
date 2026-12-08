import { useState } from "react";
import { IconBoxMultiple2, IconBoxMultiple3, IconBoxMultiple4, IconBoxMultiple5, IconBoxMultiple6, IconBoxMultiple7, IconBoxMultiple8, IconBoxMultiple9 } from "@tabler/icons-react";

const countIcons = [IconBoxMultiple2, IconBoxMultiple3, IconBoxMultiple4, IconBoxMultiple5, IconBoxMultiple6, IconBoxMultiple7, IconBoxMultiple8, IconBoxMultiple9];

/** A photo's dimensions control how it fits inside the frame. */
export default function ActivityPhotoPreview({
  src, count, onOpen, onError, alt = "Activity note", label = "Open activity photos", loading = "lazy",
}: {
  src?: string;
  count: number;
  onOpen: () => void;
  onError?: () => void;
  alt?: string;
  label?: string;
  loading?: "lazy" | "eager";
}) {
  const [decoded, setDecoded] = useState<{ src: string; failed: boolean }>();
  const unavailable = src === "" || (decoded?.src === src && decoded?.failed);
  const loaded = Boolean(src && decoded?.src === src && !unavailable);
  const CountIcon = count > 1 ? countIcons[Math.min(count, 9) - 2] : null;
  return <button type="button" aria-label={label}
    className="relative mx-auto block aspect-video max-h-56 w-full max-w-lg overflow-hidden rounded-xl border border-warm-200 bg-movenotes-bg shadow-sm"
    data-photo-trigger="true" data-swipe-ignore="true"
    data-preview-state={unavailable ? "failed" : loaded ? "loaded" : "pending"}
    onPointerDown={event => event.stopPropagation()}
    onClick={event => { event.stopPropagation(); onOpen(); }}>
    {src && !unavailable && <img key={src} src={src} alt={alt} loading={loading} decoding="async"
      onLoad={() => setDecoded({ src, failed: false })}
      onError={() => { setDecoded({ src, failed: true }); onError?.(); }}
      className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-200 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`} />}
    {unavailable && <span className="absolute inset-0 grid place-items-center p-4 text-sm text-movenotes-muted">Photo unavailable</span>}
    {CountIcon && <span aria-label={`${count} photos`} className="absolute bottom-2 right-2 rounded-full bg-black/70 px-2 py-0.5 text-white"><CountIcon size={14} strokeWidth={2}/></span>}
  </button>;
}
