import { extractPhotoGps } from "../lib/exifGps";
import type { ImageFile } from "../lib/media/getImage";
import {
  compressImage,
  createThumbnail,
  uploadActivityImage,
} from "../services/activityMedia.service";
import { insertActivityPhotos } from "../services/activityPhotos.service";
import { supabase } from "../supabaseClient";
import { profiles } from "../../supabase/functions/_shared/plus";
import { allowance } from "./billing";
import { changed, readStatus, verify } from "./service";

export async function uploadPhotos(
  user: string,
  entry: string,
  files: ImageFile[],
  existing: number,
  replace: boolean,
  progress: (value: number) => void,
  beforeLegacy?: () => Promise<void>,
) {
  let status = await readStatus(user);
  if (
    status.enabled &&
    (!status.checked || Date.now() - Date.parse(status.checked) > 300000)
  ) {
    try {
      status = await verify(user);
    } catch {
      if (!status.active)
        throw Error(
          "Could not verify the photo allowance. Retry or continue without new photos.",
        );
    }
  }
  const enhanced = status.enabled && status.active;
  if (
    status.enabled &&
    allowance(status.count, status.active, files.length, replace ? existing : 0)
      .exceeds
  ) {
    window.dispatchEvent(new Event(changed));
    throw Error("Choose fewer photos or continue without new photos.");
  }
  const form = new FormData();
  form.append("entry", entry);
  form.append("replace", String(replace));
  const locations = [];
  const rows = [];
  for (const file of files) {
    const coords = file.coords ?? (await extractPhotoGps(file));
    const position =
      coords &&
      Math.abs(coords.lat) <= 90 &&
      Math.abs(coords.lng) <= 180 &&
      (Math.abs(coords.lat) > 1e-7 || Math.abs(coords.lng) > 1e-7)
        ? { lat: coords.lat, lng: coords.lng }
        : null;
    locations.push(position);
    const image = await compressImage(
      file,
      enhanced ? profiles.enhanced : profiles.standard,
    );
    const thumbnail = await createThumbnail(file);
    if (status.enabled) {
      form.append("file", image, "photo.jpg");
      form.append("file", thumbnail, "thumb.jpg");
    } else {
      const paths = await uploadActivityImage(user, entry, image, thumbnail);
      rows.push({
        ...paths,
        ...position,
        sortOrder: (replace ? 0 : existing) + rows.length,
      });
    }
    progress(Math.round((80 * locations.length) / files.length));
  }
  if (!status.enabled) {
    await beforeLegacy?.();
    const { error } = await insertActivityPhotos(user, entry, rows);
    if (error) throw error;
    return rows[0];
  }
  form.append("coords", JSON.stringify(locations));
  const { error } = await supabase.functions.invoke("plus", { body: form });
  window.dispatchEvent(new Event(changed));
  if (error) {
    const result = await error.context?.json?.().catch(() => null);
    throw Error(
      result?.message ||
        "Upload could not be verified. Check your photos and retry.",
    );
  }
  // The server already committed the cover together with the photos.
  return null;
}
