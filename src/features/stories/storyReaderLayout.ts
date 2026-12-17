export function openingLayout(orientation: "portrait" | "landscape" | undefined, hasImage: boolean, hasCompanion: boolean) {
  if (!hasImage) return "text";
  if (orientation === "portrait") return hasCompanion ? "pair" : "portrait";
  return orientation === "landscape" ? "landscape" : "pending";
}

export function companionPhoto<T>(chapters: { photos: T[] }[], cover: T, identity: (photo: T) => string) {
  const key = identity(cover);
  const own = chapters.find(chapter => chapter.photos.some(photo => identity(photo) === key));
  return own?.photos.find(photo => identity(photo) !== key)
    ?? chapters.find(chapter => chapter !== own && chapter.photos.length > 1)?.photos[0];
}

export type ReaderScene = { photoCount: number; hasNote: boolean; route?: string | null; hasRoute: boolean };

export function planStoryScenes(scenes: ReaderScene[]) {
  const routes = new Set<string>();
  return scenes.map((scene, index) => {
    const repeated = !!scene.route && routes.has(scene.route);
    if (scene.route) routes.add(scene.route);
    const routeOnly = (other?: ReaderScene) => !!other?.hasRoute && !other.photoCount;
    const compactRoute = scene.hasRoute && (repeated || (!scene.photoCount && (scene.hasNote ||
      routeOnly(scenes[index - 1]) || routeOnly(scenes[index + 1]))));
    return { compactRoute };
  });
}
