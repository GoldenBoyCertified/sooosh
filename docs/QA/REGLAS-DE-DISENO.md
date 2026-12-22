# Qué hacer y qué no hacer (salido de la auditoría QA)

Complementa `docs/DESIGN-SYSTEM.md`. Cada regla nació de un fallo real y tiene una prueba en `tests/qa-guards.test.ts` o un script en `scripts/qa/`.

1. **Un menú con título lleva el título dentro de un grupo.** `DropdownMenuLabel` va siempre dentro de `DropdownMenuGroup`. Fuera de él Base UI lanza «MenuGroupContext is missing» y el menú no abre. (Hallazgo L1.)
2. **Las pestañas son `PillTabsList` / `PillTabsTrigger`.** Nunca `TabsList` ni `TabsTrigger` sueltos: se ven de 25 px y con riel. (D4.)
3. **Altura táctil de 44 px con `pointer-coarse:`**, y se comprueba **midiendo**, no leyendo la clase. Si el componente trae una altura con un selector de atributo (`data-[size=default]:h-8`), la utilidad `pointer-coarse:h-11` pierde: se escribe `pointer-coarse:h-11!`. Los campos (`Input`, `NativeSelect`, `InputGroup`) ya lo traen. (D2, D3.)
4. **Un control más chico que 44 px amplía su zona de toque**, no su aspecto: `relative pointer-coarse:after:absolute pointer-coarse:after:-inset-3` (o `-inset-3.5` si mide 16 px). No se usa `after:content-['']` (valor arbitrario): `after:` ya pone el contenido. (D5, D6.)
5. **Las librerías de terceros traen su propia escala**: Sonner usa 13 px y botones de 24 px. Se corrige en `components/ui/sonner.tsx` con `classNames` (títulos 14 px, descripción 12 px, botones 36/44 px). Antes de usar un componente nuevo de una librería, medirlo. (D1.)
6. **Ninguna pantalla debe depender de datos perfectos.** Una oferta guardada con datos viejos o incompletos se abre con lo que tiene (título, empresa, texto); nunca un callejón sin salida. Todo `GET` por id valida con `safeParse` y degrada. (L2.)
7. **Un enlace que no se puede interpretar es 422, nunca 500.** Los errores de la persona no son errores del servidor. (S1.)
8. **Las pruebas de diseño miden; no leen texto de clases.** `tests/ats-results-screen.test.tsx` daba por bueno un `pointer-coarse:h-11` que no tenía efecto. Para lo que se ve, usar `scripts/qa/design-scan.mjs`.
9. **Datos de prueba largos siempre**: empresa de 70 caracteres, cargo de 110, categoría de 40, nota de 200 palabras. Sin ellos no aparecen los desbordes.

## Lista de revisión antes de cerrar un cambio de interfaz
- [ ] `WIDTHS=375,768,1280 node --env-file=.env.local scripts/qa/design-scan.mjs`: sin `DESBORDE`, `FUERA`, `LETRA` ni `TÁCTIL` nuevos.
- [ ] `scripts/qa/crawl.mjs` sobre la pantalla: sin errores de consola ni controles sin nombre.
- [ ] Si toca un menú, un diálogo o un formulario: abrirlo y cerrarlo con Escape; recargar y comprobar que lo guardado sigue.
- [ ] `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build`.
