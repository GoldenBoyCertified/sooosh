import { redirect } from "next/navigation"

/** «Mis ofertas» ahora es «Guardados» (22-dic-2026, decisión de Juan): un solo lugar para tus ofertas, categorías y notas. Los avisos y enlaces viejos llegan aquí y siguen funcionando. */
export default function MisOfertasPage() {
  redirect("/ofertas?tab=guardados")
}
