-- Shared Open Food Facts product cache.
--
-- Discover search hits carry no ingredients, so the app reads every hit from OFF's
-- product endpoint, a few at a time (OFF rate-limits per IP). A cold search waited
-- ~5s on those reads. With this table, a product any user has searched before comes
-- back for a whole page of hits in one query.
--
-- Rows hold the raw OFF product (the OFF_BARCODE_FIELDS subset), not a parsed record:
-- the app parses it with the same code as a direct OFF read (offProductToInfo), so a
-- cached product gets exactly the score a direct lookup would.
--
-- Writes: only the off-product-cache Edge Function (service role), which fetches the
-- product from OFF itself. Clients can read but never write, so nobody can plant a
-- fake product (or a fake score) for everyone else.

create table public.off_product_cache (
  code text primary key check (code ~ '^[0-9]{8,14}$'),
  -- null = OFF had no usable product for this code (kept so it isn't re-fetched every time).
  product jsonb,
  -- The OFF field list the product was fetched with. The app only uses rows whose list
  -- matches its own OFF_BARCODE_FIELDS, so changing that list can't serve stale shapes.
  fields text not null,
  fetched_at timestamptz not null default now()
);

alter table public.off_product_cache enable row level security;

create policy "Anyone can read the shared product cache"
  on public.off_product_cache
  for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies: only the service role writes.
grant select on public.off_product_cache to anon, authenticated;
