-- Weekly Companion uses this same aggregate as Insights. Its server determines
-- the account from the verified JWT and passes the reflected date range.
grant execute on function public.user_move_miles_km(uuid,date,date) to service_role;
