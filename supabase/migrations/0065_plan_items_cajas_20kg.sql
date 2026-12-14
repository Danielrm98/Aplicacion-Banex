-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- Agrega cajas_20kg_plan a plan_items: la meta de cada referencia ahora
-- también se expresa en cajas equivalentes de 20kg (pallets_plan × cajas
-- por pallet × factor de conversión de la referencia), igual que ya hace
-- Registrar con la producción real (produccion_items.cajas_20kg).

alter table public.plan_items
  add column if not exists cajas_20kg_plan numeric not null default 0 check (cajas_20kg_plan >= 0);

alter table public.plan_items
  alter column cajas_20kg_plan drop default;
