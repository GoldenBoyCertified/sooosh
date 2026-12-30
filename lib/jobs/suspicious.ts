import { fold } from "@/lib/keywords/normalize"

/**
 * «Descartadas sospechosas» (fase 4 del plan, 30-dic-2026): títulos que el clasificador dejó fuera pero que mencionan algo del sector.
 * Se revisan en Ajustes → Administración y un toque («Era válida») crea la regla que los rescata. No decide nada: solo avisa.
 */
const SUSPECT =
  /\b(sistemas?|informatic[oa]s?|software|datos|data|digital(es)?|web|apps?|ux|ui|producto|cloud|redes|programad\w*|desarroll\w*|qa|tester|scrum|product|ti|it|tic|telecom\w*|multimedia|grafic[oa]s?|3d|cad|bim|analitica|bi|ia|crm|erp|sap|automatiz\w*|rpa|api|inteligencia|ciberseguridad|tecnolog\w*|disen\w*|creativ[oa]s?|devops|machine learning|power ?bi)\b/
const NOT_SECTOR = /\b(medic\w*|enfermer\w*|quimic\w*|obra|civil|contab\w*|ventas?|vendedor\w*|asesor\w*|comercial|logistic\w*|clinic\w*|laborator\w*|farmac\w*|industrial|mecanic\w*|electric\w*|alimento\w*|salud|nomina|cocina|ensamble|bodega|mercader\w*|educa\w*|abogad\w*|moda|modas|vestuario|textil|sst|sgsst|aseo|conductor|operari\w*)\b/

export const isSuspicious = (title: string): boolean => {
  const t = fold(title)
  return SUSPECT.test(t) && !NOT_SECTOR.test(t)
}
