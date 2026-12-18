create or replace function private.is_current_customer_app_session()
returns boolean language sql stable security definer set search_path to ''
as $$
select (select auth.uid()) is not null
and exists (
  select 1 from private.customer_latest_session l
  join auth.sessions s on s.id=l.session_id and s.user_id=l.user_id
  where l.user_id=(select auth.uid())
    and l.session_id::text=(select auth.jwt()->>'session_id')
    and (s.not_after is null or s.not_after>now())
);
$$;
revoke all on function private.is_current_customer_app_session() from public, anon, authenticated;
grant execute on function private.is_current_customer_app_session() to authenticated;
create or replace function private.has_membership_access()
returns boolean language sql stable security definer set search_path to ''
as $$
select private.is_current_customer_app_session() and (private.is_thc_staff() or (
not exists(select 1 from private.customer_maintenance_control where enabled)
and not exists(select 1 from private.customer_security_controls where user_id=(select auth.uid()) and suspended)
and exists(select 1 from public.client_memberships m where m.user_id=(select auth.uid()) and m.status='active' and m.current_period_end>now())));
$$;
create or replace function public.customer_app_access_status()
returns text language sql stable security invoker set search_path to ''
as $$
select case when not private.is_current_customer_app_session() then 'session_replaced'
when private.has_membership_access() then 'allowed'
else 'membership_required' end;
$$;
revoke all on function public.customer_app_access_status() from public, anon, authenticated;
grant execute on function public.customer_app_access_status() to authenticated;