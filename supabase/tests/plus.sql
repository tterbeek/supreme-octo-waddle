begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('a8000000-0000-4000-8000-000000000001','plus@example.test',now()),
 ('b8000000-0000-4000-8000-000000000001','second@example.test',now());
set local request.jwt.claim.sub='a8000000-0000-4000-8000-000000000001';
insert into public.activities(id,user_id,type,date,note_image_url)
 select md5(i::text)::uuid,auth.uid(),'walk',current_date,case when i<=49 then 'old-'||i end from generate_series(1,52)i;
update public.plus_config set enabled=true;
insert into public.companion_preferences(user_id,enabled) values(auth.uid(),true);
insert into public.companion_posts(user_id,week_start,week_end,time_zone,status,thought,user_reflection)
 values(auth.uid(),current_date-14,current_date-8,'UTC','ready','Saved','My reflection');
do $$
declare u uuid:=auth.uid(); l plus_uploads; a uuid:=md5('50')::uuid; b uuid:=md5('51')::uuid; job uuid;
begin
 perform plus_reconcile(u,true,now()-interval '1 minute',null,null,false);
 assert plus_count(u)=49;
 assert claim_weekly_companion(u,current_date-7,'UTC',false) is null;
 l:=plus_reserve(u,a,1,false);
 begin
  perform plus_reserve(u,b,1,false);
  raise exception 'Concurrent admission';
 exception when others then assert sqlerrm='Allowance exceeded'; end;
 perform plus_finish(u,l.id,'[{}]');
 assert plus_count(u)=50;
 assert plus_count('b8000000-0000-4000-8000-000000000001')=0;
 begin
  perform plus_reserve(u,b,1,false);
  raise exception 'Quota bypass';
 exception when others then assert sqlerrm='Allowance exceeded'; end;
 perform plus_reconcile(u,true,now(),now()+interval '1 day','play_store',false);
 perform plus_reconcile(u,true,now()-interval '1 hour',null,null,false);
 assert has_companion_access();
 job:=claim_weekly_companion(u,current_date-7,'UTC',false);
 assert job is not null;
 l:=plus_reserve(u,b,2,false);
 assert l.enhanced;
 perform plus_finish(u,l.id,'[{},{}]');
 assert plus_count(u)=52;
 perform plus_reconcile(u,true,now()+interval '1 second',now()-interval '1 day','play_store',false);
 assert not has_companion_access();
 assert not finish_weekly_companion(u,current_date-7,job,false,'Unexpected','[]','fixture');
 assert plus_count(u)=52;
 delete from activities where id in(a,b);
 assert plus_count(u)=49;
 l:=plus_reserve(u,md5('52')::uuid,1,false);
 update plus_uploads set expires=now()-interval '1 second' where id=l.id;
 l:=plus_reserve(u,md5('52')::uuid,1,false);
 assert not l.enhanced;
 update activities set share_legacy_photo=false where id=md5('1')::uuid;
 perform plus_reconcile(u,true,now()+interval '2 seconds',now()+interval '1 day','play_store',true);
 l:=plus_reserve(u,md5('1')::uuid,1,false);
 perform plus_finish(u,l.id,'[{}]');
 assert not (select is_shared from activity_photos where activity_id=md5('1')::uuid and sort_order=0);
 perform plus_reconcile(u,true,now()+interval '3 seconds',null,null,false);
end $$;
set local role authenticated;
do $$
begin
 assert not has_function_privilege('authenticated','public.plus_reserve(uuid,uuid,int,boolean)','execute');
 assert not has_table_privilege('authenticated','public.plus_memberships','update');
 assert plus_history()->0->>'reflection'='My reflection';
 assert not plus_storage_allowed('actvity-notes',auth.uid()||'/bad.jpg');
 assert plus_storage_allowed('actvity-notes',auth.uid()||'/circle-profile-abc.jpg');
 perform plus_dismiss();
 assert (plus_status()->>'dismissed')::boolean;
 begin
  insert into activity_photos(user_id,activity_id,image_path,thumb_path) values(auth.uid(),md5('52')::uuid,'x','x');
  raise exception 'Direct insert';
 exception when others then assert sqlerrm='Use verified uploads'; end;
end $$;
set local request.jwt.claim.sub='b8000000-0000-4000-8000-000000000001';
do $$ begin
 assert plus_history()='[]'::jsonb;
 assert not (plus_status()->>'dismissed')::boolean;
 assert (plus_status()->>'count')::int=0;
end $$;
rollback;
