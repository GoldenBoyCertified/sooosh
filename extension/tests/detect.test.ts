/**
 * Pruebas del detector con frases típicas de formularios en español, inglés y portugués ESCRITAS AQUÍ, no tomadas de las fixtures:
 * comprueban que el vocabulario generaliza y que las reglas de seguridad (sensible, contexto, conflicto, «name» sin apoyo) se cumplen.
 */
import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { detect, detectAll, SEGURO } from "../core/detect"
import { collectFields, type RawField } from "../core/fields"

const mk = (p: Partial<RawField> & { label: string }): RawField => ({
  key: "k", tag: "input", type: "text", role: "", name: "", id: "", autocomplete: "", placeholder: "", required: false,
  options: [], group: false, controls: [], disabled: false, readOnly: false, hasValue: false, value: "", custom: false, context: "", ...p,
})
const kindOf = (label: string, extra: Partial<RawField> = {}) => detect(mk({ label, ...extra })).kind

describe("datos del perfil: inglés, español y portugués", () => {
  test.each([
    // inglés
    ["First name", "first_name"], ["Given name", "first_name"], ["Last name", "last_name"], ["Surname", "last_name"], ["Full name", "full_name"],
    ["First and last name", "full_name"], ["Email address", "email"], ["E-mail", "email"], ["Mobile phone", "phone"], ["Phone number", "phone"],
    ["What's your phone number?", "phone"], ["Your LinkedIn profile", "linkedin"], ["Link to your portfolio", "website"], ["Personal website", "website"],
    ["Current employer", "current_company"], ["Current job title", "current_title"], ["Country of residence", "country"], ["City", "city"],
    ["Where are you currently located?", "location"], ["Please share your LinkedIn profile URL", "linkedin"], ["GitHub", "github"],
    // español
    ["Nombres", "first_name"], ["Apellidos", "last_name"], ["Nombre completo", "full_name"], ["Correo electrónico", "email"],
    ["Dirección de correo electrónico", "email"], ["Teléfono", "phone"], ["Número de celular", "phone"], ["Ciudad de residencia", "city"],
    ["País de residencia", "country"], ["Perfil de LinkedIn", "linkedin"], ["Sitio web", "website"], ["Empresa actual", "current_company"],
    ["Cargo actual", "current_title"], ["¿Cuál es tu correo electrónico?", "email"], ["Ingresa tu número de teléfono", "phone"], ["Tu perfil de GitHub", "github"],
    // portugués
    ["Sobrenome", "last_name"], ["Nome completo", "full_name"], ["E-mail", "email"], ["Telefone", "phone"], ["Celular", "phone"], ["Cidade", "city"],
    ["País de residência", "country"], ["Perfil do LinkedIn", "linkedin"], ["Site pessoal", "website"], ["Empresa atual", "current_company"],
    ["Cargo atual", "current_title"], ["Qual é o seu e-mail?", "email"], ["Qual o seu telefone?", "phone"],
    // texto de ayuda que los formularios añaden
    ["Email *", "email"], ["Teléfono (opcional)", "phone"], ["LinkedIn URL (opcional)", "linkedin"], ["Correo electrónico Correo electrónico", "email"],
  ])("«%s» → %s", (label, kind) => {
    expect(kindOf(label)).toBe(kind)
  })

  test("un campo de usuario (no de enlace) lo dice en el formato", () => {
    expect(detect(mk({ label: "What is your GitHub username?" }))).toMatchObject({ kind: "github", format: "handle" })
    expect(detect(mk({ label: "GitHub profile URL" })).format).toBeUndefined()
  })
})

describe("roles de diseño: el portafolio es un enlace del perfil, no una pregunta", () => {
  test.each([
    ["Website/Portfolio", "website"], ["Portfolio URL", "website"], ["Portfolio site + Password", "website"], ["Portfolio & Password", "website"],
    ["Website or portfolio (please share any relevant passwords)", "website"], ["Please provide a link to your online design portfolio.", "website"],
    ["Portafolio de diseño", "website"], ["Enlace a tu portafolio", "website"], ["Behance", "website"], ["Dribbble profile", "website"], ["Github profile (Always recommended)", "github"], ["Portfólio", "website"], ["Link do seu portfólio", "website"], ["Behance / Dribbble link", "website"], ["Link a tu portafolio de diseño", "website"], ["Link to your work samples", "website"], ["Case studies URL", "website"], ["Enlace a tus muestras de trabajo", "website"], ["LinkedIn (recomendado)", "linkedin"],
  ])("«%s» → %s", (label, kind) => expect(kindOf(label)).toBe(kind))
  test.each([
    ["Do you have a portfolio?"], ["¿Tienes portafolio?"], ["LinkedIn or portfolio URL"], ["Upload your resume or portfolio"], ["Do you have work samples?"], ["Describe your case studies"],
  ])("«%s» NO se llena con el sitio web", (label) => expect(kindOf(label)).not.toBe("website"))
  test("un texto largo sobre el portafolio no es un enlace", () => expect(detect(mk({ label: "Describe your portfolio", tag: "textarea", type: "textarea" })).kind).toBe("other"))
})

describe("lo sensible nunca se trata como dato del perfil", () => {
  test.each([
    ["Gender", "gender"], ["Género", "gender"], ["Sexo", "gender"], ["Pronouns", "pronouns"], ["Pronombres", "pronouns"], ["Raza / etnia", "race_ethnicity"],
    ["Raça/Cor", "race_ethnicity"], ["Orientación sexual", "lgbtq"], ["Orientação sexual", "lgbtq"], ["Veterano de las fuerzas armadas", "veteran"],
    ["¿Tienes alguna discapacidad?", "disability"], ["Você é pessoa com deficiência?", "disability"], ["Expectativa salarial", "salary"], ["Pretensão salarial", "salary"],
    ["Expected salary", "salary"], ["Pretensión salarial", "salary"], ["Notice period", "notice_period"], ["Disponibilidad para incorporarte", "notice_period"],
    ["Are you legally authorized to work in this country?", "work_authorization"], ["Do you require visa sponsorship?", "work_authorization"],
    ["¿Tienes permiso de trabajo?", "work_authorization"], ["Nacionalidad", "work_authorization"], ["Você precisa de visto?", "work_authorization"],
    ["Número de documento", "national_id"], ["CPF", "national_id"], ["DNI", "national_id"], ["Social security number", "national_id"],
    ["I agree to the terms and conditions", "consent"], ["Acepto la política de privacidad", "consent"], ["Eu concordo com os termos", "consent"],
    ["I consent to the processing of my personal data", "consent"], ["Autorizo el tratamiento de mis datos", "consent"],
  ])("«%s» → %s", (label, kind) => {
    expect(kindOf(label)).toBe(kind)
  })

  test("las respuestas de un grupo corto delatan lo sensible aunque la pregunta no diga nada", () => {
    expect(kindOf("(Opcional)", { group: true, type: "radio", options: ["Man", "Woman", "Prefer not to say"] })).toBe("gender")
    expect(kindOf("", { group: true, type: "radio", options: ["Yes, I consent", "No, I do not consent"] })).toBe("consent")
    expect(kindOf("Sobre ti", { tag: "select", options: ["Select...", "I am a veteran", "I am not a veteran"] })).toBe("veteran")
  })

  test("una lista larga (países) no se mira: «Isle of Man» no es un género", () => {
    const countries = ["Select...", "Afghanistan", "Albania", "Colombia", "Isle of Man", ...Array.from({ length: 30 }, (_, i) => `País ${i}`)]
    expect(kindOf("Where do you live?", { tag: "select", options: countries })).not.toBe("gender")
  })
})

describe("lo que no es un dato del perfil queda como «otro»", () => {
  test.each(["Why do you want to work here?", "How did you hear about us?", "Preferred name", "Zip code", "Tell us about yourself", "Have you worked here before?", "Cover letter"])(
    "«%s»",
    (label) => expect(kindOf(label, label === "Cover letter" ? { tag: "textarea" } : {})).toBe("other"),
  )
  test("radios, casillas y áreas de texto nunca son datos del perfil", () => {
    expect(kindOf("Phone", { type: "radio", group: true, options: ["Home", "Work"] })).toBe("other")
    expect(kindOf("Email", { tag: "textarea" })).toBe("other")
  })
})

describe("contexto del formulario", () => {
  test("«Nombre» junto a «Apellidos» es el nombre de pila; solo es el nombre completo", () => {
    expect(detectAll([mk({ label: "Nombre" }), mk({ label: "Apellidos" })]).map((d) => d.kind)).toEqual(["first_name", "last_name"])
    expect(detectAll([mk({ label: "Nome" }), mk({ label: "Sobrenome" })]).map((d) => d.kind)).toEqual(["first_name", "last_name"])
    expect(detectAll([mk({ label: "Nombre" })]).map((d) => d.kind)).toEqual(["full_name"])
    expect(detectAll([mk({ label: "Name" })]).map((d) => d.kind)).toEqual(["full_name"])
  })
})

describe("señales y conflictos", () => {
  test("autocomplete manda con la máxima confianza, aunque la etiqueta sea rara", () => {
    expect(detect(mk({ label: "Mi dato", autocomplete: "given-name" }))).toMatchObject({ kind: "first_name", score: 1 })
    expect(detect(mk({ label: "Contact", autocomplete: "section-a shipping email" })).kind).toBe("email")
  })
  test("autocomplete y etiqueta que se contradicen → no se llena (la etiqueta «X» es Twitter)", () => {
    expect(detect(mk({ label: "X", autocomplete: "email" })).kind).toBe("other")
  })
  test("type=email y type=tel bastan", () => {
    expect(detect(mk({ label: "Contacto", type: "email" })).kind).toBe("email")
    expect(detect(mk({ label: "Contacto", type: "tel" })).kind).toBe("phone")
  })
  test("el `name` solo NO basta si la etiqueta dice algo que no reconocemos", () => {
    expect(detect(mk({ label: "Kavak", name: "urls[Other]" })).kind).toBe("other")
    expect(detect(mk({ label: "Preferred first name", name: "first_name" })).kind).toBe("other")
  })
  test("sin etiqueta, el `name` sirve pero queda en «Revisa»", () => {
    const d = detect(mk({ label: "", name: "org" }))
    expect(d.kind).toBe("current_company")
    expect(d.score).toBeLessThan(SEGURO)
  })
  test("etiqueta y `name` que se contradicen → no se llena", () => {
    expect(detect(mk({ label: "Other website", name: "urls[Twitter]" })).kind).toBe("other")
  })
  test("etiqueta y `name` que coinciden suben la confianza", () => {
    expect(detect(mk({ label: "Email", name: "email" })).score).toBeGreaterThan(0.9)
  })
  test("un select con lista de países llamado «location» es un campo de país", () => {
    const countries = ["Select...", "Afghanistan", "Albania", "Colombia", ...Array.from({ length: 30 }, (_, i) => `País ${i}`)]
    expect(kindOf("What is your location?", { tag: "select", options: countries })).toBe("country")
  })
})

describe("archivos", () => {
  test("currículum y carta se distinguen por id, nombre o etiqueta; sin pista, «otro»", () => {
    expect(detect(mk({ label: "Attach", type: "file", id: "resume" })).kind).toBe("resume_file")
    expect(detect(mk({ label: "Adjunta tu hoja de vida", type: "file" })).kind).toBe("resume_file")
    expect(detect(mk({ label: "Attach", type: "file", id: "cover_letter" })).kind).toBe("cover_letter_file")
    expect(detect(mk({ label: "Carta de presentación", type: "file" })).kind).toBe("cover_letter_file")
    expect(detect(mk({ label: "Attach", type: "file", id: "question_123" })).kind).toBe("other")
  })
})

describe("selector de prefijo telefónico", () => {
  const prefixes = ["🇦🇷 +54", "🇧🇴 +591", "🇧🇷 +55", "🇨🇱 +56", "🇨🇴 +57", "🇲🇽 +52"]
  test("un select de prefijos es phone_prefix aunque su etiqueta no diga nada", () => {
    expect(kindOf("Código de país", { tag: "select", options: prefixes })).toBe("phone_prefix")
    expect(kindOf("", { tag: "select", options: prefixes })).toBe("phone_prefix")
  })
  test("un select de países sin prefijos sigue siendo un país", () => {
    const countries = ["Select...", "Afghanistan", "Albania", "Colombia", ...Array.from({ length: 30 }, (_, i) => `País ${i}`)]
    expect(kindOf("Country", { tag: "select", options: countries })).toBe("country")
  })
})

describe("desplegables que la propia página ya eligió (react-select)", () => {
  // El «Country» de Greenhouse: el input queda vacío, pero la opción elegida se ve como un «valor único». Antes se pedía llenarlo a mano aunque ya dijera «+57».
  const html = (shown: string) => `<div><label id="l" for="country">Country</label><div class="select__control"><div class="select__value-container">${shown}<div class="select__input-container"><input id="country" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="l"></div></div></div></div>`
  const field = (shown: string) => {
    const { document } = parseHTML(`<!doctype html><html><body>${html(shown)}</body></html>`)
    return collectFields(document)[0]
  }
  test("con una opción mostrada, el campo ya trae valor", () => {
    const f = field('<div class="select__single-value">+57</div>')
    expect(f.hasValue).toBe(true)
    expect(f.value).toBe("+57")
    expect(f.custom).toBe(true)
  })
  test("sin opción mostrada, sigue vacío", () => {
    const f = field('<div class="select__placeholder"></div>')
    expect(f.hasValue).toBe(false)
    expect(f.value).toBe("")
  })
})
