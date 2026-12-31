import { bigint, boolean, index, integer, jsonb, pgTable, smallint, text, timestamp, unique, uuid, halfvec, primaryKey } from "drizzle-orm/pg-core"

/**
 * Esquema de Supabase (Postgres). La fuente de verdad del DDL son los archivos de `db/migrations/`; esto es su reflejo tipado.
 * Todas las tablas tienen RLS activo: el servidor entra con la conexión directa (rol postgres, que ignora RLS) y el navegador
 * solo puede LEER las ofertas activas.
 */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "string" })

/** Memoria de preferencias. NO es entrenamiento del modelo: son decisiones y reglas que se inyectan en el prompt de reescritura. */
export const decisions = pgTable(
  "decisions",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    /** clave estable (oferta + cambio): si el usuario cambia de opinión se actualiza la fila, no se duplica */
    ref: text("ref").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    /** cambiar | quitar | añadir */
    kind: text("kind").notNull(),
    section: text("section").notNull(),
    risk: text("risk").notNull(),
    original: text("original").notNull(),
    proposal: text("proposal").notNull(),
    /** aceptado | rechazado | editado */
    decision: text("decision").notNull(),
    editedText: text("edited_text"),
    /** motivo opcional escrito por la persona */
    reason: text("reason"),
    /** motivo que dio el sistema al proponer el cambio */
    changeReason: text("change_reason"),
    offerTitle: text("offer_title"),
    language: text("language"),
  },
  (t) => [index("decisions_kind_updated_idx").on(t.kind, t.updatedAt.desc())],
)

export const rules = pgTable("rules", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  text: text("text").notNull(),
  /** aprendida (resumida por el modelo) | manual (escrita o editada por la persona: no se pisa) */
  source: text("source").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
})

export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
})

/** Ofertas de empleo (tarjetas del buscador). La columna generada `search` (tsvector) vive solo en la base. */
export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceUrl: text("source_url").notNull().unique(),
  sourceName: text("source_name").notNull().default("manual"),
  title: text("title").notNull(),
  company: text("company"),
  locationText: text("location_text"),
  /** ISO 3166-1 alfa-2 (CO, MX, AR, US, ES…); null si es remota sin país */
  country: text("country"),
  /** regiones en las que se puede postular: LATAM, CO, MX… */
  regions: text("regions").array().notNull().default([]),
  workMode: text("work_mode"),
  remoteScope: text("remote_scope"),
  employmentType: text("employment_type"),
  seniority: text("seniority"),
  language: text("language"),
  /** oferta estructurada (esquema Offer) */
  offer: jsonb("offer").notNull(),
  skills: text("skills").array().notNull().default([]),
  postedAt: ts("posted_at"),
  validThrough: ts("valid_through"),
  /** cómo se postula: { method, platform?, url?, email? } */
  apply: jsonb("apply"),
  /** salario si la fuente lo dice con moneda explícita: { min?, max?, currency, period } */
  salary: jsonb("salary"),
  /** de qué fuente viene (`getonboard`, `greenhouse:cabify`…); null si la cargó Juan a mano */
  sourceKey: text("source_key"),
  externalId: text("external_id"),
  /** última sincronización en que la fuente devolvió esta oferta (si deja de aparecer, se marca cerrada) */
  lastSeenAt: ts("last_seen_at"),
  /** título|empresa|país normalizados, para no repetir la misma oferta que llega de dos fuentes */
  dedupeKey: text("dedupe_key"),
  /** familia de cargo (`desarrollo`, `datos`, `diseno-digital`, `ventas`…; ver lib/jobs/classify.ts) */
  roleFamily: text("role_family"),
  /** true si la familia es de tecnología: activa el filtro «Tecnología» */
  isTech: boolean("is_tech").notNull().default(false),
  /** manual = cargada en el panel; feed = traída por una fuente */
  origin: text("origin").notNull().default("manual"),
  status: text("status").notNull().default("activa"),
  /** por qué quedó oculta por calidad (`oculta` sin motivo = la ocultó una persona) y cuándo; se puede devolver cambiando el estado a «activa» */
  hiddenReason: text("hidden_reason"),
  hiddenAt: ts("hidden_at"),
  /** puntaje de calidad 0–100 y sus 3 señales principales (lib/jobs/quality.ts). ETAPA SOMBRA: nada lo lee todavía */
  quality: smallint("quality"),
  qualityWhy: text("quality_why").array(),
  // media precisión (migración 0042): la mitad de espacio con resultados prácticamente iguales
  embedding: halfvec("embedding", { dimensions: 1024 }),
  /** última revisión automática del enlace de la oferta (fase `verify`) y cuántas veces seguidas dio señal de cierre */
  linkCheckedAt: ts("link_checked_at"),
  linkStrikes: smallint("link_strikes").notNull().default(0),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
})

/** Empresas cuyo tablero de empleo (Greenhouse, Lever, Ashby) se sincroniza (directorio de fuentes). */
export const companyCandidates = pgTable(
  "company_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    domain: text("domain"),
    country: text("country"),
    origin: text("origin").notNull().default("manual"),
    status: text("status").notNull().default("descubierta"),
    careersUrl: text("careers_url"),
    ats: text("ats"),
    token: text("token"),
    platform: text("platform"),
    note: text("note"),
    checkedAt: ts("checked_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [unique("company_candidates_name_key").on(t.name)],
)

export const sourceCompanies = pgTable(
  "source_companies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ats: text("ats").notNull(),
    token: text("token").notNull(),
    name: text("name"),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    lastSyncedAt: ts("last_synced_at"),
    lastStatus: text("last_status"),
    lastCount: integer("last_count"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [unique("source_companies_ats_token_key").on(t.ats, t.token)],
)

/** Empresas que sigue cada persona (el directorio es común; esto es solo suyo). */
export const followedCompanies = pgTable(
  "followed_companies",
  {
    userId: uuid("user_id").notNull(),
    companyId: uuid("company_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    /** radar de empresas (migración 0052): hasta cuándo se revisaron sus ofertas nuevas */
    radarAt: ts("radar_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.companyId] })],
)

/** Empresas del directorio sin tablero que sigue cada persona (campana): al abrir tablero se avisa. Migración 0056. */
export const followedCandidates = pgTable(
  "followed_candidates",
  {
    userId: uuid("user_id").notNull(),
    candidateId: uuid("candidate_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.candidateId] })],
)

/** Consentimientos de medición (un registro por decisión; el vigente es el último). Ver docs/CONSENTIMIENTO.md. */
export const consentLog = pgTable(
  "consent_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    anonId: uuid("anon_id").notNull(),
    version: text("version").notNull(),
    personal: boolean("personal").notNull(),
    aggregate: boolean("aggregate").notNull(),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("consent_log_anon_idx").on(t.anonId, t.at.desc())],
)

/** Eventos de uso, solo con consentimiento. `personal` = puede ordenar SUS resultados; `aggregate` = puede entrar a estadísticas anónimas. */
export const events = pgTable(
  "events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    anonId: uuid("anon_id").notNull(),
    at: ts("at").notNull().defaultNow(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull().default({}),
    personal: boolean("personal").notNull().default(false),
    aggregate: boolean("aggregate").notNull().default(false),
  },
  (t) => [index("events_anon_at_idx").on(t.anonId, t.at.desc()), index("events_kind_at_idx").on(t.kind, t.at.desc()), index("events_at_idx").on(t.at)],
)

/** Cola de enriquecimiento con IA: el texto original se guarda solo hasta procesarlo y se borra al terminar. */
export const jobEnrichment = pgTable(
  "job_enrichment",
  {
    jobId: uuid("job_id").primaryKey(),
    contentHash: text("content_hash").notNull(),
    text: text("text"),
    status: text("status").notNull().default("pendiente"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    queuedAt: ts("queued_at").notNull().defaultNow(),
    processedAt: ts("processed_at"),
    ms: integer("ms"),
  },
  (t) => [index("job_enrichment_status_idx").on(t.status, t.queuedAt)],
)

/** Registro de la sincronización automática (una fila por fuente y por corrida). */
export const syncRuns = pgTable(
  "sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    target: text("target").notNull(),
    startedAt: ts("started_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
    ok: boolean("ok").notNull().default(false),
    fetched: integer("fetched").notNull().default(0),
    created: integer("created").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    closed: integer("closed").notNull().default(0),
    error: text("error"),
    /** embudo de la lectura: cuántas se descartaron y por qué (ver `Funnel` en lib/sources/types.ts) */
    funnel: jsonb("funnel"),
  },
  (t) => [index("sync_runs_target_idx").on(t.target, t.startedAt)],
)

/** Candado de la sincronización (una corrida a la vez); caduca solo. */
export const syncLocks = pgTable("sync_locks", {
  name: text("name").primaryKey(),
  holder: text("holder").notNull(),
  lockedUntil: ts("locked_until").notNull(),
})

/** Catálogo de fuentes de ofertas: datos para mostrar, atribución, interruptor «activa» y cadencia propia (ver migración 0013). */
export const sources = pgTable("sources", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  homeUrl: text("home_url"),
  description: text("description").notNull().default(""),
  attribution: text("attribution").notNull().default(""),
  cadenceHours: integer("cadence_hours"),
  active: boolean("active").notNull().default(true),
  termsReviewedOn: text("terms_reviewed_on"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
})

/** Foto diaria por fuente (tendencias y calidad); ver migración 0014. */
export const sourceDailyStats = pgTable(
  "source_daily_stats",
  {
    day: text("day").notNull(),
    sourceKey: text("source_key").notNull(),
    activeOffers: integer("active_offers").notNull().default(0),
    techOffers: integer("tech_offers").notNull().default(0),
    salaryOffers: integer("salary_offers").notNull().default(0),
    remoteOffers: integer("remote_offers").notNull().default(0),
    structuredOffers: integer("structured_offers").notNull().default(0),
    avgAgeDays: text("avg_age_days"),
    runs: integer("runs").notNull().default(0),
    runsOk: integer("runs_ok").notNull().default(0),
    fetched: integer("fetched").notNull().default(0),
    added: integer("added").notNull().default(0),
    closed: integer("closed").notNull().default(0),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("source_daily_stats_pk").on(t.day, t.sourceKey)],
)

/** Perfil de la persona (migración 0016). `id` es el usuario de Supabase Auth. */
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  /** ISO 3166-1 de dos letras */
  country: text("country").notNull(),
  /** ciudad (opcional, texto libre) */
  city: text("city"),
  roleInterests: text("role_interests").array().notNull().default([]),
  /** la alerta inicial ya se creó (una sola vez; si la persona la borra, no vuelve) */
  alertsSeeded: boolean("alerts_seeded").notNull().default(false),
  /** diseño de los CV (migración 0033): `{ design, paperAuto }`; nunca datos del CV */
  cvDesign: jsonb("cv_design"),
  /** el perfil de «Your resume» (CV editable y su fecha de guardado): migración 0034 */
  resume: jsonb("resume"),
  /** preferencias de la extensión de formularios `{ showSend, autoAccept }` (migración 0036) */
  extensionPrefs: jsonb("extension_prefs"),
  /** expectativa salarial para la extensión de formularios `{ enabled, amount?, min?, max?, currency, period, basis }` (migración 0037) */
  salaryExpectation: jsonb("salary_expectation"),
  /** el banco de historias (logros confirmados por la persona, hasta 12; migración 0039) */
  stories: jsonb("stories"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
})

/** Dispositivos con sesión (migración 0016): una fila por sesión de navegador. */
export const trustedDevices = pgTable(
  "trusted_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    /** «Mantener sesión iniciada» marcado */
    remember: boolean("remember").notNull().default(false),
    label: text("label").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("trusted_devices_user_idx").on(t.userId, t.lastSeenAt)],
)

/** CV validados de cada persona (migración 0017). Solo el JSON del CV ya validado; nunca el archivo original. */
export const cvs = pgTable(
  "cvs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    cv: jsonb("cv").notNull(),
    label: text("label").notNull().default(""),
    file: jsonb("file"),
    originalAts: jsonb("original_ats"),
    /** última versión ATS generada (documento estructurado + verificación; nunca los archivos): migración 0031 */
    atsVersion: jsonb("ats_version"),
    fileId: text("file_id"),
    isActive: boolean("is_active").notNull().default(true),
    validatedAt: ts("validated_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("cvs_user_idx").on(t.userId, t.updatedAt)],
)

/** Ofertas guardadas con seguimiento automático de su enlace (migración 0018). */
export const trackedOffers = pgTable(
  "tracked_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    sourceUrl: text("source_url").notNull(),
    originalUrl: text("original_url").notNull(),
    sourceName: text("source_name").notNull().default("web"),
    title: text("title").notNull(),
    company: text("company"),
    companyKey: text("company_key").notNull().default(""),
    offer: jsonb("offer").notNull(),
    text: text("text").notNull(),
    postedAt: ts("posted_at"),
    validThrough: ts("valid_through"),
    /** vigente | finalizada | sin_verificar */
    status: text("status").notNull().default("sin_verificar"),
    deadStreak: integer("dead_streak").notNull().default(0),
    lastCheckedAt: ts("last_checked_at"),
    lastAliveAt: ts("last_alive_at"),
    closedDetectedAt: ts("closed_detected_at"),
    checkNote: text("check_note"),
    /** categoría propia de la persona (migración 0019); null = «sin categoría» */
    collectionId: uuid("collection_id"),
    note: text("note"),
    /** enlace | buscador | texto */
    origin: text("origin").notNull().default("enlace"),
    jobId: uuid("job_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("tracked_offers_user_url").on(t.userId, t.sourceUrl), index("tracked_offers_user_idx").on(t.userId, t.createdAt)],
)

/** Categorías que crea cada persona para agrupar sus ofertas guardadas (migración 0019). */
export const collections = pgTable("collections", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
})

/** Alertas de ofertas nuevas del buscador (migración 0020). */
export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    filters: jsonb("filters").notNull().default({}),
    /** cada_pasada | diaria | semanal */
    frequency: text("frequency").notNull().default("cada_pasada"),
    enabled: boolean("enabled").notNull().default(true),
    pausedReason: text("paused_reason"),
    lastRunAt: ts("last_run_at"),
    lastNotifiedAt: ts("last_notified_at"),
    lastOpenedAt: ts("last_opened_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("alerts_user_idx").on(t.userId, t.createdAt)],
)

/** Ofertas que una alerta ya encontró (una sola vez por alerta). */
export const alertMatches = pgTable(
  "alert_matches",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    alertId: uuid("alert_id").notNull(),
    jobId: uuid("job_id").notNull(),
    foundAt: ts("found_at").notNull().defaultNow(),
    notifiedAt: ts("notified_at"),
    seenAt: ts("seen_at"),
  },
  (t) => [unique("alert_matches_alert_job").on(t.alertId, t.jobId)],
)

/** Avisos dentro de la app (migración 0020). */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    /** alerta | oferta_cerrada */
    kind: text("kind").notNull(),
    ref: text("ref"),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    readAt: ts("read_at"),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
)

/** Clave del Atajo «Guardar en Sooosh» (una por persona; solo su hash). */
/** Clave personal del asistente de IA (migración 0053): solo el hash; una por persona. */
export const apiKeys = pgTable("api_keys", {
  userId: uuid("user_id").primaryKey(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: ts("created_at").notNull().defaultNow(),
  lastUsedAt: ts("last_used_at"),
})

/** Vínculo Discord ↔ Sooosh (migración 0054): solo el id de Discord. */
export const discordLinks = pgTable("discord_links", {
  discordUserId: text("discord_user_id").primaryKey(),
  userId: uuid("user_id").notNull().unique(),
  keyHash: text("key_hash").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
})

export const shareKeys = pgTable("share_keys", {
  userId: uuid("user_id").primaryKey(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: ts("created_at").notNull().defaultNow(),
})

/** Dispositivos con las notificaciones activadas. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: uuid("user_id").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
)

/** Reglas de cargos editables (migración 0059): palabras que incluyen un título en una familia o lo excluyen del alcance. */
export const roleRules = pgTable("role_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  family: text("family"),
  words: text("words").array().notNull(),
  matchAll: boolean("match_all").notNull().default(true),
  note: text("note"),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
})
