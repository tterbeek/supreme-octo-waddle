-- Service-only deletion queue. Deliberately independent of auth.users so the
-- worker can finish after Auth has removed the user.
-- The old shared lookup cache had no ownership. Its contents are disposable;
-- new entries are scoped to a user and erased with that user.
alter table public.location_cache add column user_id uuid references auth.users on delete cascade;
create index location_cache_owner on public.location_cache(user_id) where user_id is not null;

create table public.account_deletion_jobs (
  user_id uuid primary key,
  receipt_hash text not null unique check (receipt_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  leased_until timestamptz,
  lease_token uuid,
  provider_attempts integer not null default 0,
  providers_done boolean not null default false,
  strava_unconfirmed boolean not null default false,
  polar_connected boolean not null default false,
  completed_at timestamptz
);
alter table public.account_deletion_jobs enable row level security;
revoke all on public.account_deletion_jobs from public, anon, authenticated, service_role;

create function public.account_deletion_active(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from auth.users where id = p_user)
    and not exists (select 1 from account_deletion_jobs where user_id = p_user);
$$;

create function public.account_self_active() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select account_deletion_active(auth.uid());
$$;

create function public.account_deletion_begin(p_user uuid, p_receipt_hash text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 61205));
  if exists (select 1 from account_deletion_jobs where user_id = p_user and receipt_hash = p_receipt_hash) then return true; end if;
  if not account_deletion_active(p_user) then return false; end if;
  insert into account_deletion_jobs(user_id, receipt_hash, polar_connected)
    values (p_user, p_receipt_hash, exists (select 1 from user_polar_connections where user_id = p_user));
  return true;
end;
$$;

create function public.account_deletion_refresh_strava(p_user uuid, p_lease uuid, p_access text, p_refresh text, p_expires timestamptz)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from account_deletion_jobs where user_id = p_user and lease_token = p_lease) then return false; end if;
  perform set_config('movenotes.account_deletion_strava_refresh', p_user::text, true);
  update user_strava_connections set access_token = p_access, refresh_token = p_refresh, token_expires_at = p_expires
    where user_id = p_user;
  return found;
end;
$$;

create function public.account_deletion_status(p_receipt_hash text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('state', case when completed_at is null then 'pending' else 'complete' end,
    'userId', user_id,
    'stravaUnconfirmed', completed_at is not null and strava_unconfirmed,
    'polarConnected', completed_at is not null and polar_connected)
  from account_deletion_jobs where receipt_hash = p_receipt_hash;
$$;

create function public.account_deletion_claim(p_receipt_hash text default null)
returns setof public.account_deletion_jobs
language sql security definer set search_path = public, pg_temp as $$
  with next_job as (
    select user_id from account_deletion_jobs
    where completed_at is null and available_at <= now() and (leased_until is null or leased_until <= now())
      and (p_receipt_hash is null or receipt_hash = p_receipt_hash)
    order by available_at, requested_at for update skip locked limit 1
  )
  update account_deletion_jobs j set lease_token = gen_random_uuid(), leased_until = now() + interval '3 minutes'
  from next_job where j.user_id = next_job.user_id returning j.*;
$$;

create function public.account_deletion_progress(p_user uuid, p_lease uuid, p_step text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_step = 'complete' then
    update account_deletion_jobs set completed_at = now(), lease_token = null, leased_until = null
      where user_id = p_user and lease_token = p_lease and completed_at is null
        and not exists (select 1 from auth.users where id = p_user);
  elsif p_step = 'provider_ok' or p_step = 'provider_unconfirmed' then
    update account_deletion_jobs set providers_done = true, strava_unconfirmed = p_step = 'provider_unconfirmed'
      where user_id = p_user and lease_token = p_lease and completed_at is null;
  elsif p_step = 'heartbeat' then
    update account_deletion_jobs set leased_until = now() + interval '3 minutes'
      where user_id = p_user and lease_token = p_lease and completed_at is null;
  elsif p_step = 'retry' or p_step = 'provider_retry' then
    update account_deletion_jobs set lease_token = null, leased_until = null, available_at = now() + interval '1 minute',
      provider_attempts = provider_attempts + case when p_step = 'provider_retry' then 1 else 0 end
      where user_id = p_user and lease_token = p_lease and completed_at is null;
  else
    raise exception 'Unknown account deletion step';
  end if;
  return found;
end;
$$;

create function public.account_deletion_files(p_user uuid, p_lease uuid)
returns table(bucket text, path text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from account_deletion_jobs where user_id = p_user and lease_token = p_lease) then
    raise exception 'Deletion lease expired';
  end if;
  return query select o.bucket_id::text, o.name::text from storage.objects o
    where o.owner_id::text = p_user::text or to_jsonb(o)->>'owner' = p_user::text or split_part(o.name, '/', 1) = p_user::text
    order by o.bucket_id, o.name limit 100;
end;
$$;

create function public.account_deletion_prepare(p_user uuid, p_lease uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare group_id uuid; successor uuid;
begin
  if not exists (select 1 from account_deletion_jobs where user_id = p_user and lease_token = p_lease and providers_done) then
    return false;
  end if;

  for group_id in select id from communities where owner_id = p_user order by id for update loop
    select m.user_id into successor from community_members m
    where m.community_id = group_id and m.user_id <> p_user and m.status = 'active' and account_deletion_active(m.user_id)
    order by (m.role = 'admin') desc, m.joined_at, m.user_id limit 1;
    if successor is not null then
      perform pg_advisory_xact_lock(hashtextextended(successor::text, 61205));
      -- A simultaneously deleting successor is never assigned ownership.
      if not account_deletion_active(successor) then raise exception 'Community membership changed during deletion'; end if;
      delete from community_members where community_id = group_id and user_id = p_user;
      update community_members set role = 'owner' where community_id = group_id and user_id = successor;
      update communities set owner_id = successor where id = group_id;
    else
      -- Communities without active participants carry no other member's Journal records.
      delete from communities where id = group_id;
    end if;
  end loop;

  -- Revoke invites issued by the departing member. Retain the Community and its
  -- challenge history including other members' contributions.
  delete from community_invites where issuer_id = p_user;
  update community_challenges set cover_image_path = null, cover_owner_id = null, cover_updated_at = null where cover_owner_id = p_user;
  -- Entries that belong to a Community retain their rules and other people's progress.
  update community_challenges set title = 'Community challenge', creator_id = null where creator_id = p_user;
  delete from strava_webhook_events e where not exists (
    select 1 from user_strava_connections s where s.strava_athlete_id = e.owner_id and s.user_id <> p_user
  );
  delete from social_activity_reports r using social_activity_comments c
    where r.comment_id = c.id and c.author_id = p_user;
  delete from social_reports r using social_comments c
    where r.comment_id = c.id and c.author_id = p_user;
  delete from preset_equipment pe using equipment e where pe.equipment_id = e.id and e.user_id = p_user;
  delete from location_cache where user_id is null or user_id = p_user;
  delete from social_rate_limits where right(key, length(p_user::text) + 1) = ':' || p_user::text;
  return true;
end;
$$;

-- Server-side writes from in-flight imports and background Companion workers
-- are guarded as well as client/RPC writes. The advisory lock serializes new
-- writes with the operation that records a deletion.
create function public.account_deletion_guard_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid;
begin
  foreach uid in array array[auth.uid(), case when TG_OP <> 'DELETE' then (to_jsonb(new)->>TG_ARGV[0])::uuid end] loop
    if uid is null then continue; end if;
    perform pg_advisory_xact_lock(hashtextextended(uid::text, 61205));
    if exists (select 1 from account_deletion_jobs where user_id = uid)
      and not coalesce(TG_TABLE_NAME = 'user_strava_connections' and auth.uid() is null
        and current_setting('movenotes.account_deletion_strava_refresh', true) = uid::text, false) then
      raise exception 'This account is being deleted.' using errcode = '42501';
    end if;
  end loop;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end;
$$;

do $$
declare entry text[]; tbl record;
begin
  foreach entry slice 1 in array array[
    ['activities','user_id'], ['activity_photos','user_id'], ['user_preferences','user_id'],
    ['user_strava_connections','user_id'], ['user_polar_connections','user_id'], ['companion_posts','user_id'],
    ['companion_preferences','user_id'], ['companion_feedback','user_id'],
    ['activity_shares','author_user_id'], ['circle_invite_links','inviter_user_id'],
    ['social_activity_comments','author_id'], ['social_comments','author_id'],
    ['social_activity_reactions','author_id'], ['social_reactions','user_id'],
    ['social_activity_reports','reporter_id'], ['social_safety_reports','reporter_id'], ['social_reports','reporter_id'],
    ['social_blocks','blocker_id'], ['social_rules','user_id'], ['social_map_preferences','user_id'],
    ['social_terms_acceptances','user_id'], ['community_members','user_id'],
    ['communities','owner_id'], ['community_invites','issuer_id'],
    ['community_challenges','creator_id'], ['user_connections','requester_user_id'],
    ['journal_entries','user_id'], ['presets','user_id'], ['equipment','user_id'],
    ['goals','user_id'], ['micro_adjustments','user_id'], ['micro_adjustment_suggestion_events','user_id'],
    ['activity_preferences','user_id'], ['user_activity_types','user_id'], ['user_consents','user_id'],
    ['goal_preferences','user_id'], ['location_cache','user_id'], ['memory_days','user_id'], ['memory_dismissals','user_id'],
    ['social_contexts',''], ['social_activity_state',''], ['social_audiences','circle_owner'],
    ['activity_equipment',''], ['preset_equipment',''], ['activity_tags',''], ['activity_share_photos',''],
    ['activity_share_reactions','user_id'], ['activity_share_recipients','recipient_user_id']
  ] loop
    execute format('create trigger account_deletion_guard before insert or update or delete on public.%I for each row execute function public.account_deletion_guard_write(%L)',entry[1],entry[2]);
  end loop;
  -- Deny pending accounts on direct client reads and all writes, including old
  -- access tokens which can outlive an Auth session.
  for tbl in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relrowsecurity and c.relkind in ('r','p')
      and (n.nspname = 'public' or (n.nspname = 'storage' and c.relname = 'objects'))
  loop
    execute format('create policy account_deletion_active on %I.%I as restrictive for all to authenticated
      using ((select public.account_self_active())) with check ((select public.account_self_active()))',tbl.nspname,tbl.relname);
  end loop;
end $$;

-- Storage creation must also serialize with deletion before the worker lists files.
create function public.account_deletion_guard_storage() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid; identity text;
begin
  foreach identity in array array[auth.uid()::text, new.owner_id::text, split_part(new.name, '/', 1)] loop
    if identity is null or identity !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then continue; end if;
    uid := identity::uuid;
    perform pg_advisory_xact_lock(hashtextextended(uid::text, 61205));
    if exists (select 1 from account_deletion_jobs where user_id = uid) then
      raise exception 'This account is being deleted.' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
create trigger account_deletion_guard_storage before insert or update on storage.objects
for each row execute function public.account_deletion_guard_storage();

-- Discard delayed provider events unless they belong to an active connection.
create function public.account_deletion_guard_strava_event() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid;
begin
  select user_id into uid from user_strava_connections where strava_athlete_id = new.owner_id;
  if uid is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 61205));
  if not account_deletion_active(uid) then return null; end if;
  return new;
end;
$$;
create trigger account_deletion_guard_strava_event before insert on public.strava_webhook_events
for each row execute function public.account_deletion_guard_strava_event();
revoke all on function public.account_deletion_guard_strava_event() from public, anon, authenticated, service_role;

-- Deny the social projection immediately even while media deletion is pending.
create or replace function public.social_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from social_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
  or exists (select 1 from user_connections where status = 'blocked' and
    ((requester_user_id = a and addressee_user_id = b) or (requester_user_id = b and addressee_user_id = a)))
  or (a <> b and exists (select 1 from social_suspended_accounts where user_id in (a, b)))
  or exists (select 1 from account_deletion_jobs where user_id in (a, b));
$$;

-- Block actions from a stale browser token that use this Social v2 wrapper
-- before touching any existing row, including deletes.
alter function public.social_discussion(uuid, text, jsonb) rename to social_discussion_for_active_account;
revoke all on function public.social_discussion_for_active_account(uuid, text, jsonb) from public, anon, authenticated, service_role;
create function public.social_discussion(p_activity uuid, p_action text default 'read', p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not account_deletion_active(auth.uid()) then raise exception 'Conversation unavailable'; end if;
  return social_discussion_for_active_account(p_activity, p_action, p_data);
end;
$$;
revoke all on function public.social_discussion(uuid, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.social_discussion(uuid, text, jsonb) to authenticated;

create function public.wake_account_deletion_worker() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare worker_url text; worker_secret text;
begin
  if not exists (select 1 from account_deletion_jobs where completed_at is null
    and available_at <= now() and (leased_until is null or leased_until <= now())) then return; end if;
  select decrypted_secret into worker_url from vault.decrypted_secrets where name = 'account_deletion_worker_url' limit 1;
  select decrypted_secret into worker_secret from vault.decrypted_secrets where name = 'account_deletion_worker_secret' limit 1;
  if worker_url is null or worker_secret is null then return; end if;
  perform net.http_post(url := worker_url, headers := jsonb_build_object('Content-Type','application/json','x-deletion-worker',worker_secret),
    body := jsonb_build_object('action', 'worker'), timeout_milliseconds := 5000);
end;
$$;

create function public.prune_account_deletion_receipts() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.account_deletion_jobs where completed_at < now() - interval '7 days';
end;
$$;

revoke all on function public.account_self_active(), public.account_deletion_active(uuid), public.account_deletion_begin(uuid,text),
  public.account_deletion_status(text), public.account_deletion_claim(text),
  public.account_deletion_progress(uuid,uuid,text), public.account_deletion_prepare(uuid,uuid),
  public.account_deletion_files(uuid,uuid), public.account_deletion_guard_write(),
  public.account_deletion_guard_storage(), public.wake_account_deletion_worker(),
  public.prune_account_deletion_receipts(), public.account_deletion_refresh_strava(uuid,uuid,text,text,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.account_self_active() to authenticated;
grant execute on function public.account_deletion_begin(uuid,text), public.account_deletion_status(text),
  public.account_deletion_claim(text), public.account_deletion_progress(uuid,uuid,text),
  public.account_deletion_prepare(uuid,uuid), public.account_deletion_files(uuid,uuid),
  public.account_deletion_refresh_strava(uuid,uuid,text,text,timestamptz) to service_role;
select cron.schedule('account-deletion-worker', '* * * * *', 'select public.wake_account_deletion_worker()');
select cron.schedule('account-deletion-prune', '17 * * * *', 'select public.prune_account_deletion_receipts()');
