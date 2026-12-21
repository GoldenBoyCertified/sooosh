import { redirect } from "next/navigation"

/** Las alertas viven ahora en «Avisos» (21-dic-2026). Esta dirección antigua llevaba a un 404; ahora lleva a donde están. */
export default function AlertasPage() {
  redirect("/ofertas?tab=avisos")
}
