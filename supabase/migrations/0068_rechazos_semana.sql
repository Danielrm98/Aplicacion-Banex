create table public.rechazos_semana (
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  finca text not null default 'TOTAL',
  cajas_rechazadas_calidad numeric,
  cajas_rechazadas_manejo numeric,
  cajas_20kg_rechazadas numeric,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (anio, semana, finca)
);

alter table public.rechazos_semana enable row level security;

create policy "Ver rechazo semanal"
  on public.rechazos_semana for select
  using (auth.uid() is not null);

create policy "Solo el admin sube el rechazo semanal"
  on public.rechazos_semana for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin corrige el rechazo semanal"
  on public.rechazos_semana for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin elimina el rechazo semanal"
  on public.rechazos_semana for delete
  using (public.es_admin(auth.uid()));
