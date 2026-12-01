/**
 * Marcador («bookmarklet») que lee la oferta que la persona tiene ABIERTA en su navegador y la manda a Sooosh (30-nov-2026).
 * Por qué existe: sitios como Indeed bloquean la lectura desde el servidor (Cloudflare responde 401), pero la oferta SÍ está cargada en la página que la persona ve.
 * Lo ejecuta la persona al pulsarlo (nada corre solo) y todo ocurre en su navegador: el texto viaja en el fragmento (`#…`) de la dirección de la app, que el navegador
 * nunca envía a ningún servidor, y la app lo recibe en `lib/offer/imported.ts`. Orden de lectura: (1) el texto que la persona haya seleccionado, (2) los datos
 * estructurados `JobPosting`, (3) los selectores del sitio (los mismos de `lib/offer/extract.ts`), (4) el contenido principal de la página.
 * El código es una cadena (ES5) para poder ejecutarlo tal cual en el marcador y en las pruebas.
 */
export const IMPORT_MIN_CHARS = 200
export const IMPORT_MAX_CHARS = 20_000

/** Selectores por sitio. Mantener alineado con `SITES` de `lib/offer/extract.ts` (lo comprueba una prueba). */
export const BOOKMARKLET_SITES = [
  { n: "indeed", h: "(^|\\.)indeed\\.", b: ["#jobDescriptionText", ".jobsearch-JobComponent-description", "[data-testid=jobsearch-JobComponent-description]", ".jobsearch-jobDescriptionText"], t: [".jobsearch-JobInfoHeader-title", "[data-testid=jobsearch-JobInfoHeader-title]", "h1"], c: ["[data-testid=inlineHeader-companyName]", "[data-company-name=true]", ".jobsearch-CompanyInfoContainer a"], l: ["[data-testid=inlineHeader-companyLocation]", "[data-testid=job-location]"] },
  { n: "linkedin", h: "(^|\\.)linkedin\\.com$", b: [".show-more-less-html__markup", ".description__text", ".jobs-description__content", ".jobs-box__html-content", "[class*=job-details]"], t: [".top-card-layout__title", ".topcard__title", ".job-details-jobs-unified-top-card__job-title", "h1"], c: [".topcard__org-name-link", ".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name"], l: [".topcard__flavor--bullet", ".job-details-jobs-unified-top-card__primary-description-container"] },
  { n: "greenhouse", h: "greenhouse\\.io$", b: ["#content", ".job__description", ".job-post"], t: [".app-title", ".job__title", "h1"], c: [".company-name"], l: [".location", ".job__location"] },
  { n: "lever", h: "(^|\\.)lever\\.co$", b: [".posting-page .content", ".section-wrapper.page-full-width", ".content"], t: [".posting-headline h2", "h2"], c: [], l: [".posting-categories .location"] },
  { n: "workable", h: "workable\\.com$", b: ["[data-ui=job-description]", "[data-ui=job-breakdown]", "main"], t: ["[data-ui=job-title]", "h1"], c: [], l: ["[data-ui=job-location]"] },
  { n: "computrabajo", h: "computrabajo\\.", b: ["[class*=box_detail]", "#detail_dt", "[class*=detail]"], t: ["h1"], c: [], l: [] },
] as const

const EXTRACT = `
function sooooshExtract(d, host, path, search, sel) {
  var MAX = ${IMPORT_MAX_CHARS};
  var SITES = ${JSON.stringify(BOOKMARKLET_SITES)};
  function clean(s) { return String(s || "").replace(/\\r/g, "").replace(/[ \\t\\u00a0]+/g, " ").replace(/ ?\\n ?/g, "\\n").replace(/\\n{3,}/g, "\\n\\n").trim(); }
  function txt(el) { return clean(el.innerText || el.textContent || ""); }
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
  // 4) contenido principal
  var main = d.querySelector("main") || d.querySelector("article") || d.body;
  var t = main ? txt(main) : "";
  return { text: t.slice(0, MAX), source: "la página", url: url() };
}`

/** Código del marcador: lee la página, arma la dirección de la app con la oferta en el fragmento y la abre en otra pestaña. */
export function bookmarkletCode(origin: string): string {
  return `(function(){
${EXTRACT}
var r;
try { r = sooooshExtract(document, location.hostname, location.pathname, location.search, String(window.getSelection ? window.getSelection() : "")); } catch (e) { alert("No se pudo leer la oferta de esta página."); return; }
if (!r || !r.text || r.text.length < ${IMPORT_MIN_CHARS}) { alert("No encontré el texto de la oferta. Abre la oferta completa (o selecciona su texto) y vuelve a pulsar el marcador."); return; }
var p = btoa(unescape(encodeURIComponent(r.text))).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
var u = ${JSON.stringify(origin.replace(/\/$/, ""))} + "/#oferta=" + p + "&fuente=" + encodeURIComponent(r.source) + "&url=" + encodeURIComponent(r.url || "");
var w = window.open(u, "_blank");
if (!w) { try { navigator.clipboard.writeText(r.text); alert("Tu navegador bloqueó la ventana. Copié la oferta: pégala en Sooosh, en «Pegar texto»."); } catch (e) { alert("Tu navegador bloqueó la ventana. Permite ventanas emergentes para este sitio y vuelve a pulsar."); } }
})();`
}

/** Dirección `javascript:` lista para arrastrar a la barra de favoritos. */
export const bookmarkletHref = (origin: string) => "javascript:" + encodeURIComponent(bookmarkletCode(origin))

/** Solo pruebas: la función de lectura sola, para ejecutarla con un DOM simulado. */
export const bookmarkletExtractSource = EXTRACT
