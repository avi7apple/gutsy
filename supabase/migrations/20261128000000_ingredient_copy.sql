-- Shared ingredient card text for ingredients the bundled library doesn't know.
--
-- Barcode scans write ingredient cards from lib/ingredient-library (reviewed, bundled,
-- no AI). A rare ingredient the library lacks used to get a generic line. Now the
-- ingredient-copy Edge Function asks the AI once for that ingredient and stores the
-- text here, so every later scan by any user reads it with no AI call.
--
-- key = the normalized label text (lib/ingredient-library normalizeLabelText) + "|" +
-- the impact Gutsy's rules gave it. The rating always comes from the rules; the AI
-- only writes text that agrees with it, so the same label with a different rating
-- gets its own row.
--
-- Writes: only the ingredient-copy Edge Function (service role). Clients can read but
-- never write, so nobody can plant card text for everyone else.

create table public.ingredient_copy (
  key text primary key check (char_length(key) between 3 and 90),
  -- Clean English name (foreign labels are translated).
  name text not null,
  impact text not null check (impact in ('positive', 'neutral', 'moderate', 'negative')),
  -- true = the label fragment isn't an ingredient (a slogan, an address); the app drops it.
  not_ingredient boolean not null default false,
  why text not null default '',
  what_it_is text not null default '',
  positives text[] not null default '{}',
  concerns text[] not null default '{}',
  risk_context text not null default '',
  regulatory_status jsonb not null default '[]'::jsonb,
  model text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ingredient_copy enable row level security;

create policy "Anyone can read shared ingredient copy"
  on public.ingredient_copy
  for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies: only the service role writes.
grant select on public.ingredient_copy to anon, authenticated;
