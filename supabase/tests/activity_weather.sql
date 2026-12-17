begin;

insert into auth.users(id,email) values
 ('fa770000-0000-4000-8000-000000000001','weather-local@example.test'),
 ('fa770000-0000-4000-8000-000000000002','weather-disabled@example.test'),
 ('fa770000-0000-4000-8000-000000000003','weather-history@example.test');

set local role authenticated;
set local request.jwt.claim.sub='fa770000-0000-4000-8000-000000000001';
select public.activity_weather_settings('enable');
do $$ begin
  assert not has_function_privilege(current_user,'public.activity_weather_claim(integer)','execute'),'Worker RPC is private';
end $$;
reset role;

-- A, C, I and a second identical weather input for the lease test.
insert into public.activities(id,user_id,type,date,started_at,source,route_polyline,notes) values
 ('ba770000-0000-4000-8000-000000000001','fa770000-0000-4000-8000-000000000001','walk','2024-12-17','2024-12-17 05:30Z','polar','_p~iF~ps|U_ulLnnqC','Private fixture'),
 ('ba770000-0000-4000-8000-000000000002','fa770000-0000-4000-8000-000000000001','walk','2024-12-17','2024-12-17 05:30Z','manual',null,null),
 ('ba770000-0000-4000-8000-000000000003','fa770000-0000-4000-8000-000000000002','walk','2024-12-17','2024-12-17 05:30Z','strava','_p~iF~ps|U_ulLnnqC',null),
 ('ba770000-0000-4000-8000-000000000004','fa770000-0000-4000-8000-000000000001','walk','2024-12-17','2024-12-17 05:45Z','strava','_p~iF~ps|U_ulLnnqC',null);

do $$
declare
  claim jsonb;
  next_claim jsonb;
  result jsonb;
  snapshot jsonb := '{"version":1,"provider":"fixture","observedAt":"2024-12-17T05:00:00Z","retrievedAt":"2024-12-17T06:00:00Z","condition":"partly_cloudy","temperatureC":6,"sunrise":"2024-12-17T08:30:00Z","sunset":"2024-12-17T16:30:00Z"}';
begin
  assert (select count(*)=2 from activity_weather_private.jobs where owner=auth.uid()),'A/C/I only enabled route activities are queued';
  claim:=public.activity_weather_claim(10);
  assert claim->>'id'='ba770000-0000-4000-8000-000000000001','A first eligible activity can be claimed';
  assert (claim->>'lat')::numeric=38.50 and (claim->>'lon')::numeric=-120.20,'A GPS first point is rounded';
  assert not claim ? 'notes' and not claim ? 'owner','A worker receives no personal content or owner ID';
  assert public.activity_weather_claim(10) is null,'Identical cache input is reserved once';
  perform public.activity_weather_finish((claim->>'ticket')::uuid,(claim->>'id')::uuid,claim->>'fingerprint',claim->>'key','estimated',snapshot);
  assert public.activity_weather_claim(10)->>'cached'='true','Deduplication reuses the normalized snapshot';
  select weather into result from public.read_activity_weather(array[(claim->>'id')::uuid]);
  assert result->>'daylight'='false','D daylight is evaluated at the exact recorded start';
  assert result->>'observedAt'='2024-12-17T05:00:00Z','B observation uses the historical hour';
  perform public.read_activity_weather(array[(claim->>'id')::uuid]);
  update public.activities set notes='Edited private note' where id=(claim->>'id')::uuid;
  update public.activities set route_polyline=route_polyline,started_at=started_at where id=(claim->>'id')::uuid;
  assert public.activity_weather_claim(10) is null,'F/H note edits and repeated sync never request weather';
  assert (select requests=1 from activity_weather_private.budget where day=(now() at time zone 'UTC')::date),'Read, cache hit, note and repeat sync are free';
  update public.activities set started_at=started_at+interval '2 hours' where id=(claim->>'id')::uuid;
  assert (select status='pending' and weather is null from public.read_activity_weather(array[(claim->>'id')::uuid])),'G editing the start clears the old snapshot';
  next_claim:=public.activity_weather_claim(10);
  assert (next_claim->>'hour')::bigint=(claim->>'hour')::bigint+7200,'G reclaims the new hour';
  perform public.activity_weather_finish((next_claim->>'ticket')::uuid,(next_claim->>'id')::uuid,
    next_claim->>'fingerprint',next_claim->>'key','retry',null);
  assert exists(select 1 from public.activities where id=(claim->>'id')::uuid and notes='Edited private note'),'E timeout preserves saved activity';
  assert (select status='pending' from public.read_activity_weather(array[(claim->>'id')::uuid])),'E retries wait in the queue';
  delete from public.activities where id=(claim->>'id')::uuid;
  assert not exists(select 1 from activity_weather_private.jobs where activity_id=(claim->>'id')::uuid),'Activity deletion cascades';
end $$;

set local role authenticated;
set local request.jwt.claim.sub='fa770000-0000-4000-8000-000000000002';
do $$ begin
  assert not exists(select 1 from public.read_activity_weather(array['ba770000-0000-4000-8000-000000000004'::uuid])),'Other account cannot read weather';
end $$;
reset role;

-- J: historical batch is user-started, scans a bounded page, then spends only available budget.
insert into public.activities(user_id,type,date,started_at,weather_start_lat,weather_start_lon)
select 'fa770000-0000-4000-8000-000000000003','walk',current_date-730,
  now()-interval '2 years' - make_interval(hours=>n),50.85,4.35
from generate_series(1,2000) n;
set local request.jwt.claim.sub='fa770000-0000-4000-8000-000000000003';
select public.activity_weather_settings('enable');
do $$
declare
  claim jsonb;
begin
  assert (public.activity_weather_settings('count')->>'eligible')::int=2000,'J preview counts all eligible historical activities';
  assert not exists(select 1 from activity_weather_private.jobs where owner=auth.uid()),'Historical jobs require an explicit start';
  perform public.activity_weather_settings('start');
  perform public.activity_weather_fill();
  assert (select count(*)=100 from activity_weather_private.jobs where owner=auth.uid()),'J first queue fill is bounded';
  perform public.activity_weather_settings('pause');
  assert public.activity_weather_claim(4) is null,'Paused historical work does not claim';
  perform public.activity_weather_settings('start');
  claim:=public.activity_weather_claim(4);
  assert claim ? 'ticket','J resumed historical job reserves a request';
  assert to_timestamp((claim->>'hour')::bigint) < now()-interval '1 year','B/J timestamp is historical';
  claim:=public.activity_weather_claim(4);
  assert claim ? 'ticket','J second historical job reserves the final available request';
  assert public.activity_weather_claim(4) is null,'J queue does not exceed shared daily budget';
  assert (select requests=4 from activity_weather_private.budget where day=(now() at time zone 'UTC')::date),'J counts each reservation including timeout';
  perform public.activity_weather_settings('disable');
  assert not exists(select 1 from activity_weather_private.jobs where owner=auth.uid()),'I opt-out removes existing and pending weather';
end $$;

-- A native preview may show the longest post-pause segment. The actual first
-- recorded fix wins for weather. A date-only entry never invents a time.
insert into public.activities(id,user_id,type,date,started_at,weather_start_lat,weather_start_lon,weather_start_is_gps,route_polyline) values
 ('ba770000-0000-4000-8000-000000000005','fa770000-0000-4000-8000-000000000001','walk','2024-12-17','2024-12-17 05:30Z',50.85,4.35,true,'_p~iF~ps|U_ulLnnqC'),
 ('ba770000-0000-4000-8000-000000000006','fa770000-0000-4000-8000-000000000001','walk','2024-12-17',null,50.85,4.35,false,null),
 ('ba770000-0000-4000-8000-000000000007','fa770000-0000-4000-8000-000000000001','walk','2024-12-17','2024-12-17 06:30Z',50.85,4.35,false,null);
do $$ begin
  assert exists(select 1 from activity_weather_private.jobs where activity_id='ba770000-0000-4000-8000-000000000005'
    and lat=50.85 and lon=4.35 and source_type='route'),'Native uses the full recording first GPS fix';
  assert not exists(select 1 from activity_weather_private.jobs where activity_id='ba770000-0000-4000-8000-000000000006'),'Date-only rows are skipped';
  assert exists(select 1 from activity_weather_private.jobs where activity_id='ba770000-0000-4000-8000-000000000007'
    and lat=50.85 and lon=4.35 and source_type='recorded_location'),'Manual supports explicit start coordinates and time';
end $$;

rollback;
