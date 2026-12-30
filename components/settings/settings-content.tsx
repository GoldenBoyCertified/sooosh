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
import { AdminDiscardsPanel, AdminRulesPanel, AdminOffersPanel, AdminSourcesPanel } from "@/components/settings/admin-settings"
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
          label: "Perfil", description: "Datos que usamos en tus postulaciones.",
          rows: [
            { id: "perfil", title: "Datos personales", description: "Nombre, país y cargos de interés.", summary: countryName(profile.country), panel: <ProfilePanel key={JSON.stringify(profile)} form={form} /> },
            { id: "salario", title: "Expectativa salarial", description: "Se usa en los formularios que la piden.", panel: <SalarySettings initial={accountSalary} /> },
            { id: "historias", title: "Banco de historias", description: "Logros para responder preguntas abiertas.", summary: `${stories.length}`, panel: <StoriesManager initial={stories} /> },
          ],
        },
        {
          label: "CV", description: "Cómo se ve al exportarlo.",
          rows: [{ id: "diseno-cv", title: "Plantilla del CV", description: "Estilo del PDF y del Word.", panel: <CvDesignSettings country={profile.country} /> }],
        },
        {
          label: "Conexiones", description: "Usa Sooosh fuera de la app.",
          rows: [
            {
              id: "integraciones", title: "Integraciones", description: "Extensión, Compartir, IA y LinkedIn.",
              panel: (
                <>
                  <IntegrationBlock title="Extensión de formularios" description="Prellena postulaciones en Chrome y Safari."><ExtensionSettings initial={extensionPrefs} /></IntegrationBlock>
                  <IntegrationBlock title="Guardar desde Compartir" description="Guarda ofertas desde iPhone o Mac."><ShortcutSettings /></IntegrationBlock>
                  <IntegrationBlock title="Asistente de IA" description="Conecta Claude u otro asistente."><AssistantSettings /></IntegrationBlock>
                  <IntegrationBlock title="Alertas de LinkedIn" description="Importa alertas y publicaciones."><AlertsScript /><LinkedinImport /></IntegrationBlock>
                </>
              ),
            },
          ],
        },
        { label: "Notificaciones", description: "Dónde recibes avisos.", rows: [{ id: "notificaciones", title: "Notificaciones push", description: "Avisos en este dispositivo.", panel: <PushSettings /> }] },
        {
          label: "Cuenta", description: "Acceso y datos personales.",
          rows: [
            { id: "sesion", title: "Sesión y dispositivos", description: `Google · ${user.email}`, summary: `${devices.length} ${devices.length === 1 ? "dispositivo" : "dispositivos"}`, panel: (<><RememberSwitch initial={user.remember} /><DevicesList devices={devices} /><LogoutButton /></>) },
            { id: "datos", title: "Exportar y eliminar datos", description: "Descarga tu información o borra la cuenta.", panel: <DataControls /> },
          ],
        },
        ...(admin
          ? [
              {
                label: "Administración", description: "Solo visible para administradores.",
                rows: [
                  { id: "admin-fuentes", title: "Fuentes de ofertas", description: "Estado y última lectura de cada fuente.", panel: <AdminSourcesPanel /> },
                  { id: "admin-reglas", title: "Clasificación de cargos", description: "Palabras que incluyen o excluyen títulos.", panel: <AdminRulesPanel /> },
                  { id: "admin-descartes", title: "Qué descartamos hoy", description: "Ofertas que quedan fuera, por motivo.", panel: <AdminDiscardsPanel /> },
                  { id: "admin-ofertas", title: "Ofertas manuales", description: "Carga desde enlace o texto y edita.", panel: <AdminOffersPanel /> },
                ],
              },
            ]
          : []),
      ]}
    />
  )
}
