begin;
insert into auth.users(id,email) values('f6100000-0000-4000-8000-000000000001','movemiles-direction@example.test');
insert into public.equipment(id,user_id,name,category,electric_assist)
 values('f6200000-0000-4000-8000-000000000001','f6100000-0000-4000-8000-000000000001','Fictional e-bike','bike','electric');
insert into public.activities(id,user_id,type,date,distance_km,duration_min) values
 ('f6300000-0000-4000-8000-000000000001','f6100000-0000-4000-8000-000000000001','run',current_date,5,null),
 ('f6300000-0000-4000-8000-000000000002','f6100000-0000-4000-8000-000000000001','ride',current_date,10,null),
 ('f6300000-0000-4000-8000-000000000003','f6100000-0000-4000-8000-000000000001','strength',current_date,null,null),
 ('f6300000-0000-4000-8000-000000000004','f6100000-0000-4000-8000-000000000001','walk',current_date,null,null);
insert into public.activity_equipment(activity_id,equipment_id)
 values('f6300000-0000-4000-8000-000000000002','f6200000-0000-4000-8000-000000000001');
insert into public.goals(user_id,activity_type,period,target,metric,name,effective_from)
 values('f6100000-0000-4000-8000-000000000001','any','week',16.09344,'move_miles','Weekly MoveMiles','2020-01-01');
set local role authenticated;
set local request.jwt.claim.sub='f6100000-0000-4000-8000-000000000001';
do $$ declare value numeric;ratio numeric;begin
 select current_value,progress_ratio into value,ratio from public.stats_goal_progress(auth.uid()) where metric='move_miles';
 assert value=17.25 and ratio=1,'MoveMiles Direction aggregates unrounded virtual kilometres and compares canonical targets';
 assert value=17.25,'Direction applies the same run and electric-bike calculations and one daily participation allowance';
 update public.activities set distance_km=6 where id='f6300000-0000-4000-8000-000000000001';
 assert (select current_value from public.stats_goal_progress(auth.uid()) where metric='move_miles')=19.5,'activity edits update Direction progress immediately';
 delete from public.activities where id='f6300000-0000-4000-8000-000000000002';
 assert (select current_value from public.stats_goal_progress(auth.uid()) where metric='move_miles')=14.5,'activity deletion removes its MoveMiles progress';
 begin
  insert into public.goals(user_id,activity_type,period,target,metric,effective_from)
   values(auth.uid(),'run','week',10,'move_miles','2020-01-01');
  raise exception 'MoveMiles accepted for a specific activity type';
 exception when check_violation then null;end;
end $$;
rollback;
