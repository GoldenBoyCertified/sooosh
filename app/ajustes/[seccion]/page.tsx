import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { PageShell } from "@/components/common/page-shell"
import { PageLoader } from "@/components/common/page-loader"
import { SettingsSectionContent } from "@/components/settings/settings-content"
import { settingsSection } from "@/components/settings/settings-sections"

export const metadata: Metadata = { title: "Ajustes · Sooosh", robots: { index: false, follow: false } }

async function Section({ params }: { params: Promise<{ seccion: string }> }) {
  const { seccion } = await params
  const section = settingsSection(seccion)
  if (!section) notFound()
  return (
    <PageShell width="wide" title={section.title} back={{ href: "/ajustes", text: "Ajustes" }}>
      <SettingsSectionContent id={section.id} />
    </PageShell>
  )
}

export default function AjustesSeccionPage({ params }: { params: Promise<{ seccion: string }> }) {
  return (
    <Suspense fallback={<PageLoader />}>
      <Section params={params} />
    </Suspense>
  )
}
