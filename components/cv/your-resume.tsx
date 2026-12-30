"use client"

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { useReducedMotion } from "motion/react"
import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, EllipsisIcon } from "@/components/icons"
import { toast } from "sonner"
import { PageLoader } from "@/components/common/page-loader"
import { AvailabilityFields } from "@/components/cv/availability-fields"
import { ListGroup, ListSep } from "@/components/common/grouped-list"
import { ResumeSection } from "@/components/cv/resume-section"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { normalizeHeadline } from "@/lib/cv/headline"
import { withGroupIds } from "@/lib/cv/company-groups"
import { spanishFormError } from "@/lib/cv/form-errors"
import { describeFill, emptyCv, mergeCv } from "@/lib/cv/merge"
import { friendlyReadError, pickCvFile } from "@/lib/profile/cv-drop"
import { useAiAvailable } from "@/lib/ai/use-ai-available"
import { AI_UNAVAILABLE, AiUnavailable } from "@/components/cv/ai-unavailable"
import { parseStoredCv, uploadAndParseCv } from "@/lib/profile/parse-client"
import { getResume, RESUME_REMOTE_EVENT, saveResume } from "@/lib/profile/resume-store"
import type { AccountResume } from "@/lib/profile/resume-shape"
import { getSearchProfile } from "@/lib/profile/search-profile"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { STORED_ID_RE } from "@/lib/uploads"
import { AwardsFields, CertificationsFields, EducationFields, ContactFields, LanguagesFields, PersonalFields, ProjectsFields, PublicationsFields, SkillsFields, SummaryFields, VolunteeringFields } from "./section-fields"
import { FillConfirmDialog } from "./fill-confirm-dialog"
import { CompanyExperienceFields } from "./company-experience-fields"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { profileIssues } from "@/lib/cv/profile-issues"
import { firstErrorPath, revealField } from "./reveal-field"
import { useResumeAutosave, type SaveStatus } from "./use-resume-autosave"
import { ResumePreviewButton } from "./resume-preview-button"
import { TaglineGroupsField } from "./tagline-groups-field"
import { JsonImportDialog, type JsonPlan } from "./json-import-dialog"
import { readCvJson, summarizeCv } from "@/lib/cv/json-import"
import { cvJsonBlob } from "@/lib/cv/json-export"
import { saveBlob } from "@/lib/ats/client"
import { ResumeProgress } from "./resume-progress"
import type { CVInput } from "./types"

const FORM_ID = "resume-form"
const ACCEPT_ATTR = `.${["pdf", "docx", "doc", "odt", "rtf", "txt", "md", "jpg", "jpeg", "png", "heic"].join(",.")}`
const noop = () => () => {}

type OptionalKey = "certifications" | "volunteering" | "awards" | "publications"
/** Secciones que no todos los perfiles necesitan: aparecen solo si traen datos o si la persona las agrega. */
const OPTIONAL: { key: OptionalKey; title: string; description: string; Fields: ComponentType }[] = [
  { key: "certifications", title: "Certificaciones y cursos", description: "Credenciales y cursos que respaldan tu perfil, con la entidad y la fecha.", Fields: CertificationsFields },
  { key: "volunteering", title: "Voluntariado", description: "Trabajo voluntario o comunitario que quieras mostrar.", Fields: VolunteeringFields },
  { key: "awards", title: "Premios y reconocimientos", description: "Distinciones recibidas por tu trabajo.", Fields: AwardsFields },
  { key: "publications", title: "Publicaciones y charlas", description: "Artículos, charlas o ponencias, con su enlace.", Fields: PublicationsFields },
]

/**
 * «Your resume»: el perfil profesional editable. Mismo patrón que Ajustes (título y descripción a la izquierda, campos a la derecha, un divisor por sección).
 * Se llena a mano o con «Llenar con tu CV» (completa solo lo vacío; nunca pisa lo escrito). Guardar deja el perfil en este navegador y en la cuenta (`ResumeSync`). Es un perfil APARTE del CV que se sube: subir uno nuevo no lo cambia; solo «Llenar con tu CV» (con confirmación) lo completa.
 */
export function YourResume() {
  // El perfil vive en este navegador: hasta hidratar no se sabe si hay uno, y el formulario toma su valor inicial una sola vez.
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  if (!hydrated) return <PageLoader label="Cargando tu perfil" messages={["Cargando tu perfil", "Preparando el formulario"]} />
  return <ResumeForm />
}

/** Lo que se pone en el formulario: el titular separado y los puestos con su empresa identificada. */
const prep = (cv: CV): CV => withGroupIds(normalizeHeadline(cv))

export function ResumeForm() {
  // «Your resume» es un perfil APARTE (Juan, 3-dic-2026): lo que se guarda aquí no lo toca el CV que se sube. Quien aún no había guardado nada parte de su CV validado de antes, una sola vez.
  const [initial] = useState<CV>(() => {
    const mine = getResume()
    if (mine) return prep(mine.cv)
    const p = getSearchProfile()
    return p?.validatedAt ? prep(p.cv) : emptyCv()
  })
  const form = useForm<CVInput, unknown, CV>({ resolver: zodResolver(cvSchema, { error: spanishFormError }), defaultValues: initial, mode: "onTouched" })
  const [reading, setReading] = useState<string | null>(null)
  const { status, markSaved } = useResumeAutosave(form, !!getResume())
  const reduceMotion = useReducedMotion()
  // Qué impide guardar (Juan, 5-dic-2026): se dice en pantalla, con la sección, el campo y el motivo, en vez de un genérico «revisa los campos».
  const issues = status === "invalid" ? profileIssues(form.getValues()) : []

  // Si la cuenta trae un perfil más reciente mientras el formulario está abierto y no hay cambios sin guardar, se muestra.
  useEffect(() => {
    const onRemote = (e: Event) => {
      const r = (e as CustomEvent<AccountResume>).detail
      if (!form.formState.isDirty) form.reset(prep(r.cv))
    }
    window.addEventListener(RESUME_REMOTE_EVENT, onRemote)
    return () => window.removeEventListener(RESUME_REMOTE_EVENT, onRemote)
  }, [form])
  const aiDown = useAiAvailable() === false
  const [added, setAdded] = useState<OptionalKey[]>([])
  const [pending, setPending] = useState<{ merged: CV; fills: string[]; keeps: string[] } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const [jsonPlan, setJsonPlan] = useState<(JsonPlan & { cv: CV }) | null>(null)

  const lists = useWatch({ control: form.control, name: ["certifications", "volunteering", "awards", "publications"] })
  const visible = OPTIONAL.filter((o, i) => (lists[i]?.length ?? 0) > 0 || added.includes(o.key))
  const hidden = OPTIONAL.filter((o) => !visible.includes(o))

  /** Calcula qué cambiaría y se lo muestra a la persona ANTES de tocar nada; solo al confirmar se completa el perfil. */
  function apply(raw: unknown) {
    // Lo leído puede venir sin las listas nuevas (otra lectura, un resultado anterior): se normaliza con el esquema antes de combinar.
    const source = cvSchema.safeParse(raw)
    if (!source.success) return void toast.error("No pudimos entender los datos leídos de tu CV. Prueba con otro archivo.")
    const base = form.getValues() as unknown as CV
    const merged = normalizeHeadline(mergeCv(base, source.data))
    const { fills, keeps } = describeFill(base, normalizeHeadline(source.data))
    if (fills.length === 0) {
      toast.info(keeps.length ? "Ese CV trae datos distintos, pero tu perfil ya tiene esos campos: no cambiamos nada." : "Tu perfil ya tiene lo que trae ese CV: no hay nada para completar.")
      return
    }
    setPending({ merged, fills, keeps })
  }

  function confirmFill() {
    if (!pending) return
    form.reset(prep(pending.merged), { keepDefaultValues: true })
    toast.success(`Completamos ${pending.fills.length} ${pending.fills.length === 1 ? "dato" : "datos"} con tu CV. Revisa y guarda.`)
    setPending(null)
  }

  async function onFile(files: FileList | null) {
    const picked = pickCvFile(files)
    if (!picked.file) return void toast.error(picked.error)
    setReading("Leyendo tu CV…")
    try {
      const r = await uploadAndParseCv(picked.file, setReading)
      apply(r.cv)
    } catch (e) {
      toast.error(friendlyReadError((e as Error).message))
    } finally {
      setReading(null)
    }
  }

  async function fill() {
    const stored = getSearchProfile()
    // 1) El archivo que la persona ya subió sigue en el servidor: se vuelve a leer con la lógica ACTUAL (una lectura guardada de antes puede no traer lo que hoy sí se detecta, p. ej. el titular).
    if (!aiDown && stored?.fileId && STORED_ID_RE.test(stored.fileId)) {
      setReading("Leyendo tu CV…")
      try {
        const r = await parseStoredCv(stored.fileId, setReading)
        return apply(r.cv)
      } catch {
        /* el archivo ya no está en el servidor: se sigue con lo que haya */
      } finally {
        setReading(null)
      }
    }
    // 2) El CV que se subió y está en este navegador (de ahí se completa; el perfil de aquí no se toca hasta confirmar).
    if (stored) return apply(stored.cv)
    // 3) Nada que reutilizar: se pide el archivo (salvo que la IA no esté disponible: se avisa).
    if (aiDown) return void toast.info(AI_UNAVAILABLE.title)
    input.current?.click()
  }

  /** Importar JSON (reemplaza todo, con confirmación). Primero se entiende por claves; si no se reconoce nada, la IA local lo lee como texto. */
  async function onJson(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    if (file.size > 2_000_000) return void toast.error("Ese archivo es demasiado grande para ser un CV.")
    const text = await file.text()
    const r = readCvJson(text)
    if (r.ok) {
      const source = r.source === "nuestro" ? "Está en el formato de Sooosh." : r.source === "json-resume" ? "Lo leímos como JSON Resume." : "Reconocimos los campos por su nombre."
      return setJsonPlan({ cv: prep(r.cv), lines: summarizeCv(r.cv), ignored: r.ignored, source })
    }
    if (r.reason === "invalido") return void toast.error(r.message)
    if (aiDown) return void toast.info(`${r.message} ${AI_UNAVAILABLE.title}`)
    setReading("Leyendo el JSON…")
    try {
      const read = await uploadAndParseCv(new File([text], "cv.txt", { type: "text/plain" }), setReading)
      const cv = cvSchema.parse(read.cv)
      setJsonPlan({ cv: prep(cv), lines: summarizeCv(cv), ignored: [], source: "No reconocimos los campos y lo leyó la IA local: revisa el resultado." })
    } catch (e) {
      toast.error(friendlyReadError((e as Error).message))
    } finally {
      setReading(null)
    }
  }

  function confirmJson() {
    if (!jsonPlan) return
    form.reset(jsonPlan.cv, { keepDefaultValues: true })
    toast.success("Importamos el JSON. Revisa y guarda.")
    setJsonPlan(null)
  }

  /** «Sin guardar: revisa los campos»: valida todo, marca en rojo lo que falta y lleva al primero (abriendo su fila si está plegada). Si todo está bien, guarda ya. */
  async function reviewFields(explicit = false) {
    await form.handleSubmit(
      (cv) => {
        if (saveResume(cv)) (markSaved(), explicit && toast.success("Perfil guardado."))
        else toast.error("No pudimos guardar tu perfil en este navegador.")
      },
      (errors) => {
        const path = firstErrorPath(errors) ?? profileIssues(form.getValues())[0]?.path
        if (path) revealField(path, !!reduceMotion)
        const first = profileIssues(form.getValues())[0]
        toast.error(first ? `No se guardó. ${first.label}: ${first.message}` : "No se guardó: revisa los campos.")
      },
    )()
  }

  function exportJson() {
    const { blob, name } = cvJsonBlob(form.getValues())
    saveBlob(blob, name)
  }

  function removeSection(key: OptionalKey) {
    form.setValue(key, [], { shouldDirty: true })
    setAdded((a) => a.filter((k) => k !== key))
  }

  return (
    <FormProvider {...form}>
      <form
        id={FORM_ID}
        noValidate
        className="pb-28"
        onSubmit={(e) => (e.preventDefault(), void reviewFields())}
      >
        <input ref={jsonInput} type="file" className="sr-only" tabIndex={-1} aria-hidden accept=".json,application/json" onChange={(e) => (void onJson(e.target.files), (e.target.value = ""))} />
        <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={ACCEPT_ATTR} onChange={(e) => (void onFile(e.target.files), (e.target.value = ""))} />
        <div className="flex flex-col gap-4 border-b border-foreground/10 pt-2 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-xl font-medium">Your resume</h1>
            <p className="text-base text-muted-foreground">Tu perfil profesional, aparte del CV que subes.</p>
            <SaveState status={status} reading={reading} firstIssue={issues[0]?.label} onReview={() => void reviewFields()} />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon" disabled={!!reading} aria-label="Más acciones del perfil" />}>
                {reading ? <Spinner /> : <EllipsisIcon />}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void fill()}>
                  Llenar con tu CV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => jsonInput.current?.click()}>Importar JSON</DropdownMenuItem>
                <DropdownMenuItem onClick={exportJson}>Exportar JSON</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="button" variant="outline" disabled={!!reading || status === "saving"} onClick={() => void reviewFields(true)}>
              Guardar
            </Button>
            <ResumePreviewButton />
          </div>
        </div>
        {issues.length > 0 && (
          <Alert variant="destructive" className="mt-6">
            <AlertTitle>No se guardó: corrige esto</AlertTitle>
            <AlertDescription>
              <ul className="flex flex-col gap-1">
                {issues.slice(0, 5).map((i) => (
                  <li key={i.path} className="min-w-0 break-words">
                    <Button type="button" variant="link" size="xs" className="h-auto min-h-0 max-w-full p-0 text-xs" onClick={() => revealField(i.path, !!reduceMotion)}>
                      {i.label}
                    </Button>
                    : {i.message}
                  </li>
                ))}
              </ul>
              {issues.length > 5 && <p className="text-xs">Y {issues.length - 5} más.</p>}
            </AlertDescription>
          </Alert>
        )}
        {aiDown && <AiUnavailable className="mt-6" />}

        <div className="flex flex-col gap-10 pt-8">
          <ListGroup label="Quién eres" description="Lo básico para que te encuentren y te contacten.">
            <ResumeSection id="datos" title="Datos personales" description="Tu nombre y tu título profesional. El nombre es lo único obligatorio.">
              <PersonalFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="titulares" title="Titulares" description="Frases que complementan tu título. Puedes guardar varios grupos y elegir cuál usa tu CV.">
              <TaglineGroupsField />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="contacto" title="Contacto" description="Cómo te contactan las empresas.">
              <ContactFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="resumen" title="Resumen profesional" description="Dos o tres líneas con quién eres y qué haces mejor.">
              <SummaryFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="disponibilidad" title="Disponibilidad" description="Cuándo puedes empezar y bajo qué condiciones. Solo se imprime lo que elijas.">
              <AvailabilityFields />
            </ResumeSection>
          </ListGroup>
          <ListGroup label="Tu trayectoria" description="Dónde has trabajado, qué estudiaste y qué sabes hacer.">
            <ResumeSection id="experiencia" title="Experiencia laboral" description="Tus empresas y los cargos de cada una, con logros medibles.">
              <CompanyExperienceFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="educacion" title="Educación" description="Estudios formales y su fecha.">
              <EducationFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="habilidades" title="Habilidades" description="Herramientas y conocimientos, agrupados por categoría.">
              <SkillsFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="idiomas" title="Idiomas" description="Los que hablas y tu nivel.">
              <LanguagesFields />
            </ResumeSection>
            <ListSep />
            <ResumeSection id="proyectos" title="Proyectos" description="Trabajos destacados o casos de estudio, con enlace si lo tienen.">
              <ProjectsFields />
            </ResumeSection>
          </ListGroup>
          {visible.length > 0 && (
            <ListGroup label="Más secciones" description="Opcionales: las que agregaste.">
              {visible.map(({ key, title, description, Fields }, i) => (
                <div key={key} className="contents">
                  {i > 0 && <ListSep />}
                  <ResumeSection id={key} title={title} description={description}>
                    <Fields />
                    <Button type="button" variant="ghost" className="self-start text-muted-foreground" onClick={() => removeSection(key)}>
                      Quitar sección
                    </Button>
                  </ResumeSection>
                </div>
              ))}
            </ListGroup>
          )}
        </div>

        {hidden.length > 0 && (
          <div className="flex flex-col items-start gap-2 pt-6">
            <p className="text-xs text-muted-foreground">No todos los perfiles las necesitan: agrega solo las que apliquen.</p>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>
                Agregar sección
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {hidden.map((o) => (
                  <DropdownMenuItem key={o.key} onClick={() => setAdded((a) => [...a, o.key])}>
                    {o.title}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </form>
      <ResumeProgress />
      <JsonImportDialog plan={jsonPlan} onConfirm={confirmJson} onCancel={() => setJsonPlan(null)} />
      <FillConfirmDialog plan={pending} onConfirm={confirmFill} onCancel={() => setPending(null)} />
    </FormProvider>
  )
}

const SAVE_TEXT: Record<Exclude<SaveStatus, "invalid">, string> = { idle: "", saved: "Guardado", pending: "Sin guardar", saving: "Guardando…" }

/** Estado del guardado automático, discreto y leído por los lectores de pantalla. Con un campo obligatorio sin llenar es un enlace que lleva al primero. Mientras se lee un CV o un JSON, dice qué está pasando. */
function SaveState({ status, reading, firstIssue, onReview }: { status: SaveStatus; reading: string | null; firstIssue?: string; onReview: () => void }) {
  return (
    <span role="status" aria-live="polite" className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      {reading ? (
        <>
          <Spinner className="size-3.5" />
          <span className="truncate">{reading}</span>
        </>
      ) : status === "invalid" ? (
        <Button type="button" variant="link" size="xs" className="h-auto min-h-0 p-0 text-xs text-destructive" onClick={onReview}>
          {firstIssue ? `Sin guardar: ${firstIssue}` : "Sin guardar: revisa los campos"}
        </Button>
      ) : (
        <>
          {status === "saved" && <CheckIcon className="size-3.5 shrink-0" aria-hidden />}
          <span className="truncate">{SAVE_TEXT[status]}</span>
        </>
      )}
    </span>
  )
}
