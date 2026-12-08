-- Challenge progress is maintained by the existing reconciliation worker.
create or replace function public.social_challenge_values(p_challenge uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare ch public.community_challenges;total numeric;mine numeric;people bigint;
begin
 select * into ch from public.community_challenges where id=p_challenge;
 if not found or not public.social_enabled() or not public.social_member(ch.community_id,auth.uid()) then return null;end if;
 if ch.metric<>'virtual_distance' then return public.social_challenge_values_legacy(p_challenge)||jsonb_build_object('activity_scope',ch.activity_scope);end if;
 select coalesce(sum(journey_km),0),coalesce(sum(journey_km) filter(where user_id=auth.uid()),0),count(distinct user_id) filter(where journey_km>0)
 into total,mine,people from public.journey_contributions c where c.challenge_id=ch.id and c.active and ch.status in ('active','closed')
  and exists(select 1 from public.activities a join public.community_members cm on cm.community_id=ch.community_id and cm.user_id=a.user_id and cm.status='active'
   where a.id=c.activity_id and a.journey_revision=c.activity_revision and not a.social_private
    and c.bike_revision=coalesce((select b.revision from public.journey_bike_snapshots b where b.activity_id=a.id),0)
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

create or replace function public.social_journey_details(p_challenge uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare ch community_challenges;summary jsonb;begin
 select * into ch from community_challenges where id=p_challenge and metric='virtual_distance';
 if not found or not social_enabled() or not social_member(ch.community_id,auth.uid()) then raise exception 'Community unavailable';end if;
 summary:=social_challenge_values(ch.id);
 return jsonb_build_object('summary',summary,'policy',(select config from journey_policies where version=ch.journey_policy_version),
  'own',(select coalesce(jsonb_agg(row order by occurred_at desc,id),'[]') from (
   select a.id,a.title,a.type,c.occurred_at,c.journey_km::text amount,c.calculation
   from journey_contributions c join activities a on a.id=c.activity_id
   where c.challenge_id=ch.id and c.user_id=auth.uid() and c.active
     and ch.status in ('active','closed') and a.journey_revision=c.activity_revision and not a.social_private
     and c.bike_revision=coalesce((select b.revision from public.journey_bike_snapshots b where b.activity_id=a.id),0)
     and exists(select 1 from public.social_contexts s join public.social_audiences d on d.id=s.audience_id
       where s.activity_id=a.id and s.revoked_at is null and d.community_id=ch.community_id)
   order by c.occurred_at desc,a.id limit 50
  ) row));
end;$$;
