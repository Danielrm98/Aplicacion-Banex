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
