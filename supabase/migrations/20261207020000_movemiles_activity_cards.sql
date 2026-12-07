-- Return only the derived activity metric needed by feed cards. The owner must
-- have a MoveMiles Direction or participate in an active MoveMiles Challenge.
create or replace function public.activity_move_miles_cards(p_activity_ids uuid[])
returns table(activity_id uuid,move_miles numeric)
language sql stable security definer set search_path=public,pg_temp as $$
 with requested as (
  select distinct requested.id from unnest(coalesce(p_activity_ids,'{}'::uuid[])) as requested(id)
  where id is not null limit 100
 ), visible as (
  select a.* from public.activities a join requested r on r.id=a.id
  where a.import_status='ready' and (
   a.user_id=auth.uid()
   or public.social_can_view_activity(a.id)
  ) and (
   exists(select 1 from public.goals g where g.user_id=a.user_id and g.metric='move_miles'
    and g.activity_type='any' and g.effective_from<=now())
   or exists(select 1 from public.community_challenges c
    join public.community_members m on m.community_id=c.community_id and m.user_id=a.user_id and m.status='active'
    where c.metric='virtual_distance' and c.status='active'
     and (c.activity_scope='all' or a.type=any(c.types))
     and (now() at time zone c.time_zone)::date>=c.starts_on)
  )
 ), calculated as (
  select a.id,a.user_id,a.date,a.started_at,a.created_at,
   public.calculate_journey_contribution(jsonb_build_object(
    'activityType',a.type,'durationMinutes',a.duration_min,'distanceKm',a.distance_km,'effort',a.effort,
    'bike',case when a.type='ride' then jsonb_build_object('mode',coalesce(b.mode,'unknown'),'source',coalesce(b.source,'unspecified'))
                else jsonb_build_object('mode','not_applicable','source',null) end
   ),'journey-distance-v1') calculation
  from visible a left join public.journey_bike_snapshots b on b.activity_id=a.id
 )
 select c.id,((c.calculation->>'rawJourneyKm')::numeric/1.609344)::numeric(38,12)
 from calculated c
 where c.calculation->>'basis' not in('participation','invalid')
  and (c.calculation->>'rawJourneyKm')::numeric>0;
$$;
revoke all on function public.activity_move_miles_cards(uuid[]) from public,anon;
grant execute on function public.activity_move_miles_cards(uuid[]) to authenticated;
