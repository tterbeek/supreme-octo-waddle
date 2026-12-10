-- Replace the initial walk conversion globally and give hikes a distance
-- conversion. Existing contribution rows are rebuilt using this same policy.
drop trigger journey_policy_immutable on public.journey_policies;

update public.journey_policies
set config = (config - 'electricTimeFactor')
  || jsonb_build_object(
    'activityCategories', config->'activityCategories' || '{"hike":"hiking"}'::jsonb,
    'distanceMultipliers', config->'distanceMultipliers' || '{"walking":"3","hiking":"3.4"}'::jsonb,
    'durationFactors', '{"walking":"0.75","hiking":"0.85","electric_cycling":"0.5"}'::jsonb
  )
where version = 'journey-distance-v1';

create trigger journey_policy_immutable before update or delete on public.journey_policies
 for each row execute function public.journey_policy_immutable();

create or replace function public.calculate_journey_contribution(p_input jsonb,p_policy text default 'journey-distance-v1') returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare cfg jsonb;typ text:=coalesce(p_input->>'activityType','other');cat text;mode text;src text;dur numeric:=0;dist numeric:=0;
 multiplier numeric;minutes numeric;basis text;diag text;explain text;credit numeric:=0;time_factor numeric:=1;
begin
 select config into cfg from journey_policies where version=p_policy;
 if cfg is null then raise exception 'Unknown virtual-distance policy';end if;
 mode:=case when typ='ride' then coalesce(p_input->'bike'->>'mode','unknown') else 'not_applicable' end;
 src:=case when typ='ride' then coalesce(p_input->'bike'->>'source','unspecified') end;
 cat:=case when typ='ride' and mode='electric' then 'electric_cycling' else coalesce(cfg->'activityCategories'->>typ,'other') end;
 begin
  dur:=coalesce((p_input->>'durationMinutes')::numeric,0);dist:=coalesce((p_input->>'distanceKm')::numeric,0);
  if dur<0 or dist<0 or dur>='Infinity'::numeric or dist>='Infinity'::numeric then raise exception 'Invalid';end if;
 exception when others then basis:='invalid';diag:='invalid_measurement';explain:='invalid_measurement';
 end;
 if basis is distinct from 'invalid' then
  multiplier:=(cfg->'distanceMultipliers'->>cat)::numeric;
  if dist>0 and multiplier is not null then basis:='recorded_distance';credit:=round(dist*multiplier,12);
  elsif dur>0 then
   basis:='recorded_duration';minutes:=dur;
   time_factor:=coalesce((cfg->'durationFactors'->>cat)::numeric,1);
   credit:=round(dur*(cfg->>'virtualKmPerHour')::numeric/60*time_factor,12);
  else basis:='participation';explain:=case when dist>0 then 'no_distance_conversion' else 'participation' end;multiplier:=null;end if;
  if basis<>'participation' then explain:=basis;end if;
 end if;
 if credit>=1e26 then credit:=0;basis:='invalid';diag:='invalid_measurement';explain:='invalid_measurement';minutes:=null;multiplier:=null;end if;
 return jsonb_build_object('basis',basis,'rawJourneyKm',credit::numeric(38,12)::text,'policyVersion',p_policy,
  'category',cat,'resolvedBikeMode',mode,'bikeModeSource',src,'durationMinutesUsed',case when minutes is not null then round(minutes,12)::text end,
  'recordedDistanceKm',case when basis='recorded_distance' then round(dist,12)::text end,'distanceMultiplier',multiplier::text,
  'referenceSpeedKmh',null,'effortSource','not_used','effortFactor',null,'explanationCode',explain,'diagnostic',diag);
end;$$;

-- Rebuild stored challenge contributions, including closed challenges, using
-- the revised policy. The normal reconciliation worker processes this queue.
select public.journey_mark_dirty();
