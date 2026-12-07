import { ACTIVITY_TYPES } from "../../src/config/activityTypes";
import { generateImportedActivityTitle } from "../../supabase/functions/_shared/importedActivityTitle.ts";
import type { Sample } from "./recording-service";

/** Use the imported-workout title rules for locally recorded activities too. */
export async function generateRecordingTitle(
  activityType: string,
  startedAt: number,
  points: Sample[],
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
) {
  const isDance = activityType === "dance";
  const providerTitle = ACTIVITY_TYPES[activityType]?.label ?? activityType;
  const title = await generateImportedActivityTitle({
    activityType: isDance ? "other" : activityType,
    startedAt: new Date(startedAt).toISOString(),
    timezone,
    providerTitle,
    genericTitles: isDance ? [providerTitle] : undefined,
    route: points.map(([lat, lng]) => ({ lat, lng })),
  });

  // Dance was added after the shared imported-title type labels. Keep its time
  // bucket from the shared generator while using the app's activity name.
  return isDance ? title.replace(/activity$/, "dance") : title;
}
