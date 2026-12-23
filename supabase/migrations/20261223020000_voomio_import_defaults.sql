-- Keep the registered ID stable so keys, workout identities and tombstones remain valid.
update movenotes_external.apps set name='Voomio' where id='cycling_app';

-- External data contains distance, but perceived effort must come from the person.
create or replace function public.import_external_activity(p_token text,p_external_id text,p_type text,p_date date,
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
  insert into public.activities(user_id,source,external_source,type,date,started_at,title,distance_km,duration_min,effort,
    route_polyline,imported_at,import_updated_at,user_enrichment_status,social_private)
  values(link.owner,'external',link.app,activity_type,p_date,p_started_at,p_title,round(p_distance_km,1),p_duration_min,null,
    p_route,now(),now(),'pending',true)
  returning id into new_id;
  insert into movenotes_external.imports(owner,app,external_id,activity_id) values(link.owner,link.app,p_external_id,new_id);
  return jsonb_build_object('status','created','activityId',new_id);
end $$;
