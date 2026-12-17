-- Deploy the field-free clients and weekly Companion before this contract migration.
-- Dropping the function is required because a column of its TABLE return type changes.
drop function public.get_journal_feed_page_v2(integer, integer);

CREATE OR REPLACE FUNCTION "public"."get_journal_feed_page_v2"("p_limit" integer, "p_offset" integer) RETURNS TABLE("entry_kind" "text", "day" "date", "within_day_ts" timestamp with time zone, "id" "uuid", "user_id" "uuid", "type" "text", "date" "date", "distance_km" numeric, "feeling" integer, "feeling_during" "text", "created_at" timestamp without time zone, "title" "text", "effort" integer, "notes" "text", "note_updated_at" timestamp with time zone, "note_image_url" "text", "duration_min" numeric, "note_thumb_image_url" "text", "entry_type" "text", "entry_text" "text", "journal_created_at" timestamp with time zone, "metadata" "jsonb", "equipment" "jsonb", "photos" "jsonb", "source" "text", "raw_sport_type" "text", "raw_type" "text", "external_source" "text", "external_id" "text", "started_at" timestamp with time zone)
    LANGUAGE "sql" STABLE
    AS $$
with activity_rows as (
  select
    'activity'::text as entry_kind,
    a.date as day,
    coalesce(a.started_at, timezone('UTC', a.created_at)) as within_day_ts,
    a.id,

    a.user_id,
    a.type,
    a.date,
    a.distance_km,
    a.feeling,
    coalesce(
      a.feeling_during,
      case a.feeling
        when 1 then 'sad'
        when 2 then 'neutral'
        when 3 then 'smile'
        when 4 then 'happy'
        else null
      end
    ) as feeling_during,
    a.created_at,
    a.title,
    a.effort,
    a.notes,
    a.note_updated_at,

    coalesce(
      (
        select p.image_path
        from public.activity_photos p
        where p.activity_id = a.id
        order by p.sort_order asc, p.created_at asc, p.id asc
        limit 1
      ),
      a.note_image_url
    ) as note_image_url,

    a.duration_min,

    coalesce(
      (
        select p.thumb_path
        from public.activity_photos p
        where p.activity_id = a.id
        order by p.sort_order asc, p.created_at asc, p.id asc
        limit 1
      ),
      a.note_thumb_image_url
    ) as note_thumb_image_url,

    null::text as entry_type,
    null::text as entry_text,
    null::timestamptz as journal_created_at,

    '{}'::jsonb as metadata,

    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'name', e.name,
          'notes', e.notes,
          'is_active', e.is_active
        )
      ) filter (where e.id is not null),
      '[]'::jsonb
    ) as equipment,

    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'image_path', p.image_path,
            'thumb_path', p.thumb_path,
            'sort_order', p.sort_order,
            'created_at', p.created_at
          )
          order by p.sort_order asc, p.created_at asc, p.id asc
        )
        from public.activity_photos p
        where p.activity_id = a.id
      ),
      '[]'::jsonb
    ) as photos,

    a.source,
    a.raw_sport_type,
    a.raw_type,
    a.external_source,
    a.external_id,
    a.started_at

  from public.activities a
  left join public.activity_equipment ae
    on ae.activity_id = a.id
  left join public.equipment e
    on e.id = ae.equipment_id
  where a.user_id = auth.uid()
  group by a.id
),
journal_rows as (
  select
    'journal_entry'::text as entry_kind,
    (je.created_at)::date as day,
    je.created_at as within_day_ts,
    je.id,

    je.user_id,
    null::text as type,
    null::date as date,
    null::numeric as distance_km,
    null::integer as feeling,
    null::text as feeling_during,
    null::timestamp without time zone as created_at,
    null::text as title,
    null::integer as effort,
    null::text as notes,
    null::timestamptz as note_updated_at,
    null::text as note_image_url,
    null::numeric as duration_min,
    null::text as note_thumb_image_url,

    je.entry_type,
    je.text as entry_text,
    je.created_at as journal_created_at,

    coalesce(je.metadata, '{}'::jsonb) as metadata,
    '[]'::jsonb as equipment,
    '[]'::jsonb as photos,

    null::text as source,
    null::text as raw_sport_type,
    null::text as raw_type,
    null::text as external_source,
    null::text as external_id,
    null::timestamptz as started_at
  from public.journal_entries je
  where je.user_id = auth.uid()
)
select *
from (
  select * from activity_rows
  union all
  select * from journal_rows
) x
order by x.day desc, x.within_day_ts desc, x.id desc
limit p_limit
offset p_offset;
$$;

alter function public.get_journal_feed_page_v2(integer, integer) owner to postgres;
grant execute on function public.get_journal_feed_page_v2(integer, integer) to anon, authenticated, service_role;

create or replace function public.memory_material(p_start date,p_end date)
returns table(id uuid,date date,created_at timestamp,type text,material text,selected boolean)
language sql stable security invoker set search_path=public,pg_temp as $$
 with classified as (
  select a.id,a.date,a.created_at,a.type,
   case when nullif(btrim(a.notes),'') is not null or a.note_image_url is not null or a.note_thumb_image_url is not null
    or exists(select 1 from activity_photos p where p.activity_id=a.id and p.user_id=auth.uid()
     and (p.image_path is not null or p.thumb_path is not null)) then 'personal'
   when a.feeling_during is not null or a.feeling is not null
    or exists(select 1 from activity_equipment e where e.activity_id=a.id) then 'details'
   else 'basic' end material
  from activities a where a.user_id=auth.uid() and a.date>=p_start and a.date<p_end
 ), samples as (
  select *,row_number() over(partition by date_trunc('month',date),material
    order by md5(auth.uid()::text||to_char(date,'YYYY-MM')||id::text),id) sample
  from classified
 ) select id,date,created_at,type,material,(material='personal' or sample=1) selected from samples;
$$;

alter table public.activities drop column feeling_after;
