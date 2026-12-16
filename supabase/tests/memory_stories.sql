begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('b5200000-0000-4000-8000-000000000001','story-owner@example.test',now()),
 ('b5200000-0000-4000-8000-000000000002','story-other@example.test',now());
update public.plus_config set enabled = false;
insert into public.activities(id,user_id,type,date,note_image_url) values
 ('b5200000-0000-4000-8000-000000000011','b5200000-0000-4000-8000-000000000001','walk',current_date,'legacy.jpg'),
 ('b5200000-0000-4000-8000-000000000012','b5200000-0000-4000-8000-000000000002','walk',current_date,null);
insert into public.journal_entries(id,user_id,entry_type,text) values
 ('b5200000-0000-4000-8000-000000000021','b5200000-0000-4000-8000-000000000001','journal_note','A private memory');
update public.plus_config set enabled = true, sandbox = true;
insert into public.plus_memberships(user_id,sandbox,checked_at,valid_until,renewing) values
 ('b5200000-0000-4000-8000-000000000001',true,now(),now()+interval '1 day',true),
 ('b5200000-0000-4000-8000-000000000002',false,now(),now()+interval '1 day',true);

set local role authenticated;
set local request.jwt.claim.sub = 'b5200000-0000-4000-8000-000000000001';
do $$
declare
  story uuid := 'b5200000-0000-4000-8000-000000000031';
  activity jsonb := '{"kind":"activity","source_id":"b5200000-0000-4000-8000-000000000011"}';
  cover jsonb := '{"kind":"legacy_photo","source_id":"b5200000-0000-4000-8000-000000000011","legacy_path":"legacy.jpg"}';
  journal jsonb := '{"kind":"journal","source_id":"b5200000-0000-4000-8000-000000000021"}';
begin
  assert public.memory_story_list() = '[]';
  perform public.save_memory_story(story,'Title only','',null,null,null,'[]');
  perform public.save_memory_story(story,'Little moments','An introduction',current_date,null,cover,jsonb_build_array(journal,cover,activity));
  assert jsonb_array_length(public.memory_story_list()) = 1;
  assert public.memory_story_list()->0->'items'->0 = journal;
  assert public.memory_story_list()->0->'cover' = cover;
  begin
    perform public.save_memory_story(story,'Invalid','',null,null,null,
      '[{"kind":"activity","source_id":"b5200000-0000-4000-8000-000000000012"}]');
    raise exception 'Accepted a foreign activity';
  exception when others then
    assert sqlerrm = 'A Story item is no longer available.';
  end;
  assert public.memory_story_list()->0->>'title' = 'Little moments';
  assert not has_table_privilege('authenticated','public.memory_story_items','select');
  assert not has_function_privilege('anon','public.memory_story_list(integer)','execute');
end
$$;

reset role;
insert into public.activity_photos(id,activity_id,user_id,image_path,thumb_path) values
 ('b5200000-0000-4000-8000-000000000041','b5200000-0000-4000-8000-000000000011',
  'b5200000-0000-4000-8000-000000000001','legacy.jpg','legacy.jpg');
set local role authenticated;
do $$
declare story jsonb := public.memory_story_list()->0;
begin
  perform public.save_memory_story((story->>'id')::uuid, story->>'title', story->>'introduction',
    current_date, null, story->'cover', story->'items');
  assert public.memory_story_list()->0->'cover'->>'legacy_path' = 'legacy.jpg';
end
$$;

set local request.jwt.claim.sub = 'b5200000-0000-4000-8000-000000000002';
do $$
begin
  assert public.memory_story_list() = '[]';
  perform public.delete_memory_story('b5200000-0000-4000-8000-000000000031');
  begin
    perform public.save_memory_story(gen_random_uuid(),'Wrong environment','',null,null,null,'[]');
    raise exception 'Allowed purchase from wrong environment';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
insert into public.plus_memberships(user_id,sandbox,checked_at,valid_until,renewing) values
 ('b5200000-0000-4000-8000-000000000002',true,now(),now()+interval '1 day',true);
set local role authenticated;
do $$
begin
  begin
    perform public.save_memory_story('b5200000-0000-4000-8000-000000000031','Foreign edit','',null,null,null,'[]');
    raise exception 'An active Plus member edited a foreign Story';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
update public.plus_memberships set valid_until = now()-interval '1 day'
where user_id = 'b5200000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub = 'b5200000-0000-4000-8000-000000000001';
do $$
declare story uuid := 'b5200000-0000-4000-8000-000000000031';
begin
  assert public.memory_story_list()->0->>'title' = 'Little moments';
  begin
    perform public.save_memory_story(story,'Expired','',null,null,null,'[]');
    raise exception 'Edited after expiry';
  exception when insufficient_privilege then null;
  end;
  perform public.delete_memory_story(story);
  assert public.memory_story_list() = '[]';
  assert exists(select from public.activities where id='b5200000-0000-4000-8000-000000000011');
  assert exists(select from public.journal_entries where id='b5200000-0000-4000-8000-000000000021');
end
$$;
rollback;
