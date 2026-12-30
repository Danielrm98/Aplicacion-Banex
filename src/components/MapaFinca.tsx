import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface PuntoMapaFinca {
  lat: number
  lng: number
  color: string
  detalle: Record<string, string>
}

// Paleta para distinguir lotes cuando el mapa junta varios KMZ a la vez.
const PALETA_LOTES = [
  '#f59e0b',
  '#06b6d4',
  '#8b5cf6',
  '#ec4899',
  '#22c55e',
  '#f43f5e',
  '#3b82f6',
  '#eab308',
  '#14b8a6',
  '#a855f7',
]

/** Mismo lote (mismo `__lote`) siempre con el mismo color, aunque el mapa se
 * redibuje o el orden de los features cambie. */
function colorDeLote(etiqueta: string | undefined, indice: number): string {
  if (!etiqueta) return PALETA_LOTES[indice % PALETA_LOTES.length]
  let hash = 0
  for (let i = 0; i < etiqueta.length; i++) hash = (hash * 31 + etiqueta.charCodeAt(i)) | 0
  return PALETA_LOTES[Math.abs(hash) % PALETA_LOTES.length]
}

function popupDesdeDetalle(detalle: Record<string, string>): HTMLElement {
  const contenedor = document.createElement('div')
  contenedor.className = 'text-xs leading-relaxed'
  for (const [etiqueta, valor] of Object.entries(detalle)) {
    const fila = document.createElement('p')
    const fuerte = document.createElement('strong')
    fuerte.textContent = `${etiqueta}: `
    fila.appendChild(fuerte)
    fila.appendChild(document.createTextNode(valor))
    contenedor.appendChild(fila)
  }
  return contenedor
}

export default function MapaFinca({
  geojson,
  puntos,
}: {
  geojson: GeoJSON.FeatureCollection | null
  puntos: PuntoMapaFinca[]
}) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const mapaRef = useRef<L.Map | null>(null)

  useEffect(() => {
    if (!contenedorRef.current) return
    const mapa = L.map(contenedorRef.current)
    mapaRef.current = mapa

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Esri, Maxar, Earthstar Geographics',
      maxZoom: 20,
    }).addTo(mapa)

    mapa.setView([4.6, -74], 6)

    return () => {
      mapa.remove()
      mapaRef.current = null
    }
  }, [])

  useEffect(() => {
    const mapa = mapaRef.current
    if (!mapa) return

    const capas: L.Layer[] = []
    const bounds = L.latLngBounds([])

    if (geojson) {
      let indiceFeature = 0
      const capa = L.geoJSON(geojson, {
        style: (feature) => {
          const etiqueta = feature?.properties?.__lote as string | undefined
          const color = colorDeLote(etiqueta, indiceFeature++)
          return { color, weight: 2, fillColor: color, fillOpacity: 0.1 }
        },
        pointToLayer: (feature, latlng) => {
          const etiqueta = feature?.properties?.__lote as string | undefined
          const color = colorDeLote(etiqueta, indiceFeature++)
          return L.circleMarker(latlng, { radius: 6, color, weight: 2, fillOpacity: 0.6 })
        },
        onEachFeature: (feature, layer) => {
          const etiqueta = (feature.properties?.__lote ?? feature.properties?.name) as string | undefined
          if (etiqueta) layer.bindTooltip(etiqueta, { sticky: true, direction: 'center', className: 'text-xs' })
        },
      })
      capa.addTo(mapa)
      capas.push(capa)
      const limites = capa.getBounds()
      if (limites.isValid()) bounds.extend(limites)
    }

    // Traza el recorrido uniendo los puntos en el orden en que vienen (se
    // espera que quien llama ya los haya ordenado cronológicamente).
    if (puntos.length > 1) {
      const recorrido = L.polyline(
        puntos.map((p) => [p.lat, p.lng]),
        { color: '#2563eb', weight: 2, opacity: 0.7, dashArray: '6 6' },
      )
      recorrido.addTo(mapa)
      capas.push(recorrido)
    }

    for (const p of puntos) {
      const marcador = L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: p.color,
        fillOpacity: 1,
      })
      marcador.bindPopup(popupDesdeDetalle(p.detalle))
      marcador.addTo(mapa)
      capas.push(marcador)
      bounds.extend([p.lat, p.lng])
    }

    if (bounds.isValid()) {
      mapa.fitBounds(bounds, { padding: [30, 30] })
    }

    return () => {
      for (const capa of capas) mapa.removeLayer(capa)
    }
  }, [geojson, puntos])

  return <div ref={contenedorRef} className="h-[480px] w-full rounded-xl" />
}
