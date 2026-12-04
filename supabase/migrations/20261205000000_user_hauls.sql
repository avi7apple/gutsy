-- Finished shopping trips and photo hauls, saved to the account.
--
-- Hauls used to live only on the phone that made them, so a new phone, a
-- reinstall or the simulator showed an empty cart. The phone still keeps its own
-- copy and reads that first (lib/haul/haul-store.ts); lib/haul/haul-sync.ts
-- uploads new or edited hauls and merges these rows back in.
--
-- Merging: each row carries the phone's own edit time (updated_at). The newer
-- version of a haul wins. A deleted haul keeps its row with deleted_at set, so
-- another phone that still has it removes it instead of uploading it again.
--
-- The active trip in progress is not synced; it stays on the phone.

create table public.user_hauls (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The app's haul id (unique per user).
  id text not null check (char_length(id) between 1 and 100),
  -- The Haul object (lib/haul/types.ts) as the app saved it.
  data jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index user_hauls_user_created_idx on public.user_hauls (user_id, created_at desc);

alter table public.user_hauls enable row level security;

create policy "Users can read their own hauls"
  on public.user_hauls
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can add their own hauls"
  on public.user_hauls
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own hauls"
  on public.user_hauls
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- No delete policy: the app marks deleted_at instead. Account deletion removes
-- the rows through the foreign key (on delete cascade).
grant select, insert, update on public.user_hauls to authenticated;
