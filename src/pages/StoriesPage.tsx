import { lazy, Suspense } from "react";

const StoriesCollection = lazy(() => import("../features/stories/StoriesCollection"));

export default function StoriesPage({ userId }: { userId: string }) {
  return <Suspense fallback={<p role="status">Opening Stories…</p>}>
    <StoriesCollection key={userId} owner={userId} />
  </Suspense>;
}
