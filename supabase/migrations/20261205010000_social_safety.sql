-- Moderation operates on social projections. Private Journal rows/files remain owned by the user.
create table public.social_terms_acceptances (
  user_id uuid primary key references auth.users on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now()
);
create table public.social_suspended_accounts (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.social_hidden_activities (
  activity_id uuid primary key,
  user_id uuid not null references auth.users on delete cascade
);
create table public.social_hidden_photos (
  activity_id uuid not null,
  photo_id text not null,
  user_id uuid not null references auth.users on delete cascade,
  primary key (activity_id, photo_id)
);
create table public.social_safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users on delete cascade,
  subject_id uuid not null references auth.users on delete cascade,
  activity_id uuid not null,
  kind text not null check (kind in ('user', 'activity', 'comment', 'photo')),
  content_id text,
  reason text not null check (length(btrim(reason)) between 1 and 1000),
  evidence text,
  photo_path text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text,
  check (reporter_id <> subject_id)
);
create index social_safety_open on public.social_safety_reports (created_at desc, id desc) where resolved_at is null;

alter table public.social_terms_acceptances enable row level security;
alter table public.social_suspended_accounts enable row level security;
alter table public.social_hidden_activities enable row level security;
alter table public.social_hidden_photos enable row level security;
alter table public.social_safety_reports enable row level security;
revoke all on public.social_terms_acceptances, public.social_suspended_accounts,
  public.social_hidden_activities, public.social_hidden_photos, public.social_safety_reports
  from public, anon, authenticated, service_role;

create function public.social_has_terms(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from social_terms_acceptances where user_id = p_user and version = '2026-12-05');
$$;

create function public.social_terms(p_accept_version text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_accept_version is not null then
    if p_accept_version <> '2026-12-05' then raise exception 'Please reopen the Social Terms and accept the current version.'; end if;
    insert into social_terms_acceptances(user_id, version) values (uid, p_accept_version)
      on conflict (user_id) do update set version = excluded.version, accepted_at = now()
      where social_terms_acceptances.version <> excluded.version;
  end if;
  return jsonb_build_object('version', '2026-12-05', 'accepted', social_has_terms(uid));
end;
$$;

create function public.social_require_publishing(p_user uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from social_suspended_accounts where user_id = p_user) then
    raise exception 'Social publishing is suspended for this account.' using errcode = '42501';
  end if;
  if not social_has_terms(p_user) then
    raise exception 'Accept the Social Terms before publishing.' using errcode = '42501';
  end if;
end;
$$;

-- Intercept activation at the shared boundary used by manual and automatic placements.
alter function public.social_decide(uuid, uuid, text, boolean) rename to social_decide_placement;
revoke all on function public.social_decide_placement(uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
create function public.social_decide(activity uuid, audience uuid, choice text, activate boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare owner_id uuid;
begin
  if activate then
    select user_id into owner_id from activities where id = activity;
    if choice = 'automatic' and (
      not exists (
        select 1 from social_terms_acceptances t join activities a on a.user_id = t.user_id
        where a.id = activity and t.version = '2026-12-05'
          and (a.created_at at time zone 'UTC') >= t.accepted_at
      )
      or exists (select 1 from social_suspended_accounts where user_id = owner_id)
      or exists (select 1 from social_hidden_activities where activity_id = activity)
    ) then return; end if;
    perform social_require_publishing(owner_id);
    if exists (select 1 from social_hidden_activities where activity_id = activity) then
      raise exception 'This activity was removed from social sharing.' using errcode = '42501';
    end if;
  end if;
  perform social_decide_placement(activity, audience, choice, activate);
end;
$$;

alter function public.social_set_rule(uuid, text, text[], text) rename to social_save_sharing_rule;
revoke all on function public.social_save_sharing_rule(uuid, text, text[], text) from public, anon, authenticated, service_role;
create function public.social_set_rule(p_audience uuid, p_mode text, p_types text[], p_zone text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_mode in ('all', 'types') then perform social_require_publishing(auth.uid()); end if;
  perform social_save_sharing_rule(p_audience, p_mode, p_types, p_zone);
end;
$$;

-- Editing an existing share can publish a new note or add a photo. Unsharing
-- and keeping a private activity available to its owner continue to work.
alter function public.social_activity(uuid, jsonb) rename to social_edit_activity_sharing;
revoke all on function public.social_edit_activity_sharing(uuid, jsonb) from public, anon, authenticated, service_role;
create function public.social_activity(p_activity uuid, p_change jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a activities; result jsonb;
begin
  if p_change is not null and not coalesce((p_change->>'private')::boolean, false) then
    select * into a from activities where id = p_activity and user_id = auth.uid() for update;
    if found and exists (select 1 from social_contexts where activity_id = a.id and revoked_at is null)
      and (
        (p_change ? 'photos' and exists (
          select 1 from jsonb_array_elements_text(p_change->'photos') as photo(id)
          where (photo.id = 'legacy' and not a.share_legacy_photo) or exists (
            select 1 from activity_photos p where p.activity_id = a.id and p.id::text = photo.id and not p.is_shared
          )))
        or (coalesce((p_change->>'legacy_photo')::boolean, false) and not a.share_legacy_photo)
      ) then perform social_require_publishing(auth.uid()); end if;
  end if;
  result := social_edit_activity_sharing(p_activity, p_change);
  return result || jsonb_build_object('moderated', exists (
    select 1 from social_hidden_activities where activity_id = p_activity
  ), 'photos', coalesce((
    select jsonb_agg(photo || jsonb_build_object('moderated', exists (
      select 1 from social_hidden_photos h where h.activity_id = p_activity and h.photo_id = photo->>'id'
    )) order by position)
    from jsonb_array_elements(result->'photos') with ordinality as p(photo, position)
  ), '[]'::jsonb));
end;
$$;

-- Prevent photos added through the normal Journal upload path from being
-- published on an existing share until the owner has accepted the current terms.
create function public.social_guard_activity_photo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.is_shared and (
    exists (select 1 from social_hidden_photos where activity_id = new.activity_id and photo_id = new.id::text)
    or (
      not social_has_terms(new.user_id)
      and exists (select 1 from social_contexts where activity_id = new.activity_id and revoked_at is null)
      and (TG_OP = 'INSERT' or not old.is_shared or new.image_path is distinct from old.image_path
        or new.thumb_path is distinct from old.thumb_path)
    )
  ) then new.is_shared := false; end if;
  return new;
end;
$$;
create trigger social_guard_activity_photo before insert or update on public.activity_photos
for each row execute function public.social_guard_activity_photo();

create function public.social_guard_legacy_photo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.share_legacy_photo and (
    exists (select 1 from social_hidden_photos where activity_id = new.id and photo_id = 'legacy')
    or (
      not social_has_terms(new.user_id)
      and exists (select 1 from social_contexts where activity_id = new.id and revoked_at is null)
      and (TG_OP = 'INSERT' or not old.share_legacy_photo
        or new.note_image_url is distinct from old.note_image_url)
    )
  ) then new.share_legacy_photo := false; end if;
  return new;
end;
$$;
-- Runs after social_private_lifecycle, which supplies the legacy-photo default.
create trigger social_safety_legacy_photo before insert or update of share_legacy_photo, note_image_url on public.activities
for each row execute function public.social_guard_legacy_photo();

create function public.social_guard_shared_note() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.public_note is distinct from old.public_note and nullif(btrim(new.public_note), '') is not null
    and exists (select 1 from social_contexts where activity_id = new.id and revoked_at is null) then
    perform social_require_publishing(new.user_id);
  end if;
  return new;
end;
$$;
create trigger social_terms_shared_note before update of public_note on public.activities
for each row execute function public.social_guard_shared_note();

create function public.social_guard_comment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform social_require_publishing(new.author_id);
  return new;
end;
$$;
create trigger social_terms_comment before insert on public.social_activity_comments
for each row execute function public.social_guard_comment();
create trigger social_terms_legacy_comment before insert on public.social_comments
for each row execute function public.social_guard_comment();

-- A deployment may still have the original Circle UI enabled. Do not let its
-- older publishing API bypass the new terms or recreate a moderated activity.
create function public.social_guard_legacy_share() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is null then
    perform social_require_publishing(new.author_user_id);
    if exists (select 1 from social_hidden_activities where activity_id = new.activity_id) then
      raise exception 'This activity was removed from social sharing.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger social_terms_legacy_share before insert or update of deleted_at, title, summary_text,
  shared_photo_url, shared_thumb_photo_url on public.activity_shares
for each row execute function public.social_guard_legacy_share();

alter function public.social_community(text, uuid, jsonb) rename to social_community_original;
revoke all on function public.social_community_original(text, uuid, jsonb) from public, anon, authenticated, service_role;
create function public.social_community(p_action text, p_id uuid default null, p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_action in ('create', 'edit') then perform social_require_publishing(auth.uid()); end if;
  return social_community_original(p_action, p_id, p_data);
end;
$$;

alter function public.social_challenges(uuid, text, jsonb) rename to social_challenges_original;
revoke all on function public.social_challenges_original(uuid, text, jsonb) from public, anon, authenticated, service_role;
create function public.social_challenges(p_community uuid, p_action text default 'list', p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_action in ('create', 'update', 'publish') or (p_action = 'cover' and p_data->>'cover_path' is not null) then
    perform social_require_publishing(auth.uid());
  end if;
  return social_challenges_original(p_community, p_action, p_data);
end;
$$;

alter function public.social_map_consent(boolean) rename to social_save_map_consent;
revoke all on function public.social_save_map_consent(boolean) from public, anon, authenticated, service_role;
create function public.social_map_consent(p_enabled boolean default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_enabled then perform social_require_publishing(auth.uid()); end if;
  return social_save_map_consent(p_enabled);
end;
$$;

create or replace function public.social_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from social_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
  or exists (select 1 from user_connections where status = 'blocked' and
    ((requester_user_id = a and addressee_user_id = b) or (requester_user_id = b and addressee_user_id = a)))
  or (a <> b and exists (select 1 from social_suspended_accounts where user_id in (a, b)));
$$;

create function public.social_blocked_accounts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.blocked_id, 'name', coalesce(nullif(p.social_display_name, ''), 'MoveNotes member')
  ) order by p.social_display_name, b.blocked_id), '[]'::jsonb)
  from social_blocks b left join user_preferences p on p.user_id = b.blocked_id
  where b.blocker_id = auth.uid();
$$;

create function public.social_unblock(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null or p_user is null or p_user = uid then raise exception 'Account unavailable'; end if;
  perform pg_advisory_xact_lock(hashtext(least(uid, p_user)::text), hashtext(greatest(uid, p_user)::text));
  delete from social_blocks where blocker_id = uid and blocked_id = p_user;
  if found and not exists (select 1 from social_blocks where blocker_id = p_user and blocked_id = uid) then
    -- Historical connection rows also enforce blocks. A cleared block never
    -- recreates a connection which was previously blocked through that path.
    update user_connections set status = 'removed', responded_at = now() where status = 'blocked'
      and ((requester_user_id = uid and addressee_user_id = p_user) or
        (requester_user_id = p_user and addressee_user_id = uid));
  end if;
end;
$$;

create function public.social_safety_action(p_activity uuid, p_kind text, p_reason text default null, p_content text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); a activities; c social_activity_comments; subject uuid; context_id uuid; snapshot text; path text;
begin
  select s.id into context_id from social_contexts s
    where s.activity_id = p_activity and social_can_read(s.id) limit 1;
  if uid is null or (context_id is null and not coalesce(social_can_view_activity(p_activity), false)) then
    raise exception 'Shared activity unavailable';
  end if;
  select * into a from activities where id = p_activity;
  subject := a.user_id;
  if p_kind = 'comment' or (p_kind in ('user', 'block') and p_content is not null) then
    select * into c from social_activity_comments where id::text = p_content
      and activity_id = a.id and not social_blocked(author_id, uid);
    if not found then raise exception 'Comment unavailable'; end if;
    subject := c.author_id;
    snapshot := c.body;
  elsif p_kind = 'photo' then
    if context_id is null or p_content is null or p_content = 'profile' then raise exception 'Photo unavailable'; end if;
    path := social_media_path(context_id, p_content, false)->>'path';
  elsif p_kind = 'activity' then
    snapshot := concat_ws(E'\n', a.title, a.public_note);
  elsif p_kind not in ('user', 'block') or p_kind is null then
    raise exception 'Unknown safety action';
  end if;
  if subject = uid then raise exception 'Choose another person’s content'; end if;
  if not social_rate('safety:' || uid, 20) then raise exception 'Please try again shortly'; end if;
  if p_kind = 'block' then
    insert into social_blocks values (uid, subject) on conflict do nothing;
  else
    insert into social_safety_reports(reporter_id, subject_id, activity_id, kind, content_id, reason, evidence, photo_path)
      values (uid, subject, p_activity, p_kind, p_content, btrim(p_reason), snapshot, path);
  end if;
end;
$$;

-- Any old client still using the activity-thread report action also reaches
-- the site operator, while preserving the previous activity-owner workflow.
create function public.social_forward_thread_report() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare subject uuid; snapshot text;
begin
  if new.comment_id is not null then
    select author_id, body into subject, snapshot from social_activity_comments where id = new.comment_id;
  else
    select user_id, concat_ws(E'\n', title, public_note) into subject, snapshot from activities where id = new.activity_id;
  end if;
  if subject is not null and subject <> new.reporter_id then
    insert into social_safety_reports(reporter_id, subject_id, activity_id, kind, content_id, reason, evidence)
      values (new.reporter_id, subject, new.activity_id, case when new.comment_id is null then 'activity' else 'comment' end,
        new.comment_id::text, new.reason, snapshot);
  end if;
  return new;
end;
$$;
create trigger social_forward_thread_report after insert on public.social_activity_reports
for each row execute function public.social_forward_thread_report();

insert into public.social_safety_reports(reporter_id, subject_id, activity_id, kind, content_id, reason, evidence, created_at)
select r.reporter_id, coalesce(c.author_id, a.user_id), r.activity_id,
  case when c.id is null then 'activity' else 'comment' end, c.id::text, r.reason,
  case when c.id is null then concat_ws(E'\n', a.title, a.public_note) else c.body end, r.created_at
from public.social_activity_reports r
join public.activities a on a.id = r.activity_id
left join public.social_activity_comments c on c.id = r.comment_id
where r.resolved_at is null and r.reporter_id <> coalesce(c.author_id, a.user_id);

create function public.admin_social_reports(p_before jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform admin_assert_owner();
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', r.id, 'kind', r.kind, 'reason', r.reason, 'evidence', r.evidence,
    'created_at', r.created_at, 'subject', coalesce(nullif(p.social_display_name, ''), 'MoveNotes member'),
    'has_photo', r.photo_path is not null
  ) order by r.created_at desc, r.id desc)
  from (select * from social_safety_reports where resolved_at is null
    and (p_before is null or (created_at, id) < ((p_before->>'created_at')::timestamptz, (p_before->>'id')::uuid))
    order by created_at desc, id desc limit 25) r
  left join user_preferences p on p.user_id = r.subject_id), '[]'::jsonb);
end;
$$;

create function public.admin_social_report_photo(p_report uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform admin_assert_owner();
  return (select jsonb_build_object('path', photo_path, 'owner', subject_id)
    from social_safety_reports where id = p_report and resolved_at is null and kind = 'photo' and photo_path is not null);
end;
$$;

create function public.admin_social_resolve(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r social_safety_reports;
begin
  perform admin_assert_owner();
  select * into r from social_safety_reports where id = p_report and resolved_at is null for update;
  if not found then raise exception 'Report is already closed or unavailable'; end if;
  if p_action = 'suspend' and r.kind = 'user' then
    insert into social_suspended_accounts values (r.subject_id) on conflict do nothing;
    update social_contexts s set revoked_at = now() from activities a
      where a.id = s.activity_id and a.user_id = r.subject_id and s.revoked_at is null;
    update social_activity_state s set decision = 'exclude', updated_at = now() from activities a
      where a.id = s.activity_id and a.user_id = r.subject_id;
    update activity_shares set deleted_at = now() where author_user_id = r.subject_id and deleted_at is null;
  elsif p_action = 'remove' and r.kind = 'activity' then
    -- Lock the activity before revoking its placements, against concurrent sharing.
    perform 1 from activities where id = r.activity_id and user_id = r.subject_id for update;
    insert into social_hidden_activities values (r.activity_id, r.subject_id) on conflict do nothing;
    update social_contexts set revoked_at = now() where activity_id = r.activity_id and revoked_at is null;
    update social_activity_state set decision = 'exclude', updated_at = now() where activity_id = r.activity_id;
    update activity_shares set deleted_at = now() where activity_id = r.activity_id and deleted_at is null;
  elsif p_action = 'remove' and r.kind = 'comment' then
    delete from social_activity_comments where id::text = r.content_id and activity_id = r.activity_id and author_id = r.subject_id;
  elsif p_action = 'remove' and r.kind = 'photo' then
    insert into social_hidden_photos values (r.activity_id, r.content_id, r.subject_id) on conflict do nothing;
    if r.content_id = 'legacy' then
      update activities set share_legacy_photo = false where id = r.activity_id and user_id = r.subject_id;
    else
      update activity_photos set is_shared = false
        where id::text = r.content_id and activity_id = r.activity_id and user_id = r.subject_id;
    end if;
  elsif p_action is distinct from 'dismiss' then
    raise exception 'Invalid moderation action';
  end if;
  update social_safety_reports set resolved_at = now(), resolution = p_action where id = r.id;
end;
$$;

revoke all on function public.social_has_terms(uuid), public.social_require_publishing(uuid),
  public.social_guard_activity_photo(), public.social_guard_legacy_photo(), public.social_guard_comment(),
  public.social_guard_legacy_share(), public.social_guard_shared_note(),
  public.social_forward_thread_report(), public.social_decide(uuid, uuid, text, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.social_terms(text), public.social_blocked_accounts(), public.social_unblock(uuid),
  public.social_safety_action(uuid, text, text, text), public.admin_social_reports(jsonb),
  public.admin_social_report_photo(uuid), public.admin_social_resolve(uuid, text),
  public.social_set_rule(uuid, text, text[], text), public.social_activity(uuid, jsonb),
  public.social_community(text, uuid, jsonb), public.social_challenges(uuid, text, jsonb),
  public.social_map_consent(boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.social_terms(text), public.social_blocked_accounts(), public.social_unblock(uuid),
  public.social_safety_action(uuid, text, text, text), public.admin_social_reports(jsonb),
  public.admin_social_report_photo(uuid), public.admin_social_resolve(uuid, text),
  public.social_set_rule(uuid, text, text[], text), public.social_activity(uuid, jsonb),
  public.social_community(text, uuid, jsonb), public.social_challenges(uuid, text, jsonb),
  public.social_map_consent(boolean)
  to authenticated;
