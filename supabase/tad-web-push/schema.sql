create extension if not exists pg_net with schema extensions;

create table public.tad_push_settings (
  id integer primary key check(id=1),
  dispatch_secret text not null,
  vapid_public text,
  vapid_private text,
  created_at timestamptz not null default now()
);
alter table public.tad_push_settings enable row level security;
revoke all on public.tad_push_settings from public, anon, authenticated;
grant select,update on public.tad_push_settings to service_role;
insert into public.tad_push_settings(id,dispatch_secret) values(1,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));

create table public.tad_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  app_role text not null check(app_role in ('customer','creator')),
  aal2 boolean not null default false,
  endpoint text not null unique check(length(endpoint) between 20 and 2048),
  p256dh text not null check(length(p256dh)=87),
  auth_key text not null check(length(auth_key)=22),
  enabled_at timestamptz not null default now(),
  pending_at timestamptz,
  claimed_at timestamptz,
  attempts int not null default 0,
  last_sent_at timestamptz,
  unique(user_id,app_role)
);
alter table public.tad_push_subscriptions enable row level security;
revoke all on public.tad_push_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on public.tad_push_subscriptions to service_role;
create index tad_push_pending_idx on public.tad_push_subscriptions(pending_at) where pending_at is not null;

-- Only the trusted edge service can check another user's session. This function is in an unexposed schema.
create function private.tad_push_eligible(p_user uuid,p_session uuid,p_role text,p_aal2 boolean)
returns boolean language sql stable security definer set search_path='' as $$
select coalesce((auth.jwt()->>'role')='service_role',false)
and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>now()))
and case when p_role='creator' then (
  exists(select 1 from public.creator_profiles c where c.user_id=p_user and c.is_creator and c.is_approved)
  and not exists(select 1 from public.creator_account_security s where s.user_id=p_user and s.must_change_password)
) when p_role='customer' then (
  exists(select 1 from private.customer_latest_session l where l.user_id=p_user and l.session_id=p_session)
  and (
    (p_aal2 and exists(select 1 from public.creator_admins a where a.user_id=p_user))
    or exists(select 1 from public.creator_profiles c where c.user_id=p_user and c.is_creator and c.is_approved)
    or (not exists(select 1 from private.customer_maintenance_control where enabled)
      and not exists(select 1 from private.customer_security_controls where user_id=p_user and suspended)
      and exists(select 1 from public.client_memberships m where m.user_id=p_user and m.status='active' and m.current_period_end>now()))
  )
) else false end
$$;
revoke all on function private.tad_push_eligible(uuid,uuid,text,boolean) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.tad_push_eligible(uuid,uuid,text,boolean) to service_role;
create function public.tad_push_eligible(p_user uuid,p_session uuid,p_role text,p_aal2 boolean)
returns boolean language sql stable security invoker set search_path='' as $$ select private.tad_push_eligible(p_user,p_session,p_role,p_aal2) $$;
revoke all on function public.tad_push_eligible(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.tad_push_eligible(uuid,uuid,text,boolean) to service_role;

-- Queue only future events for an already opted-in recipient; never include content in the queue.
create function private.tad_push_queue_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.tad_push_subscriptions s set pending_at=clock_timestamp(), attempts=0
  where s.user_id=new.recipient_id and s.app_role=case when new.notification_type in ('like','comment','follow') then 'creator' else 'customer' end;
  return new;
exception when others then
  raise warning 'Push queue could not accept notification (SQLSTATE %)',sqlstate;
  return new;
end $$;
revoke all on function private.tad_push_queue_notification() from public,anon,authenticated;
create trigger tad_push_after_notification after insert on public.user_notifications for each row execute function private.tad_push_queue_notification();

create function private.tad_push_queue_creator_chat() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.tad_push_subscriptions s set pending_at=clock_timestamp(), attempts=0
  from public.chat_conversations c
  where c.id=new.conversation_id and c.customer_id=new.sender_id and c.creator_id=s.user_id and s.app_role='creator';
  return new;
exception when others then
  raise warning 'Push queue could not accept chat event (SQLSTATE %)',sqlstate;
  return new;
end $$;
revoke all on function private.tad_push_queue_creator_chat() from public,anon,authenticated;
create trigger tad_push_after_creator_chat after insert on public.chat_messages for each row execute function private.tad_push_queue_creator_chat();

create function public.tad_push_claim() returns setof public.tad_push_subscriptions
language sql security invoker set search_path='' as $$
  update public.tad_push_subscriptions s set claimed_at=clock_timestamp(),attempts=s.attempts+1
  where s.id in (select q.id from public.tad_push_subscriptions q
   where q.pending_at is not null and q.pending_at>now()-interval '15 minutes'
     and q.attempts<3 and (q.claimed_at is null or q.claimed_at<now()-interval '2 minutes')
     and (q.last_sent_at is null or q.last_sent_at<now()-interval '30 seconds')
   order by q.pending_at limit 30 for update skip locked)
  returning s.*;
$$;
revoke all on function public.tad_push_claim() from public,anon,authenticated;
grant execute on function public.tad_push_claim() to service_role;
