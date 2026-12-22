import type { Metadata } from "next"
import Link from "next/link"
import { PageShell } from "@/components/common/page-shell"
import { buttonVariants } from "@/components/ui/button"
import { Suspense } from "react"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { and, desc, gt, isNull, eq } from "drizzle-orm"
import { updateProfile } from "@/app/cuenta/actions"
import { DataControls } from "@/components/auth/data-controls"
import { DevicesList } from "@/components/auth/devices-list"
import { RememberSwitch } from "@/components/auth/remember-switch"
import { LogoutButton } from "@/components/auth/logout-button"
import { LinkedinImport } from "@/components/settings/linkedin-import"
import { AlertsScript } from "@/components/settings/alerts-script"
import { SalarySettings } from "@/components/settings/salary-settings"
import { ExtensionSettings } from "@/components/settings/extension-settings"
import { CvDesignSettings } from "@/components/settings/cv-design-settings"
import { ProfileSettings } from "@/components/settings/profile-settings"
import { PushSettings } from "@/components/settings/push-settings"
import { SettingsSection } from "@/components/settings/settings-section"
import { AssistantSettings } from "@/components/settings/assistant-settings"
import { ShortcutSettings } from "@/components/settings/shortcut-settings"
import { COUNTRY_CODES, countryName } from "@/lib/auth/profile-schema"
import { requireProfile } from "@/lib/auth/session"
import { getExtensionPrefs } from "@/lib/extension/prefs-account"
import { getAccountSalary } from "@/lib/extension/salary-account"
import { getDb } from "@/lib/db"
import { trustedDevices } from "@/lib/db/schema"

export const metadata: Metadata = { title: "Ajustes · Sooosh", robots: { index: false, follow: false } }

async function Settings() {
  const { user, profile } = await requireProfile()
  const [first, ...rest] = COUNTRY_CODES
  const countries = [first, ...rest.toSorted((a, b) => countryName(a).localeCompare(countryName(b), "es"))].map((code) => ({ code, name: countryName(code) }))
  const rows = await getDb()
    .select({ id: trustedDevices.id, label: trustedDevices.label, remember: trustedDevices.remember, lastSeenAt: trustedDevices.lastSeenAt })
    .from(trustedDevices)
    .where(and(eq(trustedDevices.userId, user.id), isNull(trustedDevices.revokedAt), gt(trustedDevices.expiresAt, new Date().toISOString())))
    .orderBy(desc(trustedDevices.lastSeenAt))
  const devices = rows.map((r) => ({ ...r, lastSeenAt: new Date(/[zZ]|[+-]\d\d(:?\d\d)?$/.test(r.lastSeenAt) ? r.lastSeenAt : `${r.lastSeenAt}Z`).toISOString(), current: r.id === user.deviceId }))

  const extensionPrefs = await getExtensionPrefs(getDb(), user.id)
  const accountSalary = await getAccountSalary(getDb(), user.id)

  return (
    <ProfileSettings key={JSON.stringify(profile)} form={{ action: updateProfile, defaultName: profile.name, defaultCountry: profile.country, defaultCity: profile.city ?? "", defaultRoles: profile.roleInterests, countries }}>
      <SettingsSection id="cuenta" title="Cuenta" description={`Entras con Google como ${user.email}.`}>
        <LogoutButton />
      </SettingsSection>
      <CvDesignSettings country={profile.country} />
      <SettingsSection id="extension" title="Extensión de formularios" description="Prellena postulaciones en Chrome o Safari con los datos de «Your resume».">
        <ExtensionSettings initial={extensionPrefs} />
      </SettingsSection>
      <SettingsSection id="atajo" title="Guardar desde «Compartir»" description="En iPhone o Mac: comparte una oferta y llega a Sooosh.">
        <ShortcutSettings />
      </SettingsSection>
      <SettingsSection id="asistente" title="Conecta tu asistente de IA" description="Claude y otros asistentes podrán buscar y guardar ofertas por ti.">
        <AssistantSettings />
      </SettingsSection>
      <SettingsSection id="alertas-linkedin" title="Alertas de LinkedIn" description="Alertas y publicaciones de LinkedIn entran solas.">
        <AlertsScript />
        <LinkedinImport />
      </SettingsSection>
      <SettingsSection id="notificaciones" title="Notificaciones" description="Avisos de Sooosh en este dispositivo.">
        <PushSettings />
      </SettingsSection>
      <SettingsSection id="historias" title="Banco de historias" description="Tus logros reales, con tus palabras, para las preguntas abiertas de las postulaciones.">
        <Link href="/historias" className={buttonVariants({ variant: "outline", className: "self-start" })}>
          <span className="truncate">Abrir el banco de historias</span>
        </Link>
      </SettingsSection>
      <SettingsSection id="salario" title="Expectativa salarial" description="Para las preguntas de salario de los formularios. Tú la defines.">
        <SalarySettings initial={accountSalary} />
      </SettingsSection>
      <SettingsSection id="dispositivos" title="Dispositivos con sesión" description="En un dispositivo nuevo siempre se pide entrar. Cierra aquí los que ya no uses.">
        <RememberSwitch initial={user.remember} />
        <DevicesList devices={devices} />
      </SettingsSection>
      <SettingsSection id="datos" title="Tus datos" description="Llévate todo lo que guardamos de ti en un archivo, o elimina tu cuenta con todos sus datos.">
        <DataControls />
      </SettingsSection>
    </ProfileSettings>
  )
}

export default function AjustesPage() {
  return (
    <PageShell width="wide" title="Ajustes" back={{ href: "/" }}>
      <Suspense fallback={<ListSkeleton />}>
        <Settings />
      </Suspense>
    </PageShell>
  )
}
