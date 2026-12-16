import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { usePlus } from "../../plus/context";
import { StoryActionsContext } from "./storyActions";
import type { StoryReference } from "./storyService";

const AddStorySheet = lazy(() => import("./AddStorySheet"));

export default function StoryActionsProvider({ userId, children }: { userId?: string; children: ReactNode }) {
  const { status } = usePlus();
  const [target, setTarget] = useState<{ reference: StoryReference; depth: number }>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  const enabled = !!userId && status?.user === userId && status.enabled && status.active;
  return <StoryActionsContext.Provider value={enabled ? (reference, depth = 40) => { setNotice(""); setTarget({ reference, depth }); } : null}>
    {children}
    {enabled && target && userId && <Suspense fallback={<p role="status" className="sr-only">Opening Stories…</p>}>
      <AddStorySheet owner={userId} reference={target.reference} depth={target.depth} close={() => setTarget(undefined)}
        done={() => { setTarget(undefined); setNotice("Added to Story"); }} />
    </Suspense>}
    {notice && <div role="status" className="fixed bottom-24 left-1/2 z-[2200] flex -translate-x-1/2 items-center gap-2 rounded-full border border-movenotes-border bg-movenotes-surface px-4 shadow">
      {notice}<button className="min-h-11 px-2" aria-label="Dismiss confirmation" onClick={() => setNotice("")}>×</button>
    </div>}
  </StoryActionsContext.Provider>;
}
