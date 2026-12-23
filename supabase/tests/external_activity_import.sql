begin;
insert into auth.users(id,email) values
 ('ea230000-0000-4000-8000-000000000001','external-one@example.test'),
 ('ea230000-0000-4000-8000-000000000002','external-two@example.test');

set local role authenticated;
set local request.jwt.claim.sub='ea230000-0000-4000-8000-000000000001';
do $$ begin
  assert not has_function_privilege(current_user,
    'public.import_external_activity(text,text,text,date,timestamptz,text,numeric,numeric,text)','execute'),
    'Ordinary sessions cannot call the privileged import RPC';
  assert (select expires_at is null from public.external_activity_connections() where app_id='cycling_app' and app_name='Voomio');
  perform set_config('external_test.key_a',public.manage_external_activity_connection('cycling_app','issue')->>'token',true);
  assert (select expires_at > now() from public.external_activity_connections() where app_id='cycling_app');
end $$;
set local request.jwt.claim.sub='ea230000-0000-4000-8000-000000000002';
do $$ begin
  assert (select expires_at is null from public.external_activity_connections() where app_id='cycling_app'),'Links are owner-specific';
  perform set_config('external_test.key_b',public.manage_external_activity_connection('cycling_app','issue')->>'token',true);
end $$;
reset role;

do $$
declare
  a text := current_setting('external_test.key_a');
  b text := current_setting('external_test.key_b');
  a_import jsonb;
  b_import jsonb;
  a_id uuid;
begin
  assert public.import_external_activity('bad','workout-1',null,current_date,null,null,0,45,null)->>'status'='unauthorized';
  a_import := public.import_external_activity(a,'workout-1',null,current_date,null,'Original ride',12.46,45,null);
  assert a_import->>'status'='created';
  a_id := (a_import->>'activityId')::uuid;
  assert exists(select 1 from public.activities where id=a_id
    and user_id='ea230000-0000-4000-8000-000000000001' and source='external' and type='ride'
    and user_enrichment_status='pending' and import_status='ready' and social_private and distance_km=12.5 and effort is null),
    'Import creates a private ready Journal activity with pending details';
  update public.activities set notes='Fixture reflection',title='Edited title',user_enrichment_status='completed' where id=a_id;
  assert public.import_external_activity(a,'workout-1',null,current_date,null,'Retry title',10,10,null)
    = jsonb_build_object('status','duplicate','activityId',a_id);
  assert exists(select 1 from public.activities where id=a_id and notes='Fixture reflection' and title='Edited title'
    and duration_min=45 and user_enrichment_status='completed');
  b_import := public.import_external_activity(b,'workout-1','run',current_date,null,null,0,20,null);
  assert b_import->>'status'='created' and b_import->>'activityId'<>a_import->>'activityId',
    'Two owners may use the same external ID';
  assert (select distance_km=0 and effort is null from public.activities where id=(b_import->>'activityId')::uuid);
  perform set_config('external_test.activity_a',a_id::text,true);
end $$;

set local role authenticated;
set local request.jwt.claim.sub='ea230000-0000-4000-8000-000000000001';
do $$ begin
  assert exists(select 1 from public.get_journal_feed_page_v2(20,0)
    where id=current_setting('external_test.activity_a')::uuid and external_source='cycling_app'),
    'The normal Journal feed includes the imported and reflected activity';
end $$;
delete from public.activities where id=current_setting('external_test.activity_a')::uuid;
select public.manage_external_activity_connection('cycling_app','revoke');
reset role;

do $$ begin
  assert public.import_external_activity(current_setting('external_test.key_a'),'workout-1',null,current_date,null,null,0,45,null)
    ->>'status'='unauthorized';
end $$;
set local role authenticated;
select set_config('external_test.rotated',public.manage_external_activity_connection('cycling_app','issue')->>'token',true) is not null;
reset role;
do $$ begin
  assert public.import_external_activity(current_setting('external_test.rotated'),'workout-1',null,current_date,null,null,0,45,null)
    ->>'status'='deleted','Revocation and relinking preserve the deletion marker';
  update movenotes_external.connections set expires_at=now()-interval '1 second'
    where owner='ea230000-0000-4000-8000-000000000001';
  assert public.import_external_activity(current_setting('external_test.rotated'),'workout-2',null,current_date,null,null,0,45,null)
    ->>'status'='unauthorized','Expired keys cannot import';
end $$;
rollback;
