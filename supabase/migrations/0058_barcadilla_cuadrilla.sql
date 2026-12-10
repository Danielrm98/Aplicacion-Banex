-- Cuadrilla del día en Control de barcadilla: quién integra el equipo
-- (puyero, garrucheros), para armar antes de empezar a registrar viajes.
-- No tiene relación (FK) con barcadilla_viajes.garruchero — ese sigue
-- siendo texto libre; esta tabla solo alimenta el desplegable con los
-- nombres ya digitados ese día, para no repetirlos a mano en cada viaje.
create table public.barcadilla_cuadrilla (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  nombre text not null,
  rol text not null check (rol in ('Puyero', 'Garruchero')),
  created_at timestamptz not null default now(),
  unique (finca, fecha, nombre)
);

create index barcadilla_cuadrilla_finca_fecha_idx on public.barcadilla_cuadrilla (finca, fecha desc);

alter table public.barcadilla_cuadrilla enable row level security;

create policy "Ver cuadrilla de barcadilla según rol"
  on public.barcadilla_cuadrilla for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Registrar cuadrilla de barcadilla según rol"
  on public.barcadilla_cuadrilla for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Corregir cuadrilla de barcadilla según rol"
  on public.barcadilla_cuadrilla for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar cuadrilla de barcadilla según rol"
  on public.barcadilla_cuadrilla for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));
