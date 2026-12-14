alter table public.rechazos_semana
  add column if not exists cajas_20kg_rechazadas_calidad numeric,
  add column if not exists cajas_20kg_rechazadas_manejo numeric;
