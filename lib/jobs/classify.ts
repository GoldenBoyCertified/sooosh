import { fold } from "@/lib/keywords/normalize"
import { getRoleRules, ruleMatches } from "@/lib/jobs/role-rules-core"

/**
 * Familia de cargo de una oferta, SIN IA: reglas sobre el título (lo más específico) y, si el título no alcanza, sobre el área que la
 * fuente declara («Engineering», «Design / UX»…) y las habilidades de la oferta. La IA entra después solo para lo ambiguo (ver docs/PLAN-IA.md).
 * `tecnologia` = cualquiera de las familias técnicas: es lo que activa el filtro «Tecnología» del buscador.
 */
export const FAMILIES = {
  desarrollo: "Desarrollo de software",
  datos: "Datos e IA",
  "diseno-digital": "Diseño digital (UX/UI, producto)",
  "diseno-industrial": "Diseño industrial y de producto",
  "diseno-espacios": "Diseño de interiores y arquitectónico",
  producto: "Producto",
  infraestructura: "Infraestructura y nube",
  calidad: "Calidad (QA)",
  seguridad: "Seguridad informática",
  "gestion-ti": "Gestión de tecnología",
  "soporte-ti": "Soporte TI",
  "consultoria-ti": "Consultoría TI y ERP",
  ventas: "Ventas y negocios",
  marketing: "Marketing y comunicación",
  finanzas: "Finanzas y contabilidad",
  operaciones: "Operaciones y logística",
  rrhh: "Personas y talento",
  atencion: "Atención al cliente",
  administracion: "Administración",
  legal: "Legal y cumplimiento",
  otros: "Otros",
} as const
export type Family = keyof typeof FAMILIES

/** Familias DENTRO del alcance de la app. El nombre es histórico: desde el 30-dic-2026 también cubre el diseño industrial y de interiores (Juan, 30-dic-2026; moda y las ingenierías eléctrica, electrónica y mecánica se quitaron el mismo día). */
export const TECH_FAMILIES: ReadonlySet<Family> = new Set<Family>(["desarrollo", "datos", "diseno-digital", "diseno-industrial", "diseno-espacios", "producto", "infraestructura", "calidad", "seguridad", "gestion-ti", "soporte-ti", "consultoria-ti"])
export const isTechFamily = (f: Family | null | undefined): boolean => !!f && TECH_FAMILIES.has(f)

const r = (s: string) => new RegExp(s)

/**
 * Falsos amigos (Juan, 19-dic-2026: la app es solo de tecnología, diseño, datos, desarrollo e IA): títulos con una palabra del sector («desarrollador», «QA», «telecomunicaciones»,
 * «designer», «AI») que no son de él. Se miran ANTES que las reglas por familia.
 */
const OUT_OF_SCOPE: [Family, RegExp][] = [
  // trabajos por tarea para «entrenar IA»: idiomas, medicina, química…; no son puestos de tecnología
  ["otros", r("\\bai (training|trainer|content specialist|feedback|evaluation)|\\bai trainers?\\b|\\b(audio|content) evaluator\\b|\\binterpreter\\b|\\btranslat(or|ion)\\b|\\blanguage specialist\\b")],
  ["otros", r("\\b(docente|profesor(es|a)?|pregrado|posgrado)\\b")],
  ["ventas", r("^(asesor(es)?|ejecutiv[oa]|vendedor(a)?|agente|teleoperador(a)?)\\b.*\\b(comercial(es)?|ventas|telecomunicaciones|negocios)\\b|\\bvendedor(a)?\\b|^asesor(a)?\\b.*\\b(interiores|diseno)\\b")],
  ["operaciones", r("\\b(qa|qc)\\b.*\\b(electric\\w*|mecanic\\w*|planta|plant|quimic\\w*|civil|obra|alimentos)\\b|\\b(electric\\w*|mecanic\\w*)\\b.*\\b(qa|qc)\\b")],
  // diseño instruccional (educación), de viajes y de eventos: no son diseño de producto ni gráfico (el resto del diseño SÍ entra desde el 30-dic-2026)
  // moda, textil, calzado y joyería: fuera (Juan, 30-dic-2026)
  ["otros", r("\\bdisen\\w* (de )?(modas?|vestuario|textil|calzado|joyas?|joyeria|accesorios)\\b|\\bfashion design|\\bpatronist[ao]|\\bpatronaje")],
  // «diseñador» de ingeniería (energía, HVAC, estructuras, redes, producción): no es diseño visual ni de producto
  ["otros", r("\\bdisenador(a)? (de )?(energia|sistemas? de|hvac|aire acondicionado|mecanic\\w*|electric\\w*|estructur\\w*|redes|dotaciones|obra|produccion|planta)\\b|\\bdisenos? (electric\\w*|estructural\\w*|hidraulic\\w*|mecanic\\w*)")],
  ["otros", r("\\b(travel|instructional)\\b.*\\bdesign|\\bdise(no|nador\\w*) (instruccional|de eventos|organizacional|de cargos|de viajes)")],
  ["otros", r("\\bdesarrollador(a)? (tat|comercial|de (negocios|mercado|zona))\\b|\\bdesarrollo (organizacional|de industria)\\b")],
]

/** Reglas en orden: gana la primera que coincide. Se aplican al título sin tildes ni mayúsculas. */
const TITLE_RULES: [Family, RegExp][] = [
  // ── TI y datos (30-dic-2026, fase 2 del plan «no perder ofertas»): cargos reales que las reglas anteriores dejaban fuera. Probados con `tests/fixtures/gold-titles.json`.
  ["datos", r("^(?!.*\\b(proteccion|privacidad|personales|maestros|legal|abogad\\w*)\\b)(?=.*\\b(administrador|analista|consultor|ingeniero|cientifico|arquitecto|especialista|director|gerente|jefe|lider|becario|trainee|practicante|alumno|aprendiz|coordinador)\\b).*\\b(power ?bi|bases? de datos|business intelligence|inteligencia de negocios?|data science|ciencia de datos|ingenieria de datos|inteligencia artificial|(soluciones|agentes|aplicada) ia|gestion de datos|datos y analitica)\\b|\\bbi (consultant|trainee|analyst|developer|engineer)\\b|\\bdata (science|reporting)\\b")],
  ["seguridad", r("\\b(analista|auditor|consultor|ingeniero|especialista|coordinador|gerente|jefe|oficial|arquitecto)\\b.*\\b(seguridad (ti|it|tic|digital|de (la )?informacion|informatica|cibernetica)|amenazas cti|riesgos? tecnologic\\w*)\\b|\\bauditor (interno |de )?((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|tecnologia|sistemas)|\\bauditor seguridad (?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\bauditor (?<![a-z])(?:ti|it|tic|tics)(?![a-z])")],
  ["datos", r("\\banalista de negocios? y datos\\b|\\b(ingeniero|especialista|analista|consultor|arquitecto) (senior |semi senior |junior )?(de |en )?(migracion de datos|modelador de datos|modelado de datos|bi\\b)|\\bespecialista modelador de datos|\\bmodelador de datos")],
  ["seguridad", r("\\b(ingeniero|analista|especialista) (de )?(automatizacion de )?seguridad( (de )?(desarrollo|aplicaciones|la informacion|cloud|infraestructura))*\\b(?! (industrial|ocupacional|fisica|vial|laboral|y salud|y medio))|\\bseguridad (en )?desarrollo de aplicaciones")],
  ["calidad", r("\\bautomatizador(a)? de pruebas")],
  ["consultoria-ti", r("\\b(analista|consultor|configurador|especialista|ingeniero)\\b.*\\b(erp|dynamics|itsm)\\b|\\banalista (funcional|tecnico) ((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|erp)\\b|\\bconsultor funcional (?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\bconsultor erp")],
  ["desarrollo", r("\\banalista de desarrollo (de )?((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|tecnologico|y soporte|y automatizacion)|\\banalista de automatizacion y desarrollo|\\banalista de soluciones web|\\bcoordinador de desarrollo (?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\barquitecto de softw\\w+|\\bweb scraping|\\bauxiliar de desarrollo agentes ia")],
  ["soporte-ti", r("\\bsoporte ((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|nivel \\d|informatico)\\b|\\b(analista|tecnico) soporte en sitio\\b|\\b(analista|tecnico|auxiliar|asistente|aprendiz|alumno|practicante|dispatcher|agente|ingeniero|especialista|operador|monitor)\\b.*((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\binformatic[oa]\\b)|\\b(aprendiz|alumno|practicante|auxiliar|asistente|tecnico|analista)s? (en practica )?(de |en |para el area )?sistemas\\b(?! (integrad|de gestion|hvac|de proteccion|de calidad|sst|de izaje|de aire|de climatizacion))")],
  ["gestion-ti", r("\\b(coordinador|jefe|gerente|director|lider|coo|cio)\\b.*(?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\bdirector de (desarrollo )?tecnologi\\w*")],
  ["infraestructura", r("\\badministrador (?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\barquitecto (de |en |senior de |corporativ\\w* de )?((?<![a-z])(?:ti|it|tic|tics)(?![a-z])|tecnologi\\w*)")],
  // Diseño de producto y liderazgo de diseño / investigación UX / producto (Juan es product designer, 30-dic-2026): variantes en inglés y español que no cubrían las reglas.
  ["diseno-digital", r("\\b(head of (product )?design|design (lead|manager|director|principal|technologist|ops)|(?<!mechanical |electrical |civil |structural |hardware |industrial )design engineer|designops|vp (of )?design|chief design officer|creative director|concept artist|character artist|environment artist|technical artist|ui artist|ux artist|illustrator|animator|motion artist)\\b")],
  ["diseno-digital", r("\\b(director|lider|jefe|gerente|coordinador)(a)? de (diseno|experiencia de usuario|ux)\\b(?! (de )?(modas?|vestuario|textil|calzado|instruccional|organizacional|curricular|pedagogic\\w*|mecanic\\w*|electric\\w*|estructural|ingenieria|obra|produccion|energia))|\\b(investigador|investigadora)(a)? (de )?(ux|usuarios?|experiencia de usuario)\\b|^experiencia de usuario$|\\bespecialista en experiencia de usuario|\\barquitect[oa] de informacion\\b")],
  ["producto", r("^product$|\\b(vp (of )?product|dueno de producto|product (strategist|consultant|discovery|growth)|discovery lead|cpo|chief product officer|estratega de producto|especialista (de|en) producto digital|gestion de producto)\\b")],
  // Hallazgos de la auditoría de portales (fase 5, 30-dic-2026).
  ["gestion-ti", r("\\b(encargado|project manager|gestor de proyectos|lider de proyectos?)\\b.*(?<![a-z])(?:ti|it|tic|tics)(?![a-z])|\\bgestor de proyectos perfil tecnologico")],
  ["soporte-ti", r("^(practica|practicantes?|alumno|aprendiz)( profesional| universitarios?)?( del| de| en)?( area)?( de)? (tecnologia|informatica|sistemas)\\b|^practicantes universitarios .*\\b(datos|analitica|tecnologia)\\b")],
  ["desarrollo", r("^aprendiz de desarrollo$|\\bespecialista web\\b|\\bespecialista en runbooks")],
  ["datos", r("^practica\\b.*\\b(datos|bi)\\b.*\\b(bi|datos|automatizacion)\\b")],
  // «Analista/Líder/Director de producto» a secas (con la empresa al final) es producto digital; el producto físico o de un sector (terminado, textil, retail…) no.
  ["producto", r("^(?!.*\\b(terminado|textil|quimic\\w*|iluminacion|inmobiliario|alimenticio|farmaceutic\\w*|oftalmologico|sector|retail|marketing|banco|seguros|garantias|averias|commerce)\\b)(lider|gerente|jefe|director|analista|especialista|coordinador)( de)? producto( (senior|junior|ssr|sr|jr))?( [a-z]+){0,4}( \\d+)?$")],
  // «sales engineer» y similares son ventas, no desarrollo
  ["ventas", r("\\b(sales|pre-?sales|ventas|vendas) ?(engineer|ingenier)|\\b(solutions?|sales) engineer\\b(?!.*(software|data))")],
  // Creativos y visuales (30-dic-2026: Magneto los traía como «dudosos» y casi nunca se abrían): audiovisual, dirección creativa o de arte, ilustración, animación 3D, modelado y prácticas de diseño.
  ["diseno-digital", r("\\b(disenador(a)? (audiovisual|multimedia|grafic\\w*|creativ\\w*)|director(a)? (creativ\\w*|de arte)|coordinador(a)? creativ\\w*|publicista creativ\\w*|creativ[oa] (senior|junior|publicidad)|artista (grafic\\w*|digital|conceptual)|ilustrador(a)?|animador(a)? (3d|2d|digital|grafic\\w*)|visualizador(a)? 3d|modelador(a)? (3d|bim)|art director|(practicante|aprendiz|auxiliar|asistente) (de )?diseno( grafico| digital)?)\\b|^disenador(a)?( (jr|junior|senior|sr|ssr|semi ?senior|de experiencia))*$|^disenador(a)? (en )?(medellin|bogota|cali|barranquilla)")],
  // diseño gráfico, de marca y de movimiento también es diseño (19-dic-2026); moda, interiores e industrial se descartan arriba
  ["diseno-digital", r("\\b(brand|graphic|grafico|grafica|visual|motion)\\b.*\\b(design|disen)|\\bdisenador(a)? (grafic|de marca|visual|multimedia)|\\bdiseno (grafico|visual)|\\bbrand design")],
  // diseño industrial, de interiores, de moda (30-dic-2026: «diseño de todo tipo»); van antes del diseño digital para que «diseño industrial» no caiga allí
  ["diseno-espacios", r("\\b(coordinador|dibujante|modelador)\\w* (de )?(estructuras )?bim\\b|\\bcoordinador bim\\b|\\b(disenador(a)?|diseno) (de )?(interiores|espacios|ambientes|exhibicion|stands?|paisaj\\w*|arquitectonic\\w*)|\\binterior design\\w*|\\binteriorista\\b|\\bpaisajista\\b|\\barquitect[oa] (disenador|de diseno|diseno|proyectista|bim|de interiores|de espacios|paisajista)\\b|\\barquitect[oa]\\b.*\\b(interiorismo|remodelacion\\w*|acabados|diseno)\\b|\\bdibujante arquitectonic\\w*|\\bpracticante de arquitectura\\b|\\bvisualizador(a)? 3d arquitectonic\\w*|\\bproyectista arquitectonic\\w*")],
  ["diseno-industrial", r("\\bdisenador(a)? (de )?muebles\\b|\\bdibujante cad\\b|\\bdisenador(a)? (industrial|de empaques?|de envases|de producto fisico)|\\bdiseno (industrial|de empaques?|de envases)\\b|\\bindustrial design\\w*|\\bpackaging design\\w*")],
  // «Diseñador/a» a secas (la portada de Magneto o Chiletrabajos) o con la empresa al final: gráfico/digital, salvo moda, ingeniería e instruccional (que se descartan arriba).
  ["diseno-digital", r("\\bdisenador(a)?\\b(?! (de )?(modas?|vestuario|textil|calzado|joyas?|instruccional|pedagogic\\w*|energia|sistemas|moldes|dotaciones|mecanic\\w*|electric\\w*|hvac|produccion|planta|obra))|\\b(alumno|aprendiz|practicante|becario) (en practica )?(de |en )?diseno\\b|\\banalista de contenidos? digitales? y diseno")],
  ["seguridad", r("\\b(cyber|ciberseguridad|seguridad (de la |informatica|de la informacion)|infosec|appsec|pentest|ethical hack|security (engineer|analyst|architect|specialist)|soc (analyst|l\\d)|siem|secops|sec ops|grc|gestor(a)? de accesos ti|identity (and|&) access)\\b")],
  ["calidad", r("\\b(qa|quality assurance|tester|testing|sdet|atqc|test automation|automation (engineer|tester|framework)|analista de pruebas|ingeniero de pruebas|control de calidad de software)\\b")],
  ["datos", r("\\b(data|datos)\\b.*\\b(analyst|scientist|engineer|engineering|architect|steward|governance|analytics|ops|analista|cientifico|ingenier[oa]|arquitect[oa]|especialista|operational)|\\b(analista|ingenier[oa]|especialista|cientifico|arquitect[oa]|scientist|engineer|analyst) (de |en |of |in )?(data|datos|big data|bi\\b|business intelligence|machine learning|ia\\b|ai\\b)|^ingenieria (de |en )?(datos|data)( \\w+){0,4}$|\\bmachine ?learning\\b|\\bml ?(engineer|ops)\\b|\\b(mlops|llmops|dataops|aiops)\\b|\\bprompt engineer\\w*|\\b(ai|ia|llm)[- ](native )?(engineer|ingenier|developer)|\\bcientista de (dados|datos)\\b|\\bdata consultant\\b|\\bcientifico de datos\\b|\\binteligencia artificial\\b|\\bciencia de datos\\b|\\bbig ?data\\b|\\bbusiness intelligence\\b|\\b(analisis|analitica) de datos\\b|\\b(business|data|people|product) analytics\\b|\\bai (director|lead|architect|strategist)\\b|\\bconversational ai\\b|\\banalytics engineer\\b|\\bbi (developer|analyst|analista)\\b|\\betl\\b|\\bgobierno (de|del) datos?\\b|\\bestrategia de datos\\b|\\b(digital|technical) analytics\\b|\\banalitica digital\\b|\\bga4\\b|\\bai builder\\b|\\bia (y|e) analitica\\b|\\bia generativa\\b|\\b(analista|especialista|lider|jefe|cientifico) (de )?(informacion y )?analitica\\b")],
  ["diseno-digital", r("\\b(ux|ui)\\b|\\bproduct design|\\bdesign systems?\\b|\\bdiseno (ux|ui|de producto|de interfaz|de interfaces|digital|web)|\\bdisenador(a)? (ux|ui|de producto|web|digital|de interfaz|de experiencia)|\\bux (research|writer|designer)|\\bdesign ?ops\\b|\\binteraction design|\\buser research|\\bresearcher\\b|\\bdesigner\\b")],
  ["infraestructura", r("\\b(devops|devsecops|sre|site reliability|cloud|infraestructura|infrastructure|platform engineer|sysadmin|administrador(a)? de (sistemas|redes|bases de datos|plataforma)|dba|database administrator|network|redes|wireless|telecom|telecomunicaciones|kubernetes|systems? (engineer|administrator)|ingenier[oa] de (sistemas|redes|plataforma))\\b|\\bingenieri?a (de |en )?sistemas?\\b|\\bingenier[oa] en sistemas?\\b|\\bdata cent(er|re)\\b")],
  ["soporte-ti", r("\\b(it support|soporte (tecnico|ti|informatico|n[123]|de aplicaciones|y adopcion)|help ?desk|mesa de ayuda|service desk|it analyst|analista (de )?(ti|it)|servicio ti|soporte (y )?hardware|analista de soporte (y )?hardware|tecnico (en )?(soporte|informatic|computacion|sistemas)|ingeniero de soporte|support engineer|technical support)\\b|\\b(auxiliar|asistente|tecnico)( profesional)? (de |en )?(sistemas|informatica|computacion)\\b(?! (de )?(gestion|integrad\w*|calidad|seguridad y salud))")],
  ["producto", r("\\b(product (manager|owner|lead|analyst|operations|ops|builder|business analyst|execution|specialist)|gerente de producto|jefe de producto|head of product|chief product|po\\b|product management)\\b|\\b(analista|especialista|lider|coordinador(a)?|gerente|jefe) de producto digital\\b|^(lider|gerente|jefe|director(a)?|analista|especialista|coordinador(a)?) de producto( (senior|junior|ssr|sr|jr))?$")],
  ["consultoria-ti", r("\\bsap\\b.*\\b(consultant|consultor|functional|funcional|expert|especialista|implementador|developer|abap|basis|btp|successfactors|architect|arquitecto)\\b|\\b(lider )?implementador\\b.*\\bsap\\b|\\bsap (basis|abap|btp|successfactors)\\b|\\b(consultor|consultant|especialista|desarrollador|programador|arquitecto|expert|preventa|gerente (de proyectos? )?)\\b.*\\bsap\\b|\\b(lider|analista) (tecnico|funcional) .*\\bsap\\b|\\b(jefe|gerente|lider|coordinador|director)\\b.*\\b(aplicaciones|soluciones|sistemas|plataforma|desarrollo)\\b.*\\bsap\\b|\\b(mulesoft|outsystems|middleware|boomi|tibco)\\b|\\b(erp|oracle|salesforce|dynamics|servicenow|workday|netsuite)\\b.*\\b(consult|especialista|analista|developer|abap|functional|funcional|jefe|lider|architect)|\\b(consultor|consultant|especialista|analista|jefe|lider) (de )?(sap|erp|oracle|salesforce|dynamics|servicenow|workday|netsuite)\\b|\\b(jefe|gerente|lider|coordinador|director)\\b.*\\b(erp|oracle|salesforce|dynamics|servicenow|workday|netsuite)\\b|\\bsoluciones (ti|tecnologicas|de tecnologia)\\b|\\bconsultor(a)? (ti|de sistemas|tecnologico)|\\banalista (de )?tecnologias?\\b(?! (de )?(alimentos|leche|lacteos|carnes|cosmeticos|textil|materiales|polimeros|plasticos|quimic\w*|sst))")],
  ["desarrollo", r("\\b(product engineer|solutions architect|developers?|desarrolladores|desarrolladora|desarrollador|sw|programador(a)?|software|front[- ]?end|back[- ]?end|full[- ]?stack|fullstack|mobile (developer|engineer)|android|ios|web developer|arquitect[oa] de (software|soluciones|sistemas|ti|datos)|iot|embedded|firmware|ingenier[oa] (de )?(software|desarrollo)|analista (programador|desarrollador|de sistemas(?! (integrad\w*|de gestion))|funcional ti)|devs?|ingeniero full|lider tecnico|tech lead|technical lead|arquitect[oa] (de )?(microservicios|automatizacion|integracion)|desarrollo e integraciones|agile team facilitator|node\\.?js|react|java|python|\\.net|php|golang|laravel|django|angular|vue)\\b")],
  ["gestion-ti", r("\\b(scrum coach|technical program manager|scrum master|agile coach|engineering manager|engineering (director|lead)|director(a)? (of|de) (engineering|ingenieria)|vp (of )?engineering|head of engineering|cto|chief technology|director(a)? de tecnologia|gerente de (tecnologia|ti|sistemas|desarrollo|ingenieria)|jefe de (tecnologia|ti|sistemas|desarrollo)|delivery manager|it manager|it director|technology manager)\\b|\\b(coordinador(a)?|lider|gestor(a)?) (de )?(ti|it|tecnologias?)\\b(?! (de )?(alimentos|leche|lacteos|carnes|cosmeticos|textil|materiales|quimic\w*|sst))")],
  ["legal", r("\\b(legal|abogad|juridic|lawyer|attorney|counsel|compliance|cumplimiento normativo|privacy)\\b")],
  ["ventas", r("\\b(sales|ventas|vendas|vendedor|vendedora|comercial|account (executive|manager)|kam|key account|sdr|bdr|business development|desarrollo de negocios|ejecutiv[oa] de (cuentas|negocios|ventas|onboarding)|gtm|partnerships?|growth sales|asesor(a)? (comercial|de ventas)|consultor(a)? de vendas|corretor)\\b")],
  ["marketing", r("\\b(marketing|seo|sem|sea|content|contenido|community manager|social media|brand|branding|growth|\\bpr\\b|relaciones publicas|comunicacion|comunicaciones|e-?commerce|publicidad|copywriter|media buyer|performance|crm marketing|influencer|eventos|events|trade marketing|growth & e-commerce)\\b")],
  ["finanzas", r("\\b(financ|contab|contador|contadora|accountant|accounting|tesorer|treasury|auditor|audit|controller|payroll|nomina|cobranza|recaudacion|credit|credito|riesgo|risk|fraud|fraude|tax|impuestos|fiscal|billing|facturacion|cuentas por|finance|financial|control de gestion|planeamiento financiero|fp&a)\\w*")],
  ["rrhh", r("\\b(recursos humanos|rrhh|hr|human resources|talent|talento|reclutador|recruiter|recruiting|people|seleccion|capacitacion|training|treinamento|compensaciones|bienestar|employer branding)\\b")],
  ["atencion", r("\\b(customer (service|support|experience|success|care)|atencion al cliente|servicio al cliente|contact center|call center|agente de (contact|atencion|servicio)|cx|experiencia del cliente|soporte al cliente|asesor(a)? de servicio)\\b")],
  ["operaciones", r("\\b(operations?|operaciones|logistic\\w*|supply|almacen|bodega|warehouse|operari[oa]|conductor|driver|rider|reparto|planta|produccion|mantenimiento|procesos|process|lean|cadena|compras|procurement|purchasing|inventari\\w*|despacho|transport\\w*|jefe de proyecto|project manager|gerente de proyecto|implementacion)\\b")],
  ["administracion", r("\\b(administrativ[oa]|asistente|secretari[oa]|recepcion\\w*|office|data entry|digitador|auxiliar|asesor(a)? educativ)\\b")],
]

/** Área que declara la fuente (Get on Board, ATS) → familia; solo se usa si el título no decidió. */
const DEPARTMENT_RULES: [Family, RegExp][] = [
  ["seguridad", r("cyber|security|seguridad")],
  ["calidad", r("\\bqa\\b|quality|testing|calidad")],
  ["datos", r("data|machine learning|\\bai\\b|analytics|datos|bi\\b")],
  ["diseno-digital", r("design|diseno|\\bux\\b")],
  ["infraestructura", r("devops|sysadmin|infrastructure|infraestructura|platform|\\bit ops|network")],
  ["soporte-ti", r("\\bit\\b|help ?desk|it support|tecnologia de la informacion")],
  ["producto", r("\\bproduct\\b|producto")],
  ["desarrollo", r("engineering|programming|software|development|desarrollo|ingenieria|technology|tecnologia|\\btech\\b|r&d")],
  ["ventas", r("sales|ventas|business development|partnerships|account")],
  ["marketing", r("marketing|brand|communications|comunicacion|content")],
  ["finanzas", r("financ|accounting|contab|treasury|legal & finance")],
  ["rrhh", r("people|human resources|\\bhr\\b|talent|recursos humanos")],
  ["atencion", r("customer|support|atencion|\\bcx\\b|success")],
  ["legal", r("legal|compliance")],
  ["operaciones", r("operations|operaciones|logistic|supply")],
]

const TECH_SKILLS = 2

/** Ingenierías que no son de tecnología: no pasan por el respaldo de «engineer». */
const OTHER_ENGINEERING = r("\\b(industrial|civil|quimic|mecanic|electric|electronic|mining|minas|agronom|ambiental|petrol|construccion|biomedic|alimentos|procesos)\\b")

export type Classification = { family: Family; tech: boolean; basis: "titulo" | "area" | "habilidades" | "ninguna" }

export function classifyRole(input: { title: string; department?: string | null; skills?: string[] }): Classification {
  // «Arquitecto/a», «Jefe(a)»: se quitan las marcas de género para que las reglas vean la palabra completa.
  // Los portales ponen el título en la dirección y «diseñador/a» llega como «disenador a»: se une la «a» suelta que sigue a un cargo en -o/-or/-er («disenador a grafico a» → «disenador grafico»).
  const title = fold(input.title).replace(/\(a\)|\(o\)|\/a\b|\/o\b/g, "").replace(/\b(\w+(?:o|or|er)) a\b(?= |$)/g, "$1").replace(/\b(\w{3,}[bcdfghjklmnpqrstvwxyz]o)a\b/g, "$1").replace(/\b(\w+(?:dor|tor)|aprendiz)a\b/g, "$1").replace(/\bdisenn/g, "disen").replace(/ +/g, " ").trim()
  // Reglas editables (Juan): «excluir» manda sobre todo; «incluir» solo actúa cuando las reglas fijas no ubicaron el título.
  const extra = getRoleRules()
  if (extra.some((r) => r.kind === "excluir" && ruleMatches(r, title))) return { family: "otros", tech: false, basis: "titulo" }
  for (const [family, re] of [...OUT_OF_SCOPE, ...TITLE_RULES]) if (re.test(title)) return { family, tech: isTechFamily(family), basis: "titulo" }
  const added = extra.find((r) => r.kind === "incluir" && r.family && r.family in FAMILIES && ruleMatches(r, title))
  if (added) return { family: added.family as Family, tech: isTechFamily(added.family as Family), basis: "titulo" }
  // «Ingeniero/Engineer» genérico: tecnología solo si hay otra señal (área o varias habilidades técnicas) y no es otra ingeniería.
  const dept = input.department ? fold(input.department) : ""
  const generic = /\b(engineer|ingenier[oa]|arquitect[oa]|analista|specialist|especialista|consultor\w*|lead|lider)\b/.test(title) && !OTHER_ENGINEERING.test(title)
  const deptFamily = dept ? DEPARTMENT_RULES.find(([, re]) => re.test(dept))?.[0] : undefined
  if (deptFamily) return { family: deptFamily, tech: isTechFamily(deptFamily), basis: "area" }
  if (generic && (input.skills?.length ?? 0) >= TECH_SKILLS && /\b(engineer|ingenier[oa]|developer)\b/.test(title)) return { family: "desarrollo", tech: true, basis: "habilidades" }
  // Cargo ambiguo («Analista», «Especialista», «Líder», «Consultor»…) que ninguna regla del título ubicó: lo decide lo que la oferta pide.
  // Con varias habilidades técnicas de una misma familia es de esa familia; con una o ninguna, se queda fuera (no se abre al azar).
  if (generic && !OTHER_ENGINEERING.test(title)) {
    const bySkills = familyBySkills(input.skills ?? [])
    if (bySkills) return { family: bySkills, tech: true, basis: "habilidades" }
  }
  return { family: "otros", tech: false, basis: "ninguna" }
}

const SKILL_FAMILIES: { family: Family; min: number; skills: Set<string> }[] = [
  { family: "desarrollo", min: 2, skills: new Set(["javascript", "typescript", "java", "c#", "c++", "golang", "php", "ruby", "rust", "scala", "kotlin", "swift", "react", "angular", "vue", "next.js", "node.js", "django", "flask", "spring boot", ".net", "html/css", "tailwind css"]) },
  { family: "datos", min: 3, skills: new Set(["sql", "python", "power bi", "tableau", "looker", "spark", "airflow", "dbt", "snowflake", "bigquery", "pandas", "numpy", "scikit-learn", "tensorflow", "pytorch", "r"]) },
  { family: "infraestructura", min: 2, skills: new Set(["aws", "azure", "google cloud", "docker", "kubernetes", "terraform", "linux", "ci/cd"]) },
]
function familyBySkills(skills: string[]): Family | null {
  const have = new Set(skills.map((x) => x.toLowerCase()))
  let best: { family: Family; n: number } | null = null
  for (const f of SKILL_FAMILIES) {
    const n = [...f.skills].filter((x) => have.has(x)).length
    if (n >= f.min && (!best || n > best.n)) best = { family: f.family, n }
  }
  return best?.family ?? null
}
