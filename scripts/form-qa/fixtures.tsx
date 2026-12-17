import { fakeWeatherProvider } from "../../supabase/functions/_shared/activityWeather";
import { useStoryActions } from "../../src/features/stories/storyActions";
import StoryActionsProvider from "../../src/features/stories/StoryActionsProvider";
import JournalEntryCard from "../../src/components/JournalEntryCard";
import StoriesPage from "../../src/pages/StoriesPage";
import { PlusContext } from "../../src/plus/context";
import DeleteAccountPage from "../../src/pages/DeleteAccountPage";
import SocialTermsPrompt from "../../src/components/social/SocialTerms";
import AdminSocialReports from "../../src/components/social/AdminSocialReports";
import { curatedJourneys,journeyPosition } from '../../src/lib/curatedJourneys';
import CuratedJourneyDetails from '../../src/components/journeys/CuratedJourneyDetails';
import ModalSheet from '../../src/components/ModalSheet';
import { ChallengeForm } from '../../src/components/social/SocialForms';
import JourneyDetails from '../../src/components/social/JourneyDetails';
import { JOURNEY_POLICY, calculateJourneyContribution } from '../../supabase/functions/_shared/journeyDistance';
import { AdminRoute } from "../../src/components/AdminRoute";
import EmailChangePage from "../../src/pages/EmailChangePage";
import SwipeActions from "../../src/components/SwipeActions";
import PullToRefresh from "../../src/components/PullToRefresh";
import { syncPolarIfStale, POLAR_PULL_COOLDOWN_MS } from "../../src/services/polar.service";
import { useActivityImports } from "../../src/hooks/useActivityImports";
import ImportingActivityCard from "../../src/components/ImportingActivityCard";
// Dev-only fictional fixtures. Not imported by the app or included in dist.
import { useState } from "react";
import RecentActivityCard from "../../src/components/RecentActivityCard";
import { encodeRoute } from "../../supabase/functions/_shared/activityRoute";
import TrendsTab from "../../src/components/stats/TrendsTab";
import { useActivityTrends, type TrendPeriod } from "../../src/hooks/useActivityTrends";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../src/supabaseClient";
import { UnitContext } from "../../src/contexts/UnitContext";
import FormNavigationGuard from "../../src/components/forms/FormNavigationGuard";
import { allowFormNavigation } from "../../src/lib/formLifecycle";
import AddActivityForm from "../../src/features/activities/AddActivityForm";
import EditActivityModal from "../../src/features/activities/EditActivityModal";
import AddNoteModal from "../../src/components/AddNoteModal";
import JournalEntryModal from "../../src/components/JournalEntryModal";
import AddPresetModal from "../../src/features/presets/AddPresetModal";
import EditPresetModal from "../../src/features/presets/EditPresetModal";
import AddPresetPage from "../../src/pages/AddPresetPage";
import EquipmentFormSheet from "../../src/components/EquipmentFormSheet";
import EquipmentDialog from "../../src/components/EquipmentDialog";
import ManageEquipmentPage from "../../src/pages/ManageEquipmentPage";
import AddGoalModal from "../../src/components/AddGoalModal";
import EditGoalModal from "../../src/components/EditGoalModal";
import DirectionAddModal from "../../src/components/DirectionAddModal";
import GoalDirectionSheet from "../../src/components/GoalDirectionSheet";
import MicroAdjustmentCreateModal from "../../src/components/MicroAdjustmentCreateModal";
import TinyTweakStrip from "../../src/components/TinyTweakStrip";
import WeeklyCompanionCard from "../../src/components/WeeklyCompanionCard";
import CompanionSettings from "../../src/components/CompanionSettings";
import AdminWeeklyCompanion from "../../src/components/AdminWeeklyCompanion";
import SettingsPage from "../../src/pages/SettingsPage";
import ActivityPreferencesPage from "../../src/pages/ActivityPreferencesPage";
import ManageCirclePage from "../../src/pages/ManageCirclePage";
import ProfileSettingsPage from "../../src/pages/ProfileSettingsPage";
import CircleInvitePage from "../../src/pages/CircleInvitePage";
import ConnectionsPage from "../../src/pages/ConnectionsPage";
import PolarCallbackPage from "../../src/pages/PolarCallbackPage";
import StravaCallbackPage from "../../src/pages/StravaCallbackPage";
import Login from "../../src/pages/Login";
import Signup from "../../src/pages/Signup";
import { EmptyJournal, Welcome } from "../../src/features/onboarding/StartMovement";
import { DiscoveryHint } from "../../src/features/onboarding/DiscoveryHint";
import AddBottomSheet from "../../src/components/AddBottomSheet";
import { SelectActivityTypeModal } from "../../src/components/SelectActivityTypeModal";
import Sidebar from "../../src/components/Sidebar";
import GalleryLightbox from "../../src/components/GalleryLightbox";
import ActivityImageSheet from "../../src/components/ActivityImageSheet";
import { previousCompletedWeek } from '../../supabase/functions/_shared/companion';
import Home from '../../src/pages/Home';
import SocialPage from '../../src/pages/SocialPage';
import CommunityJoinPage from '../../src/pages/CommunityJoinPage';
import ActivitySharingSheet from '../../src/components/social/ActivitySharingSheet';
import MemoriesPage from '../../src/pages/MemoriesPage';
import MemoryReader from '../../src/components/MemoryReader';
import CalendarPage from '../../src/pages/CalendarPage';
import PhotosPage from '../../src/pages/PhotosPage';
import Layout from '../../src/components/Layout';
import "../../src/index.css";

const qa = (window as any).formQA = { fail: false, delay: 0, writes: [], invocations: [], saved: 0, closed: 0, case: "", network: [], select: (_name: string) => {} };
const originalFetch = window.fetch;
window.fetch = (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes("supabase") || url.includes(":54321")) { qa.network.push(url); return Promise.reject(new Error("QA blocks all Supabase network requests")); }
  return originalFetch(input, init);
};
const user = { id: "fictional-owner", email: "fictional@example.invalid", email_confirmed_at: "2026-10-01" };
const socialAudiences:any[]=[{id:'circle-owner',kind:'circle',name:'Circle',community_id:null,role:null,mode:'manual',types:[]},{id:'audience-community',kind:'community',name:'Brussels Runners',community_id:'community-one',role:'owner',mode:'manual',types:[],description:'A closed group for gentle movement.'}];
const socialSharing:any={private:false,public_note:'',legacy_photo:false,has_legacy_photo:false,photos:[],audiences:[{id:'circle-owner',name:'Circle',shared:false},{id:'audience-community',name:'Brussels Runners',shared:false}]};
const socialRows:any[]=[{id:'social-activity',date:'2026-10-25',shared_at:'2026-10-25T09:00:00Z',author_id:'fictional-friend',author:'Fictional friend',title:'A morning walk',type:'walk',distance_km:4,duration_min:45,public_note:'Some shared words.',photos:[],contexts:[{id:'circle-context',audience:'circle-owner',kind:'circle',community:null,name:'Circle'},{id:'community-context',audience:'audience-community',kind:'community',community:'community-one',name:'Brussels Runners'}]}];
const socialComments:any={'social-activity':[{id:'thread-comment',author_id:'fictional-friend',author:'Fictional friend',body:'One shared conversation',created_at:'2026-10-25T09:00:00Z',can_delete:false,has_avatar:true}]};
const socialReactions:Record<string,string|null>={};const fixtureChallenges:any[]=[];
qa.setCuratedDemo=(slug='weekend-in-paris',total=200,state='active')=>{const t=curatedJourneys.find(t=>t.slug===slug)!;fixtureChallenges.length=0;fixtureChallenges.push({id:'curated-demo',title:t.title,metric:'virtual_distance',target:t.targetKm,scope:'collective',types:[],activity_scope:'all',starts_on:'2026-10-19',ends_on:null,time_zone:'Europe/Brussels',state,total,mine:11.25,contributors_count:4,policy_version:'journey-distance-v1',closed_at:state==='closed'?'2026-11-05T10:00:00Z':null,route:{slug:t.slug,version:t.version,geometryVersion:t.geometryVersion,title:t.title,targetKm:String(t.targetKm)}});};
qa.setCuratedTotal=(total:number)=>{fixtureChallenges[0].total=total;qa.refreshCurated?.();};
qa.setChallengeCompleted=()=>{fixtureChallenges[0].state='completed';};
qa.setChallengeTotal=(total:number)=>{fixtureChallenges[0].total=total;};
qa.setChallengeDemo=()=>{qa.challengeDemo=true;if(!socialRows[0].contexts.some((c:any)=>c.community==='community-one'))socialRows[0].contexts.push({id:'community-context',audience:'audience-community',kind:'community',community:'community-one',name:'Brussels Runners'});fixtureChallenges.length=0;fixtureChallenges.push({id:'challenge-demo',title:'Around the world together',metric:'distance',target:10,scope:'collective',types:['walk','run','ride'],starts_on:'2026-10-19',ends_on:'2026-11-02',time_zone:'Europe/Brussels',state:'active',total:16,mine:4,has_cover:true,cover_updated_at:'2026-10-26T10:00:00Z'});};
qa.setCardOwner=(owner:boolean)=>{socialRows[0].author_id=owner?user.id:'fictional-friend';};
qa.setCardDemo=(orientation:string,total=8,photoCount=1)=>{
 Object.assign(socialRows[0],{title:'Morning run Woluwe-Saint-Lambert',type:'run',distance_km:5,duration_min:33,public_note:'A quiet morning in the park. Lovely light through the trees.',photos:Array.from({length:photoCount},(_,i)=>({id:'qa-'+orientation+(i?'-'+i:''),order:i}))});
 socialComments['social-activity']=Array.from({length:total},(_,i)=>({id:'demo-comment-'+i,author_id:'demo-author-'+i,author:['Emma','Ben','Alex'][i%3],body:'A shared moment '+(i+1),created_at:new Date(Date.now()-(8-i)*3600_000).toISOString(),can_delete:false}));
};
const activity: any = { id: "fictional-activity", user_id: user.id, title: "A gentle morning walk", type: "walk", date: "2026-10-17", distance_km: 4, duration_min: 45, notes: "A private note that must be kept.", feeling_during: "smile", effort: 2, source: "manual", activity_equipment: [] };
qa.setEquipmentUsage=()=>{activity.activity_equipment=[{equipment_id:'equipment-0'}];};
const weatherStart = "2024-12-17T05:30:00Z";
qa.setupWeather = () => {
  qa.setupFeed("tweak-first");
  qa.weather = { enabled: false, visible: true, backfill: "idle", eligible: 0 };
  qa.feedRows = [
    { ...qa.feedRows[0], id: "weather-polar", title: "Winter walk before sunrise", source: "polar",
      date: "2024-12-17", day: "2024-12-17", started_at: weatherStart, within_day_ts: weatherStart },
    { ...qa.feedRows[4], id: "weather-manual", title: "An afternoon walk", source: "manual", external_source: null,
      route_polyline: null, imported_at: null },
  ];
};
const memoryContext={start:'2024-10-01',end:'2024-11-01'};
const memoryRows=Array.from({length:45},(_,i)=>({...activity,id:`memory-${i}`,created_at:`2024-10-24T12:00:${String(59-i).padStart(2,'0')}`,date:'2024-10-24',title:i===1?'Polar walk':i===2?'A feeling remembered':i===3?'A photo without a note':`An October walk ${i+1}`,
 notes:i===0?'We took the quieter path.\n\nThere was time to stop and talk.\n'+('These are my original words. '.repeat(40)):i===1||i===2||i===3||i>=35?null:activity.notes,
 feeling_during:i===1||i===3||i>=35?null:'smile',effort:i===1||i===3?null:2,distance_km:i===1?null:4,duration_min:i===1?null:45,
 source:i===1?'polar':'manual',photos:i===0||i===3?[1,2].map(n=>({id:`photo-${n}`,image_path:`fictional-owner/memory-${n}.svg`,thumb_path:`fictional-owner/memory-thumb-${n}.svg`,sort_order:n,created_at:'2024-10-24'})):[]}));
let memoryHidden=false;
const olderMemory={...activity,id:'memory-older',date:'2023-06-10',created_at:'2023-06-10T12:00:00',notes:null,photos:[],feeling_during:null};
qa.setupPhotoRecovery = () => {
  const photos = memoryRows[0].photos;
  photos[0].thumb_path = 'fictional-owner/memory-grid-first.svg';
  photos[1].thumb_path = 'fictional-owner/memory-grid-second.svg';
  memoryRows[30].photos = [{...photos[0],thumb_path:'fictional-owner/memory-grid-older.svg'}];
  qa.missingPhotoThumb = 'fictional-owner/memory-grid-second.svg';
  qa.gridSigning = [];
};
function fixtureSelected(rows: typeof memoryRows) {
  const personal=rows.filter(r=>r.notes?.trim()||r.photos?.length);
  const details=rows.filter(r=>!personal.includes(r)&&r.feeling_during);
  const basic=rows.filter(r=>!personal.includes(r)&&!details.includes(r));
  const ids=new Set([...personal,...details.slice(0,1),...basic.slice(0,1)].map(r=>r.id));
  return rows.filter(r=>ids.has(r.id));
}
const equipment: any[] = Array.from({ length: 45 }, (_, i) => ({ id: `equipment-${i}`, user_id: user.id, name: i === 0 ? "Walking shoes" : `Fictional equipment ${i + 1}`, notes: "A remembered detail.", is_active: true, created_at: "2026-01-01" }));
qa.setEquipmentAssignments=(assignments:Record<string,string[]>)=>{for(const item of equipment)item.activity_types=assignments[item.id]||[];};
const presets: any[] = Array.from({ length: 18 }, (_, i) => ({ id: `preset-${i}`, user_id: user.id, name: `Gentle walk ${i + 1}`, type: "walk", distance_km: 4, duration_min: 45, effort: 2, equipment_ids: [], preset_equipment: [] }));
const goal: any = { id: "goal", user_id: user.id, activity_type: "walk", metric: "distance", target: 10, period: "week", name: "Room to move", updated_at: "2026-10-17" };
const tweak = { id: "tweak", text: "Leave room for a short walk", started_at: "2026-10-01", ended_at: "2026-10-10", end_flow_state: "prompt_reflection" };
const post: any = { id: "post", generated_at: "2026-10-12T07:00:00.123456+00:00", week_start: "2026-10-05", week_end: "2026-10-11", status: "ready", thought: "The running Direction you said mattered to you can sit alongside the way these outings felt. Reaching the distance you chose does not have to tell the whole story of the week.\n\nThere may be room to notice what that goal gave you, without making the next run a test of doing more. What part felt worth carrying with you?", user_reflection: "", sources: [{ kind: "direction", label: "Direction", detail: "20 distance per week\nComputed progress: 30.4 / 20 km · 0 km remaining\nPeriod: 2026-10-05–2026-10-11 · as of 2026-10-11" }], includes_activity_notes: false };
const rows: Record<string, any[]> = {
  activities: [activity], equipment, presets, goals: [goal], activity_equipment: [], preset_equipment: [], activity_photos: [], activity_preferences: [],
  user_activity_types: ["walk", "run", "ride", "yoga"].map((activity_type, i) => ({ user_id: user.id, activity_type, is_enabled: true, sort_order: i * 10 })),
  user_preferences: [{ user_id: user.id, social_display_name: "Fictional mover", login_email: user.email, unit_system: "metric" }],
  companion_preferences: [{ user_id: user.id, enabled: false, allow_activity_notes: false, time_zone: "Europe/Brussels" }],
  journal_entries: [], micro_adjustments: [], user_strava_connections: [], circle_connections: [],
  companion_feedback: [],
};
const feedFixture = () => qa.case.startsWith('feed-');
const fixtureUser = () => qa.secondFeedUser ? { id: 'empty-owner', email: 'empty@example.invalid' } : user;
const feedWait = async (endpoint: string) => {
  const request = { endpoint, start: performance.now(), end: 0 };
  qa.feedTrace.push(request);
  await new Promise(resolve => setTimeout(resolve, qa.feedDelays[endpoint] ?? 0));
  request.end = performance.now();
  qa.sampleFeed?.();
};
qa.setupFeed = (order: string) => {
  qa.secondFeedUser = false;
  qa.feedError = false;
  qa.companionFixtureEnabled = true;
  qa.generatedThought = null;
  qa.mediaMode = order.startsWith('media-') ? order : null;
  qa.signedFeedPaths = [];
  qa.feedTrace = [];
  qa.feedDelays = { page: order==='companion-first'?260:40, status: 90, tags: 90, miles: 90, thought: order==='companion-first'?50:420, tweak: order==='companion-first'?340:20, media: 150 };
  if(order==='extras-slow')Object.assign(qa.feedDelays,{thought:5200,tweak:5200});
  if(order==='generation-slow')Object.assign(qa.feedDelays,{thought:10,tweak:10,generation:5200});
  if(order==='tweak-first')Object.assign(qa.feedDelays,{thought:580,tweak:10});
  qa.feedRows = Array.from({length:41}, (_,i) => {
    const day = i < 22 ? '2026-10-25' : '2026-09-25';
    const kind = i > 0 && i % 7 === 0 ? 'journal_entry' : 'activity';
    return {...activity, id:'feed-'+i, day, date:day, within_day_ts:day+'T12:00:'+String(59-i).padStart(2,'0')+'Z',
      entry_kind:kind, entry_type:kind==='journal_entry'?'journal_note':null, entry_text:'Fixture journal note',
      title:'Fixture movement '+i, notes:null, import_status:'ready', external_source:i===3?'strava':i===4?'polar':null,
      imported_at:i===3?new Date().toISOString():null, route_polyline:i===3?encodeRoute([[50,4],[50.01,4.01]]):null,
      note_image_url:i===1?'memory-portrait.svg':null, note_thumb_image_url:i===1?'memory-portrait.svg':null };
  });
  if (qa.mediaMode) {
    qa.feedDelays.media = 520;
    qa.feedRows[0].route_polyline = encodeRoute([[50,4],[50.012,order==='media-failed'?4.015:4.012]]);
    qa.feedRows[1].photos = [
      {id:'fixture-portrait',image_path:order+'-original-portrait.svg',thumb_path:order+'-thumbnail-portrait.svg',sort_order:0},
      {id:'fixture-landscape',image_path:order+'-original-landscape.svg',thumb_path:order+'-thumbnail-landscape.svg',sort_order:1},
    ];
  }
  qa.setChallengeDemo();
  qa.mapConsent=false;
  qa.socialFeedRows = Array.from({length:35}, (_,i)=>({...socialRows[0], id:'fixture-share-'+i, title:'Fixture shared movement '+i,
    contexts:i%2===0?socialRows[0].contexts:socialRows[0].contexts.slice(0,1)}));
  socialComments['fixture-share-0']=socialComments['social-activity'];
};
const wait = () => new Promise(resolve => setTimeout(resolve, qa.delay));
qa.setSocialProfile = (name:string,accepted:number,community=true,photo=false) => {
  rows.user_preferences[0].social_display_name=name;
  rows.user_preferences[0].social_profile_image_path=photo?'fictional-owner/profile.jpg':null;
  rows.user_connections=Array.from({length:accepted},()=>({status:'accepted',requester_user_id:user.id,addressee_user_id:'fictional-friend'}));
  qa.profileNoCommunity=!community;
};
const auth: any = supabase.auth;
const emailAuthListeners=new Set<(event:string,session:any)=>void>();
qa.resetAccountEmail=()=>{qa.emailUser={...user,email:'original@example.invalid',new_email:''};qa.emailSignedOut=false;qa.emailFail=false;qa.emailRequests=[];qa.emailResends=[];};
qa.finishAccountEmail=()=>{qa.emailUser={...qa.emailUser,email:qa.emailUser.new_email,new_email:''};emailAuthListeners.forEach(callback=>callback('USER_UPDATED',{user:qa.emailUser}));};

auth.getUser = async () => feedFixture() ? (await feedWait('auth'), {data:{user:fixtureUser()},error:null}) : ({ data: { user: ["owner-admin","owner-weekly"].includes(qa.case)?qa.ownerUser:["profile-email","email-change-callback"].includes(qa.case)?qa.emailSignedOut?null:qa.emailUser:(qa as any).signedOut?null:qa.case === "admin-weekly" ? { ...user, id: "7725b4a2-16df-47dd-bae0-c7695717a342", email: "renamed-owner@example.invalid" } : user }, error: null });
auth.getSession = async () => feedFixture() ? (await feedWait('auth'), {data:{session:{user:fixtureUser()}},error:null}) : ({ data: { session: qa.signedOut ? null : { user:qa.case==="profile-email"?qa.emailUser:user, access_token: "fictional-not-a-token" } }, error: null });
auth.onAuthStateChange = (callback:(event:string,session:any)=>void) => {emailAuthListeners.add(callback);return {data:{subscription:{unsubscribe(){emailAuthListeners.delete(callback);}}}};};
qa.switchFeedUser=()=>{qa.secondFeedUser=true;emailAuthListeners.forEach(fn=>fn("SIGNED_IN",{user:fixtureUser()}));};
auth.updateUser=async(attributes:any,options:any)=>{if(attributes.data)return {data:{user:qa.emailUser},error:null};qa.emailRequests.push({attributes,options});await wait();if(qa.emailFail)return {data:{user:null},error:{message:'Email change could not be requested'}};qa.emailUser={...qa.emailUser,new_email:attributes.email};emailAuthListeners.forEach(callback=>callback('USER_UPDATED',{user:qa.emailUser}));return {data:{user:qa.emailUser},error:null};};
auth.resend=async(options:any)=>{qa.emailResends.push(options);await wait();return {error:qa.emailFail?{message:'Please wait before requesting another email'}:null};};
auth.signInWithOtp = async (options:any) => { qa.authRequests=(qa.authRequests||[]).concat([options]);await wait(); return { error: qa.authError ? {message:qa.authError} : qa.fail ? { message: "Simulated auth error" } : null }; };
auth.signOut = async () => { qa.signedOut = true; return { error: null }; };
auth.verifyOtp = async () => { await wait(); return { data: { session: { user }, user }, error: qa.fail ? { message: "Simulated auth error" } : null }; };
(supabase as any).from = (table: string) => {
  let op = "read"; let payload: any; let filters: any[] = []; const ranges: Array<[string,string,unknown]> = []; let selection = "";
  let importCutoff: string | undefined;
  let importIds: string[] | undefined;
  const result = async (single = false) => {
    if (op !== "read") { qa.writes.push({ table, op, payload, filters }); await wait(); }
    if (op !== "read" && qa.fail) return { data: null, error: { message: "Simulated save error" }, count: 0 };
    let data = rows[table] || [];
    if(feedFixture() && op==='read'){
      if(table==='user_preferences' && selection.includes('social_display_name')) await feedWait('profile');
      if(table==='activities') {
        const statusRead=selection.includes('user_enrichment_status');
        await feedWait(statusRead?'status':selection==='id'?'tweak-count':'imports');
        if(statusRead && qa.feedStatusError) return {data:null,error:{message:'Fixture import status failed'},count:0};
        data=qa.secondFeedUser?[]:qa.feedRows.filter((row:any)=>row.entry_kind==='activity'&&(statusRead||row.external_source));
      }
      if(table==='activity_tags'){await feedWait('tags');data=[];}
      if(table==='micro_adjustments'&&filters.some(([key,value])=>key==='status'&&value==='active')){
        await feedWait('tweak');
        return {data:qa.secondFeedUser?[]:[{...tweak,started_at:new Date().toISOString()}],error:null};
      }
      if(table==='companion_preferences')data=[{enabled:qa.companionFixtureEnabled,allow_activity_notes:false,time_zone:'UTC'}];
      if (table==='companion_posts') {
        await feedWait('thought');
        const saved = [{...post,created_at:'2026-10-26T12:00:00Z'}];
        if (qa.generatedThought) saved.unshift(qa.generatedThought);
        data = qa.companionFixtureEnabled ? saved.filter(row => filters.every(([key,value]) => key !== 'week_start' || row.week_start === value)) : [];
      }
    }
    if (qa.case.startsWith('import-') && table === 'activities') {
      data = (qa.importRows ?? []).map((row:any) => ({...row}));
      if (importCutoff || importIds) {
        (qa.importReads ??= []).push({cutoff:importCutoff,ids:importIds});
        if (importCutoff) data = data.filter(row => row.import_status !== 'ready' || row.import_updated_at >= importCutoff!);
        if (importIds) data = data.filter(row => importIds!.includes(row.id));
      }
    }
    if(qa.case.startsWith('share-map') && table==='activities') data=[{...activity,source:qa.case==='share-map-none'?'manual':'polar',
      route_polyline:['share-map-none','share-map-legacy'].includes(qa.case)?null:encodeRoute(qa.case==='share-map-short'?[[50.83,4.43],[50.831,4.43]]:[[50.83,4.43],[50.85,4.43],[50.85,4.46],[50.87,4.46]]),
      route_checked_at:qa.case==='share-map-legacy'?null:new Date().toISOString()}];
    if(qa.case.startsWith('share-map') && table==='activities')qa.shareSourceRoute=data[0].route_polyline;
    if(qa.case.startsWith('share-map') && table==='activity_photos') data=[{id:'share-photo',image_path:'share-photo.jpg',thumb_path:'share-photo-thumb.jpg',sort_order:0,created_at:'2026-10-28'}];
    if (qa.case === "album-context" && table === "journal_entries")
      data = [{ id: "fictional-journal", text: "The woods were quiet.", created_at: "2026-10-17T10:00:00Z" }];
    if (qa.case.startsWith("stories") || qa.case === "ourthe-context") {
      const fixtureRoute = encodeRoute([[50.83, 4.43], [50.85, 4.45]]);
      const albumPhoto = (id: string, suffix: string) => ({ id, image_path: `memory-editorial-${suffix}.jpg`, thumb_path: `memory-editorial-${suffix}.jpg` });
      const albumActivities = [
        { ...activity, id: "portrait", title: "In the woods", photos: [albumPhoto("portrait-a", "2")], notes: "The path was quiet after the rain." },
        { ...activity, id: "landscape", title: "Over the fields", photos: [albumPhoto("landscape-a", "1")], route_polyline: fixtureRoute },
        { ...activity, id: "collage", title: "An afternoon by the river", photos: [albumPhoto("collage-a", "11"), albumPhoto("collage-b", "22"), albumPhoto("collage-c", "12")] },
        { ...activity, id: "route-only", title: "Back roads", photos: [], route_polyline: fixtureRoute },
        { ...activity, id: "note-only", title: "A quiet return", photos: [], notes: "I stopped a moment to listen to the rain on the leaves." },
        { ...activity, id: "bare", title: "A short walk home", photos: [], notes: null },
      ];
      if (qa.storyOurthe) {
        const river = { ...albumPhoto("river", "1"), lat: null, lng: null };
        const pine = { ...albumPhoto("pine", "2"), lat: null, lng: null };
        const bridge = { ...albumPhoto("bridge", "11"), lat: 50.84, lng: 4.44 };
        const walks = [
          { ...activity, id: "ourthe-saturday", title: "Saturday forest walk", date: "2024-12-07", distance_km: 4, duration_min: null, photos: [], route_polyline: fixtureRoute, notes: null },
          { ...activity, id: "ourthe-sunday", title: "Sunday walk", date: "2024-12-08", distance_km: 6.4, duration_min: 82, photos: [river, pine, bridge], route_polyline: fixtureRoute, notes: "We took the long way back just to hear the river." },
        ];
        if (table === "activities") data = walks;
        if (table === "activity_photos") data = walks.flatMap(entry => entry.photos.map(photo => ({ ...photo, activity_id: entry.id })));
        return { data: single ? data[0] || null : data, error: null, count: data.length };
      }
      if (qa.storyEditorial && table === "activity_photos") data = albumActivities.flatMap(entry => entry.photos.map(photo => ({ ...photo, activity_id: entry.id })));
      if (table === "activities" && qa.storyEditorial) data = albumActivities;
      else if (table === "activities") data = [{ ...activity,
        photos: [], route_polyline: encodeRoute([[50.83, 4.43], [50.85, 4.45]]), note_image_url: qa.storyPhotoReplaced ? "memory-story-replacement.jpg" : "memory-story-1.jpg" }];
      if (table === "journal_entries") data = [{ id: "fictional-journal", text: "The woods were quiet.", created_at: "2026-10-17T10:00:00Z" }];
    }
    if(qa.case.startsWith('memor')&&table==='activities') {
      data=[...memoryRows,olderMemory].filter(row=>filters.every(([key,value])=>row[key as keyof typeof row]===value)&&ranges.every(([op,key,value])=>op==='gte'?String(row[key as keyof typeof row])>=String(value):op==='lt'?String(row[key as keyof typeof row])<String(value):true));
      if(qa.case==='memories-missing')data=[];
      if(qa.fail||qa.case==='memories-error')return {data:null,error:{message:'Fictional fetch failure'}};
      if(op==='update')data.forEach(row=>Object.assign(row,payload));
      if(op==='delete')data.forEach(row=>{const index=memoryRows.indexOf(row);if(index>=0)memoryRows.splice(index,1);});
    }
    if(table==="user_preferences"&&op!=="read"){Object.assign(rows.user_preferences[0],payload);data=rows.user_preferences;}
    if (table === "companion_feedback") {
      data = data.filter(row => filters.every(([key, value]) => row[key] === value));
      if (op === "delete") rows[table] = rows[table].filter(row => !data.includes(row));
      return { data: single ? data[0] || null : data, error: null };
    }
    if (qa.case === 'pull-refresh' && table === 'micro_adjustments' && filters.some(([key,value])=>key==='status'&&value==='active')) data=[{id:'pull-tweak',text:'Leave room for a short walk',started_at:new Date().toISOString()}];
    if (table === "micro_adjustments" && filters.some(([key, value]) => key === "status" && value === "ended")) data = [tweak];
    if (table === "activities" && selection === "id"&&!qa.case.startsWith('memories')) data = [];
    if (op !== "read") data = [{ ...(data[0] || {}), ...(Array.isArray(payload) ? payload[0] : payload), id: data[0]?.id || "fictional-saved" }];
    return { data: single ? data[0] || null : data, error: null, count: 0 };
  };
  const q: any = {};
  q.select = (value = "*") => {
    if (qa.storyDetails && table === "activities" && value.startsWith("id,type,date,distance_km,duration_min,effort"))
      qa.storyObservationReads = (qa.storyObservationReads ?? 0) + 1;
    selection = value;
    return q;
  };
  q.eq = (key: string, value: unknown) => { filters.push([key, value]); return q; };
  for (const method of ["insert", "update", "upsert", "delete"]) q[method] = (value: unknown) => { op = method; payload = value; return q; };
  for (const method of ["order", "limit", "gte", "lte", "gt", "lt", "in", "is", "not", "or", "range", "neq"]) q[method] = () => q;
  if (qa.case.startsWith('import-') && table === 'activities') {
    q.or = (value:string) => { importCutoff = value.split('import_updated_at.gte.')[1]; return q; };
    q.in = (key:string, values:string[]) => { if (key === 'id') importIds = values; return q; };
  }
  if(qa.case.startsWith('memories'))for(const op of ['gte','lt'])q[op]=(key:string,value:unknown)=>{ranges.push([op,key,value]);return q;};
  q.single = q.maybeSingle = () => result(true);
  q.then = (resolve: any, reject: any) => result().then(resolve, reject);
  return q;
};
(supabase as any).rpc = async (name: string, args: any) => {
  if (name === "activity_weather_settings") {
    const settings = qa.weather;
    if (!settings) return { data: null, error: { message: "Weather fixture is inactive" } };
    if (args.p_action === "enable") settings.enabled = true;
    if (args.p_action === "hide") settings.visible = false;
    if (args.p_action === "show") settings.visible = true;
    if (args.p_action === "start") settings.backfill = "running";
    if (args.p_action === "pause") settings.backfill = "paused";
    if (args.p_action === "disable") Object.assign(settings, { enabled: false, backfill: "idle" });
    return { data: { ...settings, eligible: args.p_action === "count" ? 2000 : 0 }, error: null };
  }
  if (name === "read_activity_weather") {
    const snapshot = await fakeWeatherProvider({ lat: 50.85, lon: 4.35, hour: Date.parse(weatherStart) / 1000 - 1800 });
    return { data: qa.weather?.enabled && args.p_ids.includes("weather-polar") ? [{
      activity_id: "weather-polar", status: "estimated",
      weather: { ...snapshot, activityStart: weatherStart, sourceType: "route", daylight: false },
    }] : [], error: null };
  }
  if (name === "memory_story_list") return { data: qa.stories ?? [], error: null };
  if (name === "append_memory_story_item") {
    const target = qa.stories.find((story: { id: string }) => story.id === args.p_story);
    target.items.push(args.p_item);
    return { data: true, error: null };
  }
  if ((name === "save_memory_story" || name === "save_memory_album")) {
    const { p_id: id, p_title: title, p_introduction: introduction, p_starts_on: starts_on, p_ends_on: ends_on, p_cover: cover, p_items: items } = args;
    qa.stories = [{ id, title, introduction, starts_on, ends_on, cover, items }, ...(qa.stories ?? []).filter((row: { id: string }) => row.id !== id)];
    return { data: null, error: null };
  }
  if (name === "delete_memory_story") {
    qa.stories = (qa.stories ?? []).filter((row: { id: string }) => row.id !== args.p_id);
    return { data: null, error: null };
  }
  if(feedFixture()){
    if(name==='get_journal_feed_page_v2'){
      const second=qa.secondFeedUser;
      const snapshot=qa.feedRows.slice(args.p_offset,args.p_offset+args.p_limit);
      await feedWait('page');
      return (qa.feedError || (qa.feedAppendError && args.p_offset > 0))?{data:null,error:{message:'Fixture page failed'}}:{data:second?[]:snapshot,error:null};
    }
    if(name==='activity_move_miles_cards'){await feedWait('miles');return {data:[],error:null};}
    if(name==='has_companion_access')return {data:!qa.secondFeedUser,error:null};
    if(name==='social_feed'){
      const eligible=qa.socialFeedRows.filter((a:any)=>(!args.p_activity||a.id===args.p_activity)&&(!args.p_audience||a.contexts.some((c:any)=>args.p_audience==='00000000-0000-0000-0000-000000000001'?c.kind==='circle':c.audience===args.p_audience)));
      const start=args.p_before?eligible.findIndex((a:any)=>a.id===args.p_before.id)+1:0;
      const snapshot=eligible.slice(start,start+30);
      if(qa.socialAudienceDelays?.[args.p_audience])await new Promise(resolve=>setTimeout(resolve,qa.socialAudienceDelays[args.p_audience]));
      await feedWait(name);
      return {data:snapshot,error:null};
    }
    if(name.startsWith('social_'))await feedWait(name);
    if(name==='social_home'&&qa.extraFeedCommunity)return {data:{enabled:true,audiences:[...socialAudiences,qa.extraFeedCommunity]},error:null};
  }
  if(name==='stats_activity_trends'){
    const period=args.p_period;qa.invocations.push({name,options:args});await wait();
    if(qa.fail)return {data:null,error:{message:'Simulated trends error'}};
    if(qa.trendEmpty)return {data:[],error:null};
    const dates=period==='year'?['2020-01-01','2023-01-01','2026-01-01']:period==='month'?['2026-01-01','2026-03-01','2026-10-01']:['2026-10-05','2026-10-12','2026-10-19'];
    return {data:dates.map((period_start,i)=>({activity_type:'run',period_start,distance_value:10+i,duration_value:30+i})),error:null};
  }
  if(name==='set_activity_equipment'){qa.writes.push({table:'activity_equipment',op:'replace',payload:args.p_ids.map((id:string)=>({activity_id:args.p_activity,equipment_id:id}))});return {data:null,error:qa.fail?{message:'Simulated equipment error'}:null};}
  if(name==='refresh_activity_bike_default')return {data:null,error:null};
  if(name==='recent_equipment_for_type')return {data:equipment.filter(e=>e.activity_types?.includes(args.p_type)).slice(0,2),error:null};
  if(name==='admin_social_reports')return {data:qa.safetyReportResolved?[]:[{id:'sample-report',kind:'photo',reason:'Review this image',subject:'Fictional friend',created_at:'2026-10-25T09:00:00Z',has_photo:true,evidence:null}],error:null};
  if(name==='admin_social_resolve'){qa.safetyReportResolved=true;qa.writes.push({table:name,payload:args});return {data:null,error:null};}
  if(name==='social_terms'){
    if(args.p_accept_version){qa.acceptedSocialTerms=true;qa.writes.push({table:name,payload:args});}
    return {data:{version:'2026-12-05',accepted:!!qa.acceptedSocialTerms},error:null};
  }
  if(name==='social_blocked_accounts')return {data:qa.safetyBlocked?[{id:'fictional-friend',name:'Fictional friend'}]:[],error:null};
  if(name.startsWith('social_')){
    if(qa.socialReadDelay)await new Promise(resolve=>setTimeout(resolve,qa.socialReadDelay));
    if(qa.fail)return {data:null,error:{message:'Simulated social error'}};
    const read=name==='social_journey_route'||name==='social_journey_catalog'||name==='social_journey_details'||name==='social_map_consent'&&args.p_enabled===undefined||name==='social_home'||name==='social_feed'||name==='social_activity'&&!args.p_change||name==='social_community'&&args.p_action==='get'||name==='social_discussion'&&args.p_action==='read'||name==='social_own_comments'||name==='social_challenges'&&args.p_action==='list'||name==='social_invite'&&['preview','get'].includes(args.p_action);
    if(!read){qa.writes.push({table:name,payload:args});await wait();}
    if(name==='social_safety_action'){
      if(args.p_kind==='block')qa.safetyBlocked=true;
      return {data:null,error:null};
    }
    if(name==='social_unblock'){qa.safetyBlocked=false;return {data:null,error:null};}
    if(name==='social_map_consent'){
      if(args.p_enabled!==undefined)qa.mapConsent=args.p_enabled;
      return {data:{decided:qa.mapConsent!==undefined&&qa.mapConsent!==null,enabled:qa.mapConsent===true,has_route:!!qa.mapHasRoute},error:null};
    }
    if(name==='social_home')return {data:{enabled:true,circle:'circle-owner',audiences:qa.profileNoCommunity?socialAudiences.filter(a=>a.kind==='circle'):qa.challengeDemo?socialAudiences.filter(a=>a.kind==='circle'||a.community_id==='community-one'):socialAudiences},error:null};
    if(name==='social_set_rule'){Object.assign(socialAudiences.find(a=>a.id===args.p_audience),{mode:args.p_mode,types:args.p_types});return {data:null,error:null};}
    if(name==='social_activity'){
      const c=args.p_change;if(c){if(c.photos)socialSharing.photos.forEach((p:any)=>p.shared=c.photos.includes(p.id));if(c.private!==undefined)socialSharing.private=c.private;if(c.public_note!==undefined)socialSharing.public_note=c.public_note;if(c.private)socialSharing.audiences.forEach((a:any)=>a.shared=false);for(const a of c.audiences||[])socialSharing.audiences.find((x:any)=>x.id===a.id).shared=a.share;}
      return {data:{...socialSharing,audiences:socialSharing.audiences.map((a:any)=>({...a}))},error:null};
    }
    if(name==='social_feed'&&args.p_activity==='social-owned-activity')return {data:[{...socialRows[0],id:'social-owned-activity',author_id:user.id,author:'You',contexts:[]}],error:null};
    if(name==='social_feed')return {data:socialRows.filter(a=>!qa.safetyBlocked&&(!args.p_activity||a.id===args.p_activity)).map(a=>({...a,has_map:!!qa.mapHasRoute&&qa.mapConsent===true,comment_count:(socialComments[a.id]||[]).length,reaction_counts:socialReactions[a.id]?[{reaction:socialReactions[a.id],count:1}]:[],contexts:args.p_audience?a.contexts.filter((c:any)=>args.p_audience==='00000000-0000-0000-0000-000000000001'?c.kind==='circle':c.audience===args.p_audience):a.contexts})).filter(a=>a.contexts.length),error:null};
    if(name==='social_community'){
      if(args.p_action==='create'){const id='community-created';if(!socialAudiences.some(a=>a.community_id===id))socialAudiences.push({id:'audience-created',kind:'community',community_id:id,name:args.p_data.name,description:args.p_data.description,role:'owner',mode:'manual',types:[]});return {data:{id},error:null};}
      if(args.p_action==='edit')Object.assign(socialAudiences.find(a=>a.community_id===args.p_id),{name:args.p_data.name,description:args.p_data.description});
      const a=socialAudiences.find(a=>a.community_id===args.p_id)||socialAudiences[1];
      return {data:{id:args.p_id,name:a.name,description:a.description,owner_id:user.id,members:[{id:user.id,name:'Fictional owner',role:'owner'},{id:'member-two',name:'Fictional member',role:'member'}]},error:null};
    }
    if(name==='social_invite'){
      if(args.p_action==='get')return {data:{status:'missing'},error:null};
      if(args.p_action==='rotate')return {data:{token:'a'.repeat(64),expires_at:'2026-11-25'},error:null};
      if(args.p_action==='join'){if(!socialAudiences.some(a=>a.id==='audience-joined'))socialAudiences.push({id:'audience-joined',kind:'community',community_id:'community-joined',name:'Joined Community',role:'member',mode:'manual',types:[]});return {data:{status:'joined',id:'community-joined'},error:null};}
      return {data:{status:'valid',name:'Joined Community',description:'A QR-only closed Community.'},error:null};
    }
    if(name==='social_discussion'){
      const c=args.p_activity;const p=args.p_data||{};socialComments[c]??=[];
      if(args.p_action==='comment'&&qa.requireSocialTerms&&!qa.acceptedSocialTerms)return {data:null,error:{message:'Accept the Social Terms before publishing.'}};
      if(args.p_action==='comment')socialComments[c].push({id:'my-comment-'+qa.writes.length,author_id:user.id,author:'You',body:p.body,created_at:new Date().toISOString(),can_delete:true});
      if(args.p_action==='delete_comment')socialComments[c]=socialComments[c].filter((x:any)=>x.id!==p.id);
      if(args.p_action==='reaction')socialReactions[c]=p.reaction;
      if(args.p_action==='block'){socialRows.length=0;return {data:{blocked:true},error:null};}
      return {data:{can_moderate:c==='social-owned-activity',comments:[...socialComments[c]],comment_count:socialComments[c].length,reactions:(socialReactions[c]||qa.otherAppreciation)?[{reaction:'CHEER',count:(socialReactions[c]?1:0)+(qa.otherAppreciation?1:0)}]:[],my_reaction:socialReactions[c]||null,reports:[]},error:null};
    }
    if(name==='social_own_comments')return {data:{comments:(socialComments['social-activity']||[]).filter((c:any)=>c.author_id===user.id).map(({id,body,created_at}:any)=>({id,body,created_at})),has_more:false,before:null},error:null};
    if(name==='social_delete_own_comment'){socialComments['social-activity']=socialComments['social-activity'].filter((c:any)=>c.id!==args.p_id||c.author_id!==user.id);return {data:true,error:null};}
    if(name==='social_remove_community_activity'){for(const a of socialRows)a.contexts=a.contexts.filter((c:any)=>c.community!==args.p_community);return {data:null,error:null};}
    if(name==='social_journey_catalog')return {data:curatedJourneys,error:null};
    if(name==='social_journey_route'){const summary=fixtureChallenges.find(c=>c.id===args.p_challenge);const template=curatedJourneys.find(t=>t.slug===summary.route.slug&&t.version===summary.route.version)!;const p=journeyPosition(template,Number(summary.total));return {data:{summary:{...summary},template,reached:template.waypoints.filter((_w,i)=>p.reached[i]).map(w=>w.occurrenceId),next:p.next},error:null};}
    if(name==='social_journey_details')return {data:{summary:{mine:'11.25'},policy:JOURNEY_POLICY,own:[{id:'fictional-run',title:'A quiet run',type:'run',amount:'11.25',calculation:calculateJourneyContribution({activityType:'run',distanceKm:5,durationMinutes:42,effort:3})}]},error:null};
    if(name==='social_challenges'){
      if(args.p_action==='create'&&args.p_data.journey_template_slug){const t=curatedJourneys.find(t=>t.slug===args.p_data.journey_template_slug)!;args.p_data.target=t.targetKm;args.p_data.route={slug:t.slug,version:t.version,geometryVersion:t.geometryVersion,title:t.title,targetKm:String(t.targetKm)};}
      if(args.p_action==='create')fixtureChallenges.push({...args.p_data,id:'challenge-new',state:args.p_data.status||'active',total:0,mine:0,participating:true,policy_version:args.p_data.metric==='virtual_distance'?'journey-distance-v1':null});
      if(args.p_action==='update')Object.assign(fixtureChallenges.find(c=>c.id===args.p_data.id),args.p_data);
      if(args.p_action==='close')Object.assign(fixtureChallenges.find(c=>c.id===args.p_data.id),{state:'closed',closed_at:new Date().toISOString()});
      if(args.p_action==='cancel')fixtureChallenges.find(c=>c.id===args.p_data.id).state='cancelled';
      if(['create','update','cover'].includes(args.p_action)&&'cover_path' in (args.p_data||{})){const challenge=fixtureChallenges.find(c=>c.id===(args.p_data.id||'challenge-new'));challenge.has_cover=!!args.p_data.cover_path;challenge.cover_updated_at=new Date().toISOString();}
      return {data:fixtureChallenges.map(c=>({...c})),error:null};
    }
  }
  if(qa.case.startsWith('memories')&&name==='get_journal_feed_page_v2')return {data:memoryRows.slice(args.p_offset,args.p_offset+args.p_limit).map(row=>({...row,entry_kind:'activity'})),error:null};
  if(name.startsWith('memory_')) {
    if(qa.fail)return {data:null,error:{message:'Fictional Memories failure'}};
    if(name==='memory_archive')return {data:qa.case==='memories-empty'?[]:[{month:'2024-10',count:memoryRows.length,thumbs:['fictional-owner/memory-1.svg','fictional-owner/memory-2.svg']},{month:'2023-06',count:1,thumbs:[]}],error:null};
    if(name==='memory_archive_v2')return {data:qa.case==='memories-empty'?[]:[{month:'2024-10',count:memoryRows.length,selected_count:fixtureSelected(memoryRows).length,personal_count:memoryRows.filter(r=>r.notes||r.photos.length).length,moments:fixtureSelected(memoryRows).slice(0,3),thumbs:['fictional-owner/memory-1.svg','fictional-owner/memory-2.svg']},{month:'2023-06',count:1,selected_count:1,personal_count:0,moments:[olderMemory],thumbs:[]}],error:null};
    if(name==='memory_page_v2'||name==='memory_neighbors_v2') {
      const allRows=args.p_start.startsWith('2023')?[olderMemory]:memoryRows;
      const eligible=args.p_selected?fixtureSelected(allRows as typeof memoryRows):allRows;
      if(name==='memory_page_v2'){const index=args.p_before?eligible.findIndex(r=>r.id===args.p_before.id)+1:0;return {data:eligible.slice(index,index+40),error:null};}
      const i=eligible.findIndex(r=>r.id===args.p_id);return {data:i<0?{}:{earlier:eligible[i+1]?.id,later:eligible[i-1]?.id,position:i+1,total:eligible.length},error:null};
    }
    if(name==='memory_feature')return {data:qa.case==='memories-empty'||qa.case==='memories-recent'?{day:'2026-10-24'}:{day:'2026-10-24',id:memoryHidden?null:'memory-0',tier:0},error:null};
    if(name==='memory_feature_action'){qa.writes.push({table:name,payload:args});if(args.p_hide)memoryHidden=true;return {data:null,error:null};}
    if(name==='memory_page'){const index=args.p_before?memoryRows.findIndex(r=>r.id===args.p_before.id)+1:0;return {data:memoryRows.slice(index,index+40),error:null};}
    if(name==='memory_neighbors'){const i=memoryRows.findIndex(r=>r.id===args.p_id);return {data:{earlier:memoryRows[i+1]?.id,later:memoryRows[i-1]?.id,position:i+1,total:memoryRows.length},error:null};}
  }
  if (name === "save_companion_feedback") {
    qa.writes.push({ table: name, payload: args }); await wait();
    if (qa.fail) return { data: null, error: { message: "Simulated save error" } };
    const previous = rows.companion_feedback.find(row => row.post_id === args.p_post_id && row.output_generated_at === args.p_output_generated_at);
    const value = { post_id: args.p_post_id, output_generated_at: args.p_output_generated_at, rating: args.p_rating,
      comment: args.p_save_comment ? args.p_comment : previous?.comment ?? null, updated_at: new Date().toISOString() };
    rows.companion_feedback = [value];
    return { data: value, error: null };
  }
  if (name.startsWith("set_") || name.startsWith("accept_") || name.startsWith("create_") || name === "delete_companion_post") { qa.writes.push({ table: name, payload: args }); await wait(); if (qa.fail) return { data: null, error: { message: "Simulated save error" } }; }
  const data = name === "has_companion_access" ? true
    : name === "get_circle_invite_preview" ? [{ invite_status: "valid", friendly_name: "Fictional friend", account_email: "friend@example.invalid" }]
    : name.includes("micro_adjustment_suggestions") ? [1, 2, 3].map(id => ({ id: String(id), text: `Make room for a little movement ${id}`, category: "gentle" }))
    : name === "accept_circle_invite" ? "connected" : [];
  return { data, error: null };
};
Object.defineProperty(supabase, "functions", { value: { invoke: async (name: string, options: unknown) => {
  qa.invocations.push({ name, options }); await wait();
  if(qa.case==='pull-refresh' && name==='polar-connection')return {data:{connected:true,last_synced_at:null},error:null};
  if(qa.case==='pull-refresh' && name==='polar-import-activities')return {data:{ok:true,inserted:0},error:qa.fail?{message:'Simulated Polar failure'}:null};
  if(name.endsWith('-import-activities') && qa.case.startsWith('import-')) {
    if(qa.fail)return {data:null,error:{message:'Simulated retry failure'}};
    qa.importRows.forEach((row:any)=>Object.assign(row,{import_status:'processing',import_updated_at:new Date().toISOString()}));
    qa.importNotify?.();
    return {data:{ok:true},error:null};
  }
  if(name==='polar-activity-route'&&qa.case==='share-map-legacy')return {data:{polyline:encodeRoute([[50.83,4.43],[50.85,4.43],[50.85,4.46],[50.87,4.46]])},error:null};
  if(name==='polar-activity-route')return {data:{polyline:qa.case==='map-none'?null:encodeRoute([[50.835,4.435],[50.837,4.438],[50.839,4.436],[50.838,4.431],[50.835,4.435]])},error:qa.fail?{message:'Simulated route failure'}:null};
  if(name==='social-media'&&(options as any)?.body?.report)return {data:{url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="green"/></svg>')},error:null};
  if(name==='account-deletion'){
    const body=(options as any).body;
    if(body.action==='policy')return {data:{available:true,backupDays:7,logDays:7,ledgerDays:8},error:null};
    if(body.action==='confirm'){
      if(body.code!=='12345678')return {data:null,error:{context:Response.json({error:'Invalid fixture code.'},{status:401})}};
      qa.deletionReceipt=body.receipt;
      return {data:{state:'pending',userId:user.id},error:null};
    }
    if(body.receipt!==qa.deletionReceipt)return {data:null,error:{context:Response.json({error:'Fixture receipt unavailable.'},{status:404})}};
    return {data:{state:qa.deletionComplete?'complete':'pending',polarConnected:!!qa.deletionComplete},error:null};
  }
  if(name==='social-route')return {data:{segments:[[[50.01,4],[50.02,4],[50.03,4]]]},error:null};
  if(name==='social-media'&&(options as any)?.body?.challenge)return {data:{url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="330"><rect width="900" height="330" fill="#bad3c4"/><circle cx="450" cy="165" r="135" fill="#5a7c6d"/><path d="M0 280 900 90" stroke="#f3dfae" stroke-width="15"/><text x="450" y="175" text-anchor="middle" font-family="sans-serif" font-size="36" fill="#fff">Fictional Community cover</text></svg>'),expires_in:60},error:null};
  if(name==='social-media'&&(options as any)?.body?.photo?.startsWith('qa-')){const portrait=(options as any).body.photo==='qa-portrait';return {data:{url:'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${portrait?400:600}" height="${portrait?600:400}" viewBox="0 0 600 400"><rect width="600" height="400" fill="#b7c9ac"/><path d="M0 400 280 150 600 400" fill="#6e8b73"/><circle cx="460" cy="85" r="45" fill="#f3dfae"/><text x="300" y="365" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#fff">Fictional shared photo</text></svg>`),expires_in:60},error:null};}
  if(name==='social-media'&&((options as any)?.body?.photo==='profile'||(options as any)?.body?.author))return {data:{url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#5a7c6d"/><circle cx="16" cy="12" r="6" fill="#f3ede4"/></svg>'),expires_in:60},error:null};
  if (name === "resolve-activity-location" && qa.mediaMode) return {data:{photoLocations:[
    {photoId:'fixture-portrait',value:'Fictional Park'},{photoId:'fixture-landscape',value:'Fictional Coast'},
  ]},error:null};
  if (name === "weekly-companion" && feedFixture()) {
    await feedWait("generation");
    if (qa.feedDelays.generation) {
      const week = previousCompletedWeek(new Date(), "UTC");
      qa.generatedThought = {...post,id:'fixture-new-thought',week_start:week.start,week_end:week.end,
        created_at:'2026-11-01T12:00:00Z',thought:'A newly generated fixture thought'};
    }
  }
  if (name === "weekly-companion") return { data: { status: "ready", ...((options as any)?.body?.store_test_request ? { diagnostics: {
    request_timestamp: "2026-10-20T12:00:00Z", endpoint: "https://api.openai.com/v1/responses", requested_model: "fixture-model", model: "fixture-model",
    response_id: "resp_fictional", request_id: "req_fictional", project_id: "proj_fictional", store_requested: true, store_returned: true, http_status: 200,
  } } : {}) }, error: qa.fail ? { message: "Simulated generation error" } : null };
  return { data: { connected: false, fetched: 0, inserted: 0, skipped: 0 }, error: null };
} } });
(supabase.storage as any).from = () => ({ createSignedUrls: async (paths:string[]) => {
  if (feedFixture()) await feedWait("media");
  if (qa.mediaMode && paths.some(path=>path.startsWith(qa.mediaMode))) {
    qa.signedFeedPaths.push(...paths);
    return {data:paths.filter(path=>!path.includes('media-fallback-thumbnail')).map(path=>({path,signedUrl:location.origin+'/fixture-feed-media/'+path})),error:null};
  }
  if (qa.storyEditorial || qa.storyOurthe) return { data: paths.filter(path => path.includes("memory-editorial-")).map(path => {
    const landscape = path.includes("1");
    const width = landscape ? 600 : 450;
    const height = landscape ? 450 : 600;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-fixture-path="${path}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${landscape ? "#b4c9b8" : "#e4c9ad"}"/><circle cx="${width / 2}" cy="${height / 2}" r="95" fill="#f3ede4"/><text x="${width / 2}" y="${height - 50}" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#374d44">Fictional ${landscape ? "landscape" : "portrait"}</text></svg>`;
    return { path, signedUrl: "data:image/svg+xml," + encodeURIComponent(svg) };
  }), error: null };
  qa.gridSigning?.push(...paths.filter(p=>p.includes('memory-grid-')));
  return { data: paths.filter(p=>p!==qa.missingPhotoThumb&&(p.includes('memory-')||p.includes('circle-profile'))).map(path=>({path,signedUrl:'data:image/svg+xml,'+encodeURIComponent(`<svg data-fixture-path="${path}" xmlns="http://www.w3.org/2000/svg" width="${path.includes('1')?600:450}" height="${path.includes('1')?450:600}" viewBox="0 0 600 450"><rect width="600" height="450" fill="${path.includes('1')?'#b4c9b8':'#e4c9ad'}"/><circle cx="300" cy="210" r="110" fill="#f3ede4"/><text x="300" y="380" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#374d44">Fictional activity photo ${path.includes('1')?'1':'2'}</text></svg>`)})), error: null };
}, download: async () => qa.case.startsWith('share-map') ? ({data:new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#b7c9ac"/><text x="25" y="300">Fictional portrait photo</text></svg>'],{type:'image/svg+xml'}),error:null}) : ({ data: null, error: { message: "Fictional missing photo" } }), upload: async () => ({ data: {}, error: null }), remove: async () => ({ error: null }) });
HTMLMediaElement.prototype.play = async () => {};

function TrendsScenario() {
  const [period,setPeriod]=useState<TrendPeriod>('week');
  const [units,setUnits]=useState<'metric'|'imperial'>('metric');
  const trends=useActivityTrends(user.id,true,period);
  return <div className="mx-auto max-w-3xl px-4 py-3"><button onClick={()=>setUnits(v=>v==='metric'?'imperial':'metric')}>Switch units</button><TrendsTab {...trends} period={period} onPeriodChange={setPeriod} unitSystem={units}/></div>;
}

function PullRefreshScenario() {
  const [count,setCount]=useState(0);
  const [overlay,setOverlay]=useState(false);
  return <div className="mx-auto max-w-xl px-4"><PullToRefresh onRefresh={async()=>{
    qa.pullRefreshCalls=(qa.pullRefreshCalls??0)+1;
    setCount(value=>value+1);
    await syncPolarIfStale(POLAR_PULL_COOLDOWN_MS);
  }}>
    <SwipeActions onEdit={()=>{qa.cardEdits=(qa.cardEdits??0)+1;}}>
      <div data-pull-target onClick={event=>{event.stopPropagation();qa.cardEdits=(qa.cardEdits??0)+1;}} className="rounded-xl border p-5"><h2>Fictional Journal</h2><p>Pull down here to check for missing activities.</p><p>Feed refreshes: {count}</p></div>
    </SwipeActions>
    <TinyTweakStrip userId={user.id}/>
    <button onClick={()=>setOverlay(true)}>Open overlay</button>
    <div data-swipe-ignore className="my-4 rounded border p-4">Photo/swipe control</div>
    <div style={{height:1800}}>Previously logged activities</div>
    {overlay&&<div role="dialog" aria-modal="true" aria-label="Fictional overlay" className="fixed inset-0 bg-white p-8"><button onClick={()=>setOverlay(false)}>Close overlay</button><p>Overlay content</p></div>}
  </PullToRefresh></div>;
}

// A connected fictional import journey using the production hook and cards.
function ImportScenario({ name }: { name: string }) {
  const [feed, setFeed] = useState<any[]>([]);
  const imports = useActivityImports(user.id, () => { qa.importCompletions = (qa.importCompletions ?? 0) + 1; setFeed([...(qa.importRows ?? [])]); });
  const source = name === 'import-strava' ? 'strava' : 'polar';
  qa.importAction = (action:string) => {
    if (action === 'discover') qa.importRows = [{ ...activity, id:'fa000000-0000-4000-8000-000000000010',
      external_source:source, source, import_status:'processing', imported_at:new Date().toISOString(),
      import_updated_at:new Date().toISOString(), title:'Running', route_polyline:null }];
    else if(action === 'ready' || action === 'no-gps') Object.assign(qa.importRows[0], {
      import_status:'ready', import_updated_at:new Date().toISOString(), title:'Morning run Brussels',
      route_polyline:action==='ready'?encodeRoute([[50.835,4.435],[50.837+(qa.routeVariant??0),4.438],[50.839,4.436]]):null,
      route_checked_at:new Date().toISOString(),
    });
    else if(action === 'failed') qa.importRows[0].import_status='failed';
    else if(action === 'stalled') qa.importRows[0].import_updated_at=new Date(Date.now()-180_000).toISOString();
    qa.importNotify?.();
  };
  return <div className="mx-auto max-w-xl space-y-4 px-4">
    <section aria-label="Importing activities" className="space-y-3">{imports.pending.map(row=><ImportingActivityCard key={row.id} activity={row} onMapLoaded={imports.mapLoaded}/>)}</section>
    <h2>Previously logged activities</h2>
    {feed.filter(row=>!imports.blockedIds.has(row.id)&&row.import_status==='ready').map(row=><RecentActivityCard key={row.id}
      activity={row} signedNoteThumbs={{}}
      onEdit={()=>{qa.edited=(qa.edited??0)+1;}} onDeleted={()=>{}} unitSystem="metric" onOpenGallery={()=>{}}/>)}
    <p>A previously logged manual activity</p>
  </div>;
}
const originalChannel = supabase.channel.bind(supabase);
(supabase as any).channel = (...args:any[]) => {
  if(!qa.case.startsWith('import-'))return (originalChannel as any)(...args);
  const channel:any={on:(_event:string,_filter:any,callback:()=>void)=>{qa.importNotify=callback;return channel;},subscribe:()=>channel,unsubscribe:async()=>{},topic:'fixture'};
  return channel;
};

function MapScenario({ name }: { name: string }) {
  const photo=name==='map-photos';
  const source=['map-stored','map-image-error'].includes(name)?'strava':'polar';
  const id='fa000000-0000-4000-8000-000000000010';
  const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#b7c9ac"/><text x="30" y="150">Fictional activity photo</text></svg>');
  const route=source==='strava'?encodeRoute([[50.835,4.435],[50.837,name==='map-image-error'?4.439:4.438],[50.839,4.436],[50.838,4.431],[50.835,4.435]]):null;
  return <div className="mx-auto max-w-xl px-4" style={name==='map-offscreen'?{paddingTop:2000}:undefined}><RecentActivityCard
    activity={{...activity,id,title:'A fictional park loop',notes:'',source,external_source:source,user_enrichment_status:'completed',route_polyline:route,route_checked_at:route?new Date().toISOString():null,photos:photo?[{id:'one',image_path:'fake.jpg',thumb_path:'fake-thumb.jpg'}]:[]}}
    signedNoteThumbs={photo?{[JSON.stringify(["fake-thumb.jpg","fake.jpg"])]:image}:{}}
    onEdit={()=>{qa.mapEdits=(qa.mapEdits??0)+1;}} unitSystem="metric" onOpenGallery={()=>{}}/>
  </div>;
}

function CuratedScenario({close}:{close:()=>void}){
 const [,refresh]=useState(0);qa.refreshCurated=()=>refresh(n=>n+1);
 return <ModalSheet title="Challenge details" sheetClassName="max-w-4xl" onClose={close}><CuratedJourneyDetails challenge={{...fixtureChallenges[0]}}/></ModalSheet>;
}
function Scenario({ name, close, saved }: { name: string; close: () => void; saved: () => void }) {
  if(name.startsWith('share-map'))return <ActivityImageSheet activityId={activity.id} onClose={close}/>;
  if(name==='pull-refresh')return <PullRefreshScenario/>;
  if(name.startsWith("import-"))return <ImportScenario key={name} name={name}/>;
  if(name.startsWith("map-"))return <MapScenario name={name}/>;
  switch (name) {
    case "owner-admin": return <AdminRoute><p>Admin reporting available</p></AdminRoute>;
    case "owner-weekly": return <AdminWeeklyCompanion/>;
    case "profile-email": return <ProfileSettingsPage/>;
    case "email-change-callback": return <EmailChangePage/>;
    case "trends": return <TrendsScenario/>;
    case 'social-admin-reports': return <AdminSocialReports/>;
    case 'feed-journal': return <Home/>;
    case 'feed-social': return <SocialPage/>;
    case 'social-page': return <SocialPage/>;
    case 'social-sharing': return <ActivitySharingSheet activityId="social-owned-activity" onClose={close} onSaved={saved}/>;
    case 'community-join': return <CommunityJoinPage/>;
    case 'memories': case 'memories-empty': case 'memories-recent': return <MemoriesPage userId={user.id}/>;
    case 'memories-reader': case 'memories-missing': case 'memories-error': return <MemoryReader id="memory-0" context={memoryContext} onClose={close} onChange={()=>{}} onUpdated={saved}/>;
    case 'challenge-edit': return <ChallengeForm community='community-one' challenge={fixtureChallenges[0]} onClose={close} onSaved={saved}/>;
    case 'curated-detail': return <CuratedScenario close={close}/>;
    case 'journey-create': return <ChallengeForm journey community='community-one' onClose={close} onSaved={saved}/>;
    case 'challenge-create': return <ChallengeForm community='community-one' onClose={close} onSaved={saved}/>;
    case 'journey-details': return <JourneyDetails challenge='fictional-journey'/>;
    case 'ride-log': return <AddActivityForm initialType='ride' onClose={close} onLogged={saved}/>;
    case "log": return <AddActivityForm initialType="walk" onClose={close} onLogged={saved} />;
    case "metrics-missing": return <AddActivityForm existingActivity={{ ...activity, source: "polar", user_enrichment_status: "pending", distance_km: 0, duration_min: null, type: "run" }} onClose={close} onLogged={saved} />;
    case "import": return <AddActivityForm existingActivity={{ ...activity, source: "polar", user_enrichment_status: "pending" }} onClose={close} onLogged={saved} />;
    case "edit": return <EditActivityModal activity={activity} onClose={close} onUpdated={saved} onDeleted={saved} />;
    case "edit-reflection": return <EditActivityModal activity={activity} reflectionOnly onClose={close} onUpdated={saved} onDeleted={saved} />;
    case "note": return <AddNoteModal activityId={activity.id} onSkip={close} onSave={() => { saved(); close(); }} />;
    case "journal": return <JournalEntryModal open onClose={close} onSaved={saved} />;
    case "journal-edit": return <JournalEntryModal open entry={{ id: "note", text: "Existing words", entry_type: "journal_note" }} onClose={close} onSaved={saved} />;
    case "preset-add": return <AddPresetModal initialType="walk" onClose={close} onSaved={() => { saved(); close(); }} />;
    case "preset-edit": return <EditPresetModal preset={presets[0]} onClose={close} onSaved={() => { saved(); close(); }} onDeleted={saved} />;
    case "preset-page": return <AddPresetPage />;
    case "equipment-add": return <EquipmentFormSheet title="Add equipment" primaryLabel="Add equipment" onClose={close} onSubmit={async () => { await wait(); if (qa.fail) return { ok: false, error: "Simulated save error" }; saved(); return { ok: true }; }} />;
    case "equipment-select": return <EquipmentDialog equipment={equipment} selectedEquipmentIds={[]} onChange={saved} onClose={close} onAddEquipment={async name => ({ ...equipment[0], id: "added", name })} />;
    case "equipment-page": return <ManageEquipmentPage />;
    case "direction-choice": return <DirectionAddModal open onClose={close} onSelectDirection={saved} onSelectMicroAdjustment={saved} />;
    case "direction-measures": return <GoalDirectionSheet group={{ activity_type: "walk", period: "week", goals: [{ ...goal, goal_id: goal.id, current_value: 4, progress_ratio: 0.4 }] }} onClose={close} onEditGoal={saved} onAddGoal={saved} />;
    case "direction-add": return <AddGoalModal onClose={close} onAdded={saved} onDuplicate={saved} existingGoals={[]} />;
    case "direction-edit": return <EditGoalModal goal={goal} onClose={close} onUpdated={saved} onDeleted={saved} />;
    case "tweak": return <MicroAdjustmentCreateModal open onClose={close} onCompleted={saved} />;
    case "tweak-adjust": return <MicroAdjustmentCreateModal open mode="adjust" activeTweak={tweak} onClose={close} onCompleted={saved} />;
    case "tweak-review": return <TinyTweakStrip userId={user.id} />;
    case "companion-response": return <WeeklyCompanionCard post={post} onSaved={saved} />;
    case "companion-settings": return <CompanionSettings onClose={close} />;
    case "admin-weekly": return <AdminWeeklyCompanion />;
    case "admin-weekly-denied": return <AdminWeeklyCompanion />;
    case "settings": return <SettingsPage />;
    case "activity-preferences": return <ActivityPreferencesPage />;
    case "profile-settings":
    case "circle-profile": return <ProfileSettingsPage />;
    case "circle-connections": return <ManageCirclePage />;
    case "circle-invite": return <CircleInvitePage />;
    case "connections": return <ConnectionsPage />;
    case "polar-callback": return <PolarCallbackPage />;
    case "strava-callback": return <StravaCallbackPage />;
    case "login": return <Login />;
    case "signup": return <Signup />;
    case "onboarding":
    case "welcome": return <Welcome userId={`fictional-welcome-${name}-${Date.now()}`} newAccount onStart={() => saved()} />;
    case "empty-journal": return <EmptyJournal userId={user.id} onStart={() => saved()} />;
    case "ourthe-context":
    case "album-context": return <PlusContext.Provider value={{ status: {
      user: user.id, enabled: true, active: true, count: 1, dismissed: false,
      sandbox: true, checked: null, until: null, store: null, renewing: false,
    }, refresh: () => {} }}>
      <StoryActionsProvider userId={user.id}>
        {name === "ourthe-context" ? <OurtheActionsFixture /> : <JournalEntryCard entry={{ id: "fictional-journal", entry_type: "journal_note", text: "The woods were quiet." }} onClick={() => {}} />}
      </StoryActionsProvider>
    </PlusContext.Provider>;
    case "first-memory": return <DiscoveryHint id="first_activity_memory" onExplore={saved} />;
    case "add-choice": return <AddBottomSheet open onClose={close} onSelectActivity={saved} onSelectJournalEntry={saved} />;
    case "type-choice": return <SelectActivityTypeModal open onClose={close} onSelect={saved} />;
    case "drawer": return <Sidebar open onClose={close} />;
    case "export": return <ActivityImageSheet activityId={activity.id} onClose={close} />;
    case "gallery": return <GalleryLightbox open items={[{ key: "one", activity, imagePath: null, thumbPath: null, photoId: null }]} activeIndex={0} onActiveIndexChange={() => {}} onClose={close} signedImages={{}} signedThumbs={{}} />;
    default: return null;
  }
}
function OurtheActionsFixture() {
  const add = useStoryActions();
  return <section>
    <p>Sunday walk</p>
    <button onClick={() => add?.({kind:"activity", source_id:"ourthe-sunday"})}>Add Sunday walk to Story</button>
    <button onClick={() => add?.({kind:"photo", source_id:"bridge"})}>Add bridge photo to Story</button>
  </section>;
}
function MemoryNavigationFixture({ plusActive }: { plusActive?: boolean }) {
  const location=useLocation();
  return <PlusContext.Provider value={{ status: {
    user: user.id, enabled: true, active: !!plusActive, count: 1, dismissed: false,
    sandbox: true, checked: null, until: null, store: null, renewing: false,
  }, refresh: () => {} }}>
    <Layout menuOpen={false} setMenuOpen={()=>{}}>
      {location.pathname==='/calendar'?<CalendarPage/>:location.pathname==='/photos'?<PhotosPage/>:
        location.pathname==='/stories'?<StoriesPage userId={user.id}/>:<MemoriesPage userId={user.id}/>}
    </Layout>
  </PlusContext.Provider>;
}
function Harness() {
  const [name, setName] = useState(""); const [key, setKey] = useState(0); const [open, setOpen] = useState(false);
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const navigate = useNavigate(); const location = useLocation();
  qa.select = (value: string) => { allowFormNavigation(() => navigate(value === "circle-invite" ? "/circle/invite/fictional" : value==='community-join'?'/community/join/'+'a'.repeat(64):(value==='memories-nav'||value.startsWith('stories'))?'/memories':value==='delete-account'?'/delete-account':"/forms", { replace: true })); qa.case = value; qa.fail = false; qa.delay = 0; setName(value); setKey(n => n + 1); setOpen(true); };
  qa.changeCompanionPreference = () => {
    qa.companionFixtureEnabled = false;
    window.dispatchEvent(new Event("movenotes:companion-preferences-changed"));
  };
  qa.setUnits = setUnitSystem;
  qa.checkpoint = () => allowFormNavigation(() => navigate("/forms?checkpoint=1"));
  qa.navigate = (to: string) => navigate(to);
  const close = () => { qa.closed++; setOpen(false); };
  return <UnitContext.Provider value={{ unitSystem, setUnitSystem }}><FormNavigationGuard /><SocialTermsPrompt />
    <main className="p-4" style={{ minHeight: 1800 }}><button type="button" onClick={() => setOpen(true)}>Open form</button><p>Fictional form QA only</p>
      {location.pathname==='/delete-account'&&<DeleteAccountPage account={qa.signedOut?undefined:user}/>}
      {(name==='memories-nav'||name.startsWith('stories'))?<MemoryNavigationFixture key={key} plusActive={name==='stories'}/>:(["/forms","/settings","/settings/profile","/settings/circle","/circle","/signup","/login","/auth/email-change"].includes(location.pathname) || location.pathname.startsWith("/circle/invite/") || location.pathname.startsWith('/community/join/')) && open && <Scenario key={key+location.pathname} name={location.pathname==="/auth/email-change"?"email-change-callback":location.pathname==="/signup"?"signup":location.pathname==="/login"?"login":location.pathname==="/settings/profile"?"profile-settings":location.pathname==="/settings"?"settings":location.pathname==="/settings/circle"?"circle-connections":name} close={close} saved={() => qa.saved++} />}
    </main>
  </UnitContext.Provider>;
}
const router = createBrowserRouter([{ path: "*", element: <Harness /> }, { path: "/circle/invite/:token", element: <Harness /> },{path:'/community/join/:token',element:<Harness/>}]);
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
