-- Control de barcadilla: cada viaje que trae racimos del lote al punto de
-- acopio durante el día de proceso (hora, lote, garruchero, racimos por
-- edad 7-12 semanas). Una fila por viaje — a diferencia de repiques (una
-- fila por lote/edad/semana), acá varios viajes del mismo lote el mismo
-- día son normales. Igual que repiques, sin columna finca propia: se
-- deriva de lote_id -> lotes.finca.
create table public.barcadilla_viajes (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null,
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  hora time,
  garruchero text,
  racimos_edad_7 integer not null default 0 check (racimos_edad_7 >= 0),
  racimos_edad_8 integer not null default 0 check (racimos_edad_8 >= 0),
  racimos_edad_9 integer not null default 0 check (racimos_edad_9 >= 0),
  racimos_edad_10 integer not null default 0 check (racimos_edad_10 >= 0),
  racimos_edad_11 integer not null default 0 check (racimos_edad_11 >= 0),
  racimos_edad_12 integer not null default 0 check (racimos_edad_12 >= 0),
  created_at timestamptz not null default now()
);

create index barcadilla_viajes_lote_fecha_idx on public.barcadilla_viajes (lote_id, fecha desc);

alter table public.barcadilla_viajes enable row level security;

create policy "Ver viajes de barcadilla según rol"
  on public.barcadilla_viajes for select
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = barcadilla_viajes.lote_id and l.finca = any (public.fincas_de(auth.uid()))
    )
  );

create policy "Registrar viajes de barcadilla según rol"
  on public.barcadilla_viajes for insert
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = barcadilla_viajes.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

-- A diferencia de repiques, acá el mismo operario SÍ puede corregir/quitar
-- sus propios viajes del día (son correcciones en caliente del mismo día de
-- captura, no un ajuste histórico).
create policy "Corregir viajes de barcadilla según rol"
  on public.barcadilla_viajes for update
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = barcadilla_viajes.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  )
  with check (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = barcadilla_viajes.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  );

create policy "Eliminar viajes de barcadilla según rol"
  on public.barcadilla_viajes for delete
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = barcadilla_viajes.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  );
