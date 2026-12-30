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

/** El contenido de Ajustes (servidor): lo usan la página `/ajustes` y la pestaña «Ajustes» del móvil dentro de «Ofertas». */
function IntegrationBlock({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <p className="text-base text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  )
}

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
  const stories = await getAccountStories(getDb(), user.id)

  const admin = isAdminEmail(user.email)
  const form = { action: updateProfile, defaultName: profile.name, defaultCountry: profile.country, defaultCity: profile.city ?? "", defaultRoles: profile.roleInterests, countries }

  return (
    <SettingsHub
      groups={[
        {
          label: "Tú", description: "Tus datos y cómo te presentas.",
          rows: [
            { id: "perfil", title: "Tu perfil", description: "Lo que nos contaste al registrarte. Cámbialo cuando quieras.", summary: countryName(profile.country), panel: <ProfilePanel key={JSON.stringify(profile)} form={form} /> },
            { id: "salario", title: "Expectativa salarial", description: "Para las preguntas de salario de los formularios. Tú la defines.", panel: <SalarySettings initial={accountSalary} /> },
            { id: "historias", title: "Banco de historias", description: "Tus logros reales para las preguntas abiertas.", summary: `${stories.length}`, panel: <StoriesManager initial={stories} /> },
          ],
        },
        {
          label: "Tu CV", description: "Cómo se ve tu CV al descargarlo.",
          rows: [{ id: "diseno-cv", title: "Diseño de tus CV", description: "Se elige una vez y se aplica al PDF y al Word de todos tus CV.", panel: <CvDesignSettings country={profile.country} /> }],
        },
        {
          label: "Conectar", description: "Lleva Sooosh a donde ya buscas trabajo.",
          rows: [
            {
              id: "integraciones", title: "Integraciones", description: "Extensión, «Compartir», asistente de IA y alertas de LinkedIn.",
              panel: (
                <>
                  <IntegrationBlock title="Extensión de formularios" description="Prellena postulaciones en Chrome o Safari."><ExtensionSettings initial={extensionPrefs} /></IntegrationBlock>
                  <IntegrationBlock title="Guardar desde «Compartir»" description="En iPhone o Mac: comparte una oferta y llega a Sooosh."><ShortcutSettings /></IntegrationBlock>
                  <IntegrationBlock title="Asistente de IA" description="Claude y otros asistentes buscan y guardan ofertas por ti."><AssistantSettings /></IntegrationBlock>
                  <IntegrationBlock title="Alertas de LinkedIn" description="Alertas y publicaciones de LinkedIn entran solas."><AlertsScript /><LinkedinImport /></IntegrationBlock>
                </>
              ),
            },
          ],
        },
        { label: "Avisos", description: "Cuándo y dónde te avisamos.", rows: [{ id: "notificaciones", title: "Notificaciones", description: "Avisos de Sooosh en este dispositivo.", panel: <PushSettings /> }] },
        {
          label: "Cuenta y seguridad", description: "Tu sesión y tus datos.",
          rows: [
            { id: "sesion", title: "Sesión y dispositivos", description: `Entras con Google como ${user.email}. En un dispositivo nuevo siempre se pide entrar.`, summary: `${devices.length} ${devices.length === 1 ? "dispositivo" : "dispositivos"}`, panel: (<><RememberSwitch initial={user.remember} /><DevicesList devices={devices} /><LogoutButton /></>) },
            { id: "datos", title: "Tus datos", description: "Llévate todo lo que guardamos de ti, o elimina tu cuenta.", panel: <DataControls /> },
          ],
        },
        ...(admin
          ? [
              {
                label: "Administración", description: "Solo tú ves esto.",
                rows: [
                  { id: "admin-fuentes", title: "Fuentes de ofertas", description: "De dónde llegan las ofertas y cuándo se leyeron por última vez.", panel: <AdminSourcesPanel /> },
                  { id: "admin-reglas", title: "Reglas de cargos", description: "Palabras que ubican un título en una familia o lo sacan de la app.", panel: <AdminRulesPanel /> },
                  { id: "admin-ofertas", title: "Cargar y revisar ofertas", description: "Pega un enlace o un texto y administra las ofertas guardadas.", panel: <AdminOffersPanel /> },
                ],
              },
            ]
          : []),
      ]}
    />
  )
}
