import AddToStoryIcon from "../features/stories/AddToStoryIcon";
import { MoreHorizontal } from "lucide-react";
import { useStoryActions } from "../features/stories/storyActions";
import { ACTIVITY_TYPES } from '../config/activityTypes';
import { getActivityPhotos } from '../lib/photos';
import type { MemoryActivity } from '../services/memories.service';

export default function MemoryActivityPreview({ activity, urls, onOpen }: {
  activity: MemoryActivity; urls: Record<string,string>; onOpen: () => void;
}) {
  const addToStory = useStoryActions();
  const config=ACTIVITY_TYPES[activity.type]||ACTIVITY_TYPES.other;
  const photo=getActivityPhotos(activity)[0];
  const path=photo?.thumb_path||photo?.image_path;
  return <div className="relative"><button type="button" className={`w-full text-left rounded-2xl border border-movenotes-border bg-movenotes-surface p-4 flex gap-4 ${addToStory ? "pr-14" : ""}`} onClick={onOpen}>
    <div className="w-16 h-20 shrink-0 rounded-lg overflow-hidden bg-movenotes-bg flex items-center justify-center">
      {path&&urls[path]?<img src={urls[path]} alt="" className="w-full h-full object-cover" loading="lazy" onError={e=>{e.currentTarget.style.display='none';}}/>:<config.Icon size={28}/>}
    </div>
    <div className="min-w-0"><p className="text-xs text-movenotes-muted">{activity.date} · {config.label}</p>
      <h4 className="font-semibold break-words">{activity.title||config.label}</h4>
      {activity.notes&&<p className="text-sm line-clamp-2 whitespace-pre-wrap mt-1">{activity.notes}</p>}
    </div>
  </button>
    {addToStory && <details className="absolute right-2 top-2">
      <summary className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full" aria-label="Memory actions"><MoreHorizontal size={18} aria-hidden /></summary>
      <button type="button" className="absolute right-0 z-10 min-h-11 whitespace-nowrap rounded-lg border border-movenotes-border bg-movenotes-surface px-3 text-sm shadow"
        onClick={event => {
          const menu = event.currentTarget.closest("details");
          menu?.removeAttribute("open");
          menu?.querySelector("summary")?.focus();
          addToStory({ kind: "activity", source_id: activity.id });
        }}><AddToStoryIcon />Add to Story</button>
    </details>}
  </div>;
}
