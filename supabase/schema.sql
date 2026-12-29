-- Ejecutar en el SQL Editor del proyecto Supabase (https://app.supabase.com -> tu proyecto -> SQL Editor)
-- Instalación nueva (proyecto sin la tabla producciones todavía).
-- Si tu proyecto ya tiene datos de una versión anterior, usa en su lugar
-- supabase/migrations/0003_multi_referencia.sql

-- ============================================================
-- Catálogo de marcas / referencias (gestionable desde la app)
-- ============================================================
create table public.referencias (
  marca text primary key,
  cajas_pallet integer not null,
  factor_conversion numeric not null,
  tipo_caja text not null check (tipo_caja in ('Convencional', 'Orgánica')),
  especificacion text not null check (especificacion in ('Corta', 'Larga')),
  peso_neto_kg numeric not null check (peso_neto_kg >= 0),
  especificacion_pdf_path text
);

alter table public.referencias enable row level security;

create policy "Usuarios autenticados leen el catálogo"
  on public.referencias for select
  using (auth.role() = 'authenticated');

create policy "Usuarios autenticados crean referencias"
  on public.referencias for insert
  with check (auth.role() = 'authenticated');

create policy "Usuarios autenticados eliminan referencias"
  on public.referencias for delete
  using (auth.role() = 'authenticated');

create policy "Usuarios autenticados editan referencias"
  on public.referencias for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

insert into public.referencias (marca, cajas_pallet, factor_conversion, tipo_caja, especificacion, peso_neto_kg) values
  ('20LD7RA', 55, 0.9297, 'Convencional', 'Corta', 17.20),
  ('AGSTDBVRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('AGSTDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('AH1BDBVRA', 54, 1.0216, 'Convencional', 'Larga', 18.90),
  ('AH1BDRA', 54, 1.0216, 'Convencional', 'Larga', 18.90),
  ('AH23XBD', 54, 1.0216, 'Convencional', 'Larga', 18.90),
  ('AH23XBDBV', 54, 1.0216, 'Convencional', 'Larga', 18.90),
  ('ALD20X7EPSRA', 55, 0.9297, 'Convencional', 'Corta', 17.20),
  ('ALD20X7RA', 54, 0.9297, 'Convencional', 'Corta', 17.20),
  ('ALSTDEPSBVRA', 55, 0.9351, 'Convencional', 'Larga', 17.30),
  ('ALSTDEPSRA', 55, 0.9351, 'Convencional', 'Larga', 17.30),
  ('AS17X6PBRA', 55, 0.8540, 'Convencional', 'Larga', 15.80),
  ('AS17X6RA', 55, 0.8540, 'Convencional', 'Larga', 15.80),
  ('ASGG20X7PBRA', 55, 0.8918, 'Convencional', 'Corta', 16.50),
  ('ASGG20X7RA', 55, 0.8918, 'Convencional', 'Corta', 16.50),
  ('ASSTD17RA', 55, 0.9432, 'Convencional', 'Larga', 17.45),
  ('AUMINIBDBV', 54, 1.0000, 'Convencional', 'Corta', 18.50),
  ('CHIQUITA 404', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('CHIQUITAORG', 48, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('CLSIEGEL', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('CLSMLRA', 66, 0.7027, 'Convencional', 'Corta', 13.00),
  ('CLSTDBVRA', 55, 0.8924, 'Convencional', 'Larga', 16.51),
  ('CLSTDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('CLWSTD', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('CLWSTDBV', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('CODOR13X1,3', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('CPSIEGEL', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('ED21X5BDBVRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('ED21X5BDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('EDKORG', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('FF20X5PBRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('FFB20X5IFPBBVRA', 55, 0.8864, 'Convencional', 'Corta', 16.40),
  ('FFB20X5IFPBRA', 55, 0.8865, 'Convencional', 'Larga', 16.40),
  ('FFB20X5PBRA', 55, 0.8486, 'Convencional', 'Larga', 15.70),
  ('FP12X8RA', 55, 0.9081, 'Convencional', 'Larga', 16.80),
  ('FP12X8SRA', 55, 0.7189, 'Convencional', 'Corta', 13.30),
  ('FPX5RA', 66, 0.7189, 'Convencional', 'Corta', 13.30),
  ('FSS19X7IFPBRA', 55, 0.9459, 'Convencional', 'Corta', 17.50),
  ('FSS19X7PBIFBVRA', 55, 0.9459, 'Convencional', 'Corta', 17.50),
  ('FSS19X7PBIFRA', 55, 0.9459, 'Convencional', 'Corta', 17.50),
  ('FSS19X7PBRA', 55, 0.9459, 'Convencional', 'Corta', 17.50),
  ('IMPP26X5BD', 54, 1.0000, 'Convencional', 'Corta', 18.50),
  ('IMPP26X5BDBV', 54, 0.8135, 'Convencional', 'Corta', 15.05),
  ('LD17RA', 55, 0.9432, 'Convencional', 'Larga', 17.45),
  ('LDPP17RA', 55, 0.9432, 'Convencional', 'Larga', 17.45),
  ('M20X5IFPBDRA', 0, 0.0000, 'Convencional', 'Larga', 0),
  ('M20X5IFPBRA', 55, 0.8865, 'Convencional', 'Larga', 16.40),
  ('M20X5PBRA', 54, 0.8865, 'Convencional', 'Larga', 16.40),
  ('M22X6IFPBRA', 55, 0.8757, 'Convencional', 'Corta', 16.20),
  ('M22X6PBRA', 54, 0.8757, 'Convencional', 'Corta', 16.20),
  ('MARIOBVRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('MARIORA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('MPBORG303', 48, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('MSSMX5PBRA', 54, 0.8648, 'Convencional', 'Corta', 16.00),
  ('MSSTDBVRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('MSSTDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('MSTDIFBVRA', 55, 0.9567, 'Convencional', 'Larga', 17.70),
  ('MSTDIFRA', 55, 0.9568, 'Convencional', 'Larga', 17.70),
  ('MSTDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('NETTOBIOBDOR', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('ORG2LB338', 48, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('SIEGELBV', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('SIEGELCA', 54, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('SIEGELCA-ENSAYO', 0, 0.0000, 'Orgánica', 'Larga', 0),
  ('SMLRA', 66, 0.7027, 'Convencional', 'Corta', 13.00),
  ('SPARRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('STD', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('STDBV', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('STDBVRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('STDRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('STDSBVRA', 54, 1.0000, 'Convencional', 'Corta', 18.50),
  ('STDSRA', 54, 1.0000, 'Convencional', 'Corta', 18.50),
  ('WALMORG337', 48, 1.0000, 'Orgánica', 'Larga', 18.50),
  ('MS28X5PBRA', 54, 1.0000, 'Convencional', 'Larga', 18.50),
  ('EDKORG-ENSAYO', 54, 1.0000, 'Orgánica', 'Larga', 18.50);

-- ============================================================
-- Catálogo de fincas (gestionable desde la app): hectareaje total
-- ============================================================
create table public.fincas (
  nombre text primary key,
  hectareas numeric check (hectareas >= 0),
  latitud numeric check (latitud between -90 and 90),
  longitud numeric check (longitud between -180 and 180),
  responsable_nombre text,
  responsable_correo text,
  -- Agrupa fincas para los subtotales del reporte de Embolses (BANEX,
  -- AGROMAYOR, BIOTAIRONA, u otra que se agregue). Texto libre a propósito.
  empresa text
);

alter table public.fincas enable row level security;

create policy "Usuarios autenticados leen el catálogo de fincas"
  on public.fincas for select
  using (auth.role() = 'authenticated');

create policy "Usuarios autenticados agregan fincas"
  on public.fincas for insert
  with check (auth.role() = 'authenticated');

create policy "Usuarios autenticados actualizan el hectareaje"
  on public.fincas for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

insert into public.fincas (nombre) values
  ('TAMACARA'),
  ('FLORIDA'),
  ('LAS DELICIAS'),
  ('DILIA ESTHER'),
  ('GOLONDRINA NUEVA'),
  ('GOLONDRINA VIEJA'),
  ('GLORIA MERCEDES'),
  ('LUCILA MARINA'),
  ('ESMERALDA'),
  ('LA MARIA'),
  ('TROPICANA'),
  ('COSTANERA'),
  ('RAQUELITA'),
  ('MILADY'),
  ('MACONDO');

-- ============================================================
-- Perfiles: usuario interno, rol (admin ve todo / operador solo su
-- finca asignada) y funciones auxiliares para las políticas de abajo
-- ============================================================
create table public.perfiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  usuario text not null unique,
  nombre text,
  rol text not null default 'operador' check (rol in ('admin', 'operador', 'admin_lectura')),
  -- Ya no se usa para el control de acceso (ver perfil_fincas abajo, que
  -- permite varias fincas por operador); se conserva solo por compatibilidad.
  finca text references public.fincas (nombre),
  created_at timestamptz not null default now()
);

alter table public.perfiles enable row level security;

create or replace function public.es_admin(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select rol = 'admin' from public.perfiles where user_id = uid), false);
$$;

create or replace function public.es_admin_lectura(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select rol = 'admin_lectura' from public.perfiles where user_id = uid), false);
$$;

-- "Administrador 2": ve lo mismo que el admin para las fincas que se le
-- asignen (vía perfil_fincas, igual que un operador), pero no puede
-- crear, editar ni eliminar nada. Se usa más abajo en las políticas de
-- escritura de cada tabla.
create policy "Cada quien ve su perfil, el admin ve todos"
  on public.perfiles for select
  using (auth.uid() = user_id or public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

create policy "Solo el admin asigna rol y finca"
  on public.perfiles for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

-- Un operador puede tener varias fincas asignadas (una fila por finca).
create table public.perfil_fincas (
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  created_at timestamptz not null default now(),
  primary key (user_id, finca)
);

alter table public.perfil_fincas enable row level security;

create policy "Cada quien ve sus fincas asignadas, el admin ve todas"
  on public.perfil_fincas for select
  using (auth.uid() = user_id or public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

create policy "Solo el admin asigna fincas"
  on public.perfil_fincas for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin quita fincas"
  on public.perfil_fincas for delete
  using (public.es_admin(auth.uid()));

create or replace function public.fincas_de(uid uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(finca), array[]::text[]) from public.perfil_fincas where user_id = uid;
$$;

-- Mismo conjunto de fincas que fincas_de(), pero vacío para admin_lectura:
-- así todas las políticas de escritura que comparan contra esto quedan
-- bloqueadas para ese rol sin tener que inventar una condición aparte en
-- cada tabla.
create or replace function public.fincas_escritura(uid uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select case when public.es_admin_lectura(uid) then array[]::text[] else public.fincas_de(uid) end;
$$;

-- El catálogo (referencias y fincas) ya dejaba escribir a cualquier
-- usuario autenticado (no solo al admin); el admin_lectura queda afuera.
drop policy if exists "Usuarios autenticados crean referencias" on public.referencias;
create policy "Usuarios autenticados crean referencias"
  on public.referencias for insert
  with check (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()));

drop policy if exists "Usuarios autenticados eliminan referencias" on public.referencias;
create policy "Usuarios autenticados eliminan referencias"
  on public.referencias for delete
  using (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()));

drop policy if exists "Usuarios autenticados editan referencias" on public.referencias;
create policy "Usuarios autenticados editan referencias"
  on public.referencias for update
  using (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()))
  with check (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()));

drop policy if exists "Usuarios autenticados agregan fincas" on public.fincas;
create policy "Usuarios autenticados agregan fincas"
  on public.fincas for insert
  with check (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()));

drop policy if exists "Usuarios autenticados actualizan el hectareaje" on public.fincas;
create policy "Usuarios autenticados actualizan el hectareaje"
  on public.fincas for update
  using (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()))
  with check (auth.role() = 'authenticated' and not public.es_admin_lectura(auth.uid()));

-- El primer usuario que se registre (el dueño de la cuenta) queda como admin.
insert into public.perfiles (user_id, usuario, nombre, rol, finca)
select id, split_part(email, '@', 1), email, 'admin', null
from auth.users
on conflict (user_id) do nothing;

-- ============================================================
-- Especificaciones en PDF por referencia (bucket privado de Storage)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('especificaciones', 'especificaciones', false)
on conflict (id) do nothing;

create policy "Usuarios autenticados ven especificaciones"
  on storage.objects for select
  using (bucket_id = 'especificaciones' and auth.role() = 'authenticated');

create policy "Solo el admin sube especificaciones"
  on storage.objects for insert
  with check (bucket_id = 'especificaciones' and public.es_admin(auth.uid()));

create policy "Solo el admin reemplaza especificaciones"
  on storage.objects for update
  using (bucket_id = 'especificaciones' and public.es_admin(auth.uid()))
  with check (bucket_id = 'especificaciones' and public.es_admin(auth.uid()));

create policy "Solo el admin elimina especificaciones"
  on storage.objects for delete
  using (bucket_id = 'especificaciones' and public.es_admin(auth.uid()));

-- Permite subir la especificación (PDF) de una marca aunque esa marca
-- todavía no esté registrada como referencia del catálogo de producción.
create table public.especificaciones_marcas (
  marca text primary key,
  pdf_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.especificaciones_marcas enable row level security;

create policy "Usuarios autenticados leen especificaciones de marcas"
  on public.especificaciones_marcas for select
  using (auth.role() = 'authenticated');

create policy "Solo el admin agrega especificaciones de marcas"
  on public.especificaciones_marcas for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin actualiza especificaciones de marcas"
  on public.especificaciones_marcas for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin elimina especificaciones de marcas"
  on public.especificaciones_marcas for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Lluvia reportada manualmente por finca y día (más confiable que el
-- pronóstico para lluvia convectiva muy localizada)
-- ============================================================
create table public.lluvia_reportada (
  id uuid primary key default gen_random_uuid(),
  finca text not null references public.fincas (nombre),
  fecha date not null,
  milimetros numeric not null check (milimetros >= 0),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (finca, fecha)
);

alter table public.lluvia_reportada enable row level security;

create policy "Ver lluvia reportada según rol"
  on public.lluvia_reportada for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Insertar lluvia reportada según rol"
  on public.lluvia_reportada for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Actualizar lluvia reportada según rol"
  on public.lluvia_reportada for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar lluvia reportada según rol"
  on public.lluvia_reportada for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

-- ============================================================
-- Cabecera de producción: un registro por día + finca
-- ============================================================
create table public.producciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null,
  hora_finalizacion time,
  semana integer check (semana between 1 and 53),
  finca text not null,
  area_recorrida numeric check (area_recorrida >= 0),
  racimos_semana_7 integer not null default 0 check (racimos_semana_7 >= 0),
  racimos_semana_8 integer not null default 0 check (racimos_semana_8 >= 0),
  racimos_semana_9 integer not null default 0 check (racimos_semana_9 >= 0),
  racimos_semana_10 integer not null default 0 check (racimos_semana_10 >= 0),
  racimos_semana_11 integer not null default 0 check (racimos_semana_11 >= 0),
  racimos_semana_12 integer not null default 0 check (racimos_semana_12 >= 0),
  grado_semana_7 numeric,
  grado_semana_8 numeric,
  grado_semana_9 numeric,
  grado_semana_10 numeric,
  grado_semana_11 numeric,
  grado_semana_12 numeric,
  racimos_recusados integer not null default 0 check (racimos_recusados >= 0),
  promedio_manos numeric check (promedio_manos >= 0),
  canastillas numeric not null default 0 check (canastillas >= 0),
  fruta_no_vendida numeric not null default 0 check (fruta_no_vendida >= 0),
  notas text,
  created_at timestamptz not null default now()
);

create index producciones_user_fecha_idx
  on public.producciones (user_id, fecha desc);

alter table public.producciones enable row level security;

-- Un operador no puede crear un segundo registro para la misma finca y
-- fecha si ya existe uno (debe editar el existente); el administrador no
-- tiene esta restricción.
create or replace function public.existe_produccion_mismo_dia(p_finca text, p_fecha date)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.producciones
    where finca = p_finca and fecha = p_fecha
  );
$$;

create policy "Ver producciones según rol"
  on public.producciones for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Insertar producciones según rol"
  on public.producciones for insert
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or (
        finca = any (public.fincas_escritura(auth.uid()))
        and not public.existe_produccion_mismo_dia(finca, fecha)
      )
    )
  );

create policy "Actualizar producciones según rol"
  on public.producciones for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

-- Eliminar registros (o sus líneas) queda reservado al administrador; los
-- operadores solo pueden editar lo ya ingresado.
create policy "Eliminar producciones según rol"
  on public.producciones for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Detalle: una fila por referencia dentro de un registro
-- ============================================================
create table public.produccion_items (
  id uuid primary key default gen_random_uuid(),
  produccion_id uuid not null references public.producciones (id) on delete cascade,
  referencia text not null references public.referencias (marca),
  cantidad_cajas integer not null check (cantidad_cajas > 0),
  peso_neto_kg numeric not null check (peso_neto_kg >= 0),
  cajas_20kg numeric not null check (cajas_20kg >= 0),
  cajas_rechazadas integer not null default 0 check (cajas_rechazadas >= 0),
  motivo_rechazo text,
  created_at timestamptz not null default now()
);

create index produccion_items_produccion_idx
  on public.produccion_items (produccion_id);

alter table public.produccion_items enable row level security;

create policy "Ver items según rol"
  on public.produccion_items for select
  using (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar items según rol"
  on public.produccion_items for insert
  with check (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar items según rol"
  on public.produccion_items for update
  using (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar items según rol"
  on public.produccion_items for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Transporte: llegadas/salidas de camiones o contenedores por registro
-- ============================================================
create table public.transportes (
  id uuid primary key default gen_random_uuid(),
  produccion_id uuid not null references public.producciones (id) on delete cascade,
  tipo text not null check (tipo in ('Contenedor', 'Camión')),
  hora_llegada time,
  hora_salida time,
  placa text,
  sello text,
  numero_contenedor text,
  created_at timestamptz not null default now()
);

create index transportes_produccion_idx
  on public.transportes (produccion_id);

alter table public.transportes enable row level security;

create policy "Ver transportes según rol"
  on public.transportes for select
  using (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar transportes según rol"
  on public.transportes for insert
  with check (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar transportes según rol"
  on public.transportes for update
  using (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.producciones p
    where p.id = produccion_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar transportes según rol"
  on public.transportes for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Venta de canastillas: las canastillas producidas se venden a
-- terceros (o se obsequian al personal operativo); se registra cada
-- salida con la foto de la factura de entrega, para comparar contra
-- lo producido.
-- ============================================================
create table public.ventas_canastillas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  semana integer not null check (semana between 1 and 53),
  cantidad integer not null default 0 check (cantidad >= 0),
  cantidad_obsequio integer not null default 0 check (cantidad_obsequio >= 0),
  -- Aparte de las producidas en proceso; no se descuenta del acumulado
  -- disponible, solo se informa (misma factura de la venta normal).
  cantidad_repique integer not null default 0 check (cantidad_repique >= 0),
  -- Nula hasta que se adjunte la factura (puede quedar pendiente y
  -- completarse después, incluso por un operario).
  factura_path text,
  -- Quién entrega y quién recibe, para la factura generada dentro de la
  -- app (se muestran junto a las firmas digitales en la imagen).
  entregado_por text,
  recibido_por text,
  notas text,
  created_at timestamptz not null default now(),
  check (cantidad > 0 or cantidad_obsequio > 0 or cantidad_repique > 0)
);

create index ventas_canastillas_finca_fecha_idx
  on public.ventas_canastillas (finca, fecha desc);

alter table public.ventas_canastillas enable row level security;

create policy "Ver ventas de canastillas según rol"
  on public.ventas_canastillas for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Insertar ventas de canastillas según rol"
  on public.ventas_canastillas for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

-- El admin puede editar cualquier venta; un operario solo puede completar
-- una venta suya que todavía no tiene factura (ver el trigger de abajo,
-- que además le impide cambiar cualquier otro dato de esa venta).
create policy "Actualizar ventas de canastillas según rol"
  on public.ventas_canastillas for update
  using (
    public.es_admin(auth.uid())
    or (finca = any (public.fincas_escritura(auth.uid())) and factura_path is null)
  )
  with check (
    public.es_admin(auth.uid())
    or finca = any (public.fincas_escritura(auth.uid()))
  );

create policy "Solo el admin elimina ventas de canastillas"
  on public.ventas_canastillas for delete
  using (public.es_admin(auth.uid()));

create or replace function public.solo_completa_factura_canastilla()
returns trigger as $$
begin
  if public.es_admin(auth.uid()) then
    return new;
  end if;

  if old.factura_path is not null then
    raise exception 'Solo un administrador puede modificar una venta que ya tiene factura.';
  end if;

  if new.finca <> old.finca or new.fecha <> old.fecha or new.semana <> old.semana
     or new.cantidad <> old.cantidad or new.cantidad_obsequio <> old.cantidad_obsequio
     or new.cantidad_repique <> old.cantidad_repique
     or new.notas is distinct from old.notas
     or new.user_id <> old.user_id then
    raise exception 'Un operario solo puede adjuntar la factura pendiente, no modificar la venta.';
  end if;

  if new.factura_path is null then
    raise exception 'Debes adjuntar una factura.';
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

create trigger trg_solo_completa_factura_canastilla
  before update on public.ventas_canastillas
  for each row execute function public.solo_completa_factura_canastilla();

-- Fotos de las facturas de entrega (bucket privado de Storage, organizado
-- como "<finca>/<archivo>" para poder filtrar el acceso por finca).
insert into storage.buckets (id, name, public)
values ('facturas-canastillas', 'facturas-canastillas', false)
on conflict (id) do nothing;

create policy "Ver facturas de canastillas según rol"
  on storage.objects for select
  using (
    bucket_id = 'facturas-canastillas'
    and (public.es_admin(auth.uid()) or (storage.foldername(name))[1] = any (public.fincas_de(auth.uid())))
  );

create policy "Subir facturas de canastillas según rol"
  on storage.objects for insert
  with check (
    bucket_id = 'facturas-canastillas'
    and (public.es_admin(auth.uid()) or (storage.foldername(name))[1] = any (public.fincas_escritura(auth.uid())))
  );

-- Necesaria para que la cola de sincronización sin conexión pueda
-- reintentar una subida con el mismo nombre de archivo (upsert) tras un
-- corte de conexión a medio subir.
create policy "Actualizar facturas de canastillas según rol"
  on storage.objects for update
  using (
    bucket_id = 'facturas-canastillas'
    and (public.es_admin(auth.uid()) or (storage.foldername(name))[1] = any (public.fincas_escritura(auth.uid())))
  )
  with check (
    bucket_id = 'facturas-canastillas'
    and (public.es_admin(auth.uid()) or (storage.foldername(name))[1] = any (public.fincas_escritura(auth.uid())))
  );

create policy "Solo el admin elimina facturas de canastillas"
  on storage.objects for delete
  using (bucket_id = 'facturas-canastillas' and public.es_admin(auth.uid()));

-- ============================================================
-- Plan semanal por finca: metas de cajas por referencia
-- ============================================================
create table public.planes_semana (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  finca text not null,
  created_at timestamptz not null default now(),
  unique (user_id, anio, semana, finca)
);

alter table public.planes_semana enable row level security;

create policy "Ver planes según rol"
  on public.planes_semana for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Crear planes según rol"
  on public.planes_semana for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Actualizar planes según rol"
  on public.planes_semana for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar planes según rol"
  on public.planes_semana for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

-- ============================================================
-- Detalle del plan: cajas meta por referencia
-- ============================================================
create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.planes_semana (id) on delete cascade,
  referencia text not null references public.referencias (marca),
  pallets_plan numeric not null check (pallets_plan >= 0),
  cajas_plan integer not null check (cajas_plan >= 0),
  cajas_20kg_plan numeric not null check (cajas_20kg_plan >= 0),
  created_at timestamptz not null default now(),
  unique (plan_id, referencia)
);

create index plan_items_plan_idx
  on public.plan_items (plan_id);

alter table public.plan_items enable row level security;

create policy "Ver items de plan según rol"
  on public.plan_items for select
  using (exists (
    select 1 from public.planes_semana p
    where p.id = plan_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar items de plan según rol"
  on public.plan_items for insert
  with check (exists (
    select 1 from public.planes_semana p
    where p.id = plan_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar items de plan según rol"
  on public.plan_items for update
  using (exists (
    select 1 from public.planes_semana p
    where p.id = plan_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.planes_semana p
    where p.id = plan_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar items de plan según rol"
  on public.plan_items for delete
  using (exists (
    select 1 from public.planes_semana p
    where p.id = plan_id
      and (public.es_admin(auth.uid()) or p.finca = any (public.fincas_escritura(auth.uid())))
  ));

-- ============================================================
-- Embolses: lotes por finca y el conteo semanal de racimos embolsados
-- por lote, marcados en el campo con una cinta cuyo color indica la
-- semana de embolse (y por lo tanto su límite de cosecha, 12 semanas
-- después).
-- ============================================================
create table public.lotes (
  id uuid primary key default gen_random_uuid(),
  finca text not null references public.fincas (nombre),
  nombre text not null,
  hectareas numeric,
  created_at timestamptz not null default now(),
  unique (finca, nombre)
);

alter table public.lotes enable row level security;

create policy "Ver lotes según rol"
  on public.lotes for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Solo el admin administra lotes"
  on public.lotes for all
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create table public.embolses (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  anio integer not null,
  -- 53 porque algunos años ISO tienen una semana 53; el "año de embolses"
  -- siempre arranca en la semana 42 del año calendario anterior.
  semana integer not null check (semana between 1 and 53),
  cantidad integer not null default 0 check (cantidad >= 0),
  -- Captura detallada de "Registro de embolse" (1ra/2da vuelta + debunching);
  -- cantidad = primera_vuelta + segunda_vuelta cuando se carga desde ahí.
  primera_vuelta integer,
  segunda_vuelta integer,
  debunching integer,
  -- Captura día a día: lunes-miércoles arman primera_vuelta y jueves-sábado
  -- arman segunda_vuelta (se recalculan en la app a partir de estas).
  lunes integer,
  martes integer,
  miercoles integer,
  jueves integer,
  viernes integer,
  sabado integer,
  created_at timestamptz not null default now(),
  unique (lote_id, anio, semana)
);

create index embolses_lote_idx on public.embolses (lote_id);

alter table public.embolses enable row level security;

create policy "Ver embolses según rol"
  on public.embolses for select
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = embolses.lote_id and l.finca = any (public.fincas_de(auth.uid()))
    )
  );

-- El admin o el operario de la finca del lote puede registrar/corregir el
-- conteo semanal (upsert); no hay policy de delete para operario — corregir
-- un número es volver a guardar esa celda con el valor correcto.
create policy "Registrar embolses según rol"
  on public.embolses for insert
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = embolses.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Corregir embolses según rol"
  on public.embolses for update
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = embolses.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  )
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = embolses.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Solo el admin elimina embolses"
  on public.embolses for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Repiques: racimos ya embolsados que se descartan antes de cosecha
-- (viento, lluvia, problemas fisiológicos). Se registran por lote, por la
-- semana en que se reporta el repique, y por la edad en semanas que tenían
-- los racimos en ese momento — lo que identifica a qué semana de embolse
-- (y color de cinta) pertenecían. Cada semana de reporte guarda su propia
-- fila (como cualquier otra celda editable de la app: se corrige volviendo
-- a guardar esa misma celda), para poder ver exactamente qué se registró
-- en cada semana y dejar en blanco una semana nueva sin perder de vista lo
-- ya reportado antes. El inventario neto se calcula en la app sumando todo
-- lo repicado de una misma semana de embolse (sin importar en qué semana
-- de reporte se fue registrando) y restándolo de "embolses" — nunca se
-- modifica ese conteo original, que sigue siendo el reporte histórico de
-- lo realmente embolsado.
-- ============================================================
create table public.repiques (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  anio_reporte integer not null,
  semana_reporte integer not null check (semana_reporte between 1 and 53),
  anio_embolse integer not null,
  semana_embolse integer not null check (semana_embolse between 1 and 53),
  edad_semanas integer not null check (edad_semanas between 0 and 53),
  cantidad integer not null default 0 check (cantidad >= 0),
  created_at timestamptz not null default now(),
  unique (lote_id, anio_reporte, semana_reporte, edad_semanas)
);

create index repiques_lote_idx on public.repiques (lote_id);

alter table public.repiques enable row level security;

create policy "Ver repiques según rol"
  on public.repiques for select
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = repiques.lote_id and l.finca = any (public.fincas_de(auth.uid()))
    )
  );

create policy "Registrar repiques según rol"
  on public.repiques for insert
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = repiques.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Corregir repiques según rol"
  on public.repiques for update
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = repiques.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  )
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = repiques.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Solo el admin elimina repiques"
  on public.repiques for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- Censo de plantas (paridas / sin parir) por lote, reportado junto con el
-- repique semanal en "Registro de repique". A diferencia de "repiques" (que
-- es por edad de racimo embolsado), esto es un conteo de plantas de la
-- semana en curso, no ligado a ninguna semana de embolse pasada.
-- ============================================================
create table public.censo_plantas (
  id uuid primary key default gen_random_uuid(),
  lote_id uuid not null references public.lotes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  paridas integer not null default 0 check (paridas >= 0),
  sin_parir integer not null default 0 check (sin_parir >= 0),
  -- Racimos repicados cuya edad/color de cinta no se pudo identificar en
  -- campo; conceptualmente es un conteo de racimos, no de plantas, pero se
  -- reporta junto a paridas/sin_parir en la misma planilla semanal por lote.
  sin_identificar integer not null default 0 check (sin_identificar >= 0),
  created_at timestamptz not null default now(),
  unique (lote_id, anio, semana)
);

create index censo_plantas_lote_idx on public.censo_plantas (lote_id);

alter table public.censo_plantas enable row level security;

create policy "Ver censo de plantas según rol"
  on public.censo_plantas for select
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = censo_plantas.lote_id and l.finca = any (public.fincas_de(auth.uid()))
    )
  );

create policy "Registrar censo de plantas según rol"
  on public.censo_plantas for insert
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = censo_plantas.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Corregir censo de plantas según rol"
  on public.censo_plantas for update
  using (
    public.es_admin(auth.uid())
    or exists (
      select 1 from public.lotes l
      where l.id = censo_plantas.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
    )
  )
  with check (
    auth.uid() = user_id
    and (
      public.es_admin(auth.uid())
      or exists (
        select 1 from public.lotes l
        where l.id = censo_plantas.lote_id and l.finca = any (public.fincas_escritura(auth.uid()))
      )
    )
  );

create policy "Solo el admin elimina censo de plantas"
  on public.censo_plantas for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- "Evaluación de banda": seguimiento de defectos de empacadora por finca y
-- día, agrupados igual que el formato en papel que ya usan las fincas
-- (AMBIENTE, COSECHA, CULTIVO, EMPAQUE, ENFERMEDAD, ANIMAL), cada uno con su
-- propia lista de defectos. El operario cuenta cuántos dedos presentan cada
-- defecto, y aparte ingresa la merma real de finca de ese día (dato externo,
-- no calculado por la app) para que la app reparta esa merma entre los
-- grupos según el peso de cada uno dentro de lo evaluado.
-- ============================================================
-- No es un registro histórico: es solo informativa para el día en curso
-- (una finca puede guardar varias evaluaciones el mismo día, al menos 3
-- durante el proceso). La propia app purga lo de días anteriores de esa
-- finca cada vez que se guarda una nueva, por eso el borrado no queda
-- reservado al admin.
create table public.evaluaciones_banda (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  semana integer not null check (semana between 1 and 53),
  merma_finca numeric check (merma_finca >= 0 and merma_finca <= 100),
  created_at timestamptz not null default now()
);

create index evaluaciones_banda_finca_fecha_idx
  on public.evaluaciones_banda (finca, fecha desc);

alter table public.evaluaciones_banda enable row level security;

create policy "Ver evaluaciones de banda según rol"
  on public.evaluaciones_banda for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Insertar evaluaciones de banda según rol"
  on public.evaluaciones_banda for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Actualizar evaluaciones de banda según rol"
  on public.evaluaciones_banda for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar evaluaciones de banda según rol"
  on public.evaluaciones_banda for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create table public.evaluacion_banda_items (
  id uuid primary key default gen_random_uuid(),
  evaluacion_id uuid not null references public.evaluaciones_banda (id) on delete cascade,
  grupo text not null,
  defecto text not null,
  cantidad integer not null check (cantidad > 0),
  created_at timestamptz not null default now(),
  unique (evaluacion_id, grupo, defecto)
);

create index evaluacion_banda_items_evaluacion_idx
  on public.evaluacion_banda_items (evaluacion_id);

alter table public.evaluacion_banda_items enable row level security;

create policy "Ver items de evaluación de banda según rol"
  on public.evaluacion_banda_items for select
  using (exists (
    select 1 from public.evaluaciones_banda e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar items de evaluación de banda según rol"
  on public.evaluacion_banda_items for insert
  with check (exists (
    select 1 from public.evaluaciones_banda e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar items de evaluación de banda según rol"
  on public.evaluacion_banda_items for update
  using (exists (
    select 1 from public.evaluaciones_banda e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.evaluaciones_banda e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar items de evaluación de banda según rol"
  on public.evaluacion_banda_items for delete
  using (exists (
    select 1 from public.evaluaciones_banda e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

-- ============================================================
-- "Perfil de racimo y merma": muestreo de 10 racimos por evaluación, con
-- mediciones de peso/grado por racimo y conteo de defectos agrupados igual
-- que el formulario en papel que ya usan las fincas (Cosecha, Cultivo,
-- Empacadora, Ambiente, Animal, Enfermedad). Una finca puede guardar varias
-- evaluaciones el mismo día (mañana/tarde). A diferencia de "Evaluación de
-- banda", este sí es un historial permanente (no se purga solo).
-- ============================================================
create table public.perfil_racimo_evaluaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  semana integer not null check (semana between 1 and 53),
  created_at timestamptz not null default now()
);

create index perfil_racimo_evaluaciones_finca_fecha_idx
  on public.perfil_racimo_evaluaciones (finca, fecha desc);

alter table public.perfil_racimo_evaluaciones enable row level security;

create policy "Ver perfiles de racimo según rol"
  on public.perfil_racimo_evaluaciones for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Insertar perfiles de racimo según rol"
  on public.perfil_racimo_evaluaciones for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Actualizar perfiles de racimo según rol"
  on public.perfil_racimo_evaluaciones for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Eliminar perfiles de racimo según rol"
  on public.perfil_racimo_evaluaciones for delete
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

-- ============================================================
-- Mediciones por cada uno de los 10 racimos de la muestra
-- ============================================================
create table public.perfil_racimo_muestras (
  id uuid primary key default gen_random_uuid(),
  evaluacion_id uuid not null references public.perfil_racimo_evaluaciones (id) on delete cascade,
  numero_muestra integer not null check (numero_muestra between 1 and 10),
  hora text,
  lote text,
  no_racimo text,
  cinta text check (cinta is null or cinta in ('BLANCA', 'AZUL', 'ROJA', 'CAFE', 'NEGRA', 'NARANJA', 'VERDE', 'AMARILLA')),
  edad_cinta text,
  grado_sudbasal numeric,
  grado_apical numeric,
  no_manos numeric,
  largo_apical numeric,
  -- A, B, C, D del formulario; E, F, G, H, I se calculan en la app, no se
  -- guardan (se recalculan solas a partir de estas cuatro).
  peso_fruta_premium numeric check (peso_fruta_premium >= 0),
  peso_fruta_corta numeric check (peso_fruta_corta >= 0),
  peso_merma numeric check (peso_merma >= 0),
  vastago_corona numeric check (vastago_corona >= 0),
  created_at timestamptz not null default now(),
  unique (evaluacion_id, numero_muestra)
);

create index perfil_racimo_muestras_evaluacion_idx
  on public.perfil_racimo_muestras (evaluacion_id);

alter table public.perfil_racimo_muestras enable row level security;

create policy "Ver muestras de perfil de racimo según rol"
  on public.perfil_racimo_muestras for select
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar muestras de perfil de racimo según rol"
  on public.perfil_racimo_muestras for insert
  with check (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar muestras de perfil de racimo según rol"
  on public.perfil_racimo_muestras for update
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar muestras de perfil de racimo según rol"
  on public.perfil_racimo_muestras for delete
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

-- ============================================================
-- Conteo de defectos por racimo, agrupados igual que el papel
-- ============================================================
create table public.perfil_racimo_defectos (
  id uuid primary key default gen_random_uuid(),
  evaluacion_id uuid not null references public.perfil_racimo_evaluaciones (id) on delete cascade,
  numero_muestra integer not null check (numero_muestra between 1 and 10),
  grupo text not null,
  defecto text not null,
  -- Se registra en peso (decimales), no en cantidad entera.
  cantidad numeric not null check (cantidad > 0),
  created_at timestamptz not null default now(),
  unique (evaluacion_id, numero_muestra, grupo, defecto)
);

create index perfil_racimo_defectos_evaluacion_idx
  on public.perfil_racimo_defectos (evaluacion_id);

alter table public.perfil_racimo_defectos enable row level security;

create policy "Ver defectos de perfil de racimo según rol"
  on public.perfil_racimo_defectos for select
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_de(auth.uid())))
  ));

create policy "Insertar defectos de perfil de racimo según rol"
  on public.perfil_racimo_defectos for insert
  with check (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Actualizar defectos de perfil de racimo según rol"
  on public.perfil_racimo_defectos for update
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ))
  with check (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

create policy "Eliminar defectos de perfil de racimo según rol"
  on public.perfil_racimo_defectos for delete
  using (exists (
    select 1 from public.perfil_racimo_evaluaciones e
    where e.id = evaluacion_id
      and (public.es_admin(auth.uid()) or e.finca = any (public.fincas_escritura(auth.uid())))
  ));

-- ============================================================
-- Escalera de producción: proyecta, a partir del embolse semanal, en qué
-- semana futura se va a cosechar cada cohorte y cuántos racimos va a
-- rendir (misma lógica que ya manejan en Excel, ahora viva en la app).
--
-- cosecha_por_edad: solo semilla histórica (importada del Excel, de antes
-- de que esta app existiera) de racimos cosechados por edad (7 a 13
-- semanas desde el embolse). NO tiene formulario propio: el dato real, de
-- ahí en adelante, ya se toma de producciones.racimos_semana_7..12 (el
-- formulario diario de "Registrar"), cruzado contra su semana de embolse
-- — por eso no hace falta pedirle a nadie que lo digite dos veces.
-- ============================================================
create table public.cosecha_por_edad (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  -- 7 a 13: unión del rango del formulario diario de Registrar (7-12,
  -- racimos_semana_X en producciones) y del histórico importado del Excel (8-13).
  edad_semanas integer not null check (edad_semanas between 7 and 13),
  -- numeric (no integer): el histórico importado del Excel trae al menos
  -- un valor con decimales.
  racimos numeric not null default 0 check (racimos >= 0),
  created_at timestamptz not null default now(),
  unique (finca, anio, semana, edad_semanas)
);

create index cosecha_por_edad_finca_idx on public.cosecha_por_edad (finca, anio, semana);

alter table public.cosecha_por_edad enable row level security;

create policy "Ver cosecha por edad según rol"
  on public.cosecha_por_edad for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Registrar cosecha por edad según rol"
  on public.cosecha_por_edad for insert
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Corregir cosecha por edad según rol"
  on public.cosecha_por_edad for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (
    auth.uid() = user_id
    and (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  );

create policy "Solo el admin elimina cosecha por edad"
  on public.cosecha_por_edad for delete
  using (public.es_admin(auth.uid()));

-- ============================================================
-- escalera_embolse_historico: semilla histórica de embolse real por finca
-- (no por lote: antes del arranque de "embolses" en la app no hay ese
-- desglose). Solo se llena una vez con el script de importación del
-- Excel, corriendo con la service role key — no tiene policy de
-- insert/update para operarios ni admins, solo lectura.
-- ============================================================
create table public.escalera_embolse_historico (
  finca text not null references public.fincas (nombre),
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  hectareas numeric,
  bell_por_ha numeric,
  emb_real numeric,
  created_at timestamptz not null default now(),
  primary key (finca, anio, semana)
);

alter table public.escalera_embolse_historico enable row level security;

create policy "Ver historico de embolse según rol"
  on public.escalera_embolse_historico for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

-- El administrador también puede insertar/corregir estas filas desde el
-- panel de "Importar Excel" dentro de la app, con su propia sesión.
create policy "Solo el admin crea historico de embolse"
  on public.escalera_embolse_historico for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin corrige historico de embolse"
  on public.escalera_embolse_historico for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

-- Permite al administrador "modelar" a mano el % de racimos por edad (y
-- por lo tanto el recobro) que usa la escalera para proyectar, en vez de
-- depender siempre del cálculo automático (última cohorte de embolse ya
-- completa). Si una finca tiene filas aquí, la escalera las usa tal cual;
-- si no tiene ninguna, sigue usando el cálculo automático de siempre.
create table public.escalera_modelo_edad (
  finca text not null references public.fincas (nombre),
  edad_semanas integer not null check (edad_semanas between 7 and 13),
  -- % del embolse (no normalizado a 1 entre las 7 edades): la suma de las
  -- 7 filas de una finca es su recobro total modelado.
  porcentaje numeric not null check (porcentaje >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (finca, edad_semanas)
);

alter table public.escalera_modelo_edad enable row level security;

create policy "Ver modelo de escalera según rol"
  on public.escalera_modelo_edad for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Solo el admin crea el modelo de escalera"
  on public.escalera_modelo_edad for insert
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin corrige el modelo de escalera"
  on public.escalera_modelo_edad for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin elimina el modelo de escalera"
  on public.escalera_modelo_edad for delete
  using (public.es_admin(auth.uid()));

-- Plan diario de transporte: el administrador asigna qué unidades (flota
-- fija, numeradas) van a cuál finca cada día, y el operario de esa finca
-- registra la llegada (camión o contenedor, con sus propios campos) cuando
-- la unidad llega de verdad. Nace con los campos de registro en null (igual
-- que ventas_canastillas con factura_path) y el operario los llena después.
create table public.transporte_unidades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  numero_unidad integer not null check (numero_unidad >= 1),
  tipo text check (tipo in ('Contenedor', 'Camión')),
  -- El administrador ya la decide al asignar la unidad (cuántos pallets va
  -- a cargar), para planear con anticipación cuánta fruta preparar.
  cantidad_pallets integer check (cantidad_pallets is null or cantidad_pallets >= 0),
  placa text,
  numero_contenedor text,
  sello_entrada text,
  sello_salida text,
  hora_llegada time,
  hora_salida time,
  -- Apuntes libres de la finca al momento de la llegada/salida (novedades).
  observaciones text,
  created_at timestamptz not null default now()
  -- Sin unique: una misma unidad SÍ puede ir más de una vez a la misma
  -- finca el mismo día (pocas veces, pero pasa — un camión hace dos
  -- recorridos), y también puede ir a otras fincas ese mismo día.
);

create index transporte_unidades_finca_fecha_idx on public.transporte_unidades (finca, fecha desc);

alter table public.transporte_unidades enable row level security;

create policy "Ver transporte según rol"
  on public.transporte_unidades for select
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_de(auth.uid())));

create policy "Solo el admin crea el plan de transporte"
  on public.transporte_unidades for insert
  with check (auth.uid() = user_id and public.es_admin(auth.uid()));

create policy "Registrar llegada de transporte según rol"
  on public.transporte_unidades for update
  using (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())))
  with check (public.es_admin(auth.uid()) or finca = any (public.fincas_escritura(auth.uid())));

create policy "Solo el admin elimina el plan de transporte"
  on public.transporte_unidades for delete
  using (public.es_admin(auth.uid()));

-- Plan día a día (pedido real que cada finca va a despachar un día dado),
-- complemento del plan semanal (planes_semana/plan_items) — mismo patrón
-- encabezado+items, pero con fecha en vez de semana/año. Alimentado a mano
-- o importando el Excel semanal de "Alineación de Cajas" (aviso de corte).
-- Solo para administrador: ningún operario necesita verlo.
create table public.planes_dia (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null,
  finca text not null references public.fincas (nombre),
  created_at timestamptz not null default now(),
  unique (finca, fecha)
);

create table public.plan_dia_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.planes_dia (id) on delete cascade,
  referencia text not null references public.referencias (marca),
  pallets_plan numeric not null check (pallets_plan >= 0),
  cajas_plan integer not null check (cajas_plan >= 0),
  created_at timestamptz not null default now(),
  unique (plan_id, referencia)
);

create index plan_dia_items_plan_idx on public.plan_dia_items (plan_id);

alter table public.planes_dia enable row level security;
alter table public.plan_dia_items enable row level security;

create policy "Solo el admin ve el plan diario"
  on public.planes_dia for select
  using (public.es_admin(auth.uid()));

create policy "Solo el admin crea el plan diario"
  on public.planes_dia for insert
  with check (auth.uid() = user_id and public.es_admin(auth.uid()));

create policy "Solo el admin corrige el plan diario"
  on public.planes_dia for update
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

create policy "Solo el admin elimina el plan diario"
  on public.planes_dia for delete
  using (public.es_admin(auth.uid()));

create policy "Solo el admin ve los items del plan diario"
  on public.plan_dia_items for select
  using (exists (select 1 from public.planes_dia p where p.id = plan_id and public.es_admin(auth.uid())));

create policy "Solo el admin crea items del plan diario"
  on public.plan_dia_items for insert
  with check (exists (select 1 from public.planes_dia p where p.id = plan_id and public.es_admin(auth.uid())));

create policy "Solo el admin corrige items del plan diario"
  on public.plan_dia_items for update
  using (exists (select 1 from public.planes_dia p where p.id = plan_id and public.es_admin(auth.uid())))
  with check (exists (select 1 from public.planes_dia p where p.id = plan_id and public.es_admin(auth.uid())));

create policy "Solo el admin elimina items del plan diario"
  on public.plan_dia_items for delete
  using (exists (select 1 from public.planes_dia p where p.id = plan_id and public.es_admin(auth.uid())));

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
  -- Cuadrilla que trajo el viaje (ver barcadilla_cuadrilla.numero_cuadrilla)
  -- — nulo si ese día no se armaron cuadrillas.
  numero_cuadrilla integer,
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

-- Cuadrilla del día en Control de barcadilla: quién integra el equipo
-- (puyero, garrucheros), para armar antes de empezar a registrar viajes.
-- No tiene relación (FK) con barcadilla_viajes.garruchero — ese sigue
-- siendo texto libre; esta tabla solo alimenta el desplegable con los
-- nombres ya digitados ese día, para no repetirlos a mano en cada viaje.
-- numero_cuadrilla: varias fincas trabajan con más de una cuadrilla el
-- mismo día, numeradas (1, 2, ...) a medida que se van agregando.
create table public.barcadilla_cuadrilla (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  finca text not null references public.fincas (nombre),
  fecha date not null,
  numero_cuadrilla integer not null,
  nombre text not null,
  rol text not null check (rol in ('Puyero', 'Garruchero')),
  created_at timestamptz not null default now(),
  unique (finca, fecha, numero_cuadrilla, nombre)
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

-- ============================================================
-- Presupuesto semanal del grupo (no por finca): racimos a cosechar y
-- cajas de 18,6/20kg, importado desde el Excel de presupuesto anual.
-- ============================================================
create table public.presupuestos_semana (
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  finca text not null default 'TOTAL',
  racimos_presupuestados numeric,
  cajas_20kg_presupuestadas numeric,
  cajas_ha_presupuestadas numeric,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (anio, semana, finca)
);

alter table public.presupuestos_semana enable row level security;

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

-- ============================================================
-- Rechazo semanal por finca (calidad y manejo), importado desde la hoja
-- "BD Producción Diaria" del Excel de producción diaria — la app todavía no
-- captura este rechazo en ningún formulario, así que por ahora se importa
-- como agregado semanal (igual que presupuestos_semana), no por línea de
-- produccion_items.
-- ============================================================
create table public.rechazos_semana (
  anio integer not null,
  semana integer not null check (semana between 1 and 53),
  finca text not null default 'TOTAL',
  cajas_rechazadas_calidad numeric,
  cajas_rechazadas_manejo numeric,
  cajas_20kg_rechazadas numeric,
  cajas_20kg_rechazadas_calidad numeric,
  cajas_20kg_rechazadas_manejo numeric,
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

-- ============================================================
-- "Finalizó proceso semanal" de la pestaña Cumplimiento semanal (Plan): un
-- interruptor manual por finca+semana que solo marca el admin, no se infiere
-- de nada — por eso una sola política "for all" en vez de separar
-- select/insert/update como en el resto de tablas (nadie más la toca).
-- ============================================================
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

-- ============================================================
-- Planos/mapas (KMZ, KML o PDF/imagen escaneada) por finca — bucket
-- privado de Storage; solo admin sube/reemplaza/elimina, admin y
-- admin_lectura ven y descargan.
-- ============================================================
create table public.planos_finca (
  id uuid primary key default gen_random_uuid(),
  finca text not null,
  nombre text not null,
  storage_path text not null,
  creado_por uuid references auth.users (id),
  created_at timestamptz not null default now()
);

alter table public.planos_finca enable row level security;

create policy "Admin y admin_lectura ven planos"
  on public.planos_finca for select
  using (public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

create policy "Solo admin administra planos"
  on public.planos_finca for all
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

insert into storage.buckets (id, name, public)
values ('planos', 'planos', false)
on conflict (id) do nothing;

create policy "Admin y admin_lectura ven archivos de planos"
  on storage.objects for select
  using (bucket_id = 'planos' and (public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid())));

create policy "Solo admin sube archivos de planos"
  on storage.objects for insert
  with check (bucket_id = 'planos' and public.es_admin(auth.uid()));

create policy "Solo admin reemplaza archivos de planos"
  on storage.objects for update
  using (bucket_id = 'planos' and public.es_admin(auth.uid()))
  with check (bucket_id = 'planos' and public.es_admin(auth.uid()));

create policy "Solo admin elimina archivos de planos"
  on storage.objects for delete
  using (bucket_id = 'planos' and public.es_admin(auth.uid()));

-- ============================================================
-- Evaluación de labores por lote: el operario califica una labor
-- (Bien/Regular/Malo) mientras recorre los lotes; cada registro captura
-- su ubicación en ese momento. El catálogo de labores es editable desde
-- Catálogo (igual criterio que fincas/lotes/referencias).
-- ============================================================
create table public.labores_evaluacion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  orden integer not null default 0,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.labores_evaluacion enable row level security;

create policy "Usuarios autenticados leen labores"
  on public.labores_evaluacion for select
  using (auth.role() = 'authenticated');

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
  ('Enfunde', 8);

create table public.evaluaciones_labor (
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

create policy "Dueño o admin ve evaluaciones"
  on public.evaluaciones_labor for select
  using (auth.uid() = operario_id or public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

create policy "El dueño registra su evaluación"
  on public.evaluaciones_labor for insert
  with check (auth.uid() = operario_id and not public.es_admin_lectura(auth.uid()));

create policy "Solo admin elimina evaluaciones"
  on public.evaluaciones_labor for delete
  using (public.es_admin(auth.uid()));
