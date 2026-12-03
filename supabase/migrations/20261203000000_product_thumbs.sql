-- Product photo thumbnails served from our own storage.
--
-- Open Food Facts' photo server takes ~1.5 s before each photo starts arriving, so
-- search rows waited on it. The product-thumbs Edge Function copies a product's
-- front photo (OFF's 400px version) into the public "product-thumbs" bucket once;
-- after that every phone loads it from Supabase's CDN.
--
-- Writes: only the Edge Function (service role). It only copies photos from
-- images.openfoodfacts.org whose path matches the barcode, so nobody can plant
-- another picture for a product.

create table public.product_thumbs (
  code text primary key check (code ~ '^[0-9]{8,14}$'),
  -- Object path inside the product-thumbs bucket.
  path text not null,
  -- The OFF photo it was copied from; a new front photo on OFF gets a new URL.
  source_url text not null,
  created_at timestamptz not null default now()
);

alter table public.product_thumbs enable row level security;

create policy "Anyone can read product thumbnails"
  on public.product_thumbs
  for select
  to anon, authenticated
  using (true);

grant select on public.product_thumbs to anon, authenticated;

-- Public bucket: objects are readable by URL; only the service role writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-thumbs', 'product-thumbs', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
