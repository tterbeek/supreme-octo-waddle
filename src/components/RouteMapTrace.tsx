import { useEffect, useRef, useState } from "react";
import { STORY_ROUTE_HEIGHT, STORY_ROUTE_WIDTH } from "../lib/storyRoutePreview";

export default function RouteMapTrace({ path }: { path: string }) {
  const target = useRef<SVGSVGElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!target.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setStarted(true);
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, []);

  return <svg ref={target} aria-hidden="true" focusable="false" className="pointer-events-none absolute inset-0 h-full w-full"
    viewBox={`0 0 ${STORY_ROUTE_WIDTH} ${STORY_ROUTE_HEIGHT}`}>
    <path d={path} pathLength={1} className="mn-route-trace" data-started={started}
      fill="none" stroke="#E48A6C" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
