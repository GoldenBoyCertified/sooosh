import { redirect } from "next/navigation"

/** Las fuentes viven ahora como pestaña del buscador. */
export default function FuentesPage() {
  redirect("/ofertas?tab=fuentes")
}
