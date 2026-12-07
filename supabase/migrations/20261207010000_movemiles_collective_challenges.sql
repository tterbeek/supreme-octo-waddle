-- MoveMiles reuses the established journey-distance calculation. The goals
-- table stores equivalent virtual kilometres; the UI converts for display.
create or replace function public.user_move_miles_km(p_user uuid,p_start date,p_end date)
returns numeric language sql stable security definer set search_path=public,pg_temp as $$
 with per_activity as (
  select a.id,a.date,
   public.calculate_journey_contribution(jsonb_build_object(
    'activityType',a.type,'durationMinutes',a.duration_min,'distanceKm',a.distance_km,'effort',a.effort,
    'bike',case when a.type='ride' then jsonb_build_object('mode',coalesce(b.mode,'unknown'),'source',coalesce(b.source,'unspecified'))
                else jsonb_build_object('mode','not_applicable','source',null) end
   ),'journey-distance-v1') calculation
  from public.activities a left join public.journey_bike_snapshots b on b.activity_id=a.id
  where a.user_id=p_user and a.date>=p_start and a.date<p_end and a.import_status='ready'
 ), per_day as (
  select date,
   coalesce(sum((calculation->>'rawJourneyKm')::numeric) filter(where calculation->>'basis' not in('participation','invalid')),0)
   + case when count(*) filter(where calculation->>'basis'='participation')>0 then 1 else 0 end amount
  from per_activity group by date
 ) select coalesce(sum(amount),0) from per_day;
$$;
revoke all on function public.user_move_miles_km(uuid,date,date) from public,anon,authenticated,service_role;

alter table public.goals drop constraint goals_metric_check;
alter table public.goals add constraint goals_metric_check check(metric in('distance','duration','count','move_miles'));
alter table public.goals add constraint goals_move_miles_all_activities
 check(metric<>'move_miles' or activity_type='any');

create or replace function public.stats_goal_progress(user_id uuid)
returns table(goal_id uuid,name text,activity_type text,metric text,period text,target numeric,current_value numeric,unit text,progress_ratio numeric,comparison_pct numeric)
language plpgsql security definer set search_path=public,pg_temp as $$
declare caller uuid:=auth.uid();target_user uuid:=user_id;
begin
 if caller is null or caller<>target_user then raise exception 'unauthorized';end if;
 return query
 with goal_data as (
  select g.*,case g.period when 'week' then date_trunc('week',current_date)::date
   when 'month' then date_trunc('month',current_date)::date else date_trunc('year',current_date)::date end start_current
  from public.goals g where g.user_id=target_user
 ), periods as (
  select gd.*,case gd.period when 'week' then gd.start_current+interval '1 week'
   when 'month' then gd.start_current+interval '1 month' else gd.start_current+interval '1 year' end end_current,
   case gd.period when 'week' then gd.start_current-interval '1 week'
   when 'month' then gd.start_current-interval '1 month' else gd.start_current-interval '1 year' end start_last
  from goal_data gd
 ), spans as (
  select p.*,case p.period when 'week' then p.start_last+interval '1 week'
   when 'month' then p.start_last+interval '1 month' else p.start_last+interval '1 year' end end_last,
   case p.period when 'week' then p.start_last-interval '1 week'
   when 'month' then p.start_last-interval '1 month' else p.start_last-interval '1 year' end start_prev
  from periods p
 ), current_period as (
  select s.id goal_id,sum(a.distance_km) dist,sum(a.duration_min) dur,count(a.id) cnt,
   case when s.metric='move_miles' then public.user_move_miles_km(target_user,s.start_current::date,s.end_current::date) else 0 end move_km
  from spans s left join public.activities a on a.user_id=target_user and a.date>=s.start_current and a.date<s.end_current
   and (s.activity_type='any' or a.type=s.activity_type)
  group by s.id,s.metric,s.start_current,s.end_current
 ), last_period as (
  select s.id goal_id,sum(a.distance_km) dist,sum(a.duration_min) dur,count(a.id) cnt,
   case when s.metric='move_miles' then public.user_move_miles_km(target_user,s.start_last::date,s.end_last::date) else 0 end move_km
  from spans s left join public.activities a on a.user_id=target_user and a.date>=s.start_last and a.date<s.end_last
   and (s.activity_type='any' or a.type=s.activity_type)
  group by s.id,s.metric,s.start_last,s.end_last
 ), prev_period as (
  select s.id goal_id,sum(a.distance_km) dist,sum(a.duration_min) dur,count(a.id) cnt,
   case when s.metric='move_miles' then public.user_move_miles_km(target_user,s.start_prev::date,s.start_last::date) else 0 end move_km
  from spans s left join public.activities a on a.user_id=target_user and a.date>=s.start_prev and a.date<s.start_last
   and (s.activity_type='any' or a.type=s.activity_type)
  group by s.id,s.metric,s.start_prev,s.start_last
 )
 select s.id,s.name,s.activity_type,s.metric,s.period,s.target,
  case s.metric when 'distance' then coalesce(c.dist,0) when 'duration' then coalesce(c.dur,0)
   when 'move_miles' then coalesce(c.move_km,0) else coalesce(c.cnt,0) end,
  case when s.metric in('distance','move_miles') then 'km' when s.metric='duration' then 'min' else 'activities' end,
  case when s.target>0 then least(1,(case s.metric when 'distance' then coalesce(c.dist,0)
   when 'duration' then coalesce(c.dur,0) when 'move_miles' then coalesce(c.move_km,0) else coalesce(c.cnt,0) end)/s.target) else 0 end,
  case when (case s.metric when 'distance' then coalesce(pv.dist,0) when 'duration' then coalesce(pv.dur,0)
   when 'move_miles' then coalesce(pv.move_km,0) else coalesce(pv.cnt,0) end)>0 then
   ((case s.metric when 'distance' then coalesce(ls.dist,0) when 'duration' then coalesce(ls.dur,0)
    when 'move_miles' then coalesce(ls.move_km,0) else coalesce(ls.cnt,0) end)/
    (case s.metric when 'distance' then coalesce(pv.dist,0) when 'duration' then coalesce(pv.dur,0)
    when 'move_miles' then coalesce(pv.move_km,0) else coalesce(pv.cnt,0) end)-1)*100 else null end
 from spans s left join current_period c on c.goal_id=s.id left join last_period ls on ls.goal_id=s.id
 left join prev_period pv on pv.goal_id=s.id order by s.period,s.updated_at desc nulls last,s.id;
end;$$;

create or replace function public.get_goal_history_dots(user_id uuid,max_periods integer default 5)
returns table(goal_id uuid,period_start date,period_end date,period_value numeric,dot_state integer)
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare caller uuid:=auth.uid();target_user uuid:=user_id;k int:=greatest(1,least(coalesce(max_periods,5),12));
begin
 if caller is null or caller<>target_user then raise exception 'unauthorized';end if;
 return query
 with goals_scoped as (
  select g.id goal_id,g.activity_type,g.metric,g.period,g.target,g.effective_from,
   case g.period when 'week' then date_trunc('week',current_date)::date when 'month' then date_trunc('month',current_date)::date else date_trunc('year',current_date)::date end current_start
  from public.goals g where g.user_id=target_user
 ), periods as (
  select gs.goal_id,gs.activity_type,gs.metric,gs.period,gs.target,gs.effective_from,p_start::date period_start,
   case gs.period when 'week' then (p_start+interval '1 week')::date when 'month' then (p_start+interval '1 month')::date else (p_start+interval '1 year')::date end period_end,gs.current_start
  from goals_scoped gs join lateral generate_series(
   gs.current_start::timestamptz-case gs.period when 'week' then interval '1 week'*(k+6) when 'month' then interval '1 month'*(k+6) else interval '1 year'*(k+6) end,
   gs.current_start::timestamptz-case gs.period when 'week' then interval '1 week' when 'month' then interval '1 month' else interval '1 year' end,
   case gs.period when 'week' then interval '1 week' when 'month' then interval '1 month' else interval '1 year' end
  ) p_start on true
 ), eligible_periods as (
  select p.* from periods p where p.period_end>=p.effective_from and p.period_end<=p.current_start
 ), totals as (
  select ep.goal_id,ep.period_start,ep.period_end,ep.metric,ep.target,sum(a.distance_km) dist,sum(a.duration_min) dur,count(a.id) cnt,
   case when ep.metric='move_miles' then public.user_move_miles_km(target_user,ep.period_start,ep.period_end) else 0 end move_km
  from eligible_periods ep left join public.activities a on a.user_id=target_user and a.date>=ep.period_start and a.date<ep.period_end
   and (ep.activity_type='any' or a.type=ep.activity_type)
  group by ep.goal_id,ep.period_start,ep.period_end,ep.metric,ep.target
 ), shaped as (
  select t.goal_id,t.period_start,t.period_end,case t.metric when 'distance' then coalesce(t.dist,0)::numeric
   when 'duration' then coalesce(t.dur,0)::numeric when 'move_miles' then coalesce(t.move_km,0)::numeric else coalesce(t.cnt,0)::numeric end period_value,t.target
  from totals t
 ), ranked as (
  select s.*,row_number() over(partition by s.goal_id order by s.period_start desc) rn from shaped s
 )
 select r.goal_id,r.period_start,r.period_end,r.period_value,case when r.target<=0 then null when r.period_value>=r.target*0.9 then 2 when r.period_value>=r.target*0.5 then 1 else 0 end
 from ranked r where r.rn<=k order by r.goal_id,r.period_start asc;
end;$$;

-- Confirm the owner-verified condition before removing the obsolete mode.
do $$ begin
 if exists(select 1 from public.community_challenges where scope<>'collective') then
  raise exception 'Personal-target Challenges exist; refusing to remove their mode';
 end if;
end;$$;

create or replace function public.journey_challenge_guard() returns trigger language plpgsql as $$
begin
 if TG_OP='UPDATE' and old.metric='virtual_distance' then
  if new.journey_policy_version is distinct from old.journey_policy_version and (old.status<>'draft' or new.metric='virtual_distance') then raise exception 'The calculation policy is pinned';end if;
  if old.status<>'draft' and (new.metric,new.types,new.activity_scope,new.starts_on,new.time_zone,new.route_version)
   is distinct from (old.metric,old.types,old.activity_scope,old.starts_on,old.time_zone,old.route_version)
   then raise exception 'Active challenge rules are fixed; create a new challenge for different rules';end if;
  if old.status in('closed','cancelled') and new.status<>old.status then raise exception 'This challenge cannot be reopened';end if;
  if old.closed_at is not null and new.closed_at is distinct from old.closed_at then raise exception 'The closure cutoff is fixed';end if;
 end if;return new;
end;$$;

create or replace function public.curated_challenge_guard() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare template public.journey_templates;begin
 if TG_OP='UPDATE' and old.journey_template_slug is not null and
  (new.journey_template_slug,new.journey_template_version) is distinct from (old.journey_template_slug,old.journey_template_version)
  then raise exception 'Create another challenge to change its route';end if;
 if new.journey_template_slug is not null then
  select * into template from public.journey_templates where slug=new.journey_template_slug and version=new.journey_template_version;
  if not found then raise exception 'Route unavailable';end if;
  if new.metric<>'virtual_distance' then raise exception 'Curated routes require MoveMiles';end if;
  new.target:=template.target_km;new.route_version:=template.slug||'@'||template.version||':'||template.geometry_version;
 end if;return new;
end;$$;

create or replace function public.social_challenge_values_legacy(p_challenge uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 with challenge as(select * from public.community_challenges where id=p_challenge and public.social_enabled() and public.social_member(community_id,auth.uid())), eligible as (
  select distinct a.id,a.user_id,a.distance_km,a.duration_min,a.started_at,a.created_at,
   case when a.started_at is not null then (a.started_at at time zone c.time_zone)::date else a.date end day_key
  from challenge c join public.social_audiences d on d.community_id=c.community_id join public.social_contexts s on s.audience_id=d.id
  join public.activities a on a.id=s.activity_id where c.status in('active','closed') and public.social_can_read(s.id)
   and public.social_member(c.community_id,a.user_id) and (cardinality(c.types)=0 or a.type=any(c.types))
 ), in_period as (
  select e.* from eligible e cross join challenge c where day_key>=c.starts_on and day_key<c.ends_on
   and (c.closed_at is null or (e.started_at is not null and e.started_at<c.closed_at)
    or (e.started_at is null and (day_key<(c.closed_at at time zone c.time_zone)::date or (day_key=(c.closed_at at time zone c.time_zone)::date and e.created_at at time zone 'UTC'<c.closed_at))))
 ), progress as (
  select c.*,case c.metric when 'distance' then coalesce((select sum(distance_km) from in_period where distance_km>=0 and distance_km<'Infinity'::numeric),0)
    when 'duration' then coalesce((select sum(duration_min) from in_period where duration_min>=0 and duration_min<'Infinity'::numeric),0)
    when 'days' then (select count(distinct day_key) from in_period) else (select count(*) from in_period) end total,
   case c.metric when 'distance' then coalesce((select sum(distance_km) from in_period where user_id=auth.uid() and distance_km>=0 and distance_km<'Infinity'::numeric),0)
    when 'duration' then coalesce((select sum(duration_min) from in_period where user_id=auth.uid() and duration_min>=0 and duration_min<'Infinity'::numeric),0)
    when 'days' then (select count(distinct day_key) from in_period where user_id=auth.uid()) else (select count(*) from in_period where user_id=auth.uid()) end mine
  from challenge c
 ) select jsonb_build_object('id',id,'title',title,'metric',metric,'target',target,'types',types,'starts_on',starts_on,'ends_on',ends_on,
  'time_zone',time_zone,'total',total,'mine',mine,'participating',true,'has_cover',cover_image_path is not null and cover_owner_id is not null,
  'cover_updated_at',cover_updated_at,'closed_at',closed_at,'state',case when status='cancelled' then 'cancelled' when status='closed' then 'closed'
   when (now() at time zone time_zone)::date>=ends_on then 'completed' when (now() at time zone time_zone)::date<starts_on then 'upcoming' else 'active' end) from progress;
$$;

create or replace function public.social_challenge_values(p_challenge uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare ch public.community_challenges;total numeric;mine numeric;people bigint;
begin
 select * into ch from public.community_challenges where id=p_challenge;
 if not found or not public.social_enabled() or not public.social_member(ch.community_id,auth.uid()) then return null;end if;
 if ch.metric<>'virtual_distance' then return public.social_challenge_values_legacy(p_challenge)||jsonb_build_object('activity_scope',ch.activity_scope);end if;
 perform public.reconcile_journey(ch.id);
 select coalesce(sum(journey_km),0),coalesce(sum(journey_km) filter(where user_id=auth.uid()),0),count(distinct user_id) filter(where journey_km>0)
 into total,mine,people from public.journey_contributions c where c.challenge_id=ch.id and c.active
  and exists(select 1 from public.activities a join public.community_members cm on cm.community_id=ch.community_id and cm.user_id=a.user_id and cm.status='active'
   where a.id=c.activity_id and a.journey_revision=c.activity_revision and not a.social_private
    and exists(select 1 from public.social_contexts s join public.social_audiences d on d.id=s.audience_id where s.activity_id=a.id and s.revoked_at is null and d.community_id=ch.community_id));
 return jsonb_build_object('id',ch.id,'title',ch.title,'metric',ch.metric,'target',ch.target::text,'types',ch.types,'activity_scope',ch.activity_scope,
  'starts_on',ch.starts_on,'ends_on',ch.ends_on,'time_zone',ch.time_zone,'total',total::text,'mine',mine::text,'contributors_count',people,
  'participating',true,'policy_version',ch.journey_policy_version,'closed_at',ch.closed_at,
  'has_cover',ch.cover_image_path is not null and ch.cover_owner_id is not null,'cover_updated_at',ch.cover_updated_at,
  'route',case when ch.journey_template_slug is null then null else
   (select jsonb_build_object('slug',t.slug,'version',t.version,'geometryVersion',t.geometry_version,'title',t.snapshot->>'title','targetKm',t.target_km::text)
    from public.journey_templates t where t.slug=ch.journey_template_slug and t.version=ch.journey_template_version) end,
  'destination_reached',total>=ch.target and ch.status in('active','closed'),
  'state',case when ch.status='active' and (now() at time zone ch.time_zone)::date<ch.starts_on then 'upcoming' else ch.status end);
end;$$;

create or replace function public.social_challenges_legacy(p_community uuid,p_action text default 'list',p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare ch public.community_challenges;v_challenge_id uuid;uid uuid:=auth.uid();begin
 if uid is null or not public.social_enabled() or not public.social_member(p_community,uid) then raise exception 'Community unavailable';end if;
 if p_data?'scope' and coalesce(p_data->>'scope','')<>'collective' then raise exception 'Challenges are always collective; update MoveNotes to continue';end if;
 if p_action in('create','update') then
  p_data:=p_data||jsonb_build_object('activity_scope',coalesce(p_data->>'activity_scope',case when jsonb_array_length(coalesce(p_data->'types','[]'))>0 then 'selected' else 'all' end));
  if p_data->>'activity_scope' not in('all','selected') or (p_data->>'activity_scope'='selected' and jsonb_array_length(coalesce(p_data->'types','[]'))=0) then raise exception 'Choose eligible activity types';end if;
  if p_data->>'activity_scope'='all' then p_data:=p_data||'{"types":[]}'::jsonb;end if;
  if not public.social_admin(p_community,uid) then raise exception 'Not authorized';end if;
  if not public.social_rate('challenge:'||uid,10) then raise exception 'Please try again shortly';end if;
  if not exists(select 1 from pg_timezone_names where name=p_data->>'time_zone') then raise exception 'Invalid timezone';end if;
  if not coalesce(p_data->'types','[]')<@'["run","ride","walk","strength","yoga","dance","hike","swim","meditation","restore","other"]'::jsonb then raise exception 'Invalid activity types';end if;
  if p_action='create' then
   insert into public.community_challenges(community_id,creator_id,title,metric,target,types,starts_on,ends_on,time_zone,activity_scope)
   values(p_community,uid,btrim(p_data->>'title'),p_data->>'metric',(p_data->>'target')::numeric,
    array(select jsonb_array_elements_text(coalesce(p_data->'types','[]'))),(p_data->>'starts_on')::date,(p_data->>'ends_on')::date,p_data->>'time_zone',p_data->>'activity_scope') returning * into ch;
  else
   v_challenge_id:=(p_data->>'id')::uuid;select * into ch from public.community_challenges where id=v_challenge_id and community_id=p_community for update;
   if not found then raise exception 'Challenge unavailable';end if;
   update public.community_challenges set title=btrim(p_data->>'title'),metric=p_data->>'metric',target=(p_data->>'target')::numeric,
    types=array(select jsonb_array_elements_text(coalesce(p_data->'types','[]'))),starts_on=(p_data->>'starts_on')::date,ends_on=(p_data->>'ends_on')::date,
    time_zone=p_data->>'time_zone',activity_scope=p_data->>'activity_scope',journey_policy_version=null,
    status=case when ch.metric='virtual_distance' and ch.status='draft' then 'active' else status end where id=ch.id;
  end if;
  if p_data?'cover_path' then perform public.social_set_challenge_cover(ch.id,p_community,p_data->>'cover_path');end if;
 elsif p_action='cover' then
  if not public.social_rate('challenge:'||uid,10) then raise exception 'Please try again shortly';end if;
  perform public.social_set_challenge_cover((p_data->>'id')::uuid,p_community,p_data->>'cover_path');
 elsif p_action='cancel' then
  v_challenge_id:=(p_data->>'id')::uuid;select * into ch from public.community_challenges where id=v_challenge_id and community_id=p_community for update;
  if not found then raise exception 'Challenge unavailable';end if;
  if not public.social_admin(p_community,uid) then raise exception 'Not authorized';end if;
  update public.community_challenges set status='cancelled' where id=ch.id;
 elsif p_action in('join','leave') then raise exception 'Challenges include all Community members; individual joining or leaving is unavailable';
 elsif p_action<>'list' then raise exception 'Unknown challenge action';end if;
 return (select coalesce(jsonb_agg(public.social_challenge_values(id) order by created_at desc,id),'[]') from public.community_challenges where community_id=p_community);
end;$$;

create or replace function public.social_challenges_original(p_community uuid,p_action text default 'list',p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare ch public.community_challenges;uid uuid:=auth.uid();is_virtual boolean;selected text[];selection text;desired text;
begin
 if uid is null or not public.social_enabled() or not public.social_member(p_community,uid) then raise exception 'Community unavailable';end if;
 if p_data?'scope' and coalesce(p_data->>'scope','')<>'collective' then raise exception 'Challenges are always collective; update MoveNotes to continue';end if;
 if p_data->>'journey_template_slug' is not null and p_data->>'metric' is distinct from 'virtual_distance' then raise exception 'Curated routes require MoveMiles';end if;
 if p_action='close' then
  if not public.social_admin(p_community,uid) then raise exception 'Not authorized';end if;
  if not public.social_rate('challenge-close:'||uid,10) then raise exception 'Please try again shortly';end if;
  select * into ch from public.community_challenges where id=(p_data->>'id')::uuid and community_id=p_community for update;
  if not found or ch.status<>'active' then raise exception 'Only active challenges can be closed';end if;
  update public.community_challenges set status='closed',closed_at=clock_timestamp() where id=ch.id;
  return public.social_challenges_legacy(p_community,'list','{}');
 end if;
 if p_action='list' then return public.social_challenges_legacy(p_community,p_action,p_data);end if;
 if p_action in('join','leave') then raise exception 'All Community members participate automatically';end if;
 if p_action<>'create' then select * into ch from public.community_challenges where id=(p_data->>'id')::uuid and community_id=p_community;end if;
 is_virtual:=p_data->>'metric'='virtual_distance' or ch.metric='virtual_distance';
 if p_action='update' and ch.metric='virtual_distance' and ch.status='draft' and p_data->>'metric'<>'virtual_distance' then return public.social_challenges_legacy(p_community,p_action,p_data);end if;
 if not coalesce(is_virtual,false) then return public.social_challenges_legacy(p_community,p_action,p_data);end if;
 if not public.social_admin(p_community,uid) then raise exception 'Not authorized';end if;
 if not public.social_rate('virtual-challenge:'||uid,10) then raise exception 'Please try again shortly';end if;
 if p_action in('create','update') then
  if p_action='update' and (ch.id is null or ch.metric<>'virtual_distance') then raise exception 'Create a new challenge to use MoveMiles';end if;
  if p_data->>'metric'<>'virtual_distance' then raise exception 'Create a new challenge to change its measure';end if;
  if not exists(select 1 from pg_timezone_names where name=p_data->>'time_zone') then raise exception 'Invalid timezone';end if;
  selection:=coalesce(p_data->>'activity_scope','all');selected:=array(select jsonb_array_elements_text(coalesce(p_data->'types','[]')));
  if selection not in('all','selected') or (selection='selected' and cardinality(selected)=0)
   or not selected<@array['run','ride','walk','strength','yoga','dance','hike','swim','meditation','restore','other'] then raise exception 'Choose eligible activity types';end if;
  if selection='all' then selected:='{}';end if;desired:=coalesce(p_data->>'status','active');
  if p_action='create' then
   if desired not in('draft','active') then raise exception 'Invalid challenge status';end if;
   insert into public.community_challenges(community_id,creator_id,title,metric,target,types,activity_scope,starts_on,ends_on,time_zone,status,journey_policy_version,activated_at,journey_template_slug,journey_template_version)
   values(p_community,uid,btrim(p_data->>'title'),'virtual_distance',(p_data->>'target')::numeric,selected,selection,(p_data->>'starts_on')::date,
    nullif(p_data->>'ends_on','')::date,p_data->>'time_zone',desired,'journey-distance-v1',case when desired='active' then now() end,
    nullif(p_data->>'journey_template_slug',''),(p_data->>'journey_template_version')::integer) returning * into ch;
  else
   if ch.status<>'draft' then desired:=ch.status;end if;if desired not in('draft','active','closed','cancelled') then raise exception 'Invalid challenge status';end if;
   update public.community_challenges set title=btrim(p_data->>'title'),target=(p_data->>'target')::numeric,types=selected,activity_scope=selection,
    starts_on=(p_data->>'starts_on')::date,ends_on=nullif(p_data->>'ends_on','')::date,time_zone=p_data->>'time_zone',status=desired,
    journey_template_slug=case when p_data?'journey_template_slug' then nullif(p_data->>'journey_template_slug','') else journey_template_slug end,
    journey_template_version=case when p_data?'journey_template_version' then (p_data->>'journey_template_version')::integer else journey_template_version end,
    activated_at=case when desired='active' then coalesce(activated_at,now()) else activated_at end where id=ch.id;
  end if;
  if p_data?'cover_path' then perform public.social_set_challenge_cover(ch.id,p_community,p_data->>'cover_path');end if;
 elsif p_action='cancel' then update public.community_challenges set status='cancelled' where id=ch.id;
 elsif p_action='cover' then perform public.social_set_challenge_cover(ch.id,p_community,p_data->>'cover_path');
 else raise exception 'Unknown challenge action';end if;
 return public.social_challenges_legacy(p_community,'list','{}');
end;$$;

-- Preserve the social-terms/publishing gate around the new collective-only core.
create or replace function public.social_challenges(p_community uuid,p_action text default 'list',p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_action in('create','update','publish') or (p_action='cover' and p_data->>'cover_path' is not null) then perform public.social_require_publishing(auth.uid());end if;
 return public.social_challenges_original(p_community,p_action,p_data);
end;$$;

drop function if exists public.social_challenge_values_without_route(uuid);

alter table public.community_challenges drop constraint if exists virtual_collective;
alter table public.community_challenges drop constraint if exists community_challenges_scope_check;
alter table public.community_challenges drop column scope;

revoke all on function public.social_challenges_original(uuid,text,jsonb),public.social_challenges_legacy(uuid,text,jsonb),public.social_challenge_values_legacy(uuid) from public,anon,authenticated,service_role;
revoke all on function public.social_challenges(uuid,text,jsonb),public.social_challenge_values(uuid) from public,anon;
grant execute on function public.social_challenges(uuid,text,jsonb),public.social_challenge_values(uuid) to authenticated;
