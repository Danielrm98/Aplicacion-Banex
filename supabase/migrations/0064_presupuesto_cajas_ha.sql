-- Cajas de 18,6/20kg presupuestadas por hectárea (columna AD del Excel de
-- presupuesto, = cajas presupuestadas ÷ hectáreas en producción de ese
-- archivo). Alimenta "Cumplimiento a cierre de año (cajas/ha)" en Inicio,
-- comparado contra cajas reales ÷ hectáreas de Catálogo → Fincas.
alter table public.presupuestos_semana
  add column cajas_ha_presupuestadas numeric;
