import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { IconMap2, IconMaximize } from '@tabler/icons-react';
import { mapboxToken, routeMapUrl } from '../lib/mapbox';
import { loadPolarRoute } from '../services/activityRoute.service';
import { isAlongVisibleRoute, STORY_ROUTE_HEIGHT, STORY_ROUTE_WIDTH, storyRoutePreview } from '../lib/storyRoutePreview';
import { SHARE_ROUTE_HIDE_METRES, sharedRouteSegments, sharedSegmentsMapUrl } from '../lib/sharedActivityRoute';
import { decodeRoute, type RoutePoint } from '../../supabase/functions/_shared/activityRoute';
import RouteMapTrace from './RouteMapTrace';
import ModalSheet from './ModalSheet';

const InteractiveRouteMap = lazy(() => import('./InteractiveRouteMap'));

export default function ActivityRouteMap({ activityId, source, polyline, checkedAt, preview = true, animatePreview = false, maskEndpoints = false, photoMarkers }: {
  activityId: string; source: string; polyline?: string | null; checkedAt?: string | null; preview?: boolean; animatePreview?: boolean; maskEndpoints?: boolean;
  photoMarkers?: { id: string; label: string; url: string; point: RoutePoint; open: () => void }[];
}) {
  const target = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [route, setRoute] = useState(polyline || null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [checked, setChecked] = useState(!!checkedAt && Date.now() - Date.parse(checkedAt) < 86400_000);
  const [failedPreview, setFailedPreview] = useState('');
  const [failedBasemap, setFailedBasemap] = useState('');
  const [loadedBasemap, setLoadedBasemap] = useState('');
  const configured = mapboxToken.startsWith('pk.');

  useEffect(() => {
    setRoute(polyline || null);
    setChecked(!!checkedAt && Date.now() - Date.parse(checkedAt) < 86400_000);
    setBusy(false);
    setError('');
  }, [activityId, polyline, checkedAt]);

  useEffect(() => {
    if (!configured || !target.current || visible) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: '150px' });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [configured, route, source, visible]);

  useEffect(() => {
    let cancelled = false;
    if (!configured || source !== 'polar' || route || checked || !(open || (preview && visible))) return;
    setBusy(true); setError('');
    void loadPolarRoute(activityId).then(value => {
      if (!cancelled) { setRoute(value); setChecked(true); }
    }).catch(() => { if (!cancelled) setError('Could not load the route. Please try again.'); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [activityId, source, configured, route, checked, open, preview, visible, retry]);

  const segments = useMemo(() => maskEndpoints && route ? sharedRouteSegments(route) : undefined, [maskEndpoints, route]);
  const hiddenEndpoints = useMemo(() => {
    const points = maskEndpoints ? decodeRoute(route) : [];
    return points.length > 1 ? [[points[0], points[0]], [points.at(-1)!, points.at(-1)!]] : [];
  }, [maskEndpoints, route]);
  const trace = useMemo(() => preview && animatePreview
    ? storyRoutePreview(route, undefined, undefined, segments) : null, [preview, animatePreview, route, segments]);
  if (!configured || (!route && source !== 'polar')) return null;
  const animated = trace && failedBasemap !== trace.image ? trace : null;
  const image = animated?.image ?? (segments ? sharedSegmentsMapUrl(segments) : routeMapUrl(route));

  const mapFrameClass = 'rounded-xl border border-movenotes-primary/15 bg-movenotes-map shadow-[0_1px_5px_rgba(28,30,33,0.065)]';
  const retryButton = <button type="button" className="min-h-11 underline text-sm" onClick={event => { event.stopPropagation(); setFailedPreview(''); setFailedBasemap(''); setLoadedBasemap(''); setRetry(value => value + 1); }}>Retry map</button>;
  return <div ref={target} className="mt-3" data-swipe-ignore="true" onClick={event => event.stopPropagation()}>
    {preview ? image ? <div data-route-preview className={`relative aspect-video w-full overflow-hidden ${mapFrameClass}`}>
      {visible && failedPreview !== image && <img src={image} alt="Map of your activity route"
        draggable={false} loading="lazy" decoding="async" referrerPolicy="strict-origin-when-cross-origin"
        className="absolute inset-0 h-full w-full object-contain"
        onLoad={animated ? () => setLoadedBasemap(image) : undefined}
        onError={() => animated ? setFailedBasemap(image) : setFailedPreview(image)} />}
      {animated && loadedBasemap === image && <>
        <RouteMapTrace key={animated.path} path={animated.path} />
        {segments && photoMarkers?.filter(marker => isAlongVisibleRoute(marker.point, segments) &&
          !isAlongVisibleRoute(marker.point, hiddenEndpoints, SHARE_ROUTE_HIDE_METRES + 10)).map(marker => {
          const {x,y} = animated.project(marker.point);
          return <button key={marker.id} type="button" aria-label={marker.label} onClick={marker.open}
            className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2"
            style={{ left: `${x / STORY_ROUTE_WIDTH * 100}%`, top: `${y / STORY_ROUTE_HEIGHT * 100}%` }}>
            <img src={marker.url} alt="" className="size-8 rounded-md border-2 border-white object-cover shadow" />
          </button>;
        })}
      </>}
      {failedPreview === image && <div className="absolute inset-0 overflow-auto p-3 pr-16 text-sm text-movenotes-muted">
        <p>Map preview unavailable.</p>{retryButton}
      </div>}
      <button type="button" aria-label="Open fullscreen activity route map" title="Open fullscreen activity route map" onClick={() => setOpen(true)} className="absolute bottom-6 right-2 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/85 text-movenotes-primary shadow-sm hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-movenotes-primary"><IconMaximize size={22} strokeWidth={1.6} aria-hidden="true" /></button>
    </div> : busy ? <p role="status" className="text-xs text-movenotes-muted">Loading route…</p> : null
      : (!checked || !!route) && <button type="button" aria-label="Open fullscreen activity route map" className="inline-flex min-h-11 items-center gap-2 text-sm text-movenotes-primary" onClick={() => setOpen(true)}><IconMap2 size={18}/>View route</button>}
    {preview && route && segments?.length === 0 && <p className="text-sm text-movenotes-muted">No route remains visible after hiding the start and finish.</p>}
    {preview && error && <div role="alert" className="text-sm text-movenotes-muted">{error} {retryButton}</div>}
    {open && <ModalSheet title="Activity route" onClose={() => setOpen(false)} presentation="fullscreen" sheetClassName="mn-route-map-panel">
      {busy ? <p role="status" className="p-4">Loading route…</p> : route ? <Suspense fallback={<p role="status" className="p-4">Loading interactive map…</p>}><InteractiveRouteMap polyline={route} segments={segments} /></Suspense>
        : error ? <div role="alert" className="p-4"><p>{error}</p>{retryButton}</div> : <p className="p-4">No GPS route is available for this activity.</p>}
    </ModalSheet>}
  </div>;
}
