import { useEffect, useRef, useState } from 'react';
import { IconMap2, IconMaximize } from '@tabler/icons-react';
import ModalSheet from '../ModalSheet';
import { socialRoute } from '../../services/social.service';
import { sharedSegmentsMapUrl } from '../../lib/sharedActivityRoute';
import type { RoutePoint } from '../../../supabase/functions/_shared/activityRoute';
import { mapboxToken } from '../../lib/mapbox';

export default function SocialRouteMap({activityId,preview=true}:{activityId:string;preview?:boolean}) {
 const target=useRef<HTMLDivElement>(null);
 const [visible,setVisible]=useState(false);
 const [open,setOpen]=useState(false);
 const [segments,setSegments]=useState<RoutePoint[][]|null>(null);
 const [loaded,setLoaded]=useState(false);
 const [failed,setFailed]=useState(false);
 const [retry,setRetry]=useState(0);
 const configured=mapboxToken.startsWith('pk.');
 useEffect(()=>{
  if(!target.current||!configured)return;
  const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'150px'});
  observer.observe(target.current);return()=>observer.disconnect();
 },[configured]);
 useEffect(()=>{
  if(!configured||!(open||(preview&&visible)))return;
  let active=true;
  let controller: AbortController | undefined;
  setLoaded(false);setFailed(false);setSegments(null);
  const load=()=>{
   controller?.abort();
   if(document.visibilityState!=='visible'){setSegments(null);setLoaded(false);return;}
   const request=new AbortController();
   controller=request;
   void socialRoute(activityId,request.signal).then(value=>{
    if(active&&!request.signal.aborted){setSegments(value);setLoaded(true);setFailed(false);}
   }).catch(()=>{
    if(active&&!request.signal.aborted){setSegments(null);setFailed(true);setLoaded(true);}
   });
  };
  load();
  const timer=window.setInterval(load,30_000);
  document.addEventListener('visibilitychange',load);
  return()=>{
   active=false;
   controller?.abort();
   window.clearInterval(timer);
   document.removeEventListener('visibilitychange',load);
  };
 },[activityId,configured,open,preview,visible,retry]);
 if(!configured)return null;
 const image=segments?sharedSegmentsMapUrl(segments):null;
 const retryButton=<button type="button" className="min-h-11 underline" onClick={()=>setRetry(n=>n+1)}>Retry</button>;
 const status=failed ? <>Map unavailable. {retryButton}</>
  : !loaded ? <span role="status">Loading protected map…</span>
  : !image ? "Map unavailable." : null;
 const mapImage=image && !failed && <img src={image} alt="Shared activity map with start and finish hidden"
  loading="lazy" decoding="async" className="w-full rounded-xl object-contain" onError={()=>setFailed(true)}/>;
 return <div ref={target} className="mx-auto w-full max-w-lg pt-2" onClick={event=>event.stopPropagation()}>
  {preview?<div data-route-preview className="relative aspect-[3/2] overflow-hidden rounded-xl bg-movenotes-map shadow-sm">
   <div className="absolute inset-0 flex items-center justify-center [&>img]:h-full">{mapImage}</div>
   {status&&<div className="absolute inset-0 overflow-auto p-3 text-sm text-movenotes-muted">{status}</div>}
   {image&&!failed&&<button type="button" aria-label="Open protected shared map" onClick={()=>setOpen(true)} className="absolute bottom-6 right-2 min-h-11 min-w-11 rounded-full bg-white/85 text-movenotes-primary"><IconMaximize className="mx-auto" size={22}/></button>}
  </div>:<button type="button" onClick={()=>setOpen(true)} className="inline-flex min-h-11 items-center gap-2 text-sm text-movenotes-primary"><IconMap2 size={18}/>View route</button>}
  {open&&<ModalSheet title="Shared activity map" onClose={()=>setOpen(false)} presentation="fullscreen">
   {mapImage}{status&&<p className="p-3 text-sm text-movenotes-muted">{status}</p>}<p className="mt-2 text-xs text-movenotes-muted">Start and finish areas are hidden.</p>
  </ModalSheet>}
 </div>;
}
