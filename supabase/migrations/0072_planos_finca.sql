-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- Agrega el menú "Planos": un archivador de mapas/KMZ (o PDF/imagen) por
-- finca. Los archivos se guardan en un bucket privado de Storage; solo un
-- admin puede subir/reemplazar/eliminar, admin y admin_lectura pueden
-- verlos y descargarlos (el operador no ve este menú en absoluto).

create table if not exists public.planos_finca (
  id uuid primary key default gen_random_uuid(),
  finca text not null,
  nombre text not null,
  storage_path text not null,
  creado_por uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.planos_finca enable row level security;

drop policy if exists "Admin y admin_lectura ven planos" on public.planos_finca;
create policy "Admin y admin_lectura ven planos"
  on public.planos_finca for select
  using (public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid()));

drop policy if exists "Solo admin administra planos" on public.planos_finca;
create policy "Solo admin administra planos"
  on public.planos_finca for all
  using (public.es_admin(auth.uid()))
  with check (public.es_admin(auth.uid()));

insert into storage.buckets (id, name, public)
values ('planos', 'planos', false)
on conflict (id) do nothing;

drop policy if exists "Admin y admin_lectura ven archivos de planos" on storage.objects;
create policy "Admin y admin_lectura ven archivos de planos"
  on storage.objects for select
  using (bucket_id = 'planos' and (public.es_admin(auth.uid()) or public.es_admin_lectura(auth.uid())));

drop policy if exists "Solo admin sube archivos de planos" on storage.objects;
create policy "Solo admin sube archivos de planos"
  on storage.objects for insert
  with check (bucket_id = 'planos' and public.es_admin(auth.uid()));

drop policy if exists "Solo admin reemplaza archivos de planos" on storage.objects;
create policy "Solo admin reemplaza archivos de planos"
  on storage.objects for update
  using (bucket_id = 'planos' and public.es_admin(auth.uid()))
  with check (bucket_id = 'planos' and public.es_admin(auth.uid()));

drop policy if exists "Solo admin elimina archivos de planos" on storage.objects;
create policy "Solo admin elimina archivos de planos"
  on storage.objects for delete
  using (bucket_id = 'planos' and public.es_admin(auth.uid()));
