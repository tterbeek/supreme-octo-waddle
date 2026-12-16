alter table public.memory_story_items add column presentation jsonb
  check (presentation is null or (jsonb_typeof(presentation) = 'object' and octet_length(presentation::text) <= 24000));

create function public.memory_story_source_owned(p_owner uuid, p_kind text, p_source uuid, p_path text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(case p_kind
      when 'activity' then exists (
        select 1 from public.activities a where a.id = p_source and a.user_id = p_owner
      )
      when 'photo' then exists (
        select 1 from public.activity_photos p join public.activities a on a.id = p.activity_id
        where p.id = p_source and p.user_id = p_owner and a.user_id = p_owner
      )
      when 'legacy_photo' then exists (
        select 1 from public.activities a where a.id = p_source and a.user_id = p_owner
        and (
          exists (
            select 1 from public.activity_photos p
            where p.activity_id = a.id and p.user_id = p_owner and p.image_path = p_path
          ) or (
            coalesce(a.note_image_url, a.note_thumb_image_url) = p_path
            and not exists (select 1 from public.activity_photos p where p.activity_id = a.id)
          )
        )
      )
      when 'journal' then exists (
        select 1 from public.journal_entries j where j.id = p_source and j.user_id = p_owner
        and j.entry_type = 'journal_note'
      )
    end, false)
$$;
revoke all on function public.memory_story_source_owned(uuid,text,uuid,text) from public, anon, authenticated;

create or replace function public.memory_story_list(p_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) - 'user_id' order by s.updated_at desc, s.id desc), '[]'::jsonb)
  from (
    select story.*, coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'kind', item.kind, 'source_id', item.source_id, 'legacy_path', item.legacy_path, 'presentation', item.presentation
      )) order by item.position)
      from public.memory_story_items item where item.story_id = story.id
    ), '[]'::jsonb) as items
    from public.memory_stories story
    where story.user_id = auth.uid() and public.account_deletion_active(auth.uid())
    order by story.updated_at desc, story.id desc
    limit 20 offset greatest(p_offset, 0)
  ) s
$$;

create or replace function public.save_memory_story(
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
    or not public.memory_story_source_owned(owner_id, p_cover->>'kind', (p_cover->>'source_id')::uuid, p_cover->>'legacy_path')
  ) then
    raise exception 'Choose a cover from the Story photos.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(kind text, source_id uuid, legacy_path text)
    where not public.memory_story_source_owned(owner_id, item.kind, item.source_id, item.legacy_path)
      and not exists (
        select 1 from public.memory_story_items previous join public.memory_stories story on story.id = previous.story_id
        where story.id = p_id and story.user_id = owner_id
          and previous.kind = item.kind and previous.source_id = item.source_id
          and previous.legacy_path is not distinct from item.legacy_path
      )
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
  insert into public.memory_story_items (story_id, position, kind, source_id, legacy_path, presentation)
  select p_id, (position - 1)::integer, value->>'kind', (value->>'source_id')::uuid, value->>'legacy_path', value->'presentation'
  from jsonb_array_elements(p_items) with ordinality as item(value, position);
end;
$$;

create function public.append_memory_story_item(p_story uuid, p_item jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  item_kind text := p_item->>'kind';
  item_id uuid := (p_item->>'source_id')::uuid;
  item_path text := p_item->>'legacy_path';
  parent_id uuid;
begin
  if owner_id is null or not public.plus_active(owner_id) then
    raise exception 'An active MoveNotes Plus membership is required.' using errcode = '42501';
  end if;
  perform 1 from public.memory_stories where id = p_story and user_id = owner_id for update;
  if not found then raise exception 'Story unavailable.' using errcode = '42501'; end if;
  if not public.memory_story_source_owned(owner_id, item_kind, item_id, item_path) then
    raise exception 'A Story item is no longer available.';
  end if;
  if item_kind = 'photo' then
    select activity_id into parent_id from public.activity_photos where id = item_id;
  elsif item_kind = 'legacy_photo' then
    parent_id := item_id;
  end if;
  if exists (
    select 1 from public.memory_story_items item where item.story_id = p_story and (
      (item.kind = item_kind and item.source_id = item_id and item.legacy_path is not distinct from item_path)
      or (item.kind = 'activity' and item.source_id = parent_id
        and not coalesce(item.presentation->'excludedPhotos', '[]') ? coalesce(item_path, item_id::text))
    )
  ) then return false; end if;
  insert into public.memory_story_items (story_id, position, kind, source_id, legacy_path)
  select p_story, coalesce(max(position) + 1, 0), item_kind, item_id, item_path
  from public.memory_story_items where story_id = p_story;
  update public.memory_stories set updated_at = now() where id = p_story;
  return true;
end;
$$;
revoke all on function public.append_memory_story_item(uuid,jsonb) from public, anon;
grant execute on function public.append_memory_story_item(uuid,jsonb) to authenticated;

-- An album draft must not overwrite memories appended after the editor opened.
create function public.save_memory_album(
  p_id uuid, p_title text, p_introduction text, p_starts_on date, p_ends_on date,
  p_cover jsonb, p_items jsonb, p_expected_updated_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare
  latest timestamptz;
begin
  if p_expected_updated_at is not null then
    select updated_at into latest from public.memory_stories
    where id = p_id and user_id = auth.uid() for update;
    if latest is distinct from p_expected_updated_at then
      raise exception 'This Story changed while you were editing.' using errcode = '40001';
    end if;
  end if;
  perform public.save_memory_story(p_id, p_title, p_introduction, p_starts_on, p_ends_on, p_cover, p_items);
end;
$$;
revoke all on function public.save_memory_album(uuid,text,text,date,date,jsonb,jsonb,timestamptz) from public, anon;
grant execute on function public.save_memory_album(uuid,text,text,date,date,jsonb,jsonb,timestamptz) to authenticated;
