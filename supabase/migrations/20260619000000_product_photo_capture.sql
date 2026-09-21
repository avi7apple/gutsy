-- Multi-step product photo scan metadata
alter table meal_scans add column if not exists image_urls jsonb;
alter table meal_scans add column if not exists capture_method text;
alter table meal_scans add column if not exists confidence text;

-- Drop unused meal-photo learning tables/columns from prior experiments
drop table if exists visual_portion_learning;
drop table if exists portion_learning_stats;

alter table meal_scans drop column if exists is_meal;
alter table meal_scans drop column if exists meal_components;
alter table meal_scans drop column if exists cooking_methods;
alter table meal_scans drop column if exists portion_estimates;
alter table meal_scans drop column if exists ingredient_confirmations;
alter table meal_scans drop column if exists cooking_analysis;
alter table meal_scans drop column if exists portion_adjustments;
alter table meal_scans drop column if exists meal_confidence;
