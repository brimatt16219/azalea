-- Cleanup of old guest accounts that never joined a world.
--
-- Anyone can press "Play as a guest", so guests that wander off pile up. A
-- guest who belongs to no world owns nothing: no island, no items, no friends
-- list. Removing them after a quiet period loses nothing (rule 5). A guest in
-- any world is never touched, however long they are away.

create function public.cleanup_stale_guests(p_older_than interval)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  -- A short window would delete someone who is still choosing a name.
  if p_older_than < interval '1 day' then
    raise exception 'cleanup_stale_guests: refusing a window shorter than one day';
  end if;

  with gone as (
    delete from auth.users u
    where u.is_anonymous
      and coalesce(u.last_sign_in_at, u.created_at) < now() - p_older_than
      and not exists (
        select 1 from public.world_members m where m.profile_id = u.id
      )
      and not exists (
        select 1 from public.worlds w where w.owner = u.id
      )
    returning 1
  )
  select count(*) into v_count from gone;

  return v_count;
end;
$$;

revoke all on function public.cleanup_stale_guests(interval) from public, anon, authenticated;
grant execute on function public.cleanup_stale_guests(interval) to service_role;
