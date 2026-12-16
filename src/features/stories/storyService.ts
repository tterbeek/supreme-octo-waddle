import { ACTIVITY_TYPES } from "../../config/activityTypes";
import type { Json } from "../../database.types";
import { getActivityPhotos } from "../../lib/photos";
import { supabase } from "../../supabaseClient";

const activitySelection = "id,date,created_at,type,title,notes,distance_km,duration_min,source,route_polyline,route_checked_at,note_image_url,note_thumb_image_url,photos:activity_photos(id,image_path,thumb_path,sort_order,created_at)";
const journalSelection = "id,text,created_at";

export type StoryReference = {
  kind: "activity" | "photo" | "legacy_photo" | "journal";
  source_id: string;
  legacy_path?: string;
};
export type Story = {
  id: string;
  title: string;
  introduction: string;
  starts_on: string | null;
  ends_on: string | null;
  cover: StoryReference | null;
  items: StoryReference[];
};
type Activity = { id: string; date: string; type: string; title: string | null; notes: string | null; distance_km: number | null; duration_min: number | null; source: string | null; route_polyline: string | null; route_checked_at: string | null };
export type StorySource = {
  reference: StoryReference;
  title: string;
  date: string;
  image?: string;
  thumb?: string;
  text?: string;
  activity?: Activity;
};

export const storyKey = ({ kind, source_id, legacy_path }: StoryReference) => JSON.stringify([kind, source_id, legacy_path ?? null]);
export const isStoryPhoto = ({ kind }: StoryReference) => kind === "photo" || kind === "legacy_photo";
export const STORY_PAGE_SIZE = 20;
export const PICKER_PAGE_SIZE = 15;

type ActivityWithPhotos = Activity & { note_image_url: string | null; note_thumb_image_url: string | null; photos: unknown[] };

function activitySources(activity: ActivityWithPhotos): StorySource[] {
  const title = activity.title || ACTIVITY_TYPES[activity.type]?.label || "Activity";
  const photos = getActivityPhotos(activity);
  return [
    { reference: { kind: "activity", source_id: activity.id }, title, date: activity.date, activity },
    ...photos.flatMap((photo, index): StorySource[] => {
      const path = photo.image_path || photo.thumb_path;
      if (!path) return [];
      const reference: StoryReference = activity.photos.length
        ? { kind: "photo", source_id: photo.id }
        : { kind: "legacy_photo", source_id: activity.id, legacy_path: path };
      return [{ reference, title: `Photo ${index + 1} · ${title}`, date: activity.date, image: path, thumb: photo.thumb_path || path }];
    }),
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

export async function saveStory(story: Story) {
  const { error } = await supabase.rpc("save_memory_story", {
    p_id: story.id,
    p_title: story.title,
    p_introduction: story.introduction,
    p_starts_on: story.starts_on,
    p_ends_on: story.ends_on,
    p_cover: story.cover as Json,
    p_items: story.items as Json,
  });
  if (error) throw error;
}

export async function deleteStory(id: string) {
  const { error } = await supabase.rpc("delete_memory_story", { p_id: id });
  if (error) throw error;
}

export async function storyChoices(owner: string, kind: "activity" | "journal", offset: number) {
  const end = offset + PICKER_PAGE_SIZE - 1;
  if (kind === "journal") {
    const { data, error } = await supabase.from("journal_entries").select(journalSelection)
      .eq("user_id", owner).eq("entry_type", "journal_note")
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, end);
    if (error) throw error;
    return { choices: data.map(journalSource), more: data.length === PICKER_PAGE_SIZE };
  }
  const { data, error } = await supabase.from("activities").select(activitySelection).eq("user_id", owner)
    .order("date", { ascending: false }).order("id", { ascending: false }).range(offset, end);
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
