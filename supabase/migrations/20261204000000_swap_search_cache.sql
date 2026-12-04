-- Shared results of the Open Food Facts searches Better Alternatives runs.
--
-- Swaps search OFF for products of the same kind ("greek yogurt", "potato chips").
-- Those searches take 2–4 s and OFF often refuses them, so every phone waited on
-- them for every scan. Each search's results are kept here, shared by all users:
-- the phone reads them in one fast query and scores them itself with the same code
-- as a live search (rows are trimmed raw OFF rows, see
-- supabase/functions/swap-search-cache/trim.ts).
--
-- Freshness: a phone that finds a row older than a week (or none) asks the
-- swap-search-cache Edge Function to refresh it, so popular searches renew weekly.
--
-- Writes: only the Edge Function (service role), which runs the search on OFF
-- itself. Phones only name the search, so nobody can plant products.

create table public.swap_search_cache (
  -- "term:greek yogurt" or "cat:en-yogurts" (the app's search key).
  query text primary key check (char_length(query) <= 90 and query ~ '^(term|cat):'),
  -- Trimmed OFF search rows; [] = OFF answered but found nothing.
  products jsonb not null default '[]'::jsonb,
  -- Bump when trim.ts keeps different keys; the app ignores rows of another version.
  version int not null default 1,
  fetched_at timestamptz not null default now()
);

alter table public.swap_search_cache enable row level security;

create policy "Anyone can read shared swap searches"
  on public.swap_search_cache
  for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies: only the service role writes.
grant select on public.swap_search_cache to anon, authenticated;

-- Failed or refused refreshes, so one search isn't retried against OFF more than
-- about once an hour however many phones ask.
create table public.swap_search_attempts (
  query text primary key,
  attempted_at timestamptz not null default now()
);

alter table public.swap_search_attempts enable row level security;
-- No policies: only the service role reads or writes.
