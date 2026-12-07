begin;
insert into auth.users(id,email) values
 ('f7100000-0000-4000-8000-000000000001','move-miles-card-owner@example.test'),
 ('f7100000-0000-4000-8000-000000000002','move-miles-card-viewer@example.test');
insert into public.social_terms_acceptances(user_id,version,accepted_at)
 values('f7100000-0000-4000-8000-000000000001','2026-12-05',now());
insert into public.activities(id,user_id,type,date,distance_km,duration_min) values
 ('f7300000-0000-4000-8000-000000000001','f7100000-0000-4000-8000-000000000001','run',current_date,5,null),
 ('f7300000-0000-4000-8000-000000000002','f7100000-0000-4000-8000-000000000002','run',current_date,5,null);
set local role authenticated;
set local request.jwt.claim.sub='f7100000-0000-4000-8000-000000000002';
do $$ begin
 assert not exists(select 1 from public.activity_move_miles_cards(array['f7300000-0000-4000-8000-000000000001']::uuid[])),
  'an unrelated viewer cannot read a private activity metric';
end $$;
reset role;
insert into public.goals(user_id,activity_type,period,target,metric,name,effective_from)
 values('f7100000-0000-4000-8000-000000000001','any','week',10,'move_miles','Weekly MoveMiles',now()-interval '1 day');
set local role authenticated;
set local request.jwt.claim.sub='f7100000-0000-4000-8000-000000000001';
do $$ declare value numeric;begin
 select move_miles into value from public.activity_move_miles_cards(array['f7300000-0000-4000-8000-000000000001']::uuid[]);
 assert value between 6.989 and 6.991,'card value uses the existing 5 km run calculation and MoveMiles conversion';
 assert not exists(select 1 from public.activity_move_miles_cards(array['f7300000-0000-4000-8000-000000000002']::uuid[])),
  'the owner Direction does not expose another account private metric';
end $$;
rollback;
