-- Social V2 is the only supported Circle/Community activity feed. Retire the
-- rollback feed RPCs and the policies that exposed legacy share copies.
-- Keep the old share tables and records for account deletion/import cleanup;
-- this migration removes access paths, not stored user data.

drop policy if exists "Circle recipients can read shared images" on storage.objects;

do $$ declare t text;p record;begin
 foreach t in array array['activity_shares','activity_share_photos','activity_share_tags',
  'activity_share_recipients','activity_share_reactions'] loop
  -- These tables are retained only for old-record cleanup. V2 uses
  -- security-definer APIs over social_contexts and grants no direct table access.
  for p in select polname from pg_policy where polrelid=('public.'||t)::regclass loop
   execute format('drop policy %I on public.%I',p.polname,t);
  end loop;
 end loop;
end $$;

do $$ declare f record;begin
 for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any(array[
   'can_access_circle_share','get_circle_feed','has_circle_access','has_circle_new_reactions',
   'hide_circle_feed_item','mark_circle_feed_item_seen','mark_circle_feed_visited',
   'refresh_shared_activity','remove_circle_activity_reaction','share_activity_with_connections',
   'unshare_activity','upsert_circle_activity_reaction']) loop
  execute format('drop function %s',f.signature);
 end loop;
end $$;
