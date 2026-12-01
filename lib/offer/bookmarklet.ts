/**
 * Marcador («bookmarklet») que lee la oferta que la persona tiene ABIERTA en su navegador y la manda a Sooosh (30-nov-2026).
 * Por qué existe: sitios como Indeed bloquean la lectura desde el servidor (Cloudflare responde 401), pero la oferta SÍ está cargada en la página que la persona ve.
 * Lo ejecuta la persona al pulsarlo (nada corre solo) y todo ocurre en su navegador: el texto viaja en el fragmento (`#…`) de la dirección de la app, que el navegador
 * nunca envía a ningún servidor, y la app lo recibe en `lib/offer/imported.ts`. Orden de lectura: (1) el texto que la persona haya seleccionado, (2) los datos
 * estructurados `JobPosting`, (3) los selectores del sitio (los mismos de `lib/offer/extract.ts`), (4) el contenido principal de la página.
 * El código es una cadena (ES5) para poder ejecutarlo tal cual en el marcador y en las pruebas.
 */
/** Sube cada vez que cambia la lectura de la página: el favorito guarda el código del momento en que se instaló, y la app avisa si el de la persona es de una versión anterior. */
export const BOOKMARKLET_VERSION = 8
export const IMPORT_MIN_CHARS = 200
export const IMPORT_MAX_CHARS = 20_000

/** Selectores por sitio. Mantener alineado con `SITES` de `lib/offer/extract.ts` (lo comprueba una prueba). */
export const BOOKMARKLET_SITES = [
  { n: "indeed", h: "(^|\\.)indeed\\.", b: ["#jobDescriptionText", ".jobsearch-JobComponent-description", "[data-testid=jobsearch-JobComponent-description]", ".jobsearch-jobDescriptionText"], t: [".jobsearch-JobInfoHeader-title", "[data-testid=jobsearch-JobInfoHeader-title]", "h1"], c: ["[data-testid=vj-company-name]", "[data-testid=inlineHeader-companyName]", "[data-company-name=true]", "[data-testid=jobsearch-CompanyInfoContainer] a", ".jobsearch-CompanyInfoContainer a", ".jobsearch-InlineCompanyRating a"], l: ["[data-testid=vj-location]", "[data-testid=inlineHeader-companyLocation]", "[data-testid=job-location]"] },
  { n: "linkedin", h: "(^|\\.)linkedin\\.com$", b: [".show-more-less-html__markup", ".description__text", ".jobs-description__content", ".jobs-box__html-content", "[class*=job-details]"], t: [".top-card-layout__title", ".topcard__title", ".job-details-jobs-unified-top-card__job-title", "h1"], c: [".topcard__org-name-link", ".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name"], l: [".topcard__flavor--bullet", ".job-details-jobs-unified-top-card__primary-description-container"] },
  { n: "greenhouse", h: "greenhouse\\.io$", b: ["#content", ".job__description", ".job-post"], t: [".app-title", ".job__title", "h1"], c: [".company-name"], l: [".location", ".job__location"] },
  { n: "lever", h: "(^|\\.)lever\\.co$", b: [".posting-page .content", ".section-wrapper.page-full-width", ".content"], t: [".posting-headline h2", "h2"], c: [], l: [".posting-categories .location"] },
  { n: "workable", h: "workable\\.com$", b: ["[data-ui=job-description]", "[data-ui=job-breakdown]", "main"], t: ["[data-ui=job-title]", "h1"], c: [], l: ["[data-ui=job-location]"] },
  { n: "computrabajo", h: "computrabajo\\.", b: ["[class*=box_detail]", "#detail_dt", "[class*=detail]"], t: ["h1"], c: [], l: [] },
] as const

const EXTRACT = `
var SITES = ${JSON.stringify(BOOKMARKLET_SITES)};
/**
 * Empresa y lugar de la oferta, leídos de la CABECERA de la página con las reglas de cada sitio (no del texto del bloque, que suele empezar en el título). Orden: 1) los selectores del sitio
 * (lo que la persona ve en la oferta abierta); 2) los datos estructurados, SOLO si su título coincide con el de la oferta leída (hint): una página de resultados trae los de OTRAS ofertas
 * (así salió «Nubank» en vez de la empresa de la oferta abierta); 3) el respaldo por cercanía al título propio del sitio (nunca un «h1» genérico, que en una lista es el de otra tarjeta).
 */
function sooooshMeta(d, host, depth, hint) {
  function t(e) { return e ? String(e.textContent || "").replace(/[ \\t\\n]+/g, " ").trim() : ""; }
  function norm(v) { return String(v || "").toLowerCase().replace(/[^a-z0-9áéíóúñ]+/g, " ").trim(); }
  function elOf(root, list) {
    for (var i = 0; i < (list || []).length; i++) { try { var e = root.querySelector(list[i]); if (e && t(e) && t(e).length < 120) return e; } catch (x) {} }
    return null;
  }
  var company = "", where = "", companyEl = null;
  for (var s = 0; s < SITES.length; s++) {
    if (!new RegExp(SITES[s].h).test(host)) continue;
    companyEl = elOf(d, SITES[s].c); company = t(companyEl);
    where = t(elOf(d, SITES[s].l));
    // El lugar suele ser el elemento que sigue al de la empresa en la misma cabecera (Indeed: «Socius Colombia SAS» y debajo «Bogotá, Cundinamarca»).
    if (!where && companyEl) { var sib = companyEl.nextElementSibling, st = t(sib); if (st && st.length < 100 && !/[$]/.test(st)) where = st; }
    if (!company) {
      var te = null;
      for (var q = 0; q < SITES[s].t.length && !te; q++) { if (SITES[s].t[q] === "h1") continue; try { te = d.querySelector(SITES[s].t[q]); } catch (x) {} }
      var up = te, hops = 0;
      while (up && up !== d.body && hops < 6 && !company) {
        try { var cn = t(up.querySelector('a[href*="/cmp/"], [data-testid*="companyName"], [data-testid*="company-name"]')); if (cn && cn.length < 100) company = cn; } catch (x) {}
        up = up.parentNode; hops++;
      }
    }
    break;
  }
  if (!company && hint) {
    var scripts = d.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < scripts.length && !company; i++) {
      var data; try { data = JSON.parse(scripts[i].textContent); } catch (x) { continue; }
      var stack = [data];
      while (stack.length && !company) {
        var n = stack.pop();
        if (!n || typeof n !== "object") continue;
        if (n.length !== undefined) { for (var k = 0; k < n.length; k++) stack.push(n[k]); continue; }
        if (n["@graph"]) stack.push(n["@graph"]);
        if (n.itemListElement) stack.push(n.itemListElement);
        var ty = n["@type"];
        if (ty === "JobPosting" || (ty && ty.indexOf && ty.indexOf("JobPosting") >= 0)) {
          var a1 = norm(n.title), b1 = norm(hint);
          if (!a1 || !b1 || (a1.indexOf(b1) < 0 && b1.indexOf(a1) < 0)) continue;
          var org = n.hiringOrganization && (n.hiringOrganization.name || n.hiringOrganization);
          if (typeof org === "string") company = org.replace(/[ \\t\\n]+/g, " ").trim();
          var loc = n.jobLocation && (n.jobLocation.length ? n.jobLocation[0] : n.jobLocation), addr = loc && loc.address;
          if (addr && !where) where = [addr.addressLocality, addr.addressRegion].filter(function (v) { return typeof v === "string" && v; }).join(", ");
        }
      }
    }
  }
  // La oferta puede vivir en un iframe del mismo sitio (lista + detalle): se busca ahí también.
  if (!company && !depth) {
    var frames = d.querySelectorAll("iframe");
    for (var f = 0; f < frames.length && !company; f++) {
      var inner = null; try { inner = frames[f].contentDocument; } catch (x) {}
      if (!inner || !inner.body) continue;
      var rm = sooooshMeta(inner, host, 1, hint);
      company = rm.empresa; where = where || rm.lugar;
    }
  }
  return { empresa: company.slice(0, 100), lugar: where.slice(0, 100) };
}
/** Dirección del botón «Postularse» de la página (hoy solo Indeed: viewjob-indeed-apply es un enlace con el destino del formulario). Solo se acepta un https de indeed.com. */
function sooooshApplyUrl(d, host) {
  if (!/(^|[.])indeed[.]/.test(host)) return "";
  try {
    var a = d.querySelector('a[data-testid="viewjob-indeed-apply"]');
    var h = a && a.getAttribute("href");
    var u = h && new URL(h, "https://" + host);
    if (u && u.protocol === "https:" && /(^|[.])indeed[.]com$/.test(u.hostname) && u.href.length < 1800) return u.href;
  } catch (x) {}
  return "";
}
function sooooshExtract(d, host, path, search, sel, depth) {
  var MAX = ${IMPORT_MAX_CHARS};
  function clean(s) { return String(s || "").replace(/\\r/g, "").replace(/[ \\t\\u00a0]+/g, " ").replace(/ ?\\n ?/g, "\\n").replace(/\\n{3,}/g, "\\n\\n").trim(); }
  var BLOCK = /^(address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tr|ul|button)$/i;
  // Sin innerText (o con el texto oculto) se arma el texto recorriendo los nodos, con un salto de línea entre bloques: textContent pega las líneas.
  function blockText(n) {
    var out = "";
    for (var c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) out += c.nodeValue;
      else if (c.nodeType === 1) {
        var tag = c.tagName || "";
        if (/^(script|style|noscript|svg)$/i.test(tag)) continue;
        var b = BLOCK.test(tag);
        out += (b ? "\\n" : "") + blockText(c) + (b ? "\\n" : "");
      }
    }
    return out;
  }
  function txt(el) { return clean(el.innerText || blockText(el)); }
  var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", Uuml: "Ü", iexcl: "¡", iquest: "¿", ordm: "º", ordf: "ª", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", euro: "€", copy: "©", reg: "®" };
  function decode(s) {
    return String(s || "").replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, function (m, e) {
      if (e.charAt(0) === "#") { var c = e.charAt(1).toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c < 1114112 ? String.fromCodePoint(c) : m; }
      return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m;
    });
  }
  function html2text(h) {
    var s = String(h || "").replace(/<br\\s*\\/?>/gi, "\\n").replace(/<\\/(p|div|li|h[1-6]|ul|ol|tr)>/gi, "\\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, "");
    return clean(decode(s));
  }
  function first(list) {
    for (var i = 0; i < (list || []).length; i++) { try { var e = d.querySelector(list[i]); if (e) { var t = txt(e); if (t) return t; } } catch (x) {} }
    return "";
  }
  function url() {
    var u = String(d.location && d.location.href || "").split("#")[0];
    var m = /indeed\\./.test(host) && /[?&](vjk|jk)=([0-9a-f]+)/.exec(search || "");
    return m ? "https://" + host + "/viewjob?jk=" + m[2] : u;
  }
  function compose(title, company, where, body) { return clean([title, company, where].filter(Boolean).join("\\n") + "\\n\\n" + body); }
  // 1) lo que la persona seleccionó
  if (sel && clean(sel).length >= ${IMPORT_MIN_CHARS}) return { text: clean(sel).slice(0, MAX), source: "selección", url: url() };
  // 2) datos estructurados JobPosting
  var scripts = d.querySelectorAll('script[type="application/ld+json"]');
  for (var i = 0; i < scripts.length; i++) {
    var data; try { data = JSON.parse(scripts[i].textContent); } catch (x) { continue; }
    var stack = [data];
    while (stack.length) {
      var n = stack.pop();
      if (!n) continue;
      if (n.length !== undefined && typeof n === "object") { for (var k = 0; k < n.length; k++) stack.push(n[k]); continue; }
      if (n["@graph"]) stack.push(n["@graph"]);
      var ty = n["@type"];
      if (ty === "JobPosting" || (ty && ty.indexOf && ty.indexOf("JobPosting") >= 0)) {
        var org = n.hiringOrganization && (n.hiringOrganization.name || n.hiringOrganization);
        var loc = n.jobLocation && (n.jobLocation.length ? n.jobLocation[0] : n.jobLocation);
        var addr = loc && loc.address;
        var where = addr && [addr.addressLocality, addr.addressRegion, addr.addressCountry && (addr.addressCountry.name || addr.addressCountry)].filter(function (v) { return typeof v === "string" && v; }).join(", ");
        var body = html2text(n.description);
        if (body.length >= 80) return { text: compose(decode(n.title), decode(typeof org === "string" ? org : ""), decode(where), body).slice(0, MAX), source: "datos de la oferta", url: url() };
      }
    }
  }
  // 3) selectores del sitio
  for (var s = 0; s < SITES.length; s++) {
    if (!new RegExp(SITES[s].h).test(host)) continue;
    var b = first(SITES[s].b);
    if (b.length >= 80) return { text: compose(first(SITES[s].t), first(SITES[s].c), first(SITES[s].l), b).slice(0, MAX), source: SITES[s].n, url: url() };
  }
  // 4) páginas de lista + detalle (Indeed, LinkedIn…): el detalle puede vivir en un iframe del mismo sitio (su texto no aparece en el de la página)
  if (!depth) {
    var frames = d.querySelectorAll("iframe");
    for (var f = 0; f < frames.length; f++) {
      var inner = null; try { inner = frames[f].contentDocument; } catch (x) {}
      if (!inner || !inner.body) continue;
      var rf = sooooshExtract(inner, host, path, search, "", 1);
      if (rf && rf.text && rf.text.length >= 400 && rf.source !== "la página") { rf.diag = "iframe " + f + "/" + frames.length; return rf; }
    }
  }
  // 5) ANCLA por encabezados del HTML: las páginas de oferta tienen un encabezado propio («Descripción completa del empleo», «Job description»…). El bloque de la oferta es el
  // contenedor MÁS GRANDE que lo rodea sin llegar a mezclarse con la lista de resultados (que repite líneas por tarjeta) ni con el menú.
  var NL = String.fromCharCode(10);
  var NAV = /(evaluaciones de empresa|buscar salarios|iniciar sesi|cookies|publicar empleos|centro de ayuda|pol[ií]tica de privacidad|todos los derechos|ofertas (de empleo )?(similares|relacionadas)|clasificar por)/gi;
  var DESC_HEAD = /^(descripci[oó]n (completa )?del (empleo|cargo|puesto|trabajo)|detalles del puesto|sobre el (puesto|cargo|empleo)|acerca del (empleo|puesto)|job description|full job description|about the (job|role)|qu[eé] har[aá]s)$/i;
  function repeatsOf(text) {
    var lines = {}, rep = 0, parts = text.split(NL);
    for (var z = 0; z < parts.length; z++) { var ln = parts[z].replace(/[ \\t]+/g, " ").trim(); if (ln.length > 2 && ln.length < 45) { lines[ln] = (lines[ln] || 0) + 1; if (lines[ln] > rep) rep = lines[ln]; } }
    return rep;
  }
  function finish(el, how) {
    var chosen = txt(el);
    // el encabezado (título, empresa, sueldo) a veces solo está en la tarjeta de la lista: en Indeed se busca por el identificador de la oferta elegida
    var mm = /indeed[.]/.test(host) && /[?&](vjk|jk)=([0-9a-f]+)/.exec(search || ""), head = "";
    if (mm) { var card = d.querySelector('[data-jk="' + mm[2] + '"]'); if (card) head = txt(card).split(NL).filter(function (l) { return !/post[uú]late|r[aá]pidamente|^easily apply/i.test(l); }).slice(0, 5).join(NL); }
    var first = head.split(NL)[0] || "";
    if (head && first && chosen.indexOf(first) < 0) chosen = head + NL + NL + chosen;
    return { text: clean(chosen).slice(0, MAX), source: "bloque principal", url: url(), diag: how };
  }
  var heads = d.querySelectorAll("h1,h2,h3,h4,h5,h6,p,div,span,strong,b");
  for (var h = 0; h < heads.length && h < 5000; h++) {
    var he = heads[h], ht = (he.textContent || "").replace(/[ \\t\\n]+/g, " ").trim();
    if (ht.length < 6 || ht.length > 60 || !DESC_HEAD.test(ht)) continue;
    var up = he.parentNode, good = null;
    while (up && up.nodeType === 1 && up !== d.body) {
      var rt = up.textContent || "";
      if (rt.length > 30000) break;
      if (repeatsOf(blockText(up)) > 2 || (rt.match(NAV) || []).length > 0) break;
      if (rt.length >= 500) good = up;
      up = up.parentNode;
    }
    if (good) return finish(good, "ancla «" + ht + "» en " + (good.tagName || "") + (good.id ? "#" + good.id : ""));
  }
  // 5b) el bloque de la página que MÁS se parece a una descripción de oferta (sin selectores del sitio): palabras de requisitos y funciones, viñetas, un solo
  // puesto (una lista de resultados repite las mismas líneas por cada tarjeta: «Postúlate rápidamente», la ciudad…) y lo más ajustado posible.
  var KEY = /(requisitos|responsabilidades|funciones|se valora|deseable|beneficios|ofrecemos|qualifications|requirements|responsibilities|nice to have|what you|experiencia|conocimientos|habilidades|skills|sobre el (puesto|cargo|rol)|about the (role|job)|perfil)/gi;
  var nodes = d.querySelectorAll("main, article, section, div, aside"), bestScore = 0, bestEl = null, seen = 0;
  for (var q = 0; q < nodes.length && seen < 3000; q++) {
    var el = nodes[q], raw = el.textContent || "";
    if (raw.length < 400 || raw.length > 30000) continue;
    seen++;
    var keys = (raw.match(KEY) || []).length, navs = (raw.match(NAV) || []).length;
    if (keys < 2) continue;
    var lis = el.querySelectorAll("li").length, rep = repeatsOf(blockText(el));
    var score = Math.min(keys, 12) * 4 + Math.min(lis, 15) * 1.5 - Math.max(0, rep - 2) * 18 - navs * 14 - raw.length / 300;
    if (score > bestScore) { bestScore = score; bestEl = el; }
  }
  if (bestEl && bestScore >= 12) return finish(bestEl, (bestEl.tagName || "") + (bestEl.id ? "#" + bestEl.id : "") + " puntaje " + Math.round(bestScore) + " de " + seen + " bloques");
  // 6) último recurso: el contenido principal de la página
  var main = d.querySelector("main") || d.querySelector("article") || d.body;
  var t = main ? txt(main) : "";
  return { text: t.slice(0, MAX), source: "la página", url: url(), diag: "sin bloque claro (" + seen + " bloques, mejor puntaje " + Math.round(bestScore) + ")" };
}`

/** Código del marcador: lee la página, arma la dirección de la app con la oferta en el fragmento y la abre en otra pestaña. */
export function bookmarkletCode(origin: string): string {
  return `(function(){
${EXTRACT}
var r;
try { r = sooooshExtract(document, location.hostname, location.pathname, location.search, String(window.getSelection ? window.getSelection() : ""), 0); } catch (e) { alert("No se pudo leer la oferta de esta página."); return; }
if (!r || !r.text || r.text.length < ${IMPORT_MIN_CHARS}) { alert("No encontré el texto de la oferta. Abre la oferta completa (o selecciona su texto) y vuelve a pulsar el marcador."); return; }
var ap = ""; try { ap = sooooshApplyUrl(document, location.hostname); } catch (e) {}
var m = {}; try { m = sooooshMeta(document, location.hostname, 0, String(r.text || "").split(String.fromCharCode(10))[0]); } catch (e) {}
var p = btoa(unescape(encodeURIComponent(r.text))).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
var u = ${JSON.stringify(origin.replace(/\/$/, ""))} + "/#oferta=" + p + "&fuente=" + encodeURIComponent(r.source) + "&url=" + encodeURIComponent(r.url || "") + "&diag=" + encodeURIComponent((r.diag || "").slice(0, 160)) + "&empresa=" + encodeURIComponent(m.empresa || "") + "&lugar=" + encodeURIComponent(m.lugar || "") + "&postular=" + encodeURIComponent(ap) + "&v=${BOOKMARKLET_VERSION}";
var w = window.open(u, "_blank");
if (!w) { try { navigator.clipboard.writeText(r.text); alert("Tu navegador bloqueó la ventana. Copié la oferta: pégala en Sooosh, en «Pegar texto»."); } catch (e) { alert("Tu navegador bloqueó la ventana. Permite ventanas emergentes para este sitio y vuelve a pulsar."); } }
})();`
}

/** Dirección `javascript:` lista para arrastrar a la barra de favoritos. */
export const bookmarkletHref = (origin: string) => "javascript:" + encodeURIComponent(bookmarkletCode(origin))

/** Pone la dirección del marcador en el enlace arrastrable. Se usa como `ref` del elemento: el contenido del desplegable NO existe en la página hasta que se abre, así que hay que aplicarla cuando el enlace aparece. */
export function attachBookmarklet(el: HTMLElement | null, origin: string) {
  el?.setAttribute("href", bookmarkletHref(origin))
}

/** Solo pruebas: la función de lectura sola, para ejecutarla con un DOM simulado. */
export const bookmarkletExtractSource = EXTRACT
