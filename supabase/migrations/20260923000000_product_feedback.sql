-- Product feedback: lets a signed-in user report an issue / leave a note on a
-- specific scan result (wrong ingredients, score feels off, etc).
--
-- Snapshot fields (barcode, product_name, brand_name, gutsy_score_at_feedback)
-- are denormalized at submission time so feedback stays readable even if the
-- underlying scan is deleted or the product data changes later.

create table public.product_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_scan_id uuid references public.meal_scans (id) on delete set null,

  barcode text,
  product_name text,
  brand_name text,
  gutsy_score_at_feedback integer,

  message text not null check (char_length(trim(message)) > 0),

  created_at timestamptz not null default now()
);

alter table public.product_feedback enable row level security;

-- Users can submit feedback under their own id, but cannot read, edit, or
-- delete any feedback (including their own) via the client — this is a
-- one-way "send to the team" mailbox, reviewed via the dashboard/service role.
create policy "Users can submit their own product feedback"
  on public.product_feedback
  for insert
  with check (auth.uid() = user_id);

create index product_feedback_user_id_idx on public.product_feedback (user_id);
create index product_feedback_created_at_idx on public.product_feedback (created_at desc);
