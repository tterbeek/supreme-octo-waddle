-- No client writes to billing, campaign or reservation state.
create table public.plus_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 sandbox boolean not null default true
);
insert into public.plus_config default values;
create table public.plus_memberships (
 user_id uuid references auth.users on delete cascade,
 sandbox boolean not null,
 checked_at timestamptz not null,
 valid_until timestamptz,
 store text, renewing boolean not null,
 primary key(user_id,sandbox)
);
create table public.plus_dismissals (
 user_id uuid references auth.users on delete cascade,
 campaign text not null, primary key(user_id,campaign)
);
create table public.plus_uploads (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 activity_id uuid not null,
 slots int not null check(slots between 1 and 5),
 replacing boolean not null,
 enhanced boolean not null,
 expires timestamptz not null default now()+interval '10 minutes'
);
create index plus_uploads_owner on public.plus_uploads(user_id,expires);
alter table public.plus_config enable row level security;
alter table public.plus_memberships enable row level security;
alter table public.plus_dismissals enable row level security;
alter table public.plus_uploads enable row level security;
revoke all on public.plus_config,public.plus_memberships,public.plus_dismissals,public.plus_uploads from public,anon,authenticated;
grant select on public.plus_config,public.plus_memberships,public.plus_uploads to service_role;
grant delete,update on public.plus_uploads to service_role;

create function public.plus_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from public.plus_config),false)
$$;
create function public.plus_active(u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.plus_memberships m join public.plus_config c using(sandbox)
 where c.enabled and user_id=u and valid_until>now()) and public.account_deletion_active(u)
$$;
create function public.plus_reconcile(u uuid, test boolean, checked timestamptz, until_at timestamptz, source text, renew boolean)
returns void language sql security definer set search_path='' as $$
 insert into public.plus_memberships
 select u,test,checked,until_at,source,renew where public.account_deletion_active(u)
 on conflict(user_id,sandbox) do update set checked_at=checked,valid_until=until_at,store=source,renewing=renew
 where public.plus_memberships.checked_at < checked
$$;

alter function public.companion_account_allowed(uuid) rename to companion_legacy_allowed;
create function public.companion_account_allowed(p_user_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when public.plus_enabled() then public.plus_active(p_user_id)
 else public.companion_legacy_allowed(p_user_id) end
$$;
create or replace function public.has_companion_access() returns boolean language sql stable security definer set search_path='' as $$
 select public.companion_account_allowed(auth.uid())
$$;
create function public.plus_history() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('week',week_start,'thought',case when status='ready' then thought end,
 'reflection',user_reflection) order by week_start desc),'[]'::jsonb)
 from public.companion_posts where user_id=auth.uid() and status in ('ready','redacted')
 and public.plus_enabled() and public.account_deletion_active(auth.uid())
$$;

create function public.plus_count(u uuid, except_entry uuid default null) returns int language sql stable security definer set search_path='' as $$
 select coalesce(sum(greatest(n,case when coalesce(a.note_image_url,a.note_thumb_image_url) is not null then 1 else 0 end)),0)::int
 from public.activities a cross join lateral
 (select count(*) n from public.activity_photos p where p.activity_id=a.id and p.user_id=u) totals
 where a.user_id=u and a.id is distinct from except_entry
$$;
create function public.plus_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if not public.account_deletion_active(u) then return null; end if;
 if not public.plus_enabled() then return jsonb_build_object('enabled',false,'user',u); end if;
 return (select jsonb_build_object('user',u,'enabled',true,'active',public.plus_active(u),'sandbox',c.sandbox,
 'until',m.valid_until,'store',m.store,'renewing',m.renewing,'checked',m.checked_at,
 'count',public.plus_count(u),'dismissed',exists(select from public.plus_dismissals where user_id=u and campaign='photos-v1'))
 from public.plus_config c left join public.plus_memberships m on m.user_id=u and m.sandbox=c.sandbox);
end $$;
create function public.plus_dismiss() returns void language sql security definer set search_path='' as $$
 insert into public.plus_dismissals select auth.uid(),'photos-v1' where public.account_deletion_active(auth.uid()) on conflict do nothing
$$;

-- Serialize admission and finalization per owner, including replacements.
create function public.plus_reserve(u uuid, entry uuid, amount int, replace_all boolean) returns public.plus_uploads
language plpgsql security definer set search_path=public,pg_temp as $$
declare lease plus_uploads; used int; held int; paid boolean;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,14));
 if not exists(select from plus_memberships m join plus_config c using(sandbox)
    where m.user_id=u and (m.checked_at>now()-interval '15 minutes' or m.valid_until>now()))
 then raise exception 'Refresh membership'; end if;
 if not plus_enabled() or not account_deletion_active(u) or not exists(select from activities where id=entry and user_id=u)
 then raise exception 'Unavailable'; end if;
 if exists(select from plus_uploads where user_id=u and activity_id=entry and expires>now()) then raise exception 'Busy'; end if;
 used:=plus_count(u)-plus_count(u,entry);
 if amount+(case when replace_all then 0 else used end) > 5 then raise exception 'Entry full'; end if;
 paid:=plus_active(u);
 select coalesce(sum(slots),0) into held from plus_uploads where user_id=u and expires>now();
 if not paid and (plus_count(u)>=50 or plus_count(u,case when replace_all then entry end)+held+amount>50)
 then raise exception 'Allowance exceeded'; end if;
 insert into plus_uploads(user_id,activity_id,slots,replacing,enhanced) values(u,entry,amount,replace_all,paid) returning * into lease;
 return lease;
end $$;

create function public.plus_finish(u uuid, token uuid, coords jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare lease plus_uploads; a activities; i int; pos int; path text; prefix text:=u::text||'/'; first_path text;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,14));
 delete from plus_uploads where id=token and user_id=u and expires>now() returning * into strict lease;
 select * into strict a from activities where id=lease.activity_id and user_id=u for update;
 if not plus_enabled() or not account_deletion_active(u) or (lease.enhanced and not plus_active(u))
 then raise exception 'Refresh membership'; end if;
 if lease.replacing and not plus_active(u) and plus_count(u)>=50 then raise exception 'Allowance exceeded'; end if;
 if lease.replacing then
   delete from activity_photos where activity_id=a.id and user_id=u;
 elsif coalesce(a.note_image_url,a.note_thumb_image_url) is not null and not exists(select from activity_photos where activity_id=a.id) then
   insert into activity_photos(activity_id,user_id,image_path,thumb_path,sort_order,is_shared)
   values(a.id,u,coalesce(a.note_image_url,a.note_thumb_image_url),coalesce(a.note_thumb_image_url,a.note_image_url),0,a.share_legacy_photo);
 end if;
 select coalesce(max(sort_order)+1,0) into pos from activity_photos where activity_id=a.id;
 for i in 0..lease.slots-1 loop
   path:=a.id::text||'-'||token::text||'-'||i||'.jpg';
   if i=0 then first_path:=path; end if;
   insert into activity_photos(activity_id,user_id,image_path,thumb_path,sort_order,lat,lng)
   values(a.id,u,prefix||path,prefix||'thumb/'||path,pos+i,(coords->i->>'lat')::numeric,(coords->i->>'lng')::numeric);
 end loop;
 if pos=0 then update activities set note_image_url=prefix||first_path,note_thumb_image_url=prefix||'thumb/'||first_path where id=a.id; end if;
 if (select count(*) from activity_photos where activity_id=a.id)>5 or (not plus_active(u) and plus_count(u)>50)
 then raise exception 'Allowance exceeded'; end if;
end $$;

-- Existing share toggles remain writable. Never attach an unverified object as a photo.
create function public.plus_guard_photo() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('postgres','service_role','supabase_admin') or not public.plus_enabled() then return new; end if;
 if tg_table_name='activities' then
   if new.note_image_url is null and new.note_thumb_image_url is null then return new; end if;
   if tg_op='UPDATE' and (new.note_image_url,new.note_thumb_image_url,new.user_id) is not distinct from
     (old.note_image_url,old.note_thumb_image_url,old.user_id) then return new; end if;
   if exists(select from public.activity_photos where activity_id=new.id and user_id=new.user_id
      and image_path=new.note_image_url and thumb_path=new.note_thumb_image_url) then return new; end if;
 elsif tg_op='UPDATE' then
   if (new.user_id,new.activity_id,new.image_path,new.thumb_path) is not distinct from
     (old.user_id,old.activity_id,old.image_path,old.thumb_path) then return new; end if;
 end if;
 raise exception 'Use verified uploads';
end $$;
create trigger plus_cover before insert or update on public.activities for each row execute function public.plus_guard_photo();
create trigger plus_photo before insert or update on public.activity_photos for each row execute function public.plus_guard_photo();
create function public.plus_storage_allowed(bucket text,path text) returns boolean language sql stable as $$
 select bucket not in ('actvity-notes','activity-notes') or not public.plus_enabled()
 or (split_part(path,'/',1)=auth.uid()::text and path ~ '^[0-9a-f-]+/(thumb/)?(circle-profile|challenge-cover)-[a-z0-9-]+[.]jpg$')
$$;
create policy plus_storage_insert on storage.objects as restrictive for insert to anon,authenticated
 with check(public.plus_storage_allowed(bucket_id,name));
create policy plus_storage_update on storage.objects as restrictive for update to anon,authenticated
 using(public.plus_storage_allowed(bucket_id,name)) with check(public.plus_storage_allowed(bucket_id,name));

revoke all on function public.plus_active(uuid),public.plus_count(uuid,uuid),public.companion_account_allowed(uuid),
 public.plus_reconcile(uuid,boolean,timestamptz,timestamptz,text,boolean),public.plus_reserve(uuid,uuid,int,boolean),
 public.plus_finish(uuid,uuid,jsonb),public.plus_guard_photo(),public.plus_status(),public.plus_history(),public.plus_dismiss()
 from public,anon,authenticated;
grant execute on function public.plus_status(),public.plus_history(),public.plus_dismiss() to authenticated;
grant execute on function public.plus_reconcile(uuid,boolean,timestamptz,timestamptz,text,boolean),
 public.plus_reserve(uuid,uuid,int,boolean),public.plus_finish(uuid,uuid,jsonb) to service_role;

create function public.plus_cleanup() returns void language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text;
begin
 if not exists(select from public.plus_uploads where expires<now()-interval '1 minute') then return; end if;
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='plus_cleanup_url';
 select decrypted_secret into secret from vault.decrypted_secrets where name='plus_cleanup_secret';
 if endpoint is null or secret is null then return; end if;
 perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Authorization','Bearer '||secret),body:='{}'::jsonb);
end $$;
revoke all on function public.plus_cleanup() from public,anon,authenticated;
select cron.schedule('plus-cleanup','*/5 * * * *','select public.plus_cleanup()');
