-- Private derived weather data. Deploying this migration alone makes no external calls.
alter table public.activities
  add column weather_start_lat numeric,
  add column weather_start_lon numeric,
  add column weather_start_is_gps boolean not null default false,
  add constraint activities_weather_start_coordinates check (
    (weather_start_lat is null and weather_start_lon is null) or
    (weather_start_lat is not null and weather_start_lon is not null
      and weather_start_lat between -90 and 90 and weather_start_lon between -180 and 180));

create schema if not exists activity_weather_private;
revoke all on schema activity_weather_private from public, anon, authenticated;

create table activity_weather_private.preferences (
  owner uuid primary key references auth.users on delete cascade,
  enabled boolean not null default false,
  visible boolean not null default true,
  backfill text not null default 'idle' check (backfill in ('idle','running','paused','complete')),
  cutoff timestamptz,
  cursor_id uuid
);

create table activity_weather_private.jobs (
  activity_id uuid primary key references public.activities on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  fingerprint text not null,
  cache_key text not null,
  lat numeric,
  lon numeric,
  start_at timestamptz not null,
  source_type text not null,
  historical boolean not null,
  status text not null default 'pending' check (status in ('pending','estimated','unavailable','failed')),
  snapshot jsonb,
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  check (status <> 'pending' or (lat is not null and lon is not null))
);
create index weather_jobs_pending on activity_weather_private.jobs(next_at, activity_id) where status='pending';
create index weather_jobs_owner on activity_weather_private.jobs(owner);
create index weather_activities_owner on public.activities(user_id, id) where started_at is not null;

create table activity_weather_private.cache (
  cache_key text primary key,
  ticket uuid not null,
  valid_until timestamptz not null,
  snapshot jsonb,
  unavailable boolean not null default false
);
create index weather_cache_expiry on activity_weather_private.cache(valid_until);
create table activity_weather_private.budget (
  day date primary key,
  requests integer not null
);

alter table activity_weather_private.preferences enable row level security;
alter table activity_weather_private.jobs enable row level security;
alter table activity_weather_private.cache enable row level security;
alter table activity_weather_private.budget enable row level security;

-- Decode the start of the existing Google encoded polyline (precision 5).
create function activity_weather_private.route_start(route text)
returns numeric[] language plpgsql immutable strict set search_path = '' as $$
declare
  idx int := 1;
  digit int;
  bits int;
  acc int;
  pos int;
  point numeric[] := '{}';
begin
  if length(route) not between 4 and 5000 then return null; end if;
  for pos in 1..4 loop
    acc := 0;
    bits := 0;
    loop
      if idx > length(route) or bits > 25 then return null; end if;
      digit := ascii(substr(route, idx, 1)) - 63;
      if digit not between 0 and 63 then return null; end if;
      idx := idx + 1;
      acc := acc | ((digit & 31) << bits);
      bits := bits + 5;
      exit when digit < 32;
    end loop;
    point := array_append(point, (case when acc & 1 = 1 then ~(acc >> 1) else acc >> 1 end) / 100000.0);
  end loop;
  if abs(point[1]) > 85.0511 or abs(point[2]) > 180
    or abs(point[1] + point[3]) > 85.0511 or abs(point[2] + point[4]) > 180 then
    return null;
  end if;
  return point[1:2];
end $$;

create function activity_weather_private.input(a public.activities)
returns table(lat numeric, lon numeric, source_type text, fingerprint text, cache_key text)
language sql stable set search_path = '' as $$
  with location as (
    select activity_weather_private.route_start(a.route_polyline) as gps
    where a.started_at >= '1979-01-01T00:00:00Z' and a.started_at <= now()
  ), grid as (
    select round(case when a.weather_start_is_gps and a.weather_start_lat is not null
             then a.weather_start_lat else coalesce(gps[1], a.weather_start_lat) end, 2) as lat,
           round(case when a.weather_start_is_gps and a.weather_start_lon is not null
             then a.weather_start_lon else coalesce(gps[2], a.weather_start_lon) end, 2) as lon,
           case when gps is not null or a.weather_start_is_gps then 'route' else 'recorded_location' end as source
    from location
  )
  select lat, lon, source,
    md5(concat_ws('|', 'v1', lat, lon, extract(epoch from a.started_at), source)),
    md5(concat_ws('|', 'v1', lat, lon, floor(extract(epoch from a.started_at)/3600)))
  from grid where lat is not null and lon is not null
$$;

create function activity_weather_private.schedule(a public.activities, is_historical boolean)
returns void language sql set search_path = '' as $$
  insert into activity_weather_private.jobs(activity_id,owner,fingerprint,cache_key,lat,lon,start_at,source_type,historical)
  select a.id,a.user_id,i.fingerprint,i.cache_key,i.lat,i.lon,a.started_at,i.source_type,is_historical
  from activity_weather_private.input(a) i
  join activity_weather_private.preferences p on p.owner=a.user_id and p.enabled
  on conflict (activity_id) do nothing
$$;

create function activity_weather_private.activity_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous text;
  current_input text;
begin
  if not exists(select 1 from activity_weather_private.preferences where owner=new.user_id and enabled) then
    return new;
  end if;
  if tg_op='UPDATE' then
    select fingerprint into previous from activity_weather_private.input(old);
    select fingerprint into current_input from activity_weather_private.input(new);
    if previous is not distinct from current_input then return new; end if;
    delete from activity_weather_private.jobs where activity_id=new.id;
  end if;
  perform activity_weather_private.schedule(new,false);
  return new;
exception when others then
  -- Enrichment must never fail an activity save. No activity content goes in logs.
  raise warning 'Activity weather scheduling failed (SQLSTATE %)', sqlstate;
  return new;
end $$;

create trigger activity_weather_changed after insert or update of started_at, route_polyline, weather_start_lat, weather_start_lon, weather_start_is_gps
on public.activities for each row execute function activity_weather_private.activity_changed();

create function public.activity_weather_settings(p_action text default 'read')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  prefs activity_weather_private.preferences;
  eligible bigint := 0;
begin
  if uid is null then raise insufficient_privilege; end if;
  if p_action not in ('read','enable','disable','show','hide','count','start','pause') then
    raise invalid_parameter_value;
  end if;
  if p_action <> 'read' and p_action <> 'count' then
    insert into activity_weather_private.preferences(owner) values(uid) on conflict do nothing;
    perform 1 from activity_weather_private.preferences where owner=uid for update;
    if p_action='enable' then
      update activity_weather_private.preferences set enabled=true where owner=uid;
    elsif p_action='disable' then
      update activity_weather_private.preferences set enabled=false, backfill='idle',cutoff=null,cursor_id=null where owner=uid;
      delete from activity_weather_private.jobs where owner=uid;
    elsif p_action in ('show','hide') then
      update activity_weather_private.preferences set visible=(p_action='show') where owner=uid;
    elsif p_action='start' then
      update activity_weather_private.preferences set backfill='running',
        cutoff=case when backfill='paused' then cutoff else now() end,
        cursor_id=case when backfill='paused' then cursor_id end
        where owner=uid and enabled and backfill <> 'running';
    elsif p_action='pause' then
      update activity_weather_private.preferences set backfill='paused'
        where owner=uid and backfill='running';
    end if;
  end if;
  select * into prefs from activity_weather_private.preferences where owner=uid;
  if p_action='count' and coalesce(prefs.enabled,false) then
    select count(*) into eligible from public.activities a
    cross join lateral activity_weather_private.input(a) i
    where a.user_id=uid and not exists(select 1 from activity_weather_private.jobs j where j.activity_id=a.id and not j.historical)
      and not exists(select 1 from activity_weather_private.jobs j where j.activity_id=a.id and j.status <> 'pending');
    if prefs.backfill='paused' then
      -- A resumed run also includes historical jobs already queued.
      select count(*) into eligible from public.activities a
      cross join lateral activity_weather_private.input(a) i
      where a.user_id=uid and (a.created_at is null or a.created_at <= prefs.cutoff)
        and not exists(select 1 from activity_weather_private.jobs j where j.activity_id=a.id and (not j.historical or j.status <> 'pending'));
    end if;
  end if;
  return jsonb_build_object('enabled',coalesce(prefs.enabled,false),'visible',coalesce(prefs.visible,true),
    'backfill',coalesce(prefs.backfill,'idle'), 'eligible',eligible);
end $$;

create function public.read_activity_weather(p_ids uuid[])
returns table(activity_id uuid, status text, weather jsonb)
language sql stable security definer set search_path = '' as $$
  select j.activity_id,j.status,
    case when j.status='estimated' then
      (j.snapshot - 'nextLocalDaySun') || sun.times || jsonb_build_object(
        'activityStart', j.start_at, 'sourceType',j.source_type,
        'daylight',case when sun.times->>'sunrise' is not null and sun.times->>'sunset' is not null then
          j.start_at >= (sun.times->>'sunrise')::timestamptz and j.start_at < (sun.times->>'sunset')::timestamptz
          else (j.snapshot->>'daylight')::boolean end)
    end
  from activity_weather_private.jobs j
  join public.activities a on a.id=j.activity_id and a.user_id=auth.uid()
  cross join lateral (
    select case when j.snapshot ? 'nextLocalDaySun'
      and (j.start_at at time zone (j.snapshot->>'timeZone'))::date <>
        ((j.snapshot->>'observedAt')::timestamptz at time zone (j.snapshot->>'timeZone'))::date
      then j.snapshot->'nextLocalDaySun'
      else jsonb_build_object('sunrise',j.snapshot->'sunrise','sunset',j.snapshot->'sunset') end as times
  ) sun
  where j.owner=auth.uid() and j.activity_id=any(p_ids[1:200])
$$;

-- Advance at most one account and 100 activity rows per worker run.
create function public.activity_weather_fill()
returns void language plpgsql security definer set search_path = '' as $$
declare
  prefs activity_weather_private.preferences;
  item public.activities;
  seen int := 0;
  last_id uuid;
begin
  select * into prefs from activity_weather_private.preferences
    where enabled and backfill='running' and cutoff is not null and cursor_id is distinct from 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid
    order by cutoff,owner limit 1 for update skip locked;
  if not found then return; end if;
  for item in select a.* from public.activities a
    where a.user_id=prefs.owner and a.started_at is not null
      and (prefs.cursor_id is null or a.id > prefs.cursor_id)
      and (a.created_at is null or a.created_at <= prefs.cutoff)
    order by a.id limit 100 for share of a
  loop
    perform activity_weather_private.schedule(item,true);
    last_id:=item.id;
    seen:=seen+1;
  end loop;
  update activity_weather_private.preferences set cursor_id=
    case when seen<100 then 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid else last_id end
    where owner=prefs.owner;
end $$;

-- Claims serialize only the short reservation transaction. A cache lease is shared
-- by equal requests and remains valid after a worker crash until its deadline.
create function public.activity_weather_claim(p_budget integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job activity_weather_private.jobs;
  cached activity_weather_private.cache;
  utc_day date := (now() at time zone 'UTC')::date;
  limit_count integer := least(1000,greatest(0,coalesce(p_budget,0)));
  key_ticket uuid := gen_random_uuid();
begin
  if limit_count=0 then return null; end if;
  perform pg_advisory_xact_lock(726310431);
  update activity_weather_private.preferences p set backfill='complete'
    where p.backfill='running' and p.cursor_id='ffffffff-ffff-ffff-ffff-ffffffffffff'
    and not exists(select 1 from activity_weather_private.jobs j where j.owner=p.owner and j.historical and j.status='pending');
  select j.* into job from activity_weather_private.jobs j
  join activity_weather_private.preferences p on p.owner=j.owner and p.enabled
  left join activity_weather_private.cache c on c.cache_key=j.cache_key and c.valid_until>now()
  where j.status='pending' and j.next_at<=now() and (not j.historical or p.backfill='running')
    and (c.cache_key is null or c.snapshot is not null or c.unavailable)
    and (c.cache_key is not null or coalesce((select requests from activity_weather_private.budget where day=utc_day),0)<limit_count)
  order by j.historical,j.next_at,j.activity_id limit 1 for update of j skip locked;
  if not found then return null; end if;
  select * into cached from activity_weather_private.cache where cache_key=job.cache_key and valid_until>now();
  if found then
    update activity_weather_private.jobs set status=case when cached.unavailable then 'unavailable' else 'estimated' end,
      snapshot=cached.snapshot,lat=null,lon=null where activity_id=job.activity_id;
    return jsonb_build_object('cached',true);
  end if;
  if job.attempts>=3 then
    update activity_weather_private.jobs set status='failed',lat=null,lon=null where activity_id=job.activity_id;
    return jsonb_build_object('cached',true);
  end if;
  insert into activity_weather_private.budget(day,requests) values(utc_day,1)
  on conflict(day) do update set requests=activity_weather_private.budget.requests+1;
  insert into activity_weather_private.cache(cache_key,ticket,valid_until) values(job.cache_key,key_ticket,now()+interval '2 minutes')
  on conflict(cache_key) do update set ticket=excluded.ticket,valid_until=excluded.valid_until,snapshot=null,unavailable=false;
  update activity_weather_private.jobs set attempts=attempts+1,next_at=now()+interval '2 minutes'
  where activity_id=job.activity_id;
  return jsonb_build_object('ticket',key_ticket,'id',job.activity_id,'fingerprint',job.fingerprint,
    'key',job.cache_key,'lat',job.lat,'lon',job.lon,'hour',floor(extract(epoch from job.start_at)/3600)*3600);
end $$;

create function public.activity_weather_finish(p_ticket uuid,p_id uuid,p_fingerprint text,p_key text,p_result text,p_snapshot jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result not in ('estimated','unavailable','retry') or (p_result='estimated' and p_snapshot is null) then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(726310431);
  if not exists(select 1 from activity_weather_private.cache where cache_key=p_key and ticket=p_ticket and valid_until>now()) then return; end if;
  if p_result='retry' then
    -- Share the cooldown with other activities using the same input.
    update activity_weather_private.cache set valid_until=now()+interval '5 minutes' where cache_key=p_key;
    update activity_weather_private.jobs set status=case when attempts>=3 then 'failed' else 'pending' end,
      lat=case when attempts<3 then lat end, lon=case when attempts<3 then lon end,
      next_at=now()+make_interval(mins=>5*attempts)
      where activity_id=p_id and fingerprint=p_fingerprint;
  elsif exists(select 1 from activity_weather_private.jobs where activity_id=p_id and fingerprint=p_fingerprint) then
    update activity_weather_private.cache set valid_until=now()+interval '7 days',
      snapshot=p_snapshot, unavailable=(p_result='unavailable') where cache_key=p_key;
    update activity_weather_private.jobs set status=p_result,snapshot=p_snapshot,lat=null,lon=null
      where activity_id=p_id and fingerprint=p_fingerprint;
  else
    delete from activity_weather_private.cache where cache_key=p_key;
  end if;
end $$;

create function activity_weather_private.tick()
returns void language plpgsql security definer set search_path = '' as $$
declare endpoint text; secret text;
begin
  delete from activity_weather_private.cache where valid_until<now();
  delete from activity_weather_private.budget where day<(now() at time zone 'UTC')::date-7;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='activity_weather_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name='activity_weather_secret';
  if endpoint is not null and secret is not null then
    perform net.http_post(url=>endpoint, headers=>jsonb_build_object('Authorization','Bearer '||secret),
      timeout_milliseconds=>65000);
  end if;
end $$;

revoke all on function public.activity_weather_settings(text), public.read_activity_weather(uuid[]),
  public.activity_weather_fill(), public.activity_weather_claim(integer),
  public.activity_weather_finish(uuid,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.activity_weather_settings(text), public.read_activity_weather(uuid[]) to authenticated;
grant execute on function public.activity_weather_fill(), public.activity_weather_claim(integer),
  public.activity_weather_finish(uuid,uuid,text,text,text,jsonb) to service_role;
select cron.schedule('activity-weather','* * * * *','select activity_weather_private.tick()');
