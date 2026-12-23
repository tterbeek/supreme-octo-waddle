alter table public.activities drop constraint activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('manual','strava','polar','external'));

create schema movenotes_external;
revoke all on schema movenotes_external from public, anon, authenticated;

create table movenotes_external.apps (
  id text primary key,
  name text not null,
  default_type text not null
);
insert into movenotes_external.apps values ('cycling_app','Cycling app','ride');

create table movenotes_external.connections (
  owner uuid not null references auth.users on delete cascade,
  app text not null references movenotes_external.apps,
  token_hash bytea unique,
  expires_at timestamptz,
  primary key (owner, app)
);

-- A null activity link is a tombstone. Disconnecting or rotating a key
-- deliberately leaves the source identity and tombstone in place.
create table movenotes_external.imports (
  owner uuid not null references auth.users on delete cascade,
  app text not null references movenotes_external.apps,
  external_id text not null,
  activity_id uuid unique references public.activities on delete set null,
  primary key (owner, app, external_id)
);
alter table movenotes_external.apps enable row level security;
alter table movenotes_external.connections enable row level security;
alter table movenotes_external.imports enable row level security;

create function public.external_activity_connections()
returns table(app_id text, app_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, case when c.token_hash is not null then c.expires_at end
  from movenotes_external.apps a
  left join movenotes_external.connections c on c.app=a.id and c.owner=auth.uid()
  where public.account_deletion_active(auth.uid())
  order by a.name
$$;

create function public.manage_external_activity_connection(p_app text, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  secret text;
  expiry timestamptz;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,61205));
  if not public.account_deletion_active(owner_id) then raise insufficient_privilege; end if;
  if not exists(select 1 from movenotes_external.apps where id=p_app) then raise invalid_parameter_value; end if;

  if p_action='revoke' then
    update movenotes_external.connections set token_hash=null, expires_at=null
      where owner=owner_id and app=p_app;
    return jsonb_build_object('expiresAt',null);
  end if;
  if p_action is distinct from 'issue' then raise invalid_parameter_value; end if;
  secret:='mn_imp_' || replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  expiry:=now()+interval '30 days';
  insert into movenotes_external.connections(owner,app,token_hash,expires_at)
  values(owner_id,p_app,sha256(convert_to(secret,'UTF8')),expiry)
  on conflict(owner,app) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at;
  return jsonb_build_object('token',secret,'expiresAt',expiry);
end $$;

create function public.import_external_activity(p_token text,p_external_id text,p_type text,p_date date,
  p_started_at timestamptz,p_title text,p_distance_km numeric,p_duration_min numeric,p_route text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  link movenotes_external.connections;
  token_digest bytea := sha256(convert_to(p_token,'UTF8'));
  previous_id uuid;
  new_id uuid;
  activity_type text;
begin
  select * into link from movenotes_external.connections where token_hash=token_digest;
  if not found then return jsonb_build_object('status','unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(link.owner::text,61205));
  select * into link from movenotes_external.connections where token_hash=token_digest and expires_at>now() for update;
  if not found or not public.account_deletion_active(link.owner) then
    return jsonb_build_object('status','unauthorized');
  end if;

  select activity_id into previous_id from movenotes_external.imports
    where owner=link.owner and app=link.app and external_id=p_external_id;
  if found then
    if previous_id is null then return jsonb_build_object('status','deleted'); end if;
    return jsonb_build_object('status','duplicate','activityId',previous_id);
  end if;

  select coalesce(p_type,default_type) into activity_type from movenotes_external.apps where id=link.app;
  insert into public.activities(user_id,source,external_source,type,date,started_at,title,distance_km,duration_min,
    route_polyline,imported_at,import_updated_at,user_enrichment_status,social_private)
  values(link.owner,'external',link.app,activity_type,p_date,p_started_at,p_title,p_distance_km,p_duration_min,
    p_route,now(),now(),'pending',true)
  returning id into new_id;
  insert into movenotes_external.imports(owner,app,external_id,activity_id) values(link.owner,link.app,p_external_id,new_id);
  return jsonb_build_object('status','created','activityId',new_id);
end $$;

revoke all on function public.external_activity_connections(),public.manage_external_activity_connection(text,text),
  public.import_external_activity(text,text,text,date,timestamptz,text,numeric,numeric,text)
from public, anon, authenticated;
grant execute on function public.external_activity_connections(),public.manage_external_activity_connection(text,text) to authenticated;
grant execute on function public.import_external_activity(text,text,text,date,timestamptz,text,numeric,numeric,text) to service_role;
