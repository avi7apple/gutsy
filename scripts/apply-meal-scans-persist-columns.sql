-- Safe idempotent patch for scan persistence (PGRST204 fix).
-- Run in Supabase Dashboard → SQL Editor, or: supabase db execute -f scripts/apply-meal-scans-persist-columns.sql

alter table public.meal_scans add column if not exists ingredient_analysis jsonb default null;
alter table public.meal_scans add column if not exists image_urls jsonb;
alter table public.meal_scans add column if not exists capture_method text;
alter table public.meal_scans add column if not exists confidence text;

comment on column public.meal_scans.ingredient_analysis is 'Cached ingredient analysis payload for this scan.';
comment on column public.meal_scans.image_urls is 'Multi-step product photo URLs (front, ingredients, nutrition).';
comment on column public.meal_scans.capture_method is 'How the scan was captured (e.g. multi_step_product).';
comment on column public.meal_scans.confidence is 'Scan confidence level: high, medium, or low.';
