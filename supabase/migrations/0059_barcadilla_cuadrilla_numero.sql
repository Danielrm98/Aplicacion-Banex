-- Varias fincas trabajan con más de una cuadrilla el mismo día — se
-- enumeran (Cuadrilla 1, Cuadrilla 2, ...) a medida que se van agregando,
-- en vez de mezclar a todo el mundo en una sola lista.
alter table public.barcadilla_cuadrilla add column numero_cuadrilla integer not null default 1;
alter table public.barcadilla_cuadrilla alter column numero_cuadrilla drop default;

alter table public.barcadilla_cuadrilla drop constraint barcadilla_cuadrilla_finca_fecha_nombre_key;
alter table public.barcadilla_cuadrilla
  add constraint barcadilla_cuadrilla_finca_fecha_numero_nombre_key unique (finca, fecha, numero_cuadrilla, nombre);
