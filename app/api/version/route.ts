import { connection, NextResponse } from "next/server"

/** Qué versión de la app está publicada ahora (el commit del despliegue; «dev» en local). La app abierta la compara con la suya y avisa si hay una nueva. Sin datos personales. */
export async function GET() {
  await connection()
  return NextResponse.json({ id: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" }, { headers: { "Cache-Control": "no-store" } })
}
