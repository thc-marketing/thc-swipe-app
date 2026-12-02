-- Livestream gifting and creator earnings foundation.
-- Payment-provider integration is intentionally not enabled yet.
-- Wallet top-ups must only be credited by a verified provider webhook/server function.
-- Payout preferences store a provider reference only; never store raw bank credentials here.

create table if not exists public.live_gift_catalog (
 id text primary key, name text not null, emoji text not null,
 coin_price integer not null check (coin_price > 0),
 animation_key text not null, is_active boolean not null default true,
 sort_order integer not null default 0, created_at timestamptz not null default now()
);
insert into public.live_gift_catalog(id,name,emoji,coin_price,animation_key,sort_order) values
 ('heart','Heart','💖',10,'heart',1),('rose','Rose','🌹',50,'rose',2),
 ('champagne','Champagne','🥂',150,'sparkle',3),('crown','Diamond Crown','👑',1000,'crown',4)
on conflict(id) do update set name=excluded.name,emoji=excluded.emoji,coin_price=excluded.coin_price,animation_key=excluded.animation_key,sort_order=excluded.sort_order;

create table if not exists public.client_coin_wallets (user_id uuid primary key references auth.users(id) on delete cascade,balance integer not null default 0 check(balance>=0),updated_at timestamptz not null default now());
create table if not exists public.coin_wallet_transactions (id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete restrict,amount integer not null check(amount<>0),transaction_type text not null check(transaction_type in ('provider_topup','gift_spend','refund','admin_adjustment')),reference_id uuid,description text,created_at timestamptz not null default now());
create table if not exists public.live_gift_transactions (id uuid primary key default gen_random_uuid(),live_session_id uuid not null references public.live_sessions(id) on delete restrict,sender_id uuid not null references auth.users(id) on delete restrict,creator_id uuid not null references auth.users(id) on delete restrict,gift_id text not null references public.live_gift_catalog(id),quantity integer not null default 1 check(quantity between 1 and 20),coins_spent integer not null check(coins_spent>0),creator_earning_yen integer not null default 0 check(creator_earning_yen>=0),status text not null default 'completed' check(status in ('completed','refunded')),created_at timestamptz not null default now());
create table if not exists public.creator_earnings (creator_id uuid primary key references auth.users(id) on delete restrict,pending_yen bigint not null default 0 check(pending_yen>=0),available_yen bigint not null default 0 check(available_yen>=0),paid_yen bigint not null default 0 check(paid_yen>=0),updated_at timestamptz not null default now());
create table if not exists public.creator_earning_transactions (id uuid primary key default gen_random_uuid(),creator_id uuid not null references auth.users(id) on delete restrict,gift_transaction_id uuid references public.live_gift_transactions(id) on delete restrict,amount_yen bigint not null check(amount_yen>0),status text not null default 'pending' check(status in ('pending','available','paid','reversed')),created_at timestamptz not null default now());
create table if not exists public.creator_payout_preferences (creator_id uuid primary key references auth.users(id) on delete cascade,payout_method text check(payout_method in ('japan_bank','other_provider')),provider_name text,external_account_reference text,setup_status text not null default 'not_configured' check(setup_status in ('not_configured','pending_verification','verified','disabled')),updated_at timestamptz not null default now());
create table if not exists public.creator_payout_requests (id uuid primary key default gen_random_uuid(),creator_id uuid not null references auth.users(id) on delete restrict,amount_yen bigint not null check(amount_yen>0),payout_method text not null check(payout_method in ('japan_bank','other_provider')),status text not null default 'requested' check(status in ('requested','approved','processing','paid','rejected','canceled')),admin_note text,requested_at timestamptz not null default now(),processed_at timestamptz);

do $$ declare t text; begin
 foreach t in array array['live_gift_catalog','client_coin_wallets','coin_wallet_transactions','live_gift_transactions','creator_earnings','creator_earning_transactions','creator_payout_preferences','creator_payout_requests'] loop
 execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;
drop policy if exists "Gift catalog visible to signed-in users" on public.live_gift_catalog;
create policy "Gift catalog visible to signed-in users" on public.live_gift_catalog for select to authenticated using(is_active or (select private.is_thc_staff()));
drop policy if exists "Clients read own coin wallet" on public.client_coin_wallets;
create policy "Clients read own coin wallet" on public.client_coin_wallets for select to authenticated using(user_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Users read own coin transactions" on public.coin_wallet_transactions;
create policy "Users read own coin transactions" on public.coin_wallet_transactions for select to authenticated using(user_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Gift transactions visible to sender recipient and staff" on public.live_gift_transactions;
create policy "Gift transactions visible to sender recipient and staff" on public.live_gift_transactions for select to authenticated using(sender_id=(select auth.uid()) or creator_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Creators read own earnings" on public.creator_earnings;
create policy "Creators read own earnings" on public.creator_earnings for select to authenticated using(creator_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Creators read own earning history" on public.creator_earning_transactions;
create policy "Creators read own earning history" on public.creator_earning_transactions for select to authenticated using(creator_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Creators read own payout preferences" on public.creator_payout_preferences;
create policy "Creators read own payout preferences" on public.creator_payout_preferences for select to authenticated using(creator_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Creators insert own payout preferences" on public.creator_payout_preferences;
create policy "Creators insert own payout preferences" on public.creator_payout_preferences for insert to authenticated with check(creator_id=(select auth.uid()));
drop policy if exists "Creators update own payout preferences" on public.creator_payout_preferences;
create policy "Creators update own payout preferences" on public.creator_payout_preferences for update to authenticated using(creator_id=(select auth.uid())) with check(creator_id=(select auth.uid()));
drop policy if exists "Creators read own payout requests" on public.creator_payout_requests;
create policy "Creators read own payout requests" on public.creator_payout_requests for select to authenticated using(creator_id=(select auth.uid()) or (select private.is_thc_staff()));
drop policy if exists "Creators request own payouts" on public.creator_payout_requests;
create policy "Creators request own payouts" on public.creator_payout_requests for insert to authenticated with check(creator_id=(select auth.uid()) and status='requested');

revoke all on public.client_coin_wallets,public.coin_wallet_transactions,public.live_gift_transactions,public.creator_earnings,public.creator_earning_transactions,public.creator_payout_requests from anon,authenticated;
grant select on public.live_gift_catalog to authenticated;
grant select on public.client_coin_wallets,public.coin_wallet_transactions,public.live_gift_transactions,public.creator_earnings,public.creator_earning_transactions,public.creator_payout_preferences,public.creator_payout_requests to authenticated;
grant insert,update on public.creator_payout_preferences to authenticated;
grant insert on public.creator_payout_requests to authenticated;

create or replace function public.send_live_gift(p_live_session_id uuid,p_gift_id text,p_quantity integer default 1)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_sender uuid:=auth.uid(); v_session public.live_sessions%rowtype; v_gift public.live_gift_catalog%rowtype; v_cost integer; v_balance integer; v_gift_tx uuid; v_creator_share integer;
begin
 if v_sender is null then raise exception 'Please sign in.'; end if;
 if p_quantity is null or p_quantity<1 or p_quantity>20 then raise exception 'Choose between 1 and 20 gifts.'; end if;
 if not coalesce(public.has_membership_access(),false) then raise exception 'An active membership is required.'; end if;
 select * into v_session from public.live_sessions where id=p_live_session_id and status='live' for share;
 if not found then raise exception 'This livestream is no longer active.'; end if;
 if v_session.creator_id=v_sender then raise exception 'You cannot send gifts to yourself.'; end if;
 select * into v_gift from public.live_gift_catalog where id=p_gift_id and is_active;
 if not found then raise exception 'Gift is unavailable.'; end if;
 v_cost:=v_gift.coin_price*p_quantity;
 insert into public.client_coin_wallets(user_id,balance) values(v_sender,0) on conflict(user_id) do nothing;
 select balance into v_balance from public.client_coin_wallets where user_id=v_sender for update;
 if v_balance<v_cost then raise exception 'Not enough coins. Coin purchases are not enabled yet.'; end if;
 update public.client_coin_wallets set balance=balance-v_cost,updated_at=now() where user_id=v_sender;
 insert into public.coin_wallet_transactions(user_id,amount,transaction_type,description) values(v_sender,-v_cost,'gift_spend',v_gift.name||' x'||p_quantity);
 v_creator_share:=v_cost; -- provisional 1 coin = 1 yen; configure final conversion and commission before launch.
 insert into public.live_gift_transactions(live_session_id,sender_id,creator_id,gift_id,quantity,coins_spent,creator_earning_yen)
 values(p_live_session_id,v_sender,v_session.creator_id,p_gift_id,p_quantity,v_cost,v_creator_share) returning id into v_gift_tx;
 insert into public.creator_earnings(creator_id,pending_yen) values(v_session.creator_id,v_creator_share)
 on conflict(creator_id) do update set pending_yen=public.creator_earnings.pending_yen+excluded.pending_yen,updated_at=now();
 insert into public.creator_earning_transactions(creator_id,gift_transaction_id,amount_yen,status)
 values(v_session.creator_id,v_gift_tx,v_creator_share,'pending');
 return jsonb_build_object('success',true,'coins_spent',v_cost,'remaining_coins',v_balance-v_cost,'creator_earning_yen',v_creator_share);
end $$;
revoke all on function public.send_live_gift(uuid,text,integer) from public,anon;
grant execute on function public.send_live_gift(uuid,text,integer) to authenticated;
