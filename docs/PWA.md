# La app instalada (PWA)

Pedido de Juan, 28-dic-2026: que la versión móvil se guarde en la pantalla de inicio y funcione «perfecta»; ícono = el diseño de Juan en Figma (archivo «0bby», cuadro «Desktop - Grid 36»: rojo con «Sooosh» en negro, las letras se salen a propósito), guardado a 1024 px en `scripts/assets/app-icon-1024.png`; `scripts/make-icons.mjs` lo reduce a 192, 512, maskable y 180 (iOS). Antes hubo cuatro versiones del logo que no gustaron.

## Qué exigen los navegadores (investigado el 28-dic-2026)
- **Chrome / Android** ([web.dev](https://web.dev/articles/install-criteria.md), [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_Installable)): manifiesto con `name` o `short_name`, `icons` (uno de 192 px y uno de 512 px), `start_url` y `display`; sin `prefer_related_applications`. El service worker no es obligatorio para instalar.
- **iPhone / iPad** ([web.dev](https://web.dev/learn/pwa/installation?hl=en), [WebKit, iOS 26](https://webkit.org/?p=16993)): no hay mensaje de instalar; se agrega desde Compartir → «Añadir a pantalla de inicio». Desde iOS 26 todo sitio agregado se abre como app web por defecto (la persona puede apagar «Abrir como app web»); el único modo de pantalla que respeta es `standalone`. El ícono sale de `apple-touch-icon` (si no existe, iOS usa una captura de la página).
- No pude verificar con una fuente citada: el tamaño de la zona segura de los íconos «maskable» (se usó el 60 % central, el estándar de la guía de W3C que conozco), ni los 44 pt de Apple y los 48 dp de Material (los dos están en la sección de botones de más abajo como criterio de diseño, no como cita).

## Qué tiene Sooosh (todo verificado por `tests/pwa.test.ts`)
| Pieza | Dónde | Estado |
|---|---|---|
| Manifiesto | `app/manifest.ts` | `standalone`, `scope /`, `start_url /ofertas`, `id /`, colores `#0a0a0a`, atajos (Guardados, Avisos), `share_target` (Android) |
| Íconos | `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Diseño de Figma de borde a borde, **sin canal alfa**; el maskable es igual (Android lo recorta en círculo y comería las letras de los extremos) |
| Ícono de iOS | `app/apple-icon.png` (180 px) | Cuadrado completo y opaco: iOS pone las esquinas |
| Pantallas de arranque | `public/splash/*`, `lib/pwa-splash.ts` | Fondo oscuro + logo claro, 11 tamaños de iPhone |
| Nombre y barra de estado | `app/layout.tsx` (`appleWebApp`) | «Sooosh», barra de estado negra |
| Sin conexión | `public/sw.js`, `public/offline.html` | Página «Sin conexión»; no guarda datos de personas |
| **Versión nueva** | `components/pwa/update-toast.tsx`, `app/api/version/route.ts` | Ver abajo |

Los íconos y las pantallas de arranque se generan con `node scripts/make-icons.mjs` y `node scripts/make-splash.mjs` a partir del mismo dibujo del logo (`components/brand/logo.tsx`). No se editan a mano. Comprobado: la forma coincide al 99,8 % con el ícono anterior.

## Aviso de versión nueva
Cada despliegue lleva su commit en `NEXT_PUBLIC_BUILD_ID` (`next.config.ts`). La app abierta consulta `/api/version` (con sesión) al abrir, al volver a ella y cada 10 minutos; si el id publicado es otro, sale un aviso **arriba** («Hay una versión nueva de Sooosh · Actualizar») que no se cierra solo. «Actualizar» recarga: el service worker no guarda la app en caché, así que la recarga ya trae todo nuevo. En local (`dev`) no avisa nunca.

## Botones en móvil (criterio)
- Objetivo táctil mínimo **44 × 44 px** (Apple, y AAA de WCAG 2.5.5); el mínimo AA de WCAG 2.5.8 es 24 px. Material pide 48 dp: en Sooosh no se sube a 48 porque dos botones vecinos (separados 8 px) se pisarían; el botón mide 36 px y su zona de toque llega a 44 px con `pointer-coarse:after:size-11` (ya está en `Button`, sin tocar el componente de shadcn).
- Solo UNA acción principal por vista; lo secundario va en menús y paneles (Drawer/DropdownMenu de shadcn). Nada repetido: los avisos son la pestaña «Avisos» y la cuenta vive en «Más».
- Móvil, encabezado de «Ofertas»: logo + título + «Agregar» (antes también campana y cuenta). Filtros rápidos visibles: solo «Remoto» y «Con salario»; el resto, en el panel de filtros.
