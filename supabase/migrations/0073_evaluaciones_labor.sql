-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- Agrega el menú "Evaluación de labores": el operario, mientras recorre
-- los lotes, registra una evaluación por labor (Bien/Regular/Malo) con
-- comentario; cada registro captura su ubicación en ese momento (acción
-- directa del usuario con la app abierta, no rastreo en segundo plano).

create table if not exists public.labores_evaluacion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  orden integer not null default 0,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.labores_evaluacion enable row level security;

drop policy if exists "Usuarios autenticados leen labores" on public.labores_evaluacion;
create policy "Usuarios autenticados leen labores"
  on public.labores_evaluacion for select
  using (auth.role() = 'authenticated');

drop policy if exists "Solo admin administra labores" on public.labores_evaluacion;
create policy "Solo admin administra labores"
  on public.labores_evaluacion for all
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

insert into public.labores_evaluacion (nombre, orden) values
  ('Deshije', 1),
  ('Deshoje', 2),
  ('Control de maleza', 3),
  ('Fertilización', 4),
  ('Riego', 5),
  ('Control de plagas', 6),
  ('Apuntalamiento', 7),
  ('Enfunde', 8)
on conflict (nombre) do nothing;

create table if not exists public.evaluaciones_labor (
  id uuid primary key default gen_random_uuid(),
  finca text not null,
  lote text not null,
  labor text not null,
  calificacion text not null check (calificacion in ('bien', 'regular', 'malo')),
  comentario text,
  operario_id uuid not null references auth.users (id),
  latitud double precision,
  longitud double precision,
  precision_metros double precision,
  created_at timestamptz not null default now()
);

alter table public.evaluaciones_labor enable row level security;

drop policy if exists "Dueño o admin ve evaluaciones" on public.evaluaciones_labor;
create policy "Dueño o admin ve evaluaciones"
  on public.evaluaciones_labor for select
  using (auth.uid() = operario_id or public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

drop policy if exists "El dueño registra su evaluación" on public.evaluaciones_labor;
create policy "El dueño registra su evaluación"
  on public.evaluaciones_labor for insert
  with check (auth.uid() = operario_id and not public.es_admin_lectura(auth.uid()));

drop policy if exists "Solo admin elimina evaluaciones" on public.evaluaciones_labor;
create policy "Solo admin elimina evaluaciones"
  on public.evaluaciones_labor for delete
  using (public.es_admin(auth.uid()));
