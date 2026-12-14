import { PhotoAllowance } from "../plus/PlusSheet";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHomeFeed } from "../hooks/useHomeFeed";
import { useFeedUserId } from "../hooks/useFeedUserId";
import { NOTE_STORAGE_BUCKET, signStorageValues } from "../services/storage.service";
import { useMemoryReader } from '../hooks/useMemoryReader';
import { distinctMemoryIds } from '../lib/memories';
import { loadMemory } from '../services/memories.service';
import {
  buildGalleryItemsForActivities,
  getActivityDateValue,
  getActivityPhotos,
} from "../lib/photos";

export default function PhotosPage() {
  const userId = useFeedUserId();
  return <Photos key={userId} userId={userId} />;
}

function Photos({ userId }: { userId: string | null }) {
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [photoThumbs, setPhotoThumbs] = useState<Record<string, string>>({});
  const signedThumbsRef = useRef<Record<string, string>>({});

  const { activities, setActivities, initialFeedLoaded, loadMore, hasMoreFeed, isLoading, error, refresh } =
    useHomeFeed(userId);
  const {openMemory,reader}=useMemoryReader(id=>{void loadMemory(id).then(value=>setActivities(prev=>value?prev.map(a=>a.id===id?value:a):prev.filter(a=>a.id!==id))).catch(()=>{});});
  const photoActivities = useMemo(
    () => activities.filter((activity) => getActivityPhotos(activity).length > 0),
    [activities]
  );

  const orderedPhotos = useMemo(() => {
    return [...photoActivities].sort(
      (a, b) => getActivityDateValue(b) - getActivityDateValue(a) || String(b.id).localeCompare(String(a.id))
    );
  }, [photoActivities]);

  const galleryItems = useMemo(
    () => buildGalleryItemsForActivities(orderedPhotos),
    [orderedPhotos]
  );

  useEffect(() => {
    if (!initialFeedLoaded) return;
    if (galleryItems.length >= 12) return;
    if (!hasMoreFeed || isLoading || error) return;
    loadMore();
  }, [error, galleryItems.length, hasMoreFeed, initialFeedLoaded, isLoading, loadMore]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target) return;
    if (!hasMoreFeed || error) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (isLoading) return;
        loadMore();
      },
      { rootMargin: "200px 0px" }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [error, hasMoreFeed, isLoading, loadMore]);

  useEffect(() => {
    let cancelled = false;
    const inFlight = new Set<string>();
    const signThumbs = async (paths: Iterable<string>) => {
      const missing = [...new Set(paths)].filter(path => !signedThumbsRef.current[path] && !inFlight.has(path));
      if (!missing.length) return;
      missing.forEach(path => inFlight.add(path));
      try {
        const urls = await signStorageValues(missing, { primaryBucket: NOTE_STORAGE_BUCKET });
        if (cancelled || !Object.keys(urls).length) return;
        signedThumbsRef.current = { ...signedThumbsRef.current, ...urls };
        setPhotoThumbs(signedThumbsRef.current);
      } catch {
        // Missing thumbnails can be retried on reconnect.
      } finally {
        missing.forEach(path => inFlight.delete(path));
      }
    };
    const retryVisible = () => {
      const visiblePaths = Array.from(gridRef.current?.querySelectorAll<HTMLElement>("[data-photo-path]") ?? [])
        .flatMap(tile => {
          const { top, bottom } = tile.getBoundingClientRect();
          return bottom > 0 && top < window.innerHeight && tile.dataset.photoPath ? [tile.dataset.photoPath] : [];
        });
      void signThumbs(visiblePaths);
    };

    void signThumbs(galleryItems.flatMap(item => {
      const path = item.thumbPath || item.imagePath;
      return path ? [path] : [];
    }));
    window.addEventListener("online", retryVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("online", retryVisible);
    };
  }, [galleryItems]);

  const openViewer = (startIndex: number) => {
    if (galleryItems.length === 0) return;
    const item=galleryItems[startIndex];
    openMemory(item.activity.id,{ids:distinctMemoryIds(galleryItems.map(p=>String(p.activity.id))),photoId:item.photoId||undefined});
  };

  const hasPhotos = galleryItems.length > 0;

  return (
    <div className="min-h-screen bg-movenotes-bg p-2">
      <div className="mt-2">
        <PhotoAllowance gallery />
        {error && <p role="status" className="p-3 text-sm">Could not load photos. <button className="underline" onClick={() => void (error === "append" ? loadMore() : refresh("rebuild"))}>Retry</button></p>}
        {hasPhotos ? (
          <>
            <div ref={gridRef} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryItems.map((item, index) => {
                const path = item.thumbPath || item.imagePath;
                const thumbUrl = path ? photoThumbs[path] : undefined;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => openViewer(index)}
                    data-photo-path={path ?? undefined}
                    className="relative aspect-square overflow-hidden rounded-xl border border-movenotes-border bg-movenotes-surface shadow-sm"
                    aria-label="Open activity photo"
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt="Activity"
                        loading="lazy"
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="h-full w-full bg-movenotes-bg" />
                    )}
                  </button>
                );
              })}
            </div>
            <div ref={loadMoreRef} className="h-6" />
          </>
        ) : (
          initialFeedLoaded && (
            <div className="text-center text-movenotes-muted text-sm py-16">
              Photos from your activities will appear here.
            </div>
          )
        )}
      </div>

      {reader}
    </div>
  );
}
