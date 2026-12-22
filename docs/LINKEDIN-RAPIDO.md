# Llegar a tiempo a las ofertas de LinkedIn (22-dic-2026)

Problema (Juan): las ofertas de publicaciones se veían 5–10 días después. Medido en sus 5 guardadas: la publicación más vieja llevaba **11 días** al guardarla.

Reglas que se mantienen: no se lee la cuenta de LinkedIn, no se guarda su sesión ni se rastrean sus guardados; todo parte de algo que la persona hace (compartir, copiar, su correo, su archivo oficial).

1. **Fecha exacta desde el enlace** (`lib/linkedin/post-date.ts`): el número del enlace de una publicación lleva su hora de creación (÷ 2^22 = milisegundos desde 1970). Comprobado con 5 enlaces reales. Se guarda como «publicada» aunque LinkedIn pida sesión; Guardados muestra «Publicada el … · hace N días». Las ofertas ya guardadas se rellenaron (migración 0055).
2. **Campana de LinkedIn → correo → Gmail** (`public/alertas-linkedin.txt`, `lib/alerts-batch.ts`): el script ahora revisa **cada 15 minutos** (antes cada hora) y, además de las alertas de empleo, toma los enlaces de publicaciones de los correos de notificaciones. **No verificado con un correo real**: formato y remitentes son los esperados (`notifications-noreply@`, `updates-noreply@linkedin.com`). Una publicación con varias ofertas se deja para el selector; solo entra lo del sector.
3. **Importar el archivo oficial de LinkedIn** (Ajustes → Alertas de LinkedIn; `lib/linkedin/archive.ts`, `/api/linkedin-import`): se eligen los .csv (el archivo se lee en el navegador; solo viajan los enlaces), de a 8, hasta 200 por vez. Entran como ofertas de la persona (todas, no solo del sector). No verificado con el archivo real: la búsqueda no confirmó si incluye publicaciones guardadas (las ofertas guardadas sí).
4. **Un toque en la app**: en «Agregar» hay un botón «Pegar lo copiado y guardar» (copias el enlace en LinkedIn → abres Sooosh → un toque).

Pendiente: Atajo que se dispare al llegar el correo (iOS «Mensaje» como disparador; con Gmail hay reportes de fallos, hay que probarlo en el iPhone) y toque posterior / botón de acción para el Atajo existente (no sé si el Atajo firmado acepta entrada vacía; no se puede regenerar sin firmar).
