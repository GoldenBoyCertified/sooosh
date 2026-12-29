"use client"

import { PageLoader } from "@/components/common/page-loader"

const MESSAGES = ["Buscando entre las ofertas", "Revisando las fuentes más recientes", "Ordenando los resultados", "Preparando las tarjetas"]

/** Carga de la lista de ofertas: es el cargador de toda la app (`PageLoader`) con las frases de la búsqueda. */
export function SearchLoading() {
  return <PageLoader messages={MESSAGES} label="Avance de la búsqueda" />
}
