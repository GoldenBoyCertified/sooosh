import type { Metadata } from "next"

export const metadata: Metadata = { title: "Privacidad de la extensión · Sooosh" }

const sections: { title: string; body: string[] }[] = [
  {
    title: "Qué hace la extensión",
    body: ["Llena por ti los formularios de postulación con los datos de tu perfil de Sooosh. Tú revisas cada campo y tú envías: la extensión nunca envía un formulario por su cuenta."],
  },
  {
    title: "Qué datos guarda",
    body: [
      "Solo lo que tú le entregas con «Conectar» en Ajustes de Sooosh: nombre, correo, teléfono, ciudad, país, enlaces, empresa y cargo actuales, tu CV en PDF, tus dos preferencias y, si la activas, tu expectativa salarial.",
      "Todo se guarda únicamente en el almacenamiento de la extensión, dentro de tu navegador. No se envía a ningún servidor.",
      "Nunca guarda datos sensibles como género, raza, discapacidad, estatus migratorio o documentos de identidad.",
    ],
  },
  {
    title: "Qué lee de las páginas",
    body: ["Solo cuando pulsas el botón de la extensión, lee los campos del formulario de la página abierta para saber qué dato corresponde a cada uno. No lee otras pestañas ni el historial, y no guarda ni envía lo que lee."],
  },
  {
    title: "Con quién se comparte",
    body: ["Con nadie. La extensión no usa analítica, no tiene anuncios, no vende ni transfiere datos a terceros y no se comunica con servidores propios ni ajenos."],
  },
  {
    title: "Cómo borrarlo",
    body: ["En Ajustes → «Extensión de formularios» pulsa «Desconectar y borrar»: se elimina todo lo guardado (perfil, CV, preferencias, salario y correcciones). También se borra al cerrar sesión o al quitar la extensión."],
  },
]

export default function PrivacidadExtensionPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-lg font-medium">Privacidad de la extensión de Sooosh</h1>
        <p className="text-sm text-muted-foreground">Extensión «Sooosh: prellenar postulaciones».</p>
      </header>
      {sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-base font-medium">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="text-sm text-muted-foreground">
              {p}
            </p>
          ))}
        </section>
      ))}
    </main>
  )
}
