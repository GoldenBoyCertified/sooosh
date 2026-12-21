# Permisos de fuentes de empleo

Una sola ficha por fuente. **Sin datos personales:** aquí no se anotan nombres, correos ni contactos de quien autorizó; cualquier respaldo del permiso queda en poder de Juan, fuera del repositorio.

**Regla:** tener permiso no cambia cómo se comporta el lector: se identifica como `SoooshBot`, respeta `robots.txt` y no salta bloqueos técnicos ni desafíos anti-bots.

## Estado

| Fuente | Permiso | Estado técnico | Falta |
|---|---|---|---|
| Magneto365 | Juan informa que ya lo tenía (21-dic-2026) | Conectada | Nada en el repositorio: el respaldo lo conserva Juan |
| Computrabajo | Juan informa que ya lo tenía (21-dic-2026) | **No se puede leer:** su `robots.txt` responde 403 a `SoooshBot` | Que habiliten el identificador o entreguen un feed (borrador 1) (el respaldo del permiso lo conserva Juan) |
| elempleo | No | Sus términos lo prohíben | Pedir permiso (borrador 2) |
| Servicio Público de Empleo | No | Sin API ni datos abiertos hallados | Pedir feed (borrador 3) |
| Buk | No (conectados solo los tableros que Buk permitió) | `robots.txt` cerrado en los tableros | Pedir que habiliten `SoooshBot` (borrador 4) |

## Borradores (no se han enviado; los envía Juan)

**1. Computrabajo — habilitar el acceso**
> Asunto: Acceso técnico para Sooosh (permiso ya conversado)
> Hola. Como conversamos, tenemos su autorización para mostrar sus ofertas en Sooosh, un buscador de empleos de tecnología, diseño y datos que siempre enlaza a la oferta original para postular. Al intentar leerlas, su servidor responde 403 a nuestro identificador `SoooshBot/0.1`, así que no estamos entrando. ¿Pueden habilitar ese identificador en sus reglas, o indicarnos un feed o API? Leemos con pausas y podemos ajustar el ritmo y el horario a lo que les convenga. Gracias.

**2. elempleo**
> Asunto: Propuesta: sus vacantes de tecnología en Sooosh
> Hola. Soy el creador de Sooosh, un buscador de empleos de tecnología, diseño, producto y datos en Colombia y Latinoamérica. Sus términos no permiten leer las ofertas de forma automática, así que no lo hacemos. ¿Nos autorizan a mostrar título, empresa, ciudad y un resumen, con enlace a su página para postular? Podemos usar un feed o API si lo tienen, y retirar las ofertas cuando lo pidan.

**3. Servicio Público de Empleo / MinTrabajo**
> Asunto: Solicitud de acceso a las vacantes registradas
> Cordial saludo. Sooosh es un buscador de empleos de tecnología que ayuda a personas a encontrar y preparar su postulación. La Ley 1636 de 2013 obliga a registrar las vacantes en el SPE. ¿Existe un feed, API o conjunto de datos abiertos que permita mostrarlas con enlace a la fuente oficial? Si no, ¿cuál es el procedimiento para solicitarlo?

**4. Buk**
> Asunto: Habilitar SoooshBot en los tableros de empleo de Buk
> Hola. Sooosh es un buscador de empleos que envía a las personas a la oferta original. Los tableros `*.buk.co` cierran su `robots.txt` a cualquier robot, por eso no los leemos. ¿Podrían habilitar `SoooshBot/0.1`, para que las empresas que publican con ustedes tengan más alcance?
