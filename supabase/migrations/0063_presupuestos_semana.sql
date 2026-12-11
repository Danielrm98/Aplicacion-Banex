-- Presupuesto anual del GRUPO (no por finca) de racimos a cosechar y de
-- cajas de 18,6/20kg, importado desde el Excel "Ppto GRUPO BANEX". Alimenta
-- las tarjetas "Cumplimiento embolse" y "Cumplimiento cajas 20kg" de Inicio,
-- comparando contra lo real acumulado del año en Registrar.
create table public.presupuestos_semana (
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  racimos_presupuestados numeric,
  cajas_20kg_presupuestadas numeric,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (anio, semana)
);

alter table public.presupuestos_semana enable row level security;

-- No es información por finca (es el total del grupo), así que cualquier
-- usuario con sesión puede verla, igual que ve las tarjetas de Inicio.
create policy "Ver presupuesto semanal"
  on public.presupuestos_semana for select
  using (auth.uid() is not null);

create policy "Solo el admin sube el presupuesto semanal"
  on public.presupuestos_semana for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin corrige el presupuesto semanal"
  on public.presupuestos_semana for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin elimina el presupuesto semanal"
  on public.presupuestos_semana for delete
  using (public.es_admin(auth.uid()));
