import JSZip from 'jszip'
import { kml } from '@tmcw/togeojson'

async function textoKmlDesdeBlob(blob: Blob): Promise<string> {
  try {
    const zip = await JSZip.loadAsync(blob)
    const entrada = Object.values(zip.files).find((f) => !f.dir && f.name.toLowerCase().endsWith('.kml'))
    if (entrada) return entrada.async('text')
  } catch {
    // No es un .zip válido: se asume que el archivo ya es un .kml plano.
  }
  return blob.text()
}

export async function kmzOKmlAGeoJson(blob: Blob): Promise<GeoJSON.FeatureCollection> {
  const texto = await textoKmlDesdeBlob(blob)
  const xml = new DOMParser().parseFromString(texto, 'text/xml')
  const error = xml.querySelector('parsererror')
  if (error) throw new Error('El archivo no tiene un KML válido adentro.')
  return kml(xml) as GeoJSON.FeatureCollection
}

/** Junta en una sola colección los GeoJSON de varios archivos (ej. un KMZ
 * por lote), marcando cada feature con `__lote` (el nombre con el que se
 * subió ese archivo) para poder distinguirlos y etiquetarlos en el mapa,
 * sin importar si el KML trae o no su propio `name` interno. */
export function combinarFeatureCollections(
  colecciones: { etiqueta: string; geojson: GeoJSON.FeatureCollection }[],
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const { etiqueta, geojson } of colecciones) {
    for (const feature of geojson.features) {
      features.push({ ...feature, properties: { ...feature.properties, __lote: etiqueta } })
    }
  }
  return { type: 'FeatureCollection', features }
}
