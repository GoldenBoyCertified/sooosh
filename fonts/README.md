# Tipografías para probar en los CV

Deja aquí los archivos de las fuentes que quieras probar (`.otf`, `.ttf`, `.woff2`), una carpeta por familia, por ejemplo `fonts/editorial-new/`. Guarda junto a cada una su licencia o un `LICENSE.txt` con de dónde salió.

**Los archivos de fuente NO se suben al repositorio** (`fonts/.gitignore` los ignora): las versiones «free to try» (p. ej. de Pangram Pangram) son solo para prueba y uso personal, y su EULA prohíbe ponerlas a disposición pública. Esta carpeta sirve solo en tu máquina. Para usarlas en producción hace falta una licencia que cubra una app que incruste la fuente en documentos de terceros, o fuentes de licencia libre (SIL OFL).

Estado (2-dic-2026): Juan escribió a Pangram Pangram y le confirmaron que puede usarlas mientras la app no sea un producto comercial (no se vende nada dentro de la app). Si eso cambia, hay que comprar la licencia comercial correspondiente.
Se usan `PP Altera Text`, `PP Altera Serif` y `PP Fragment Serif` (`lib/ats/local-fonts.ts`): se incrustan en el PDF desde esta carpeta; el «Extrabold» hace de negrita (la licencia gratuita solo trae Thin/Regular/Extrabold). Si los archivos no están, el PDF usa Times New Roman. El Word solo nombra la fuente (no la incrusta): sin ella instalada, Word usa otra. Las demás (Times New Roman, Georgia, Palatino, Baskerville, Charter) son del sistema.
