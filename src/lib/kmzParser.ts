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
