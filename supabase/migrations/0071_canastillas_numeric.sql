-- "Canastillas" y "fruta no vendida" ahora se digitan en kilos en Registrar
-- (la cantidad de canastillas se calcula sola, dividiendo entre 19 kg), así
-- que el valor guardado puede quedar con decimales en vez de ser siempre un
-- número entero de canastillas.
alter table public.producciones
  alter column canastillas type numeric using canastillas::numeric,
  alter column canastillas set default 0;

alter table public.producciones
  alter column fruta_no_vendida type numeric using fruta_no_vendida::numeric,
  alter column fruta_no_vendida set default 0;
