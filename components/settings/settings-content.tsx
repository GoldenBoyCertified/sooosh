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
import { SettingsHub } from "@/components/settings/settings-hub"
import { LIST_ICON } from "@/components/common/grouped-list"
import { BellIcon, BriefcaseBusinessIcon, DownloadIcon, FileTextIcon, LinkIcon, PlugIcon, ScrollTextIcon, ShieldCheckIcon, SlidersHorizontalIcon, SparklesIcon, UploadIcon, UserRoundPenIcon, UsersIcon } from "@/components/icons"
import { PushSettings } from "@/components/settings/push-settings"
import { AdminRulesPanel, AdminSourcesPanel } from "@/components/settings/admin-settings"
import { isAdminEmail } from "@/lib/auth/admin-emails"
import { AssistantSettings } from "@/components/settings/assistant-settings"
import { ShortcutSettings } from "@/components/settings/shortcut-settings"
import { COUNTRY_CODES, countryName } from "@/lib/auth/profile-schema"
import { requireProfile } from "@/lib/auth/session"
import { getExtensionPrefs } from "@/lib/extension/prefs-account"
import { getAccountSalary } from "@/lib/extension/salary-account"
import { getDb } from "@/lib/db"
import { trustedDevices } from "@/lib/db/schema"

/** El contenido de Ajustes (servidor): lo usan la página `/ajustes` y la pestaña «Ajustes» del móvil dentro de «Ofertas». */
export async function SettingsContent() {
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

  const icon = (I: typeof BellIcon) => <I className={LIST_ICON} />
  const admin = isAdminEmail(user.email)
  const form = { action: updateProfile, defaultName: profile.name, defaultCountry: profile.country, defaultCity: profile.city ?? "", defaultRoles: profile.roleInterests, countries }

  return (
    <SettingsHub
      groups={[
        {
          label: "Tú",
          rows: [
            { id: "perfil", title: "Tu perfil", description: "Lo que nos contaste al registrarte. Cámbialo cuando quieras.", icon: icon(UserRoundPenIcon), summary: countryName(profile.country), panel: <ProfilePanel key={JSON.stringify(profile)} form={form} /> },
            { id: "salario", title: "Expectativa salarial", description: "Para las preguntas de salario de los formularios. Tú la defines.", icon: icon(BriefcaseBusinessIcon), panel: <SalarySettings initial={accountSalary} /> },
            { id: "historias", title: "Banco de historias", description: "Tus logros reales para las preguntas abiertas.", icon: icon(ScrollTextIcon), href: "/historias" },
          ],
        },
        {
          label: "Tu CV",
          rows: [{ id: "diseno-cv", title: "Diseño de tus CV", description: "Se elige una vez y se aplica al PDF y al Word de todos tus CV.", icon: icon(FileTextIcon), panel: <CvDesignSettings country={profile.country} /> }],
        },
        {
          label: "Conectar",
          rows: [
            { id: "extension", title: "Extensión de formularios", description: "Prellena postulaciones en Chrome o Safari.", icon: icon(PlugIcon), panel: <ExtensionSettings initial={extensionPrefs} /> },
            { id: "atajo", title: "Guardar desde «Compartir»", description: "En iPhone o Mac: comparte una oferta y llega a Sooosh.", icon: icon(UploadIcon), panel: <ShortcutSettings /> },
            { id: "asistente", title: "Asistente de IA", description: "Claude y otros asistentes buscan y guardan ofertas por ti.", icon: icon(SparklesIcon), panel: <AssistantSettings /> },
            { id: "alertas-linkedin", title: "Alertas de LinkedIn", description: "Alertas y publicaciones de LinkedIn entran solas.", icon: icon(LinkIcon), panel: (<><AlertsScript /><LinkedinImport /></>) },
          ],
        },
        { label: "Avisos", rows: [{ id: "notificaciones", title: "Notificaciones", description: "Avisos de Sooosh en este dispositivo.", icon: icon(BellIcon), panel: <PushSettings /> }] },
        {
          label: "Cuenta y seguridad",
          rows: [
            { id: "sesion", title: "Sesión y dispositivos", description: `Entras con Google como ${user.email}. En un dispositivo nuevo siempre se pide entrar.`, icon: icon(UsersIcon), summary: `${devices.length} ${devices.length === 1 ? "dispositivo" : "dispositivos"}`, panel: (<><RememberSwitch initial={user.remember} /><DevicesList devices={devices} /><LogoutButton /></>) },
            { id: "datos", title: "Tus datos", description: "Llévate todo lo que guardamos de ti, o elimina tu cuenta.", icon: icon(DownloadIcon), panel: <DataControls /> },
          ],
        },
        ...(admin
          ? [
              {
                label: "Administración",
                rows: [
                  { id: "admin-fuentes", title: "Fuentes de ofertas", description: "De dónde llegan las ofertas y cuándo se leyeron por última vez.", icon: icon(ShieldCheckIcon), panel: <AdminSourcesPanel /> },
                  { id: "admin-reglas", title: "Reglas de cargos", description: "Palabras que ubican un título en una familia o lo sacan de la app.", icon: icon(SlidersHorizontalIcon), panel: <AdminRulesPanel /> },
                  { id: "admin-ofertas", title: "Cargar y revisar ofertas", description: "Pega un enlace o un texto y administra las ofertas guardadas.", icon: icon(LinkIcon), href: "/admin/ofertas" },
                ],
              },
            ]
          : []),
      ]}
    />
  )
}
