# Reglas del diseño de los CV frente a la optimización ATS

Decisión de Juan del 3-dic-2026. Aplica a TODA pantalla que genere, adapte, optimice, previsualice o descargue un CV (PDF o Word).

## Regla permanente

> **El diseño que la persona eligió en «Ajustes → Diseño de tus CV» es intocable.** Ninguna optimización, adaptación a una oferta, corrección de formato ni verificación ATS puede cambiar un ajuste de diseño. La optimización cambia el **contenido** (orden, resumen, habilidades confirmadas, verbos, cifras…), nunca la presentación.

## Qué significa en la práctica

1. **El diseño viaja con cada petición** (`design: getDesign()` desde `lib/ats/client.ts`) y el servidor lo valida campo por campo (`parseDesign`). Todo lo que se arma (PDF, Word, vista previa, versión guardada) usa ese diseño tal cual.
2. **Dónde vive**: en la cuenta (`profiles.cv_design`, migración 0033, `/api/design`) con copia en el navegador (`localStorage`); `DesignSync` lo lee al abrir la app y guarda cada cambio. La cuenta manda.
3. **La única excepción es un ajuste que la persona activa**: «Ajustar para que quepan las hojas» (`compact: "on"`). Con él en «No» (lo normal), pedir «Una sola» o «Hasta dos» hojas **no** modifica el diseño: si no cabe, se entregan las hojas que salen y se avisa (`layout.fitted = false`). Con él en «Sí», se ajustan espacios, interlineado, márgenes y tamaño del texto (sin bajar de 10 pt, interlineado 1,2 y márgenes de 1,5 cm) y la respuesta lo dice (`layout.compacted = true`).
4. **Si el diseño incumple una regla ATS** (p. ej. texto de 9 pt, gris en la línea de los cargos, cargos agrupados), **el diseño gana**: el verificador lo señala y el ajuste lo advierte, pero nada lo corrige solo.
5. **Cambios de estructura que sí son ajustes** (no optimización): «Cargos de una misma empresa: Agrupados» y «Títulos de sección: Mayúsculas» cambian cómo se arma el documento porque la persona los eligió.
6. **Fuente local ausente**: si una fuente de `fonts/` no está en el equipo que arma el PDF, se usa Times New Roman (para no entregar una fuente que el verificador no reconoce). Es una limitación del equipo, no una decisión de la optimización.

## Qué hay que hacer al tocar este código

- No agregues un paso de optimización que reescriba el diseño. Si una mejora necesita otro diseño, es un ajuste nuevo que la persona activa.
- Un ajuste nuevo de diseño se agrega en `lib/ats/design.ts` (opciones, esquema, valor por defecto, `designStamp`), en el panel (`components/settings/design-studio.tsx`) y con una prueba que lo recorra con el verificador.
- Pruebas que lo vigilan: `tests/ats-pages.test.ts` (sin compactar el diseño no se toca; con compactar sí y lo dice), `tests/design-account.test.tsx` (la cuenta guarda y devuelve el mismo diseño) y `tests/ats-design.test.ts`.
