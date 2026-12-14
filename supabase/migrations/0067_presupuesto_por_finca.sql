-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- Agrega finca a presupuestos_semana: hasta ahora el presupuesto era un
-- solo consolidado por semana para todo el grupo (ahora guardado con
-- finca = 'TOTAL'); de aquí en adelante también se guarda desglosado por
-- finca (importado de las hojas por finca del mismo Excel), para poder
-- filtrar las tarjetas de Inicio por finca.

alter table public.presupuestos_semana
  add column finca text not null default 'TOTAL';

alter table public.presupuestos_semana
  drop constraint presupuestos_semana_pkey;

alter table public.presupuestos_semana
  add primary key (anio, semana, finca);

alter table public.presupuestos_semana
  alter column finca drop default;
