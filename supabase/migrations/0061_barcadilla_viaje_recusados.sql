-- Racimos recusados: durante un viaje pueden venir racimos con algún
-- defecto que impide procesarlos (ver catálogo "RAZONES DE RECHAZO DE
-- RACIMOS" del formato en papel). Se registran junto con el viaje: código
-- del defecto + cantidad de racimos con ese defecto en ese viaje. Varias
-- filas por viaje si trae más de un tipo de defecto.
create table public.barcadilla_viaje_recusados (
  id uuid primary key default gen_random_uuid(),
  viaje_id uuid not null references public.barcadilla_viajes (id) on delete cascade,
  codigo text not null check (
    codigo in ('BR', 'CW', 'DT', 'GR', 'LS', 'ML', 'MS', 'OG', 'RPT', 'RR', 'SP', 'UG', 'YB', '01', '02', '03', '04', '05')
  ),
  cantidad integer not null default 0 check (cantidad > 0),
  created_at timestamptz not null default now(),
  unique (viaje_id, codigo)
);

create index barcadilla_viaje_recusados_viaje_idx on public.barcadilla_viaje_recusados (viaje_id);

alter table public.barcadilla_viaje_recusados enable row level security;

create policy "Ver racimos recusados según rol"
  on public.barcadilla_viaje_recusados for select
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.barcadilla_viajes v
      join public.lotes l on l.id = v.lote_id
      where v.id = barcadilla_viaje_recusados.viaje_id and l.finca = any (public.fincas_de(auth.uid()))
    )
  );

create policy "Registrar racimos recusados según rol"
  on public.barcadilla_viaje_recusados for insert
  with check (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.barcadilla_viajes v
      join public.lotes l on l.id = v.lote_id
      where v.id = barcadilla_viaje_recusados.viaje_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  );

create policy "Corregir racimos recusados según rol"
  on public.barcadilla_viaje_recusados for update
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.barcadilla_viajes v
      join public.lotes l on l.id = v.lote_id
      where v.id = barcadilla_viaje_recusados.viaje_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  )
  with check (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.barcadilla_viajes v
      join public.lotes l on l.id = v.lote_id
      where v.id = barcadilla_viaje_recusados.viaje_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  );

create policy "Eliminar racimos recusados según rol"
  on public.barcadilla_viaje_recusados for delete
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.barcadilla_viajes v
      join public.lotes l on l.id = v.lote_id
      where v.id = barcadilla_viaje_recusados.viaje_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  );
