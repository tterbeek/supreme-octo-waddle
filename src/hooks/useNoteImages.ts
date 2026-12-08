import { useEffect, useMemo, useState } from "react";
import { getActivityPhotos, notePreviewKey } from "../lib/photos";
import { signStorageValues } from "../services/storage.service";

type Preview = { key: string; preferred: string; original: string | null };
const FIRST_BATCH = 4;
const BATCH_SIZE = 20;

export function useNoteImages(bucket: string, activities: any[], enabled = true) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const previews = useMemo(() => {
    const byKey = new Map<string, Preview>();
    for (const activity of activities) {
      const photo = getActivityPhotos(activity)[0];
      if (!photo) continue;
      const preferred = photo.thumb_path || photo.image_path;
      if (!preferred) continue;
      const key = notePreviewKey(photo.thumb_path, photo.image_path);
      byKey.set(key, { key, preferred, original: photo.image_path });
    }
    return [...byKey.values()];
  }, [activities]);

  useEffect(() => {
    if (!enabled || !previews.length) return;
    let cancelled = false;
    const sign = async (paths: string[]) => signStorageValues(paths, { primaryBucket: bucket }).catch(() => ({} as Record<string, string>));

    async function batch(items: Preview[]) {
      const signed = await sign(items.map(item => item.preferred));
      if (cancelled) return;
      const found = Object.fromEntries(items.filter(item => signed[item.preferred]).map(item => [item.key, signed[item.preferred]]));
      if (Object.keys(found).length) setUrls(previous => ({ ...previous, ...found }));

      const missing = items.filter(item => !signed[item.preferred]);
      if (!missing.length) return;
      const fallbackPaths = missing.flatMap(({ preferred, original }) => original && original !== preferred ? [original] : []);
      const fallback = fallbackPaths.length ? await sign(fallbackPaths) : {};
      if (!cancelled) setUrls(previous => ({
        ...previous,
        ...Object.fromEntries(missing.map(item => [item.key, (item.original && fallback[item.original]) || ""])),
      }));
    }

    void (async () => {
      await batch(previews.slice(0, FIRST_BATCH));
      for (let index = FIRST_BATCH; index < previews.length && !cancelled; index += BATCH_SIZE) {
        await batch(previews.slice(index, index + BATCH_SIZE));
      }
    })();
    return () => { cancelled = true; };
  }, [bucket, enabled, previews]);

  return urls;
}
