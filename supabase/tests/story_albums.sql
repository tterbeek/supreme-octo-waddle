begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('b5300000-0000-4000-8000-000000000001','album-owner@example.test',now()),
 ('b5300000-0000-4000-8000-000000000002','album-other@example.test',now());
update public.plus_config set enabled = true, sandbox = true;
insert into public.plus_memberships(user_id,sandbox,checked_at,valid_until,renewing) values
 ('b5300000-0000-4000-8000-000000000001',true,now(),now()+interval '1 day',true),
 ('b5300000-0000-4000-8000-000000000002',true,now(),now()+interval '1 day',true);
insert into public.activities(id,user_id,type,date,note_image_url) values
 ('b5300000-0000-4000-8000-000000000011','b5300000-0000-4000-8000-000000000001','walk',current_date,'album-legacy.jpg');
set local role authenticated;
set local request.jwt.claim.sub = 'b5300000-0000-4000-8000-000000000001';
do $$
declare
  story uuid := 'b5300000-0000-4000-8000-000000000031';
  activity jsonb := '{"kind":"activity","source_id":"b5300000-0000-4000-8000-000000000011"}';
  cover jsonb := '{"kind":"legacy_photo","source_id":"b5300000-0000-4000-8000-000000000011","legacy_path":"album-legacy.jpg"}';
begin
  perform public.save_memory_story(story,'Empty album with a cover','',null,null,cover,'[]');
  assert public.memory_story_list()->0->'cover' = cover;
  assert public.append_memory_story_item(story, activity);
  assert not public.append_memory_story_item(story, activity);
  assert not public.append_memory_story_item(story, cover);
  perform public.save_memory_story(story,'Edited album','',null,null,cover,jsonb_build_array(
    activity || '{"presentation":{"hideNote":true,"excludedPhotos":["album-legacy.jpg"]}}'
  ));
  assert public.memory_story_list()->0->'items'->0->'presentation'->>'hideNote' = 'true';
  assert public.append_memory_story_item(story, cover);
  assert not public.append_memory_story_item(story, cover);
  assert jsonb_array_length(public.memory_story_list()->0->'items') = 2;
  begin
    perform public.save_memory_album(story,'Stale draft','',null,null,cover,'[]',now()-interval '1 day');
    raise exception 'Overwrote memories with a stale draft';
  exception when serialization_failure then null;
  end;
end
$$;
set local request.jwt.claim.sub = 'b5300000-0000-4000-8000-000000000002';
do $$
begin
  begin
    perform public.append_memory_story_item('b5300000-0000-4000-8000-000000000031',
      '{"kind":"activity","source_id":"b5300000-0000-4000-8000-000000000011"}');
    raise exception 'Allowed adding to a foreign album';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
