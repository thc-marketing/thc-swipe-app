-- THC client membership system
-- Applied to Supabase project dvvyqpdaoprzrarotuin on 2026-12-02.
-- One active client membership unlocks the complete client app. Creators/admins remain staff.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.client_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'inactive'
    check (status in ('inactive','active','past_due','canceled','expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  last_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_membership_active_period_check
    check (status <> 'active' or (current_period_start is not null and current_period_end is not null and current_period_end > current_period_start))
);
create index if not exists client_memberships_user_status_end_idx
  on public.client_memberships(user_id,status,current_period_end);
alter table public.client_memberships enable row level security;
revoke all on public.client_memberships from anon,public;
grant select,insert,update,delete on public.client_memberships to authenticated;

drop policy if exists "Clients read their own membership" on public.client_memberships;
create policy "Clients read their own membership"
on public.client_memberships for select to authenticated
using (user_id=(select auth.uid()));
drop policy if exists "THC admins manage client memberships" on public.client_memberships;
create policy "THC admins manage client memberships"
on public.client_memberships for all to authenticated
using (exists(select 1 from public.creator_admins a where a.user_id=(select auth.uid())))
with check (exists(select 1 from public.creator_admins a where a.user_id=(select auth.uid())));
drop policy if exists "THC admins read all client memberships" on public.client_memberships;
create policy "THC admins read all client memberships"
on public.client_memberships for select to authenticated
using (exists(select 1 from public.creator_admins a where a.user_id=(select auth.uid())));

create or replace function private.is_thc_staff()
returns boolean language sql stable security definer set search_path=''
as $$
 select (select auth.uid()) is not null and (
   exists(select 1 from public.creator_admins a where a.user_id=(select auth.uid()))
   or exists(select 1 from public.creator_profiles cp where cp.user_id=(select auth.uid()) and cp.is_creator=true and cp.is_approved=true)
 );
$$;
create or replace function private.has_membership_access()
returns boolean language sql stable security definer set search_path=''
as $$
 select (select auth.uid()) is not null and (
   private.is_thc_staff()
   or exists(select 1 from public.client_memberships m where m.user_id=(select auth.uid()) and m.status='active' and m.current_period_end>now())
 );
$$;
revoke all on function private.is_thc_staff() from public,anon;
revoke all on function private.has_membership_access() from public,anon;
grant execute on function private.is_thc_staff() to authenticated;
grant execute on function private.has_membership_access() to authenticated;
create or replace function public.has_membership_access()
returns boolean language sql stable security invoker set search_path=''
as $$ select private.has_membership_access(); $$;
revoke all on function public.has_membership_access() from public,anon;
grant execute on function public.has_membership_access() to authenticated;

-- Published profiles are member-only; staff can see them via the helper.
drop policy if exists "Public can read active published companion profiles" on public.companion_profiles;
drop policy if exists "Public can read published companion profiles" on public.companion_profiles;
drop policy if exists "Members can read published companion profiles" on public.companion_profiles;
create policy "Members can read published companion profiles"
on public.companion_profiles for select to authenticated
using(private.has_membership_access() and is_published=true and is_active=true);

-- Every published creator post is part of membership; no per-post purchase.
drop policy if exists "Read published free or purchased posts" on public.creator_posts;
drop policy if exists "creator_first_login_access_gate" on public.creator_posts;
create policy "Members read all published creator posts"
on public.creator_posts for select to authenticated
using(private.has_membership_access() and status='published' and exists(
 select 1 from public.creator_profiles cp where cp.user_id=creator_posts.creator_id and cp.is_creator=true and cp.is_approved=true
));
drop policy if exists "Approved creators insert own drafts" on public.creator_posts;
create policy "Approved creators insert membership posts"
on public.creator_posts for insert to authenticated
with check(auth.uid()=creator_id and status='draft' and is_paid=false and price_yen=0
 and exists(select 1 from public.creator_profiles cp where cp.user_id=auth.uid() and cp.is_creator=true and cp.is_approved=true)
 and not exists(select 1 from public.creator_account_security s where s.user_id=auth.uid() and s.must_change_password=true));
drop policy if exists "Creators update own posts" on public.creator_posts;
create policy "Creators update own membership posts"
on public.creator_posts for update to authenticated
using(auth.uid()=creator_id and status='draft'
 and exists(select 1 from public.creator_profiles cp where cp.user_id=auth.uid() and cp.is_creator=true and cp.is_approved=true)
 and not exists(select 1 from public.creator_account_security s where s.user_id=auth.uid() and s.must_change_password=true))
with check(auth.uid()=creator_id and status='draft' and is_paid=false and price_yen=0
 and exists(select 1 from public.creator_profiles cp where cp.user_id=auth.uid() and cp.is_creator=true and cp.is_approved=true)
 and not exists(select 1 from public.creator_account_security s where s.user_id=auth.uid() and s.must_change_password=true));
update public.creator_posts set is_paid=false,price_yen=0,updated_at=now() where is_paid=true or price_yen<>0;

-- Member likes/comments on all published posts.
drop policy if exists "Customers comment on free creator posts" on public.creator_post_comments;
drop policy if exists "Customers read comments on free creator posts" on public.creator_post_comments;
create policy "Members comment on published creator posts" on public.creator_post_comments for insert to authenticated
with check(auth.uid()=user_id and private.has_membership_access() and char_length(trim(body)) between 1 and 1000
 and exists(select 1 from public.creator_posts p where p.id=post_id and p.status='published'));
create policy "Members read comments on published creator posts" on public.creator_post_comments for select to authenticated
using(private.has_membership_access() and exists(select 1 from public.creator_posts p where p.id=post_id and p.status='published'));
drop policy if exists "Customers like free creator posts as themselves" on public.creator_post_likes;
drop policy if exists "Customers read likes on free creator posts" on public.creator_post_likes;
create policy "Members like published creator posts" on public.creator_post_likes for insert to authenticated
with check(auth.uid()=user_id and private.has_membership_access() and exists(select 1 from public.creator_posts p where p.id=post_id and p.status='published'));
create policy "Members read likes on published creator posts" on public.creator_post_likes for select to authenticated
using(private.has_membership_access() and exists(select 1 from public.creator_posts p where p.id=post_id and p.status='published'));

-- Creator stories.
drop policy if exists "Signed-in customers can view active approved creator stories" on public.creator_stories;
create policy "Members can view active approved creator stories" on public.creator_stories for select to authenticated
using(private.has_membership_access() and status='approved' and expires_at>now()
 and exists(select 1 from public.creator_profiles cp where cp.user_id=creator_stories.creator_id and cp.is_creator=true and cp.is_approved=true));

-- Client chat requires membership; creator-side access and request approval remain.
drop policy if exists "Participants read conversations" on public.chat_conversations;
create policy "Members and creators read their conversations" on public.chat_conversations for select to authenticated
using((customer_id=auth.uid() and private.has_membership_access()) or creator_id=auth.uid() or private.is_thc_staff());
drop policy if exists "Customers start pending conversations" on public.chat_conversations;
create policy "Members start pending conversations" on public.chat_conversations for insert to authenticated
with check(auth.uid()=customer_id and private.has_membership_access() and status='pending'
 and exists(select 1 from public.creator_profiles cp where cp.user_id=chat_conversations.creator_id and cp.is_creator and cp.is_approved));
drop policy if exists "Participants read chat messages" on public.chat_messages;
create policy "Members and creators read chat messages" on public.chat_messages for select to authenticated
using(exists(select 1 from public.chat_conversations c where c.id=chat_messages.conversation_id
 and ((c.customer_id=auth.uid() and private.has_membership_access()) or c.creator_id=auth.uid() or private.is_thc_staff())));
drop policy if exists "Customers send one initial request or accepted chat messages" on public.chat_messages;
create policy "Members send one initial request or accepted chat messages" on public.chat_messages for insert to authenticated
with check(sender_id=(select auth.uid()) and private.has_membership_access()
 and private.customer_can_send_chat_message(conversation_id,sender_id));
drop policy if exists "Recipients mark messages read" on public.chat_messages;
create policy "Members and creators mark received messages read" on public.chat_messages for update to authenticated
using(sender_id<>auth.uid() and exists(select 1 from public.chat_conversations c where c.id=chat_messages.conversation_id
 and ((c.customer_id=auth.uid() and private.has_membership_access()) or c.creator_id=auth.uid())))
with check(sender_id<>auth.uid() and exists(select 1 from public.chat_conversations c where c.id=chat_messages.conversation_id
 and ((c.customer_id=auth.uid() and private.has_membership_access()) or c.creator_id=auth.uid())));

-- Live rooms and live chat.
drop policy if exists "live sessions visible to signed-in viewers" on public.live_sessions;
create policy "Members and staff view live sessions" on public.live_sessions for select to authenticated
using((status='live' and private.has_membership_access()) or creator_id=auth.uid() or private.is_thc_staff());
drop policy if exists "live chat visible to signed-in users in live rooms" on public.live_chat_messages;
create policy "Members and staff read live chat" on public.live_chat_messages for select to authenticated
using(exists(select 1 from public.live_sessions s where s.id=live_chat_messages.live_session_id and s.status='live' and private.has_membership_access())
 or exists(select 1 from public.live_sessions s where s.id=live_chat_messages.live_session_id and (s.creator_id=auth.uid() or private.is_thc_staff())));
drop policy if exists "signed-in users can chat in live rooms" on public.live_chat_messages;
create policy "Members and stream hosts can chat in live rooms" on public.live_chat_messages for insert to authenticated
with check(user_id=auth.uid() and (private.has_membership_access() or exists(select 1 from public.live_sessions s where s.id=live_chat_messages.live_session_id and s.creator_id=auth.uid()))
 and exists(select 1 from public.live_sessions s where s.id=live_chat_messages.live_session_id and s.status='live'));

-- Official announcements are also inside the member area.
drop policy if exists "Anyone can read published official THC announcements" on public.official_thc_announcements;
create policy "Members and admins read official announcements" on public.official_thc_announcements for select to authenticated
using((is_published=true and private.has_membership_access()) or private.is_thc_staff());
drop policy if exists "Public can read comments on published THC announcements" on public.official_thc_announcement_comments;
create policy "Members read announcement comments" on public.official_thc_announcement_comments for select to authenticated
using(private.has_membership_access() and exists(select 1 from public.official_thc_announcements a where a.id=announcement_id and a.is_published));
drop policy if exists "Customers can comment on published THC announcements" on public.official_thc_announcement_comments;
create policy "Members comment on announcements" on public.official_thc_announcement_comments for insert to authenticated
with check(auth.uid()=user_id and private.has_membership_access() and char_length(trim(body)) between 1 and 1000
 and exists(select 1 from public.official_thc_announcements a where a.id=announcement_id and a.is_published));
drop policy if exists "Public can read likes on published THC announcements" on public.official_thc_announcement_likes;
create policy "Members read announcement likes" on public.official_thc_announcement_likes for select to authenticated
using(private.has_membership_access() and exists(select 1 from public.official_thc_announcements a where a.id=announcement_id and a.is_published));
drop policy if exists "Customers can like published THC announcements" on public.official_thc_announcement_likes;
create policy "Members like announcements" on public.official_thc_announcement_likes for insert to authenticated
with check(auth.uid()=user_id and private.has_membership_access()
 and exists(select 1 from public.official_thc_announcements a where a.id=announcement_id and a.is_published));

-- Creator presence is not publicly exposed.
drop policy if exists "Public can view active creator presence" on public.creator_presence;
create policy "Members view creator presence" on public.creator_presence for select to authenticated
using(private.has_membership_access() or creator_id=auth.uid() or private.is_thc_staff());

-- Private creator media and companion gallery.
drop policy if exists "Buyers read purchased premium creator media" on storage.objects;
drop policy if exists "Read own or published creator media" on storage.objects;
drop policy if exists "Signed-in customers can view approved creator story media" on storage.objects;
drop policy if exists "Signed-in customers can view published premium previews" on storage.objects;
create policy "Members read published creator media" on storage.objects for select to authenticated
using(bucket_id='creator-media'
 and ((storage.foldername(name))[1]=auth.uid()::text or private.has_membership_access() or private.is_thc_staff())
 and ((storage.foldername(name))[1]=auth.uid()::text
  or exists(select 1 from public.creator_posts p where (p.media_url=name or p.preview_media_url=name) and p.status='published')
  or exists(select 1 from public.creator_stories s where s.media_path=name and s.status='approved' and s.expires_at>now())
  or private.is_thc_staff()));
update storage.buckets set public=false where id='companion-gallery';
drop policy if exists "Public can view companion gallery photos" on storage.objects;
create policy "Members read companion gallery photos" on storage.objects for select to authenticated
using(bucket_id='companion-gallery' and (private.has_membership_access() or private.is_thc_staff()));

-- Keep the old PPV tables for historical records, but make them unavailable to app clients.
drop policy if exists "Customers read own payment entitlements" on public.payment_entitlements;
revoke all on public.payment_entitlements from anon,authenticated;
drop policy if exists "Creators read purchase requests for their posts" on public.creator_purchase_intents;
drop policy if exists "Customers read own purchase intents" on public.creator_purchase_intents;
revoke all on public.creator_purchase_intents from anon,authenticated;
revoke all on function public.create_creator_purchase_intent(uuid) from public,anon,authenticated;

-- Member feed RPCs return all published posts as membership content and require membership.
create or replace function public.list_creator_post_previews(p_limit integer default 20,p_offset integer default 0)
returns table(post_id uuid,creator_id uuid,display_name text,caption text,media_type text,is_paid boolean,price_yen integer,published_at timestamptz,preview_media_url text)
language sql stable security definer set search_path=''
as $$
 select p.id,p.creator_id,cp.display_name,p.caption,p.media_type,false,0,p.published_at,null::text
 from public.creator_posts p join public.creator_profiles cp on cp.user_id=p.creator_id
 where private.has_membership_access() and p.status='published' and cp.is_creator=true and cp.is_approved=true
 order by p.published_at desc nulls last
 limit least(greatest(coalesce(p_limit,20),1),50) offset greatest(coalesce(p_offset,0),0);
$$;
create or replace function public.get_free_post_engagement(p_post_id uuid)
returns table(like_count bigint,comment_count bigint,liked_by_me boolean)
language sql stable security definer set search_path=''
as $$
 select (select count(*) from public.creator_post_likes l where l.post_id=p.id),
        (select count(*) from public.creator_post_comments c where c.post_id=p.id),
        exists(select 1 from public.creator_post_likes l where l.post_id=p.id and l.user_id=auth.uid())
 from public.creator_posts p join public.creator_profiles cp on cp.user_id=p.creator_id
 where p.id=p_post_id and p.status='published' and auth.uid() is not null
  and private.has_membership_access() and cp.is_creator=true and cp.is_approved=true;
$$;
create or replace function public.list_free_post_comments(p_post_id uuid,p_limit integer default 20)
returns table(comment_id uuid,body text,created_at timestamptz,username text)
language sql stable security definer set search_path=''
as $$
 select c.id,c.body,c.created_at,coalesce(cp.username,'customer')
 from public.creator_post_comments c join public.creator_posts p on p.id=c.post_id
 join public.creator_profiles cr on cr.user_id=p.creator_id
 left join public.customer_profiles cp on cp.user_id=c.user_id
 where c.post_id=p_post_id and p.status='published' and auth.uid() is not null
  and private.has_membership_access() and cr.is_creator=true and cr.is_approved=true
 order by c.created_at desc limit least(greatest(coalesce(p_limit,20),1),50);
$$;
revoke all on function public.list_creator_post_previews(integer,integer) from public,anon;
revoke all on function public.get_free_post_engagement(uuid) from public,anon;
revoke all on function public.list_free_post_comments(uuid,integer) from public,anon;
grant execute on function public.list_creator_post_previews(integer,integer) to authenticated;
grant execute on function public.get_free_post_engagement(uuid) to authenticated;
grant execute on function public.list_free_post_comments(uuid,integer) to authenticated;

create or replace function public.review_creator_post(p_post_id uuid,p_decision text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from public.creator_admins a where a.user_id=auth.uid()) then
  raise exception 'Administrator access required' using errcode='42501';
 end if;
 if p_decision not in ('publish','reject') then raise exception 'Decision must be publish or reject' using errcode='22023'; end if;
 update public.creator_posts set status=case when p_decision='publish' then 'published' else 'removed' end,
  is_paid=false,price_yen=0,preview_media_url=null,
  published_at=case when p_decision='publish' then now() else null end,updated_at=now()
 where id=p_post_id and status='draft' and is_paid=false and price_yen=0;
 if not found then raise exception 'Draft not found, invalid post type, or already reviewed' using errcode='P0002'; end if;
end;
$$;

create or replace function private.set_client_membership_updated_at()
returns trigger language plpgsql set search_path=''
as $$
begin new.updated_at=now();return new;end;
$$;
drop trigger if exists set_client_membership_updated_at on public.client_memberships;
create trigger set_client_membership_updated_at before update on public.client_memberships
for each row execute function private.set_client_membership_updated_at();
revoke all on function private.set_client_membership_updated_at() from public,anon,authenticated;
