# Pruebas que solo puede hacer Juan (22-dic-2026)

Lo que el equipo no puede reproducir en la máquina de pruebas: dispositivos reales, Gmail, LinkedIn con sesión, Google.

## En el iPhone (app instalada)
1. Abre **Guardados** con una oferta y toca **Mover**: debe abrirse el menú con «Mover a», «Sin categoría» y tus categorías (antes fallaba).
2. Desliza una oferta a la izquierda para guardarla: aparece el aviso con **Deshacer**; el botón debe medir lo mismo que los demás (36–44 px) y la letra del aviso debe verse más pequeña y limpia.
3. En **Ajustes** y **Your resume** toca varios campos y desplegables: todos del mismo alto (44 px), sin zoom al enfocar.
4. En **Notificaciones**, las dos pestañas se ven como las de Ofertas (botón con fondo solo en la activa).
5. Al entrar por primera vez, el aviso «¿Es tu equipo personal?» con «Mantener» y «Ahora no» se toca sin fallar.

## En el computador
6. En **Guardados**, abre una oferta que agregaste por enlace: el panel derecho debe abrir (no «No se pudieron leer tus ofertas.»).
7. Pega `javascript:alert(1)` en **Agregar enlace**: debe decir «Ese enlace no es válido.».

## Pendientes tuyos de la sesión anterior
Ver `docs/SESION-2026-12-21.md` (script de Gmail cada 15 minutos con la campana, importar el archivo de datos de LinkedIn, botón de pegar, Atajo).
