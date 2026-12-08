import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useHomeFeed } from "../hooks/useHomeFeed";
import { useLayoutChrome } from "../contexts/LayoutChromeContext";
import { useFeedUserId } from "../hooks/useFeedUserId";
import GalleryLightbox from "../components/GalleryLightbox";
import { useGalleryLightbox } from "../hooks/useGalleryLightbox";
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
  const suppressGridTapUntilRef = useRef(0);
  const { setChromeHidden } = useLayoutChrome();
  const [photoThumbs, setPhotoThumbs] = useState<Record<string, string>>({});
  const signedPathsRef = useRef<Set<string>>(new Set());

  const { activities, setActivities, initialFeedLoaded, loadMore, hasMoreFeed, isLoading, error, refresh } =
    useHomeFeed(userId);
  const {openMemory,reader}=useMemoryReader(id=>{void loadMemory(id).then(value=>setActivities(prev=>value?prev.map(a=>a.id===id?value:a):prev.filter(a=>a.id!==id))).catch(()=>{});});
  const {
    open: galleryOpen,
    items: galleryOpenItems,
    activeIndex: galleryActiveIndex,
    signedImages,
    signedThumbs,
    replaceItems,
    closeGallery,
    setActiveIndex,
  } = useGalleryLightbox(NOTE_STORAGE_BUCKET);

  useEffect(() => {
    setChromeHidden(galleryOpen);
    return () => setChromeHidden(false);
  }, [galleryOpen, setChromeHidden]);

  const handleCloseGallery = useCallback(() => {
    closeGallery();
    suppressGridTapUntilRef.current = Date.now() + 400;
  }, [closeGallery]);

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
    if (!galleryOpen) return;
    const activeKey = galleryOpenItems[galleryActiveIndex]?.key ?? null;
    replaceItems(galleryItems, activeKey);
  }, [
    galleryActiveIndex,
    galleryOpen,
    galleryOpenItems,
    galleryItems,
    replaceItems,
  ]);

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
    if (!galleryOpen) return;
    if (!hasMoreFeed || isLoading || error) return;
    if (galleryActiveIndex < galleryOpenItems.length - 3) return;
    loadMore();
  }, [
    error,
    galleryActiveIndex,
    galleryOpen,
    galleryOpenItems.length,
    hasMoreFeed,
    isLoading,
    loadMore,
  ]);

  useEffect(() => {
    let cancelled = false;
    const signThumbs = async () => {
      const paths = Array.from(
        new Set(
          galleryItems
            .map((item) => item.thumbPath || item.imagePath)
            .filter((path): path is string => Boolean(path))
        )
      );
      const unsigned = paths.filter((path) => !signedPathsRef.current.has(path));
      if (unsigned.length === 0) return;

      const urlMap = await signStorageValues(unsigned, {
        primaryBucket: NOTE_STORAGE_BUCKET,
        expiresIn: 86400,
      });
      if (cancelled) return;

      unsigned.forEach((path) => signedPathsRef.current.add(path));
      setPhotoThumbs((prev) => {
        const next = { ...prev };
        galleryItems.forEach((item) => {
          const path = item.thumbPath || item.imagePath;
          if (!path) return;
          const url = urlMap[path];
          if (url) next[item.key] = url;
        });
        return next;
      });
    };

    signThumbs();
    return () => {
      cancelled = true;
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
        {error && <p role="status" className="p-3 text-sm">Could not load photos. <button className="underline" onClick={() => void (error === "append" ? loadMore() : refresh("rebuild"))}>Retry</button></p>}
        {hasPhotos ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryItems.map((item, index) => {
                const thumbUrl = photoThumbs[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      if (Date.now() < suppressGridTapUntilRef.current) return;
                      openViewer(index);
                    }}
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
      <GalleryLightbox
        open={galleryOpen}
        items={galleryOpenItems}
        activeIndex={galleryActiveIndex}
        onActiveIndexChange={setActiveIndex}
        onClose={handleCloseGallery}
        signedImages={signedImages}
        signedThumbs={signedThumbs}
        showDots={false}
      />
    </div>
  );
}
