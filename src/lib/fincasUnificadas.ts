import { FINCAS_UNIFICADAS } from '../components/ProductionForm'

/** Las fincas "viejas" (ya unificadas, ver FINCAS_UNIFICADAS) cuyos datos
 * históricos deben sumarse junto con `finca` cuando `finca` es su destino
 * actual — p. ej. filtrar por FLORIDA debe incluir lo ya registrado bajo
 * LAS DELICIAS, y filtrar por LAS GOLONDRINAS debe incluir GOLONDRINA
 * NUEVA/VIEJA, sin importar si quedaron guardadas con el nombre viejo. */
export function fincasEquivalentes(finca: string): string[] {
  const viejas = Object.entries(FINCAS_UNIFICADAS)
    .filter(([, v]) => v.destino === finca)
    .map(([nombreViejo]) => nombreViejo)
  return [finca, ...viejas]
}

/** Es uno de los nombres viejos ya unificados (GOLONDRINA NUEVA, GOLONDRINA
 * VIEJA, LAS DELICIAS) — para ocultarlos como fincas propias en pantallas
 * que listan el catálogo completo (su producción histórica se sigue
 * contando, pero ya bajo el nombre destino, vía fincasEquivalentes). */
export function esFincaUnificadaVieja(finca: string): boolean {
  return finca in FINCAS_UNIFICADAS
}
