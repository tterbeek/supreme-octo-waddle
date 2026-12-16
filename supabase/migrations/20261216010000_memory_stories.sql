create table public.memory_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  introduction text not null default '' check (char_length(introduction) <= 10000),
  starts_on date,
  ends_on date,
  cover jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or (starts_on is not null and ends_on >= starts_on))
);
create index memory_stories_owner_order on public.memory_stories(user_id, updated_at desc, id desc);

create table public.memory_story_items (
  story_id uuid not null references public.memory_stories(id) on delete cascade,
  position integer not null check (position >= 0),
  kind text not null check (kind in ('activity', 'photo', 'legacy_photo', 'journal')),
  source_id uuid not null,
  legacy_path text,
  primary key (story_id, position),
  check ((kind = 'legacy_photo') = (legacy_path is not null))
);

alter table public.memory_stories enable row level security;
alter table public.memory_story_items enable row level security;
revoke all on public.memory_stories, public.memory_story_items from public, anon, authenticated;

create function public.memory_story_list(p_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.updated_at desc, s.id desc), '[]'::jsonb)
  from (
    select story.*, coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'kind', item.kind, 'source_id', item.source_id, 'legacy_path', item.legacy_path
      )) order by item.position)
      from public.memory_story_items item where item.story_id = story.id
    ), '[]'::jsonb) as items
    from public.memory_stories story
    where story.user_id = auth.uid() and public.account_deletion_active(auth.uid())
    order by story.updated_at desc, story.id desc
    limit 20 offset greatest(p_offset, 0)
  ) s
$$;

create function public.save_memory_story(
  p_id uuid, p_title text, p_introduction text, p_starts_on date, p_ends_on date,
  p_cover jsonb, p_items jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or not public.plus_active(owner_id) then
    raise exception 'An active MoveNotes Plus membership is required.' using errcode = '42501';
  end if;
  if p_id is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Invalid Story.';
  end if;
  if p_cover is not null and (
    coalesce(p_cover->>'kind', '') not in ('photo', 'legacy_photo')
    or not exists (select 1 from jsonb_array_elements(p_items) as entry(value) where value = p_cover)
  ) then
    raise exception 'Choose a cover from the Story photos.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(kind text, source_id uuid, legacy_path text)
    where not coalesce(case item.kind
      when 'activity' then exists (
        select 1 from public.activities a where a.id = item.source_id and a.user_id = owner_id
      )
      when 'photo' then exists (
        select 1 from public.activity_photos p join public.activities a on a.id = p.activity_id
        where p.id = item.source_id and p.user_id = owner_id and a.user_id = owner_id
      )
      when 'legacy_photo' then exists (
        select 1 from public.activities a where a.id = item.source_id and a.user_id = owner_id
        and (
          exists (
            select 1 from public.activity_photos p
            where p.activity_id = a.id and p.user_id = owner_id and p.image_path = item.legacy_path
          ) or (
            coalesce(a.note_image_url, a.note_thumb_image_url) = item.legacy_path
            and not exists (select 1 from public.activity_photos p where p.activity_id = a.id)
          )
        )
      )
      when 'journal' then exists (
        select 1 from public.journal_entries j where j.id = item.source_id and j.user_id = owner_id
        and j.entry_type = 'journal_note'
      )
    end, false)
  ) then
    raise exception 'A Story item is no longer available.';
  end if;

  insert into public.memory_stories as story (id, user_id, title, introduction, starts_on, ends_on, cover)
  values (p_id, owner_id, btrim(p_title), p_introduction, p_starts_on, p_ends_on, p_cover)
  on conflict (id) do update set title = excluded.title, introduction = excluded.introduction,
    starts_on = excluded.starts_on, ends_on = excluded.ends_on, cover = excluded.cover, updated_at = now()
  where story.user_id = owner_id;
  if not found then
    raise exception 'Story unavailable.' using errcode = '42501';
  end if;

  delete from public.memory_story_items where story_id = p_id;
  insert into public.memory_story_items (story_id, position, kind, source_id, legacy_path)
  select p_id, (position - 1)::integer, value->>'kind', (value->>'source_id')::uuid, value->>'legacy_path'
  from jsonb_array_elements(p_items) with ordinality as item(value, position);
end;
$$;

create function public.delete_memory_story(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.memory_stories
  where id = p_id and user_id = auth.uid() and public.account_deletion_active(auth.uid())
$$;

revoke all on function public.memory_story_list(integer),
  public.save_memory_story(uuid,text,text,date,date,jsonb,jsonb),
  public.delete_memory_story(uuid) from public, anon;
grant execute on function public.memory_story_list(integer),
  public.save_memory_story(uuid,text,text,date,date,jsonb,jsonb),
  public.delete_memory_story(uuid) to authenticated;
