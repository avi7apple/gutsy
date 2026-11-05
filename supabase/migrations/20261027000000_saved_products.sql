-- Saved products: a product the user bookmarked without scanning it (opened from a
-- Better swap, Discover, a trip...). Kept apart from meal_scans on purpose, so saving
-- never adds an entry to Recently scanned or the Scans history.
--
-- Name, brand, photo and score are snapshots taken when it was saved, so the Saved
-- list renders without re-fetching every product.

create table public.saved_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  barcode text not null,
  product_name text not null,
  brand_name text,
  image_url text,
  gut_score integer,
  created_at timestamptz not null default now(),
  unique (user_id, barcode)
);

alter table public.saved_products enable row level security;

create policy "Users can manage their own saved_products"
  on public.saved_products
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index saved_products_user_created_idx on public.saved_products (user_id, created_at desc);
