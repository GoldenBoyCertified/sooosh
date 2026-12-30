import { notFound } from "next/navigation"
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
import { ProfilePanel } from "@/components/settings/profile-panel"
import { SettingsBlock } from "@/components/settings/settings-block"
import { SettingsHome } from "@/components/settings/settings-home"
import type { SettingsSectionId } from "@/components/settings/settings-sections"
import { PushSettings } from "@/components/settings/push-settings"
import { AdminRulesPanel, AdminOffersPanel, AdminSourcesPanel } from "@/components/settings/admin-settings"
import { isAdminEmail } from "@/lib/auth/admin-emails"
import { AssistantSettings } from "@/components/settings/assistant-settings"
import { ShortcutSettings } from "@/components/settings/shortcut-settings"
import { COUNTRY_CODES, countryName } from "@/lib/auth/profile-schema"
import { requireProfile } from "@/lib/auth/session"
import { getExtensionPrefs } from "@/lib/extension/prefs-account"
import { getAccountSalary } from "@/lib/extension/salary-account"
import { getAccountStories } from "@/lib/stories/account"
import { StoriesManager } from "@/components/stories/stories-manager"
import { getDb } from "@/lib/db"
import { trustedDevices } from "@/lib/db/schema"

/** Inicio de Ajustes (servidor): la cuadrícula de secciones. La usan la página `/ajustes` y la pestaña «Ajustes» del móvil dentro de «Ofertas». */
export async function SettingsContent() {
  const { user } = await requireProfile()
  return <SettingsHome admin={isAdminEmail(user.email)} />
}

/** Una sección de Ajustes (servidor), con su propia URL `/ajustes/[id]`. */
export async function SettingsSectionContent({ id }: { id: SettingsSectionId }) {
  const { user, profile } = await requireProfile()
  if (id === "perfil") {
    const [first, ...rest] = COUNTRY_CODES
    const countries = [first, ...rest.toSorted((a, b) => countryName(a).localeCompare(countryName(b), "es"))].map((code) => ({ code, name: countryName(code) }))
    const [accountSalary, stories] = await Promise.all([getAccountSalary(getDb(), user.id), getAccountStories(getDb(), user.id)])
    const form = { action: updateProfile, defaultName: profile.name, defaultCountry: profile.country, defaultCity: profile.city ?? "", defaultRoles: profile.roleInterests, countries }
    return (
      <>
        <SettingsBlock title="Datos personales" description="Nombre, país y cargos de interés."><ProfilePanel key={JSON.stringify(profile)} form={form} /></SettingsBlock>
        <SettingsBlock title="Expectativa salarial" description="Se usa en los formularios que la piden."><SalarySettings initial={accountSalary} /></SettingsBlock>
        <SettingsBlock title="Banco de historias" description="Logros para responder preguntas abiertas."><StoriesManager initial={stories} /></SettingsBlock>
      </>
    )
  }
  if (id === "cv") {
    return (
      <SettingsBlock title="Plantilla del CV" description="Estilo del PDF y del Word."><CvDesignSettings country={profile.country} /></SettingsBlock>
    )
  }
  if (id === "conexiones") {
    const extensionPrefs = await getExtensionPrefs(getDb(), user.id)
    return (
      <>
        <SettingsBlock id="extension" title="Extensión de formularios" description="Prellena postulaciones en Chrome y Safari."><ExtensionSettings initial={extensionPrefs} /></SettingsBlock>
        <SettingsBlock id="atajo" title="Guardar desde Compartir" description="Guarda ofertas desde iPhone o Mac."><ShortcutSettings /></SettingsBlock>
        <SettingsBlock id="asistente" title="Asistente de IA" description="Conecta Claude u otro asistente."><AssistantSettings /></SettingsBlock>
        <SettingsBlock id="linkedin" title="Alertas de LinkedIn" description="Importa alertas y publicaciones."><AlertsScript /><LinkedinImport /></SettingsBlock>
      </>
    )
  }
  if (id === "avisos") {
    return <SettingsBlock title="Notificaciones push" description="Avisos en este dispositivo."><PushSettings /></SettingsBlock>
  }
  if (id === "cuenta") {
    const rows = await getDb()
      .select({ id: trustedDevices.id, label: trustedDevices.label, remember: trustedDevices.remember, lastSeenAt: trustedDevices.lastSeenAt })
      .from(trustedDevices)
      .where(and(eq(trustedDevices.userId, user.id), isNull(trustedDevices.revokedAt), gt(trustedDevices.expiresAt, new Date().toISOString())))
      .orderBy(desc(trustedDevices.lastSeenAt))
    const devices = rows.map((r) => ({ ...r, lastSeenAt: new Date(/[zZ]|[+-]\d\d(:?\d\d)?$/.test(r.lastSeenAt) ? r.lastSeenAt : `${r.lastSeenAt}Z`).toISOString(), current: r.id === user.deviceId }))
    return (
      <>
        <SettingsBlock title="Sesión y dispositivos" description={`Google · ${user.email}`}><RememberSwitch initial={user.remember} /><DevicesList devices={devices} /><LogoutButton /></SettingsBlock>
        <SettingsBlock title="Exportar y eliminar datos" description="Descarga tu información o borra la cuenta."><DataControls /></SettingsBlock>
      </>
    )
  }
  if (!isAdminEmail(user.email)) notFound()
  return (
    <>
      <SettingsBlock title="Fuentes de ofertas" description="Estado y última lectura de cada fuente."><AdminSourcesPanel /></SettingsBlock>
      <SettingsBlock title="Clasificación de cargos" description="Palabras que incluyen o excluyen títulos."><AdminRulesPanel /></SettingsBlock>
      <SettingsBlock title="Ofertas manuales" description="Carga desde enlace o texto y edita."><AdminOffersPanel /></SettingsBlock>
    </>
  )
}
