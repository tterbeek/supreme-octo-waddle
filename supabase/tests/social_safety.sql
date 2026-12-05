begin;
update social_config set enabled = true;
insert into auth.users(id, email) values
 ('b6120500-0000-4000-8000-000000000001', 'author-safety@example.test'),
 ('b6120500-0000-4000-8000-000000000002', 'reporter-safety@example.test'),
 ('b6120500-0000-4000-8000-000000000003', 'outsider-safety@example.test'),
 ('589c83df-8ee7-4319-9203-5b5c9aae0d07', 'admin-safety@example.test');
insert into user_connections(requester_user_id, addressee_user_id, status)
values ('b6120500-0000-4000-8000-000000000001', 'b6120500-0000-4000-8000-000000000002', 'accepted');
insert into activities(id, user_id, type, date, title, notes, created_at) values
 ('b6120500-0000-4000-8000-000000000011', 'b6120500-0000-4000-8000-000000000001', 'walk', current_date, 'Shared walk', 'Private Journal text', now()),
 ('b6120500-0000-4000-8000-000000000012', 'b6120500-0000-4000-8000-000000000001', 'walk', current_date, 'Second walk', null, now());
insert into activity_photos(id, activity_id, user_id, image_path, thumb_path, sort_order) values
 ('b6120500-0000-4000-8000-000000000021', 'b6120500-0000-4000-8000-000000000011',
 'b6120500-0000-4000-8000-000000000001', 'b6120500-0000-4000-8000-000000000001/photo.jpg',
 'b6120500-0000-4000-8000-000000000001/thumb.jpg', 1);

set local role authenticated;
set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000001';
do $$
declare circle uuid := (social_home()->>'circle')::uuid;
begin
  perform set_config('safety.circle', circle::text, true);
  assert social_terms()->>'accepted' = 'false';
  begin
    perform social_activity('b6120500-0000-4000-8000-000000000011',
      jsonb_build_object('audiences', jsonb_build_array(jsonb_build_object('id', circle, 'share', true))));
    assert false, 'manual sharing requires terms';
  exception when insufficient_privilege then
    assert sqlerrm = 'Accept the Social Terms before publishing.';
  end;
  begin
    perform social_set_rule(circle, 'all', '{}', 'UTC');
    assert false, 'automatic sharing rules require terms';
  exception when insufficient_privilege then null;
  end;
  assert social_terms('2026-12-05')->>'accepted' = 'true';
  perform social_set_rule(circle, 'all', '{}', 'UTC');
  perform social_activity('b6120500-0000-4000-8000-000000000011',
    jsonb_build_object('public_note', 'Visible summary', 'audiences', jsonb_build_array(jsonb_build_object('id', circle, 'share', true))));
  perform social_activity('b6120500-0000-4000-8000-000000000012',
    jsonb_build_object('audiences', jsonb_build_array(jsonb_build_object('id', circle, 'share', true))));
  perform social_discussion('b6120500-0000-4000-8000-000000000011', 'comment', '{"body":"A comment on the walk"}');
  perform set_config('safety.comment', social_discussion('b6120500-0000-4000-8000-000000000011')->'comments'->0->>'id', true);
end $$;

set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000002';
do $$
declare a constant uuid := 'b6120500-0000-4000-8000-000000000011';
begin
  assert jsonb_array_length(social_feed(null,null,a)) = 1;
  begin
    perform social_discussion(a, 'comment', '{"body":"Comment attempted without acceptance"}');
    assert false, 'posting a comment requires terms';
  exception when insufficient_privilege then null;
  end;
  begin perform admin_social_reports(); assert false, 'ordinary users cannot read reports';
  exception when raise_exception then assert sqlerrm = 'not allowed'; end;
  perform social_safety_action(a, 'activity', 'Review the activity');
  perform social_safety_action(a, 'photo', 'Review the exact photo', 'b6120500-0000-4000-8000-000000000021');
  perform social_safety_action(a, 'comment', 'Review this comment', current_setting('safety.comment'));
  perform social_safety_action(a, 'user', 'Report member behavior', current_setting('safety.comment'));
  perform social_safety_action(a, 'block', null, current_setting('safety.comment'));
  assert social_feed(null,null,a) = '[]', 'block hides the activity';
  assert jsonb_array_length(social_blocked_accounts()) = 1;
end $$;

set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000001';
do $$ begin
  perform social_unblock('b6120500-0000-4000-8000-000000000002');
end $$;

set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000002';
do $$ begin
  assert social_feed(null,null,'b6120500-0000-4000-8000-000000000011') = '[]', 'the target cannot lift someone else’s block';
end $$;
select social_unblock('b6120500-0000-4000-8000-000000000001');
do $$ begin
  assert jsonb_array_length(social_feed(null,null,'b6120500-0000-4000-8000-000000000011')) = 1, 'unblock restores access through the existing Circle';
end $$;

set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000003';
do $$ begin
  begin
    perform social_safety_action('b6120500-0000-4000-8000-000000000011', 'user', 'A forged report');
    assert false, 'outsiders cannot report by guessing IDs';
  exception when raise_exception then assert sqlerrm = 'Shared activity unavailable'; end;
end $$;

set local request.jwt.claim.sub = '589c83df-8ee7-4319-9203-5b5c9aae0d07';
do $$
declare reports jsonb := admin_social_reports(); report jsonb;
begin
  assert jsonb_array_length(reports) = 4;
  assert reports::text not like '%Private Journal text%', 'report queue does not copy private notes';
  for report in select value from jsonb_array_elements(reports) loop
    if report->>'kind' = 'photo' then
      assert admin_social_report_photo((report->>'id')::uuid)->>'path' like '%/photo.jpg';
      perform admin_social_resolve((report->>'id')::uuid, 'remove');
    elsif report->>'kind' = 'comment' then
      perform admin_social_resolve((report->>'id')::uuid, 'remove');
    elsif report->>'kind' = 'activity' then
      perform admin_social_resolve((report->>'id')::uuid, 'remove');
    end if;
  end loop;
  assert jsonb_array_length(admin_social_reports()) = 1;
end $$;

set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000001';
do $$
declare a constant uuid := 'b6120500-0000-4000-8000-000000000011';
begin
  assert (select notes from activities where id = a) = 'Private Journal text';
  assert exists (select 1 from activity_photos where activity_id = a and not is_shared), 'photo remains private';
  update activity_photos set is_shared = true where activity_id = a;
  assert exists (select 1 from activity_photos where activity_id = a and not is_shared), 'direct writes cannot republish a removed photo';
  assert social_discussion(a)->'comments' = '[]', 'only the social comment was deleted';
  begin
    perform social_activity(a, jsonb_build_object('audiences', jsonb_build_array(
      jsonb_build_object('id', current_setting('safety.circle'), 'share', true))));
    assert false, 'owners cannot re-share moderated activity';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '589c83df-8ee7-4319-9203-5b5c9aae0d07';
select admin_social_resolve((admin_social_reports()->0->>'id')::uuid, 'suspend');
set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000002';
do $$ begin
  assert social_feed() = '[]', 'social suspension revokes additional active shares';
end $$;
reset role;

-- Simulate a saved import rule from before the terms update. New imports still
-- reach the Journal. Accepting does not cause the skipped activities to publish.
delete from social_suspended_accounts where user_id = 'b6120500-0000-4000-8000-000000000001';
delete from social_terms_acceptances where user_id = 'b6120500-0000-4000-8000-000000000001';
insert into activities(id,user_id,type,date,created_at,started_at,source,import_status) values
 ('b6120500-0000-4000-8000-000000000013','b6120500-0000-4000-8000-000000000001','walk',current_date,now(),now(),'polar','ready'),
 ('b6120500-0000-4000-8000-000000000014','b6120500-0000-4000-8000-000000000001','walk',current_date,now(),now(),'strava','ready');
do $$ begin
  assert (select count(*) from activities where id in ('b6120500-0000-4000-8000-000000000013','b6120500-0000-4000-8000-000000000014')) = 2,
    'Polar and Strava still save to the private Journal';
  assert not exists (select 1 from social_contexts where activity_id in ('b6120500-0000-4000-8000-000000000013','b6120500-0000-4000-8000-000000000014')),
    'saved auto-sharing rules cannot bypass current terms';
end $$;
set local request.jwt.claim.sub = 'b6120500-0000-4000-8000-000000000001';
select social_terms('2026-12-05');
update social_terms_acceptances set accepted_at = now() + interval '1 second' where user_id=auth.uid();
update activities set type = 'run' where id = 'b6120500-0000-4000-8000-000000000014';
insert into activities(id,user_id,type,date,created_at,started_at,source,import_status)
values ('b6120500-0000-4000-8000-000000000015',auth.uid(),'walk',current_date,now()+interval '2 seconds',now()+interval '2 seconds','polar','ready');
do $$ begin
  assert not exists (select 1 from social_contexts where activity_id = 'b6120500-0000-4000-8000-000000000014'), 'editing a skipped import does not retroactively share it';
  assert exists (select 1 from social_contexts where activity_id = 'b6120500-0000-4000-8000-000000000015'), 'later imports use the saved rule';
end $$;
rollback;
