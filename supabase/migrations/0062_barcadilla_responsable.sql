-- Operario responsable de hacer el registro de los viajes de una cuadrilla
-- (nombre + firma a mano), para que aparezca en el PDF en el recuadro
-- "RESPONSABLE FINCA" en vez de quedar en blanco. Uno por cuadrilla/día — si
-- el operario corrige el nombre o rehace la firma, se actualiza el mismo
-- registro (upsert por finca+fecha+numero_cuadrilla), no se duplica.
create table public.barcadilla_responsable (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  numero_cuadrilla integer not null,
  nombre text not null,
  firma text not null, -- PNG en data URL (base64), dibujada a mano en el lienzo
  created_at timestamptz not null default now(),
  unique (finca, fecha, numero_cuadrilla)
);

create index barcadilla_responsable_finca_fecha_idx on public.barcadilla_responsable (finca, fecha desc);

alter table public.barcadilla_responsable enable row level security;

create policy "Ver responsable de barcadilla según rol"
  on public.barcadilla_responsable for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Registrar responsable de barcadilla según rol"
  on public.barcadilla_responsable for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Corregir responsable de barcadilla según rol"
  on public.barcadilla_responsable for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar responsable de barcadilla según rol"
  on public.barcadilla_responsable for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));
