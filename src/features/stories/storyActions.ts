import { createContext, useContext } from "react";
import type { GalleryItem } from "../../lib/photos";
import type { StoryReference } from "./storyService";

export const StoryActionsContext = createContext<((reference: StoryReference, layerDepth?: number) => void) | null>(null);
export const useStoryActions = () => useContext(StoryActionsContext);

export function galleryStoryReference(item: GalleryItem | undefined): StoryReference | null {
  if (!item?.photoId || typeof item.activity?.id !== "string") return null;
  if (!item.photoId.startsWith("legacy-")) return { kind: "photo", source_id: item.photoId };
  const path = item.imagePath || item.thumbPath;
  return path ? { kind: "legacy_photo", source_id: item.activity.id, legacy_path: path } : null;
}
