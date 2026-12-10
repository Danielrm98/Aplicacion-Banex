-- Cada viaje queda asociado a la cuadrilla que lo trajo (si ese día se
-- armaron cuadrillas) — así el desplegable de Garruchero se puede acotar a
-- los nombres de esa cuadrilla, y se puede llevar el conteo de racimos y
-- viajes por cuadrilla. Nullable: un día sin cuadrillas armadas sigue
-- funcionando igual que antes (garruchero libre, sin cuadrilla).
alter table public.barcadilla_viajes add column numero_cuadrilla integer;
