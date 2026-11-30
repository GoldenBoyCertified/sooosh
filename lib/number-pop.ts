/**
 * «Number pop-in» de transitions.dev (prototipo P9), replicado con `motion` (Juan, 30-nov-2026). Los dígitos que cambian giran en un tambor: el viejo sale hacia arriba (155 ms) y el nuevo sube justo
 * después, retrocede y se asienta con un pequeño rebote pasado el 100 % (600 ms); los dos últimos dígitos entran escalonados (40 ms) y los dígitos iniciales que el número viejo y el nuevo comparten
 * se quedan quietos. Los fotogramas están horneados de un resorte en la referencia (`@keyframes p9-pop-in` y `p9-pop-out`): aquí van tal cual, en `em` para que valgan con cualquier tamaño de letra.
 * ES la única animación de la app que usa `scale` (la regla general es solo opacity, blur y translate): excepción pedida expresamente por Juan, solo para el porcentaje de afinidad ATS.
 */
export const POP = {
  /** segundos: entrada (anticipación + resorte), salida, espera de la entrada tras la salida y escalón entre los dos últimos dígitos */
  dur: 0.6,
  exitDur: 0.155,
  enterDelay: 0.05,
  stagger: 0.04,
  /** desplazamiento y elevación, en em */
  distance: 0.52,
  exitDistance: 0.52,
  lift: 0.125,
  /** desenfoque máximo, en em: la referencia lo da como max(0,067 em, 0,171 em − 2,1 px) (≈ 4 px a 36 px); 0,105 em lo aproxima en los tamaños que usamos */
  blur: 0.105,
} as const

/** Fotogramas (cada 5 %) de la entrada del dígito nuevo: sube desde abajo pequeño y borroso, sube de más, retrocede y se asienta. */
export const POP_IN = {
  times: [0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0],
  y: ["0.52em", "0.5163em", "0.4736em", "0.3685em", "0.2061em", "0.0703em", "0.0041em", "-0.0243em", "-0.034em", "-0.0297em", "-0.0182em", "-0.0063em", "0.0024em", "0.0063em", "0.0064em", "0.0044em", "0.002em", "0.0003em", "-0.0005em", "-0.0004em", "0.0em"],
  scale: [0.7, 0.7, 0.7, 0.7, 0.7624, 0.8824, 0.9901, 1.0213, 1.0299, 1.0261, 1.0161, 1.0055, 0.9979, 0.9944, 0.9944, 0.9962, 0.9983, 0.9998, 1.0004, 1.0003, 1.0],
  opacity: [0.0, 0.059, 0.245, 0.525, 0.794, 0.959, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  blur: ["blur(0.105em)", "blur(0.105em)", "blur(0.105em)", "blur(0.105em)", "blur(0.0945em)", "blur(0.0788em)", "blur(0.063em)", "blur(0.0473em)", "blur(0.0315em)", "blur(0.0158em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)", "blur(0.0em)"],
}

/** Fotogramas (cada 10 %) de la salida del dígito viejo: sube y se encoge mientras se desvanece y se desenfoca. */
export const POP_OUT = {
  times: [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
  y: ["0.0em", "-0.0047em", "-0.0218em", "-0.0582em", "-0.131em", "-0.26em", "-0.389em", "-0.4618em", "-0.4982em", "-0.5153em", "-0.52em"],
  scale: [1.0, 0.9973, 0.9874, 0.9664, 0.9244, 0.85, 0.7756, 0.7336, 0.7126, 0.7027, 0.7],
  opacity: [1.0, 1.0, 1.0, 1.0, 1.0, 0.833, 0.42, 0.187, 0.069, 0.015, 0.0],
  blur: ["blur(0.0em)", "blur(0.0009em)", "blur(0.0044em)", "blur(0.0118em)", "blur(0.0265em)", "blur(0.0525em)", "blur(0.0785em)", "blur(0.0932em)", "blur(0.1006em)", "blur(0.1041em)", "blur(0.105em)"],
}

/** Lo que se hace con cada carácter del número nuevo respecto al anterior (misma lógica que `p9Set` de la referencia). */
export type PopChar = { char: string; /** `same`: no se mueve; `slot`: gira */ kind: "same" | "slot"; /** el dígito que sale (solo si había uno en esa posición) */ old?: string; /** 0, 1 o 2: los dos últimos dígitos entran escalonados */ stagger: 0 | 1 | 2 }

const isDigit = (c: string | undefined): c is string => !!c && c >= "0" && c <= "9"

/**
 * Compara el número anterior con el nuevo: los caracteres iniciales que comparten (y todo lo que no sea un dígito) se quedan quietos; el resto gira. Al montar, el anterior es «» y todos los dígitos entran.
 * Se alinean por la derecha: al pasar de 99 a 100 el dígito que no existía antes simplemente entra.
 */
export function popPlan(prev: string, next: string): PopChar[] {
  let same = 0
  while (same < prev.length && same < next.length && prev[same] === next[same]) same++
  return next.split("").map((char, i) => {
    if (i < same || !isDigit(char)) return { char, kind: "same" as const, stagger: 0 as const }
    const fromEnd = next.length - 1 - i
    const old = prev[prev.length - (next.length - i)]
    return { char, kind: "slot" as const, old: isDigit(old) ? old : undefined, stagger: (fromEnd === 1 ? 1 : fromEnd === 0 ? 2 : 0) as 0 | 1 | 2 }
  })
}
