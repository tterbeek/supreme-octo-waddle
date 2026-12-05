begin;
update social_config set enabled = true;
insert into auth.users(id,email) values
 ('d6120500-0000-4000-8000-000000000001','delete-owner@example.test'),
 ('d6120500-0000-4000-8000-000000000002','delete-admin@example.test'),
 ('d6120500-0000-4000-8000-000000000003','delete-member@example.test');
insert into communities(id,owner_id,name) values
 ('d6120500-0000-4000-8000-000000000010','d6120500-0000-4000-8000-000000000001','Keep this Community'),
 ('d6120500-0000-4000-8000-000000000011','d6120500-0000-4000-8000-000000000001','Empty Community');
insert into community_members(community_id,user_id,role,status,joined_at) values
 ('d6120500-0000-4000-8000-000000000010','d6120500-0000-4000-8000-000000000001','owner','active','2026-01-01'),
 ('d6120500-0000-4000-8000-000000000010','d6120500-0000-4000-8000-000000000002','admin','active','2026-03-01'),
 ('d6120500-0000-4000-8000-000000000010','d6120500-0000-4000-8000-000000000003','member','active','2026-02-01');
insert into social_audiences(id,kind,community_id)
values('d6120500-0000-4000-8000-000000000012','community','d6120500-0000-4000-8000-000000000010');
insert into social_terms_acceptances(user_id,version) values
 ('d6120500-0000-4000-8000-000000000001','2026-12-05'),
 ('d6120500-0000-4000-8000-000000000003','2026-12-05');
insert into activities(id,user_id,type,date,notes) values
 ('d6120500-0000-4000-8000-000000000021','d6120500-0000-4000-8000-000000000001','walk',current_date,'Private fixture text'),
 ('d6120500-0000-4000-8000-000000000022','d6120500-0000-4000-8000-000000000003','walk',current_date,'Other member data');
insert into social_contexts(activity_id,audience_id) values
 ('d6120500-0000-4000-8000-000000000021','d6120500-0000-4000-8000-000000000012'),
 ('d6120500-0000-4000-8000-000000000022','d6120500-0000-4000-8000-000000000012');
insert into social_activity_comments(activity_id,author_id,body) values
 ('d6120500-0000-4000-8000-000000000022','d6120500-0000-4000-8000-000000000001','Delete my comment'),
 ('d6120500-0000-4000-8000-000000000022','d6120500-0000-4000-8000-000000000003','Keep my comment');
insert into community_challenges(id,community_id,creator_id,title,metric,target,scope,starts_on,ends_on,time_zone)
values('d6120500-0000-4000-8000-000000000031','d6120500-0000-4000-8000-000000000010',
 'd6120500-0000-4000-8000-000000000001','Personal title','count',5,'collective',current_date,current_date+7,'UTC');
insert into equipment(id,user_id,name) values
 ('d6120500-0000-4000-8000-000000000041','d6120500-0000-4000-8000-000000000001','Shoes');
insert into presets(id,user_id,name,type) values
 ('d6120500-0000-4000-8000-000000000042','d6120500-0000-4000-8000-000000000001','Walk','walk');
insert into preset_equipment(preset_id,equipment_id) values
 ('d6120500-0000-4000-8000-000000000042','d6120500-0000-4000-8000-000000000041');
insert into user_strava_connections(user_id,strava_athlete_id,access_token,refresh_token,token_expires_at)
values('d6120500-0000-4000-8000-000000000001',61205001,'fixture','fixture',now());
insert into strava_webhook_events(event_key,owner_id,object_id,object_type,aspect_type,event_time)
values('delete-fixture',61205001,123,'activity','create',1);
insert into storage.buckets(id,name,public) values('deletion-test','deletion-test',false);
insert into storage.objects(bucket_id,name,owner_id) values
 ('deletion-test','d6120500-0000-4000-8000-000000000001/photos/user.jpg',null),
 ('deletion-test','old-layout/owned.jpg','d6120500-0000-4000-8000-000000000001'),
 ('deletion-test','d6120500-0000-4000-8000-000000000003/photos/other.jpg','d6120500-0000-4000-8000-000000000003');
insert into location_cache(key,user_id,lat,lng,name,type) values
 ('old-unattributed',null,50,4,'Old','locality'),
 ('owned-location','d6120500-0000-4000-8000-000000000001',50,4,'One','locality'),
 ('unrelated-location','d6120500-0000-4000-8000-000000000003',51,4,'Other','locality');

do $$
declare uid uuid := 'd6120500-0000-4000-8000-000000000001';
begin
  assert not has_function_privilege('authenticated','public.account_deletion_begin(uuid,text)','execute');
  assert not has_function_privilege('anon','public.account_deletion_status(text)','execute');
  assert account_deletion_begin(uid, repeat('a',64));
  assert account_deletion_begin(uid, repeat('a',64)), 'same confirmation is idempotent';
  assert not account_deletion_begin(uid, repeat('b',64)), 'a different receipt cannot seize an active request';
  assert account_deletion_status(repeat('b',64)) is null;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = 'd6120500-0000-4000-8000-000000000001';
do $$ begin
  assert not account_self_active(), 'stale JWT loses access immediately';
  assert not exists(select 1 from activities where user_id=auth.uid());
  begin
    insert into activities(user_id,type,date) values(auth.uid(),'walk',current_date);
    assert false,'queued user cannot write';
  exception when insufficient_privilege then null;
  end;
  begin
    perform social_community('delete','d6120500-0000-4000-8000-000000000010');
    assert false,'queued owner cannot delete other members’ Community';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local request.jwt.claim.sub = '';

do $$
declare uid uuid := 'd6120500-0000-4000-8000-000000000001'; job account_deletion_jobs;
begin
  begin
    update user_strava_connections set last_synced_at=now() where user_id=uid;
    assert false,'server-side sync cannot write after deletion begins';
  exception when insufficient_privilege then null;
  end;
  insert into strava_webhook_events(event_key,owner_id,object_id,object_type,aspect_type,event_time)
    values('delete-fixture-stale',61205001,124,'activity','create',2);
  assert not found, 'late Strava events are ignored';

  select * into job from account_deletion_claim(repeat('a',64));
  assert job.lease_token is not null;
  assert not exists(select 1 from account_deletion_claim(repeat('a',64))), 'second worker cannot claim active lease';
  assert (select count(*) from account_deletion_files(uid,job.lease_token))=2, 'prefix and storage ownership are both covered';
  assert account_deletion_refresh_strava(uid,job.lease_token,'rotated','rotated',now()), 'provider refresh stays possible only inside the deletion worker';
  assert account_deletion_progress(uid,job.lease_token,'provider_ok');
  assert account_deletion_prepare(uid,job.lease_token);
  assert account_deletion_prepare(uid,job.lease_token), 'preparation is safe to retry';
  assert (select owner_id from communities where name='Keep this Community')='d6120500-0000-4000-8000-000000000002'::uuid,
    'preserve group, preferring existing admin over older ordinary member';
  assert not exists(select 1 from communities where name='Empty Community');
  assert not exists(select 1 from strava_webhook_events where owner_id=61205001);
  assert (select count(*) from location_cache where key in ('old-unattributed','owned-location','unrelated-location'))=1;
  assert account_deletion_progress(uid,job.lease_token,'retry');
  assert not account_deletion_prepare(uid,job.lease_token), 'released lease cannot do more work';
  update account_deletion_jobs set available_at=now() where user_id=uid;
  select * into job from account_deletion_claim(repeat('a',64));
  assert job.providers_done, 'a retried job does not repeat completed provider calls';

  -- Storage deletion itself is exercised through the Storage API in the E2E test.
  delete from auth.users where id=uid;
  assert account_deletion_progress(uid,job.lease_token,'complete');
  assert account_deletion_status(repeat('a',64))->>'state'='complete';
  assert not account_deletion_active(uid);
  assert not exists(select 1 from activities where user_id=uid);
  assert not exists(select 1 from presets where user_id=uid);
  assert not exists(select 1 from equipment where user_id=uid);
  assert not exists(select 1 from social_activity_comments where author_id=uid);
  assert not exists(select 1 from user_strava_connections where user_id=uid);
  assert exists(select 1 from storage.objects where bucket_id='deletion-test'
    and owner_id='d6120500-0000-4000-8000-000000000003');
  assert exists(select 1 from activities where notes='Other member data');
  assert exists(select 1 from social_activity_comments where body='Keep my comment');
  assert exists(select 1 from community_challenges where title='Community challenge' and creator_id is null);

end $$;
rollback;
