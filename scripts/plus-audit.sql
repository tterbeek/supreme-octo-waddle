-- Run after migration as an authorized operator. Return aggregates only.
begin read only;
with counts as materialized (
  select public.plus_count(id) as photos from auth.users
)
select count(*) as accounts, count(*) filter(where photos>50) as above_free_limit,
 count(*) filter(where photos=50) as at_limit,
 sum(photos) as stored_photos, sum(greatest(photos-50,0)) as protected_excess
from counts;

select sandbox,count(*) filter(where valid_until>now()) as verified_active
from public.plus_memberships group by sandbox;

with objects as (
 select case when name ~ '/(thumb/)?(challenge-cover|circle-profile)-' then 'profile or cover'
             when name like '%/thumb/%' then 'thumbnail' else 'full or legacy' end as category,
        metadata->>'mimetype' as format,(metadata->>'size')::bigint as bytes
 from storage.objects where bucket_id in ('actvity-notes','activity-notes')
)
select category,format,count(*) as objects,sum(bytes) as total_bytes,round(avg(bytes)) as mean_bytes,
 percentile_disc(0.95) within group (order by bytes) as p95_bytes
from objects group by category,format;
rollback;
