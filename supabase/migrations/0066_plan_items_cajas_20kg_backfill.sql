-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- Recalcula cajas_20kg_plan para las filas de plan_items que ya existían
-- antes de esa columna (0065): se habían quedado en 0 (el valor por
-- defecto con el que se rellenó esa migración), porque esta sola migración
-- no las toca si no se vuelven a guardar desde la app.

update public.plan_items pi
set cajas_20kg_plan = round((pi.pallets_plan * r.cajas_pallet * r.factor_conversion)::numeric, 2)
from public.referencias r
where r.marca = pi.referencia;
