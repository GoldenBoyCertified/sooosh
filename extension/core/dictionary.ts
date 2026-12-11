/**
 * Vocabulario del detector: español, inglés y portugués. Solo datos y funciones puras (sin DOM).
 * Dos ideas de diseño, ambas salidas de las mediciones de la Fase 0 (docs/INFORME-FASE-0-EXTENSION.md):
 *  1. Se quita el «andamiaje» de la pregunta («What is your…», «Link to your…», «Cuál es tu…», «Qual o seu…») y se compara el sustantivo que queda.
 *     Así «What is your LinkedIn profile URL?» y «Link to your LinkedIn profile» se reconocen sin listar cada frase.
 *  2. Lo sensible tiene su propio vocabulario, amplio, y manda sobre todo lo demás.
 */

/** Minúsculas, sin tildes y sin signos: «Teléfono (móvil)*» → «telefono movil». */
export const norm = (s: string) =>
  s
    .replace(/\((a|o)\)/gi, "") // «autorizado(a)» → «autorizado»
    .replace(/\((s|es)\)/gi, "$1") // «Link(s)» → «Links»
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

/** Arranques de pregunta que no dicen QUÉ se pide. Se quitan de la etiqueta, de largo a corto, hasta que no quede ninguno. */
const LEADS = [
  "please enter", "please share", "please provide", "por favor ingresa", "por favor indica", "give us", "tell us", "link to", "link de", "link do", "url of", "url de", "enlace a", "enlace de",
  "what is", "what s", "whats", "what are", "which is", "cual es", "cual", "qual e", "qual", "please", "por favor", "enter", "share", "provide", "type", "add", "input",
  "ingresa", "ingrese", "indica", "indique", "escribe", "informe", "digite", "insira", "preencha", "comparte", "comparta", "your", "you", "the", "tu", "tus", "su", "sus",
  "seu", "sua", "select", "selecciona", "seleccione", "selecione", "choose", "link", "el", "la", "o", "a",
].sort((a, b) => b.length - a.length)

/** «(opcional)» y similares, y el texto repetido («Email Email»): el extractor ya los limpia, pero el detector no debe depender de eso. */
const TRAILING = /\s+(optional|opcional|opcionais|facultativo|obligatorio|obrigatorio|required|requerido)$/
function dedupe(t: string): string {
  const w = t.split(" ")
  if (w.length >= 2 && w.length % 2 === 0) {
    const h = w.length / 2
    if (w.slice(0, h).join(" ") === w.slice(h).join(" ")) return w.slice(0, h).join(" ")
  }
  return t
}

export function coreLabel(label: string): string {
  // «(Always recommended)», «(recomendado)»: avisos entre paréntesis que no cambian lo que se pide.
  let t = dedupe(norm(label.replace(/\([^)]*(recommended|recomendad|optional|opcional|required|obligator)[^)]*\)/gi, " ")).replace(TRAILING, ""))
  for (let i = 0; i < 8; i++) {
    const before = t
    for (const lead of LEADS) if (t.startsWith(lead + " ")) t = t.slice(lead.length + 1).trim()
    if (t === before) break
  }
  return t
}

/** Etiquetas que, solas, son ambiguas: se resuelven con el contexto del formulario («Nombre» junto a «Apellido» es el nombre de pila). */
export const AMBIGUOUS_NAME = new Set(["name", "nombre", "nome"])

// ---------------------------------------------------------------- datos del perfil (sobre la etiqueta ya «pelada»)
export const LABELS: [string, RegExp][] = [
  ["first_name", /^(first name|given names?|forename|nombres|primer nombre|nombre de pila|primeiro nome|primeiros nomes)$/],
  ["last_name", /^(last name|family name|surname|apellidos?|primer apellido|sobrenomes?|ultimo nome|nome de familia)$/],
  [
    "full_name",
    /^(full name|full legal name|legal name|name and surname|first and last name|first name and last name|candidate name|nombre completo|nombre y apellidos?|nombres y apellidos|nome completo|nome e sobrenome|nombre del candidato)$/,
  ],
  ["email", /^(e ?mail|email address|e mail address|correo|correo electronico|direccion de correo( electronico)?|direccion de e ?mail|endereco de e ?mail|e ?mail id)$/],
  [
    "phone",
    /^(phone|phone number|telephone|telephone number|tel|mobile|mobile phone|mobile number|cell|cell phone|cellphone|contact number|telefono|numero de telefono|numero telefonico|celular|numero de celular|movil|numero de movil|telefone|numero de telefone|numero do celular|whatsapp number|numero de whatsapp)$/,
  ],
  // Portafolio de diseño: el enlace que piden los roles de diseño («Website/Portfolio», «Portfolio site + Password», «Behance», «Dribbble»…). No las preguntas de sí o no.
  ["website", /^(?!(do|have|are|did|describe|tell|explain|why|how|cuentanos|explica|descreva|conte|tienes|tiene|posee|possui|voce tem|usted tiene) )(?!.*\b(linkedin|github|twitter|resume|cv|curriculum)\b)(.* )?(portfolio|portafolio|behance|dribbble|work samples?|samples of (your )?work|case stud(y|ies)|muestras de (tu )?trabajo|amostras de trabalho|casos de estudio)( .*)?$/],
  // Nivel de inglés como pregunta de elegir uno («English Level», «Nivel de inglés», «Qual seu nível de proficiência no Inglês?»). Las de sí/no («¿tienes inglés avanzado?») no entran.
  ["english_level", /^(english( language)?( level| proficiency( level)?| skills?| fluency| language skills?)?|(your )?level of english( proficiency)?|nivel de (ingles|proficiencia (en|de|no) ingles|dominio (del|de) ingles)|dominio (del|de) ingles|nivel de ingles( hablado| escrito| hablado y escrito)?|proficiencia (em|en|no) ingles|nivel de proficiencia (em|en|no|de) ingles|nivel de lengua inglesa)$/],
  ["phone_prefix", /^(country code|phone country code|country phone code|dial(l?ing)? code|codigo de pais|codigo del pais|codigo do pais|codigo pais|prefijo( telefonico| internacional| de pais)?|codigo de area del pais|ddi)$/],
  ["current_company", /^(if you re currently employed )?where are you currently (working|employed)( .*)?$|^(donde|en que empresa) trabajas( actualmente)?$|^onde voce trabalha( atualmente)?$|^em qual empresa (voce )?(esta )?trabalhando( atualmente)?( .*)?$/],
  ["city", /^(en que ciudad( localidad)?|em que cidade|in which city|which city|what city)\b.*\b(vives|vivis|resides|residis|reside|mora|live|based|located)\b.*$/],
  ["city", /^(city|town|ciudad|ciudad de residencia|cidade|cidade de residencia|city of residence|location city|localizacion ciudad|localizacao cidade|ubicacion ciudad)$/],
  [
    "country",
    /^(country|country region|pais|pais de residencia|pais donde resides|country of residence|current country of residence|country you reside in|country you are based in|country you live in|what country are you based in|in which country do you (live|reside)|(which|what) country do you (currently )?(live|reside) in)$/,
  ],
  [
    "location",
    /^((current )?location|current location( (city|state|country|region|province|and))+|current location (no location found|loading).*|ubicacion|ubicacion actual|localizacion|localizacion actual|localizacao|localizacao atual|where are you (currently )?(located|based)|where do you (currently )?(live|reside)|city and country|city state and country|city and state|current city|ciudad y pais|donde vives|donde resides|onde voce mora|onde voce mora atualmente|primary residence|place of residence)$/,
  ],
  ["linkedin", /^(linkedin( profile)?( url| link| username| handle)?|perfil (de |do |no |en )?linkedin|url (de |do )?linkedin|enlace (a |de )?linkedin|link (do|de) linkedin)$/],
  ["github", /^(github( profile)?( url| link| username| handle)?|perfil (de )?github|usuario (de )?github|nombre de usuario (de )?github)$/],
  ["twitter", /^(twitter|x|x twitter|twitter x|twitter handle|twitter profile|twitter url|x profile|x url|twitter x profile|twitter x url)$/],
  [
    "website",
    /^(website|web site|site|sitio web|pagina web|portfolio|portfolio url|portfolio link|portfolio website|personal website|personal site|personal page|other website|other websites|other website url|other profile links? url|other links?|website url|portafolio|sitio personal|site pessoal|pagina pessoal|seu site)$/,
  ],
  [
    "current_company",
    /^(current company|current employer|current organization|company|employer|organization|current company name|current most recent company( name)?|most recent company( name)?|most recent employer|name of (current|current or most recent|your current or most recent) (company|employer)|(the )?name of your current or most recent (company|employer)|empresa actual|empresa|empleador actual|empresa mas reciente|ultima empresa|empresa atual|empresa mais recente)$/,
  ],
  [
    "current_title",
    /^(current (job )?(title|position|role)|current most recent (job )?title|most recent (job )?title|cargo actual|puesto actual|titulo actual|posicion actual|ultimo cargo|ultimo puesto|cargo atual)$/,
  ],
]

/** «Qué pide» según el nombre o el id del control (después de quitar prefijos como `_systemfield_`). `urls[LinkedIn]` (Lever) → «urls linkedin». */
export const NAME_TOKENS: [RegExp, string][] = [
  [/^(first name|given name|fname|firstname)$/, "first_name"],
  [/^(last name|family name|surname|lname|lastname)$/, "last_name"],
  [/^(systemfield )?name$/, "full_name"],
  [/^(systemfield )?email$/, "email"],
  [/^(phone|telephone|mobile|input phone)$/, "phone"],
  [/^country$/, "country"],
  [/^org$/, "current_company"],
  [/^current ?company$/, "current_company"],
  [/^current ?location$/, "location"],
  [/^urls linkedin$/, "linkedin"],
  [/^urls github$/, "github"],
  [/^urls twitter$/, "twitter"],
  [/^urls (portfolio|other)$/, "website"],
  [/^linkedin$/, "linkedin"],
  [/^github$/, "github"],
  [/^twitter$/, "twitter"],
  [/^website$/, "website"],
]

export const AUTOCOMPLETE: Record<string, string> = {
  "given-name": "first_name",
  "family-name": "last_name",
  name: "full_name",
  email: "email",
  tel: "phone",
  "tel-national": "phone",
  country: "country",
  "country-name": "country",
  "address-level2": "city",
  organization: "current_company",
  "organization-title": "current_title",
  url: "website",
}

// ---------------------------------------------------------------- lo SENSIBLE: nunca se llena solo. El orden importa: lo más específico primero.
export const NEVER_RULES: [string, RegExp][] = [
  [
    "national_id",
    /\b(cpf|rg|dni|cedula|curp|rfc|nit|ssn|rut|cnh|social security|seguro social|documento de identidad|documento de identificacion|numero de identificacion|numero de documento|tipo de documento|document type|tipo de identificacion|numero do documento|national id|identity number|identification number|tax id|passport number|numero de pasaporte)\b/,
  ],
  ["race_ethnicity", /(underrepresented|under represented|subrepresentad\w*|sub representad\w*|minorit(y|ies)|minorias?)/],
  ["pronouns", /\b(pronouns?|pronombres?|pronomes?)\b/],
  ["lgbtq", /(\blgbt|\b(sexual orientation|orientacion sexual|orientacao sexual|heterosexual|bisexual|lesbian|gay|queer)\b)/],
  ["veteran", /\b(veterans?|veteranos?|military service|servicio militar|servico militar)\b/],
  [
    "disability",
    /(disabilit|\bcid\b|laudo medico|discapacidad|deficiencia|accommodation|acomodacion|ajustes? razonables?|special needs|necesidades especiales|accessible (and inclusive )?(interview|process)|inclusive interview|neurodivers|neurodivergen|chronic condition|condicion cronica|pessoa com deficiencia|person with disability|accessibility needs|necesidades de accesibilidad|acessibilidade)/,
  ],
  [
    "race_ethnicity",
    /(\b(race|racial|ethnic\w*|raza|etnia|etnica|hispanic|latino|latina|latine|raca|etnicidade|indigenous|indigena|african american|caucasian)\b|^(white|black|asian|native american|pacific islander|middle eastern|asian or asian american|black or african american|native hawaiian or other pacific islander)$)/,
  ],
  ["gender", /\b(gender|genero|sexo|sex|identidade de genero|transgender|transgenero|cisgender|cisgenero|non binary|no binario|nao binario)\b/],
  [
    "work_authorization",
    /(authori[sz]ed to work|authori[sz]ation to work|work authori[sz]ation|legally authori[sz]ed|legal right to work|right to work|eligible to work|legally eligible|sponsor|\bvisa\b|work permit|permiso de trabajo|permiso de residencia|\bvisto\b|visto de trabalho|immigration|inmigracion|imigracao|patrocin|autorizad[oa]s? (a|para) (trabaj|trabalh)|legalmente autoriz|autorizacao de trabalho|estatus legal|situacion legal|citizen|ciudadan|cidadania|nacionalidad|nacionalidade|nationality|passport|pasaporte|passaporte|permanent resident|residente permanente|\bh ?1 ?b\b|refugee|refugiad|green card|validade|validez)/,
  ],
  [
    "salary",
    /(salary|salaries|salario|sueldo|compensation|compensacion|remuneracion|remuneracao|pretension|pretensao|expectativas? salariais?|expectativa salarial|expectativas salariales|expected pay|pay expectation|\bctc\b|\bcurrency\b|\bmoneda\b|\bmoeda\b|honorarios|rango de renta)/,
  ],
  [
    "notice_period",
    /(notice period|periodo de aviso|aviso previo|preaviso|availability to (join|start)|when can you (start|join)|date can you (join|start)|start date|fecha de (incorporacion|inicio)|disponibilidad|disponibilidade|data de inicio|quando voce pode comecar)/,
  ],
  [
    "consent",
    /(consent|consiento|consentimiento|\bi agree\b|\bagree to\b|\bi accept\b|\bacepto\b|aceptar|autorizo|autorizacion|autorizacao|concordo|de acordo|de acuerdo|guardar mis (respuestas|datos|informacion)|futuras solicitudes|save my (answers|responses|information|details)|privacy|privacidad|privacidade|terms and conditions|terminos y condiciones|termos e condicoes|\bgdpr\b|\blgpd\b|data processing|tratamiento de datos|tratamento de dados|proteccion de datos|protecao de dados|contact me about|can contact me|do you agree|you agree|considered for future|future opportunities|oportunidades futuras|double check|acknowledg|\bi confirm\b|confirm that i|have read and understand|\bi have read\b|he leido|mutual consent|arbitrat|agreement to|opt in|mensajes de texto|text messages|\bsms\b)/,
  ],
]

/**
 * Reglas que SÍ se aplican a las opciones de un grupo o un desplegable: lo sensible casi siempre se delata por sus respuestas («Man / Woman», «I am a veteran»,
 * «I consent / I do not consent»). Las demás reglas NO se aplican a las opciones (una lista de países no debe disparar «nacionalidad»).
 */
export const OPTION_RULES: [string, RegExp][] = [
  ["pronouns", /\b(he him|she her|they them)\b/],
  ["gender", /\b(man|woman|male|female|non binary|hombre|mujer|masculino|femenino|homem|mulher)\b/],
  ["race_ethnicity", /(hispanic or latino|american indian|native hawaiian|pacific islander|black or african american|\bparda\b|\bpreta\b|\bbranca\b)/],
  ["veteran", /(i am a veteran|i am not a veteran|protected veteran)/],
  ["consent", /(i consent|i do not consent|do not consent|yes i consent|acepto|no acepto|eu concordo)/],
]
