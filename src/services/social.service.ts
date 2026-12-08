import { supabase } from '../supabaseClient';
import { SOCIAL_UPDATED_EVENT, SOCIAL_TERMS_REQUIRED_EVENT } from '../config/social';
import { socialMediaUrl } from '../lib/socialMedia';
import { attachMoveMiles } from './moveMiles.service';
import type { Json,Database } from '../database.types';

export type SocialAudience = { id:string;kind:'circle'|'community';name:string;community_id:string|null;role:'owner'|'admin'|'member'|null;mode:'manual'|'all'|'types';types:string[];description:string|null };
export type SocialHome = {enabled:boolean;circle?:string;audiences:SocialAudience[]};
export type SocialContext = {id:string;audience:string;kind:'circle'|'community';community:string|null;name:string};
export type SocialActivity = {has_map?:boolean;id:string;date:string;shared_at:string;author_id:string;author:string;title:string|null;type:string;distance_km:number|null;duration_min:number|null;move_miles?:number|null;public_note:string|null;photos:Array<{id:string;order:number}>;contexts:SocialContext[];comment_count?:number;reaction_counts?:Array<{reaction:string;count:number}>};
export type SocialSettings = {private:boolean;moderated?:boolean;public_note:string|null;legacy_photo:boolean;has_legacy_photo:boolean;photos:Array<{id:string;shared:boolean;thumb:string;moderated?:boolean}>;audiences:Array<{id:string;name:string;shared:boolean}>};
export type SocialComment = {id:string;author_id:string;author:string;body:string;created_at:string;can_delete:boolean;has_avatar?:boolean};
export type Conversation = {can_moderate:boolean;comments:SocialComment[];reactions:Array<{reaction:string;count:number}>;my_reaction:string|null;blocked?:boolean;reports?:Array<{id:string;reason:string;comment_id:string|null}>;has_more?:boolean;before?:{created_at:string;id:string}|null;comment_count?:number};
export type Community = {id:string;name:string;description:string;owner_id:string;members:Array<{id:string;name:string;role:'owner'|'admin'|'member'}>};
export type ChallengeRoute={slug:string;version:number;geometryVersion:string;title:string;targetKm:string};
export type Challenge = {route?:ChallengeRoute;id:string;title:string;metric:'distance'|'duration'|'count'|'days'|'virtual_distance';target:number|string;types:string[];starts_on:string;ends_on:string|null;time_zone:string;total:number|string;mine:number|string;participating:boolean;state:'upcoming'|'active'|'completed'|'cancelled'|'draft'|'closed';activity_scope?:'all'|'selected';policy_version?:string;contributors_count?:number;destination_reached?:boolean;closed_at?:string|null;has_cover?:boolean;cover_updated_at?:string|null};

type SocialFunction = 'social_home'|'social_set_rule'|'social_activity'|'social_community'|'social_invite'|'social_feed'|'social_discussion'|'social_challenges'|'social_own_comments'|'social_delete_own_comment'|'social_remove_community_activity'|'social_map_consent'|'social_journey_details'|'social_journey_catalog'|'social_journey_route'|'social_terms'|'social_blocked_accounts'|'social_unblock'|'social_safety_action'|'admin_social_reports'|'admin_social_resolve';
export type SocialChange = {
  name: SocialFunction;
  activity?: string;
  action?: string;
  kind?: string;
  blockedAuthor?: string;
};
async function call<T>(name:SocialFunction,args:Record<string,Json|undefined>={},mutates=false,blockedAuthor?:string):Promise<T> {
  const {data,error}=await supabase.rpc(name as keyof Database['public']['Functions'],args as never);
  if(error){
    if(error.message==='Accept the Social Terms before publishing.') window.dispatchEvent(new Event(SOCIAL_TERMS_REQUIRED_EVENT));
    throw Object.assign(new Error(error.message), { code: error.code });
  }
  if (mutates) window.dispatchEvent(new CustomEvent<SocialChange>(SOCIAL_UPDATED_EVENT, {
    detail: {
      name,
      activity: typeof args.p_activity === 'string' ? args.p_activity : undefined,
      action: typeof args.p_action === 'string' ? args.p_action : undefined,
      kind: typeof args.p_kind === 'string' ? args.p_kind : undefined,
      blockedAuthor,
    },
  }));
  return data as unknown as T;
}
export const socialHome=async()=>{const home=await call<SocialHome>('social_home');return {...home,audiences:home.audiences||[]};};
export const socialRule=(audience:string,mode:string,types:string[])=>call<void>('social_set_rule',{p_audience:audience,p_mode:mode,p_types:types,p_zone:Intl.DateTimeFormat().resolvedOptions().timeZone},true);
export const socialSettings=(id:string,change?:Json)=>call<SocialSettings>('social_activity',{p_activity:id,...(change?{p_change:change}:{})},!!change);
export const socialCommunity=(action:string,id?:string,data:Json={})=>call<Community&{ok?:boolean}>('social_community',{p_action:action,p_id:id,p_data:data},action!=='get');
export const socialInvite=(action:string,community?:string,token?:string)=>call<{status?:string;name?:string;description?:string;token?:string;id?:string;expires_at?:string}>('social_invite',{p_action:action,p_community:community,p_token:token},action!=='preview'&&action!=='get');
export const socialFeedPage=(audience?:string,before?:SocialActivity,activity?:string)=>call<SocialActivity[]>('social_feed',{p_audience:audience,p_activity:activity,...(before?{p_before:{date:before.date,shared_at:before.shared_at,id:before.id}}:{})});
export const socialFeed=async(audience?:string,before?:SocialActivity,activity?:string)=>attachMoveMiles(await socialFeedPage(audience,before,activity));
export const socialConversation=(activity:string,action='read',data:Json={})=>call<Conversation>('social_discussion',{p_activity:activity,p_action:action,p_data:data},action!=='read');
export async function socialHistory(activity:string,pages=1) {
 let value=await socialConversation(activity);
 for(let page=1;page<pages&&value.has_more&&value.before;page++){
  const older=await socialConversation(activity,'read',{before:value.before});
  const seen=new Set<string>();const comments=[...older.comments,...value.comments].filter(c=>{if(seen.has(c.id))return false;seen.add(c.id);return true;});
  value={...value,comments,has_more:older.has_more,before:older.before};
 }
 return value;
}
export const socialChallenges=(community:string,action='list',data:Json={})=>call<Challenge[]>('social_challenges',{p_community:community,p_action:action,p_data:data},action!=='list');
export async function socialChallengeCover(challenge:string):Promise<string>{
 const {data,error}=await supabase.functions.invoke('social-media',{body:{challenge}});
 if(error||!data?.url)throw new Error('Cover unavailable');return socialMediaUrl(data.url,import.meta.env.VITE_SUPABASE_URL);
}
export type OwnComments={comments:Array<{id:string;body:string;created_at:string}>;has_more:boolean;before:{created_at:string;id:string}|null};
export const socialOwnComments=(before?:OwnComments['before'])=>call<OwnComments>('social_own_comments',before?{p_before:before}:{});
export const socialDeleteOwnComment=(id:string)=>call<boolean>('social_delete_own_comment',{p_id:id},true);
export const socialRemovePlacement=(activity:string,community:string)=>call<void>('social_remove_community_activity',{p_activity:activity,p_community:community},true);
export async function socialCommentAvatar(activity:string,author:string):Promise<string>{
 const {data,error}=await supabase.functions.invoke('social-media',{body:{activity,author}});
 if(error||!data?.url)throw new Error('Photo unavailable');return socialMediaUrl(data.url,import.meta.env.VITE_SUPABASE_URL);
}
export async function socialPhoto(context:string,photo:string,thumb=false):Promise<string> {
  const {data,error}=await supabase.functions.invoke('social-media',{body:{context,photo,thumb}});
  if(error||!data?.url)throw new Error('Photo unavailable');return socialMediaUrl(data.url,import.meta.env.VITE_SUPABASE_URL);
}

export type SocialMapConsent = { decided:boolean; enabled:boolean; has_route:boolean };
export const socialMapConsent=(enabled?:boolean)=>call<SocialMapConsent>('social_map_consent',
 enabled===undefined?{}:{p_enabled:enabled},enabled!==undefined);
export async function socialRoute(activity:string,signal?:AbortSignal):Promise<import('../../supabase/functions/_shared/activityRoute').RoutePoint[][]|null> {
 const {data,error}=await supabase.functions.invoke('social-route',{body:{activity},signal});
 if(error){
  if((error.context as Response|undefined)?.status===404)return null;
  throw new Error('Could not load the shared map.');
 }
 return data?.segments??null;
}

export type JourneyDetails = { summary:Challenge; policy:typeof import('../../supabase/functions/_shared/journey-distance-v1.json'); own:Array<{id:string;title:string|null;type:string;occurred_at:string;amount:string;calculation:import('../../supabase/functions/_shared/journeyDistance').ContributionCalculation}> };
export const socialJourneyDetails=(challenge:string)=>call<JourneyDetails>('social_journey_details',{p_challenge:challenge});

export type CuratedRouteDetails={summary:Challenge;template:import('../lib/curatedJourneys').JourneyTemplate;reached:string[];next:import('../lib/curatedJourneys').JourneyWaypoint|null};
export const socialCuratedRoute=(challenge:string)=>call<CuratedRouteDetails>('social_journey_route',{p_challenge:challenge});

export type SocialSafetyKind = 'user' | 'activity' | 'comment' | 'photo' | 'block';
export type BlockedAccount = { id: string; name: string };
export const socialTerms = (version?: string) =>
  call<{ accepted: boolean; version: string }>('social_terms', version ? { p_accept_version: version } : {});
export const socialBlockedAccounts = () => call<BlockedAccount[]>('social_blocked_accounts');
export const socialUnblock = (id: string) => call<void>('social_unblock', { p_user: id }, true);
export const socialSafetyAction = (activity: string, kind: SocialSafetyKind, content?: string, reason?: string, blockedAuthor?: string) =>
  call<void>('social_safety_action', { p_activity: activity, p_kind: kind, p_content: content, p_reason: reason }, kind === 'block', blockedAuthor);

export type SocialModerationReport = {
  id: string;
  kind: Exclude<SocialSafetyKind, 'block'>;
  reason: string;
  evidence: string | null;
  created_at: string;
  subject: string;
  has_photo: boolean;
};
export const adminSocialReports = (before?: Pick<SocialModerationReport, 'created_at' | 'id'>) =>
  call<SocialModerationReport[]>('admin_social_reports', before ? { p_before: before } : {});
export const adminResolveSocialReport = (id: string, action: 'dismiss' | 'remove' | 'suspend') =>
  call<void>('admin_social_resolve', { p_report: id, p_action: action });
export async function adminSocialReportPhoto(id: string) {
  const { data, error } = await supabase.functions.invoke('social-media', { body: { report: id } });
  if (error || !data?.url) throw new Error('Photo unavailable');
  return socialMediaUrl(data.url, import.meta.env.VITE_SUPABASE_URL);
}
