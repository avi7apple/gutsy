-- Rate-limit counters for the groq-proxy Edge Function.
--
-- One row per (bucket, window). Buckets are `user:<auth uid>` for signed-in
-- callers and `ip:<salted sha256>` for pre-signup callers (raw IPs are never
-- stored). Only the service role touches this — RLS is on with no policies and
-- the function is not executable by anon/authenticated.

create table if not exists public.groq_rate_limits (
  bucket       text        not null,
  window_kind  text        not null check (window_kind in ('minute', 'day')),
  window_start timestamptz not null,
  hits         integer     not null default 0,
  primary key (bucket, window_kind, window_start)
);

alter table public.groq_rate_limits enable row level security;
revoke all on public.groq_rate_limits from anon, authenticated;

-- Counts one request and says whether it is within both limits.
create or replace function public.groq_rate_limit_hit(
  p_bucket text,
  p_per_minute integer,
  p_per_day integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  minute_hits integer;
  day_hits integer;
begin
  insert into groq_rate_limits as r (bucket, window_kind, window_start, hits)
  values (p_bucket, 'minute', date_trunc('minute', now()), 1)
  on conflict (bucket, window_kind, window_start) do update set hits = r.hits + 1
  returning r.hits into minute_hits;

  insert into groq_rate_limits as r (bucket, window_kind, window_start, hits)
  values (p_bucket, 'day', date_trunc('day', now()), 1)
  on conflict (bucket, window_kind, window_start) do update set hits = r.hits + 1
  returning r.hits into day_hits;

  -- Occasional cleanup instead of a cron job.
  if random() < 0.01 then
    delete from groq_rate_limits where window_start < now() - interval '2 days';
  end if;

  return minute_hits <= p_per_minute and day_hits <= p_per_day;
end;
$$;

revoke execute on function public.groq_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.groq_rate_limit_hit(text, integer, integer) to service_role;
