-- Use a two-minute HMAC credential; the permanently stored dispatch secret never enters pg_net.
update public.tad_push_settings set dispatch_secret=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','') where id=1;

select cron.schedule('tad-web-push-delivery','* * * * *',$job$
  select net.http_post(
    url:='https://dvvyqpdaoprzrarotuin.supabase.co/functions/v1/tad-web-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-tad-push-dispatch',t.stamp||'.'||encode(extensions.hmac(t.stamp||':dispatch',c.dispatch_secret,'sha256'),'hex')),
    body:='{"action":"dispatch"}'::jsonb,timeout_milliseconds:=30000
  ) from public.tad_push_settings c cross join lateral (select extract(epoch from now())::bigint::text stamp) t where c.id=1
  and exists(select 1 from public.tad_push_subscriptions s where s.pending_at is not null and s.pending_at>now()-interval '15 minutes' and s.attempts<3 and (s.claimed_at is null or s.claimed_at<now()-interval '2 minutes'));
$job$);