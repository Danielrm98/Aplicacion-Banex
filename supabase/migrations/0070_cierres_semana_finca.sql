-- "Finalizó proceso semanal" de la pestaña Cumplimiento semanal (Plan): un
-- interruptor manual por finca+semana que solo marca el admin, no se infiere
-- de nada — por eso una sola política "for all" en vez de separar
-- select/insert/update como en el resto de tablas (nadie más la toca).
create table public.cierres_semana_finca (
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  finca text not null,
  finalizado boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (anio, semana, finca)
);

alter table public.cierres_semana_finca enable row level security;

create policy "Solo el admin ve y edita los cierres de semana"
  on public.cierres_semana_finca for all
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));
