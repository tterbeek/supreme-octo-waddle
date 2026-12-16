import type { ObservationActivity, ObservationChoice, ObservationKind } from "./storyObservations";
import { ACTIVITY_TYPES } from "../../config/activityTypes";
import type { Json } from "../../database.types";
import { getActivityPhotos } from "../../lib/photos";
import { supabase } from "../../supabaseClient";

const activitySelection = "id,date,created_at,type,title,notes,distance_km,duration_min,effort,feeling_during,feeling_after,source,external_source,route_polyline,route_checked_at,note_image_url,note_thumb_image_url,photos:activity_photos(id,image_path,thumb_path,sort_order,created_at,lat,lng),activity_equipment(equipment:equipment_id(id,name))";
const journalSelection = "id,text,created_at";

export type MemoryPresentation = {
  excludedPhotos?: string[];
  includedPhotos?: string[];
  hideNote?: boolean;
  hideRoute?: boolean;
  hideMetrics?: boolean;
  commentary?: string;
  observation?: ObservationChoice;
  dismissedObservations?: ObservationKind[];
};

export type StoryReference = {
  kind: "activity" | "photo" | "legacy_photo" | "journal";
  source_id: string;
  legacy_path?: string;
  presentation?: MemoryPresentation;
};
export type CoverPosition = { x: number; y: number };
export type StoryCoverReference = StoryReference & { position?: CoverPosition };

export const centeredCover: CoverPosition = { x: 50, y: 50 };

export type Story = {
  id: string;
  title: string;
  introduction: string;
  updated_at?: string;
  starts_on: string | null;
  ends_on: string | null;
  cover: StoryCoverReference | null;
  items: StoryReference[];
};
type Activity = ObservationActivity & { title: string | null; source: string | null; external_source: string | null; route_polyline: string | null; route_checked_at: string | null };

export type StorySource = {
  reference: StoryReference;
  title: string;
  date: string;
  image?: string;
  thumb?: string;
  coordinates?: [number, number];
  text?: string;
  activity?: Activity;
  parent?: Activity;
  photos?: StorySource[];
};

export const storyKey = ({ kind, source_id, legacy_path }: StoryReference) => JSON.stringify([kind, source_id, legacy_path ?? null]);
export const isStoryPhoto = ({ kind }: StoryReference) => kind === "photo" || kind === "legacy_photo";
export const STORY_PAGE_SIZE = 20;
export const PICKER_PAGE_SIZE = 15;

type ActivityWithPhotos = Activity & { note_image_url: string | null; note_thumb_image_url: string | null; photos: { id: string; lat: number | null; lng: number | null }[] };

function activitySources(activity: ActivityWithPhotos): StorySource[] {
  const title = activity.title || ACTIVITY_TYPES[activity.type]?.label || "Activity";
  const photos = getActivityPhotos(activity);
  const albumPhotos = photos.flatMap((photo, index): StorySource[] => {
    const path = photo.image_path || photo.thumb_path;
    if (!path) return [];
    const reference: StoryReference = activity.photos.length
      ? { kind: "photo", source_id: photo.id }
      : { kind: "legacy_photo", source_id: activity.id, legacy_path: path };
    const stored = activity.photos.find(entry => entry.id === photo.id);
    const coordinates: [number, number] | undefined = stored?.lat != null && stored.lng != null ? [stored.lat, stored.lng] : undefined;
    return [{ reference, coordinates, parent: activity, title: `Photo ${index + 1} · ${title}`, date: activity.date, image: path, thumb: photo.thumb_path || path }];
  });
  return [
    { reference: { kind: "activity", source_id: activity.id }, title, date: activity.date, activity, photos: albumPhotos },
    ...albumPhotos,
  ];
}

const journalSource = (entry: { id: string; text: string; created_at: string }): StorySource => ({
  reference: { kind: "journal", source_id: entry.id },
  title: entry.text.trim().slice(0, 100) || "Journal entry",
  date: entry.created_at,
  text: entry.text,
});

export async function listStories(offset: number) {
  const { data, error } = await supabase.rpc("memory_story_list", { p_offset: offset });
  if (error) throw error;
  return data as unknown as Story[];
}

export async function allStories() {
  const result: Story[] = [];
  for (let offset = 0;; offset += STORY_PAGE_SIZE) {
    const page = await listStories(offset);
    result.push(...page);
    if (page.length < STORY_PAGE_SIZE) return result;
  }
}

export async function saveStory(story: Story) {
  const { error } = await supabase.rpc("save_memory_album", {
    p_id: story.id,
    p_title: story.title,
    p_introduction: story.introduction,
    p_starts_on: story.starts_on,
    p_ends_on: story.ends_on,
    p_cover: story.cover as Json,
    p_items: story.items as Json,
    p_expected_updated_at: story.updated_at ?? null,
  });
  if (error) throw error;
}

export async function deleteStory(id: string) {
  const { error } = await supabase.rpc("delete_memory_story", { p_id: id });
  if (error) throw error;
}

export async function appendStoryItem(story: string, reference: StoryReference) {
  const { data, error } = await supabase.rpc("append_memory_story_item", { p_story: story, p_item: reference as Json });
  if (error) throw error;
  return data;
}

export const photoIdentity = (reference: StoryReference) => reference.legacy_path ?? reference.source_id;

export function selectedStoryPhotos(source: StorySource, presentation?: MemoryPresentation) {
  return (source.photos ?? []).filter(photo => {
    const id = photoIdentity(photo.reference);
    const matches = (selection?: string[]) => !!selection?.some(identity => identity === id || identity === photo.image);
    return !matches(presentation?.excludedPhotos) && (!presentation?.includedPhotos || matches(presentation.includedPhotos));
  });
}

export function albumMemories(items: StoryReference[], sources: Map<string, StorySource>) {
  const activities = new Map(items.filter(item => item.kind === "activity").map(item => [item.source_id, item]));
  return items.flatMap(reference => {
    const source = sources.get(storyKey(reference));
    if (!source) return [];
    const parent = source.parent && activities.get(source.parent.id);
    // Standalone selections already included in a full memory only appear once.
    if (parent) {
      const currentPhoto = sources.get(storyKey(parent))?.photos?.find(photo => photo.image === source.image);
      if (currentPhoto && selectedStoryPhotos(sources.get(storyKey(parent))!, parent.presentation).some(photo => photo.image === source.image)) return [];
    }
    const photos = selectedStoryPhotos(source, reference.presentation);
    return [{ reference, source, photos }];
  });
}

export type StoryComposition = {
  source: StorySource;
  photos: StorySource[];
  presentation: MemoryPresentation;
  commentary: string[];
};

export function storyCompositions(items: StoryReference[], sources: Map<string, StorySource>) {
  const result = new Map<string, StoryComposition>();
  for (const reference of items) {
    const source = sources.get(storyKey(reference));
    if (!source) continue;
    const photos = selectedStoryPhotos(source, reference.presentation);
    const activity = source.activity ?? source.parent;
    const key = activity ? `activity:${activity.id}` : storyKey(reference);
    const existing = result.get(key);
    const options = reference.presentation ?? {};
    const included = source.image ? [source] : photos;
    const commentary = options.commentary?.trim() ? [options.commentary] : [];
    if (!existing) {
      result.set(key, {
        source, photos: [...included],
        presentation: { ...options, hideMetrics: options.hideMetrics ?? !source.activity },
        commentary,
      });
      continue;
    }
    for (const photo of included) {
      if (!existing.photos.some(item => item.image === photo.image)) existing.photos.push(photo);
    }
    if (source.activity) {
      existing.source = source;
      existing.presentation = options;
    } else if (!existing.source.activity) {
      existing.presentation = {
        hideNote: existing.presentation.hideNote && options.hideNote,
        hideRoute: existing.presentation.hideRoute && options.hideRoute,
        hideMetrics: existing.presentation.hideMetrics && options.hideMetrics !== false,
      };
    }
    existing.commentary.push(...commentary);
  }
  return [...result.entries()];
}

export async function storyChoices(owner: string, kind: "activity" | "journal", offset: number,
  filters?: { from: string; to: string; type: string }) {
  const end = offset + PICKER_PAGE_SIZE - 1;
  if (kind === "journal") {
    let query = supabase.from("journal_entries").select(journalSelection).eq("user_id", owner).eq("entry_type", "journal_note");
    if (filters?.from) query = query.gte("created_at", `${filters.from}T00:00:00`);
    if (filters?.to) query = query.lte("created_at", `${filters.to}T23:59:59.999999`);
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, end);
    if (error) throw error;
    return { choices: data.map(journalSource), more: data.length === PICKER_PAGE_SIZE };
  }
  let query = supabase.from("activities").select(activitySelection).eq("user_id", owner);
  if (filters?.from) query = query.gte("date", filters.from);
  if (filters?.to) query = query.lte("date", filters.to);
  if (filters?.type) query = query.eq("type", filters.type);
  const { data, error } = await query.order("date", { ascending: false }).order("id", { ascending: false }).range(offset, end);
  if (error) throw error;
  return { choices: data.flatMap(activitySources), more: data.length === PICKER_PAGE_SIZE };
}

function batches<T>(items: T[], size: number) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

export async function resolveStorySources(owner: string, references: StoryReference[]) {
  const directIds = [...new Set(references.filter(ref => ref.kind === "activity" || ref.kind === "legacy_photo").map(ref => ref.source_id))];
  const photoIds = [...new Set(references.filter(ref => ref.kind === "photo").map(ref => ref.source_id))];
  const journalIds = [...new Set(references.filter(ref => ref.kind === "journal").map(ref => ref.source_id))];
  const [photoParents, journals] = await Promise.all([
    Promise.all(batches(photoIds, 50).map(async ids => {
      const { data, error } = await supabase.from("activity_photos").select("activity_id").eq("user_id", owner).in("id", ids);
      if (error) throw error;
      return data.map(photo => photo.activity_id);
    })),
    Promise.all(batches(journalIds, 50).map(async ids => {
      const { data, error } = await supabase.from("journal_entries").select(journalSelection)
        .eq("user_id", owner).eq("entry_type", "journal_note").in("id", ids);
      if (error) throw error;
      return data.map(journalSource);
    })),
  ]);
  const legacyByActivity = new Map<string, StoryReference[]>();
  for (const reference of references) {
    if (reference.kind !== "legacy_photo") continue;
    const matches = legacyByActivity.get(reference.source_id) ?? [];
    matches.push(reference);
    legacyByActivity.set(reference.source_id, matches);
  }
  const activities = await Promise.all(batches([...new Set([...directIds, ...photoParents.flat()])], 50).map(async ids => {
    const { data, error } = await supabase.from("activities").select(activitySelection).eq("user_id", owner).in("id", ids);
    if (error) throw error;
    return data.flatMap(activity => {
      const sources = activitySources(activity);
      // Plus may move a legacy image into an activity_photos row when adding more photos.
      for (const reference of legacyByActivity.get(activity.id) ?? []) {
        const promoted = sources.find(source => source.reference.kind === "photo" && source.image === reference.legacy_path);
        if (promoted) sources.push({ ...promoted, reference });
      }
      return sources;
    });
  }));
  const requested = new Set(references.map(storyKey));
  return new Map([...activities.flat(), ...journals.flat()]
    .filter(source => requested.has(storyKey(source.reference)))
    .map(source => [storyKey(source.reference), source]));
}

export function formatStoryDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value.length === 10 ? `${value}T12:00:00` : value));
}


const observationColumns = "id,type,date,distance_km,duration_min,effort";

function comparisonActivity(row: Pick<ObservationActivity, "id" | "type" | "date" | "distance_km" | "duration_min" | "effort">): ObservationActivity {
  return { ...row, notes: null, feeling_during: null, feeling_after: null };
}

export async function observationHistory(owner: string, types: string[], before: string) {
  const { data, error } = await supabase.from("activities").select(observationColumns)
    .eq("user_id", owner).in("type", types).lt("date", before)
    .not("effort", "is", null).order("date", { ascending: false }).order("id").limit(250);
  if (error) throw error;
  return data.map(comparisonActivity);
}

export async function observationEvidence(owner: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await Promise.all(batches(ids, 50).map(async batch => {
    const { data, error } = await supabase.from("activities").select(observationColumns).eq("user_id", owner).in("id", batch);
    if (error) throw error;
    return data.map(comparisonActivity);
  }));
  return rows.flat();
}
