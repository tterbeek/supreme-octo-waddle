import { openSocialTerms } from "../components/social/SocialTerms";
import { buildCommunityFeed } from '../lib/communityFeed';
import SocialMapConsent from '../components/social/SocialMapConsent';
import FloatingAddButton from '../components/FloatingAddButton';
import ModalSheet from '../components/ModalSheet';
import { useEffect,useLayoutEffect,useRef,useState } from 'react';
import { Link,useLocation,useNavigate,useSearchParams } from 'react-router-dom';
import { IconDotsVertical,IconPlus,IconChevronRight,IconUserPlus,IconUsersGroup } from '@tabler/icons-react';
import FormPage from '../components/forms/FormPage';
import { socialHome,socialFeed,type SocialHome,type SocialActivity,type Challenge } from '../services/social.service';
import { CIRCLE_FILTER } from '../config/social';
import { useFeedUserId } from '../hooks/useFeedUserId';
import { useSocialFeed } from '../hooks/useSocialFeed';
import SocialActivityCard from '../components/social/SocialActivityCard';
import SocialProfileReminder from '../components/social/SocialProfileReminder';
import SocialConversation from '../components/social/SocialConversation';
import OwnSocialComments from '../components/social/OwnSocialComments';
import ChallengeCard from '../components/social/ChallengeCard';
import ChallengePreview from '../components/social/ChallengePreview';
import CommunitySettings from '../components/social/CommunitySettings';
import { SocialRuleSheet,CommunityForm,ChallengeForm } from '../components/social/SocialForms';
import { ruleLabel } from '../lib/social';
import { allowFormNavigation } from '../lib/formLifecycle';

export default function SocialPage() {
 const uid = useFeedUserId();
 return uid ? <ViewerSocialPage key={uid} uid={uid}/> : <SocialLoading/>;
}

function SocialLoading() {
 return <div role="status" className="space-y-3 px-3 py-4">
  <span className="sr-only">Opening Circle and Communities…</span>
  {[0, 1, 2].map(index => <div key={index} aria-hidden="true" className="h-28 rounded-xl border border-movenotes-border/40 bg-movenotes-surface/60"/>)}
 </div>;
}

function ViewerSocialPage({uid}: {uid: string}) {
 const [params] = useSearchParams();
 const audience = params.get('audience') || undefined;
 const [home, setHome] = useState<SocialHome | null>(null);
 const [settings,setSettings]=useState<string|null>(null);
 return <ScopedSocialPage key={audience ?? ''} audience={audience} uid={uid} home={home} setHome={setHome} settings={settings} setSettings={setSettings}/>;
}

function ScopedSocialPage({audience, uid, home, setHome, settings, setSettings}: {
 audience?: string; uid: string; home: SocialHome | null; setHome: (value: SocialHome) => void;
 settings: string|null; setSettings: (value: string|null) => void;
}) {
 const [params,setParams]=useSearchParams();
 const navigate=useNavigate();const [addOpen,setAddOpen]=useState(false);
 const {pathname,search}=useLocation();const configure=params.get('configure')==='true';
 const [ownComments,setOwnComments]=useState(false);const [menuOpen,setMenuOpen]=useState(false);const menu=useRef<HTMLDivElement>(null);const menuButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!menuOpen)return;menu.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus();const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node))setMenuOpen(false);};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenuOpen(false);menuButton.current?.focus();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[menuOpen]);
 const {snapshot, phase, error: feedError, challengeSets, challengeError, revision, accessRevision, refresh, loadMore} = useSocialFeed(audience, setHome);
 const [error,setError]=useState('');
 const [rule,setRule]=useState<string|null>(null);
 const [create,setCreate]=useState(false);
 const [challengeForm,setChallengeForm]=useState(false);
 const [editingChallenge,setEditingChallenge]=useState<Challenge|null>(null);
 const [showAllChallenges,setShowAllChallenges]=useState(false);
 const [consentReady,setConsentReady]=useState(false);
 const [reminderReady,setReminderReady]=useState(false);
 const [mapPrompt,setMapPrompt]=useState(false);
 const [profilePrompt,setProfilePrompt]=useState(false);
 const [opening, setOpening] = useState<'waiting' | 'staged' | 'revealed'>('waiting');
 const extrasReady = consentReady && reminderReady && phase !== 'initial';
 useLayoutEffect(() => {
  if (!snapshot || opening !== 'waiting') return;
  if (extrasReady) setOpening('revealed');
 }, [snapshot, opening, extrasReady]);
 const authorized = !!snapshot;
 useEffect(() => {
  if (!authorized || opening !== 'waiting') return;
  const timer = window.setTimeout(() => setOpening(previous => previous === 'waiting' ? 'staged' : previous), 150);
  return () => window.clearTimeout(timer);
 }, [authorized, opening]);
 const ready = authorized && opening !== 'waiting';
 const showExtras = opening === 'revealed';
 const feed = snapshot?.rows ?? [];
 const more = snapshot?.more ?? false;
 const loadingMore = phase === 'appending';
 const activityId=params.get('activity');
 const selectedAudience=home?.audiences.find(a=>a.id===audience);
 const community=selectedAudience?.community_id;
 const challenges=community ? challengeSets[community] ?? [] : [];
 const challengeIndicators = !audience ? (home?.audiences ?? []).flatMap(a =>
  (challengeSets[a.community_id ?? ''] ?? []).filter(ch=>ch.state==='active'||ch.state==='upcoming')
    .map(challenge=>({audience:a.id,communityName:a.name,challenge}))) : [];
 const hasExtras = mapPrompt || profilePrompt || (phase !== 'initial' && (community || challengeError || challengeIndicators.length > 0));
 const openConversation=(activity:string)=>{const next=new URLSearchParams(params);next.set('activity',activity);next.delete('context');setParams(next,{state:{socialOpened:true}});};
 const closeConversation=()=>{const next=new URLSearchParams(params);next.delete('activity');next.delete('context');setParams(next,{replace:true});};
 const message = error || feedError;
 return <div className="py-3 space-y-5">
  {configure?<FormPage title="Configure Circle & Communities" backTo={`${pathname}${audience?`?audience=${encodeURIComponent(audience)}`:''}`}>
   {message&&<div role="alert" className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border bg-movenotes-surface p-3 text-sm shadow"><p>{message}</p><button className="min-h-11 underline" onClick={()=>{setError('');void refresh();}}>Retry</button></div>}
   {home&&!home.enabled&&<p>The new sharing experience is not enabled in this environment yet.</p>}
   {home?.enabled&&<>
    <Link className="inline-block min-h-11 py-3 underline text-sm" to="/settings/circle">Manage Circle connections</Link>
    <button className="block min-h-11 underline text-sm" onClick={()=>setOwnComments(true)}>Your comments</button>
    <button type="button" className="block min-h-11 underline text-sm" onClick={openSocialTerms}>Social Terms</button>
    <SocialMapConsent editable />
   {home.audiences.map(a=><section key={a.id} className="rounded-xl border p-4 space-y-2">
     <h2 className="font-semibold break-words">{a.name}</h2>
     <p className="text-sm">Sharing here: {ruleLabel(a)} · <button className="min-h-11 underline" onClick={()=>setRule(a.id)}>Change</button></p>
     {a.description&&<p className="text-sm whitespace-pre-wrap break-words">{a.description}</p>}
     {a.community_id&&<button className="min-h-11 underline text-sm" onClick={()=>setSettings(a.community_id)}>Community settings and QR invite</button>}
    </section>)}
   </>}
  </FormPage>:<>
  <header className="flex items-center justify-between gap-3">
   <h1 className="text-2xl font-semibold">Circle &amp; Communities</h1>
   <div className="relative shrink-0" ref={menu} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setMenuOpen(false);}}>
    <button type="button" ref={menuButton} aria-label="Circle and Communities actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(open=>!open)} className="p-3 rounded-full text-gray-500 hover:bg-white/50"><IconDotsVertical size={18}/></button>
    {menuOpen&&<div role="menu" aria-label="Circle and Communities actions" className="absolute right-0 top-full z-20 min-w-40 rounded-xl border border-warm-200 bg-movenotes-bg p-1 shadow-lg">
     <button type="button" role="menuitem" className="w-full rounded-lg px-4 py-3 text-left text-sm hover:bg-white/50" onClick={()=>{setMenuOpen(false);const next=new URLSearchParams(params);next.set('configure','true');setParams(next);}}>Configure</button>
    </div>}
   </div>
  </header>
  {message&&<div role="alert" className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border bg-movenotes-surface p-3 text-sm shadow"><p>{message}</p><button className="min-h-11 underline" onClick={()=>{setError('');void refresh();}}>Retry</button></div>}
  {!home&&!feedError&&<SocialLoading/>}
  {home&&!home.enabled?<p>The new sharing experience is not enabled in this environment yet.</p>:home&&<>
   <nav aria-label="Social feed audience" className="flex flex-wrap items-center gap-2">{[{id:'',name:'All'},{id:CIRCLE_FILTER,name:'Circle'},...(home.audiences||[]).filter(a=>a.kind==='community')].map(a=><button type="button" key={a.id} aria-pressed={(audience||'')===a.id} className={`min-h-11 max-w-full rounded-full border px-4 text-sm [overflow-wrap:anywhere] ${(audience||'')===a.id?'bg-movenotes-primary/15':''}`} onClick={()=>{const next=new URLSearchParams();if(a.id)next.set('audience',a.id);setParams(next);}}>{a.name}</button>)}</nav>
   <div className={showExtras ? 'contents' : 'hidden'}>
    <SocialMapConsent onReady={setConsentReady} onPrompt={setMapPrompt}/>
    <SocialProfileReminder userId={uid} hasCommunity={home.audiences.some(a=>a.kind==='community')} onReady={setReminderReady} onPrompt={setProfilePrompt}/>
   </div>
   {!ready&&!feedError&&<SocialLoading/>}
   {ready&&<>
   {!showExtras&&hasExtras&&<button type="button" className="fixed inset-x-4 bottom-36 z-20 mx-auto min-h-11 w-max max-w-full rounded-full border bg-movenotes-surface px-4 text-sm shadow" onClick={()=>{setOpening('revealed');window.scrollTo(0,0);}}>Show Circle updates</button>}
   {showExtras&&challengeError&&<p role="status" className="text-sm text-movenotes-muted">Some challenges are unavailable. <button className="min-h-11 underline" onClick={()=>void refresh()}>Retry</button></p>}
   {showExtras&&!audience&&challengeIndicators.length>0&&<section aria-label="Community challenges" className="space-y-3">
    <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Challenges</h2>{challengeIndicators.length>1&&<button type="button" aria-expanded={showAllChallenges} onClick={()=>setShowAllChallenges(value=>!value)} className="inline-flex min-h-11 items-center gap-1 text-sm text-movenotes-primary">{showAllChallenges?'Show less':'View all'}<IconChevronRight size={18} aria-hidden="true"/></button>}</div>
    {(showAllChallenges?challengeIndicators:challengeIndicators.slice(0,1)).map(({audience:target,communityName,challenge})=><ChallengePreview key={challenge.id} challenge={challenge} communityName={communityName} onOpen={()=>setParams({audience:target})}/>)}
   </section>}
   {showExtras&&phase!=='initial'&&community&&<section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Our challenges</h2>{selectedAudience?.role!=='member'&&<button type="button" aria-label="Create challenge" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-movenotes-primary px-4 py-2 text-sm text-movenotes-primary" onClick={()=>setChallengeForm(true)}><IconPlus size={20}/><span className="sm:hidden">Create</span><span className="hidden sm:inline">Create challenge</span></button>}</div>
    {!challengeError&&!challenges.some(ch=>ch.state!=='closed')&&<p className="text-sm text-movenotes-muted">{challenges.some(ch=>ch.state==='closed')?'No active challenges.':'No challenges yet.'}</p>}
    {challenges.filter(ch=>ch.state!=='closed').map(ch=><ChallengeCard key={ch.id} challenge={ch} community={community} canManage={selectedAudience?.role!=='member'} onUpdate={()=>setEditingChallenge(ch)} onChanged={refresh}/>)}
   </section>}
   {!feed.length&&(!showExtras||!challenges.some(ch=>ch.state==='closed'))&&<p className="rounded-xl border p-5 text-sm">Nothing shared here yet. Your Journal stays private until you choose to share.</p>}
   <div className="space-y-4">{buildCommunityFeed(feed,showExtras&&community?challenges:[],more).map(entry=>entry.kind==='activity'?<SocialActivityCard key={'activity-'+entry.activity.id} activity={entry.activity} viewerId={uid} onConversation={()=>openConversation(entry.activity.id)}/>:<div data-social-row={'challenge-'+entry.challenge.id} key={'challenge-'+entry.challenge.id}><ChallengeCard challenge={entry.challenge} community={community!} canManage={selectedAudience?.role!=='member'} onUpdate={()=>setEditingChallenge(entry.challenge)} onChanged={refresh}/></div>)}</div>
   {more&&<button className="min-h-11 w-full rounded-full border" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?'Loading…':'Older activities'}</button>}
   </>}
  </>}
  </>}
  {!configure&&home?.enabled&&uid&&<FloatingAddButton onClick={()=>setAddOpen(true)} expanded={addOpen}/>}
  {addOpen&&<ModalSheet title="Add to Circle & Communities" onClose={()=>setAddOpen(false)}>
   <div className="space-y-3">
    <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-warm-200 bg-warm-100 px-4 py-4 text-left shadow-sm" onClick={()=>{setAddOpen(false);navigate('/settings/circle',{state:{circleReturnTo:pathname+search}});}}><IconUserPlus size={24} className="shrink-0 text-movenotes-primary" aria-hidden="true"/><span>Add connection</span></button>
    <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-warm-200 bg-warm-100 px-4 py-4 text-left shadow-sm" onClick={()=>{setAddOpen(false);setCreate(true);}}><IconUsersGroup size={24} className="shrink-0 text-movenotes-primary" aria-hidden="true"/><span>Create Community</span></button>
   </div>
  </ModalSheet>}
  {ownComments&&<OwnSocialComments onClose={()=>setOwnComments(false)}/>}
  {rule&&home?.audiences.find(a=>a.id===rule)&&<SocialRuleSheet audience={home.audiences.find(a=>a.id===rule)!} onClose={()=>setRule(null)} onSaved={refresh}/>}
  {create&&<CommunityForm onClose={()=>setCreate(false)} onSaved={id=>{refresh();void socialHome().then(h=>{setHome(h);const a=h.audiences.find(a=>a.community_id===id);if(a)allowFormNavigation(()=>setParams({audience:a.id}));setSettings(id);}).catch(e=>setError(e.message));}}/>}
  {settings&&<CommunitySettings id={settings} onClose={()=>setSettings(null)} onChanged={refresh}/>}
  {editingChallenge&&community&&<ChallengeForm community={community} challenge={editingChallenge} onClose={()=>setEditingChallenge(null)} onSaved={refresh}/>}
  {challengeForm&&community&&<ChallengeForm community={community} onClose={()=>setChallengeForm(false)} onSaved={refresh}/>}
  {activityId&&<SocialDetail key={`${activityId}:${accessRevision}`} activityId={activityId} revision={revision}
   moderationCommunity={community&&selectedAudience&&selectedAudience.role!=='member'?{id:community,name:selectedAudience.name}:undefined}
   viewerId={uid} onClose={closeConversation} onChanged={refresh}/>}
 </div>;
}

function SocialDetail({activityId, revision, ...props}: {
 activityId: string; revision: number; moderationCommunity?: {id: string; name: string};
 viewerId: string; onClose: () => void; onChanged: () => void;
}) {
 const [detail, setDetail] = useState<SocialActivity | null>(null);
 const [unavailable, setUnavailable] = useState(false);
 useEffect(() => {
  let current = true;
  void socialFeed(undefined, undefined, activityId).then(([row]) => {
   if (current) { setDetail(row ?? null); setUnavailable(!row); }
  }).catch(() => {
   if (current) { setDetail(null); setUnavailable(true); }
  });
  return () => { current = false; };
 }, [activityId, revision]);
 if (detail) return <SocialConversation activity={detail} {...props}/>;
 if (unavailable) return <ModalSheet title="Shared activity unavailable" onClose={props.onClose}>
  <p>Access to this activity may have changed.</p>
 </ModalSheet>;
 return null;
}
