// Собирает входные страницы сайта с готовым HTML: главная и тарифы на русском, английском и испанском.
// Поисковики и предпросмотр ссылок в мессенджерах видят текст сразу, без запуска скриптов;
// у живого посетителя поверх того же HTML запускается приложение.
//
// Запуск из корня проекта:  node tools/build-site.mjs
// Запускать после любой правки главной, тарифов, шапки, подвала или переводов. При публикации запускается само.
// Адрес сайта и коды подтверждения для поисковиков — в tools/site.config.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'app');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/site.config.json'), 'utf8'));
const SITE = CFG.url.replace(/\/?$/, '/');
const A = new URL('../app/js/', import.meta.url).href;

// Окружение браузера, которого хватает экранам для отрисовки в строку.
const mem = {};
const dataset = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.document = { title: '', documentElement: { dataset, style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null }), addEventListener() {} };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#000' });
globalThis.window = { dispatchEvent() {}, addEventListener() {}, matchMedia: () => ({ matches: false }) };
globalThis.location = { hash: '', href: SITE };
globalThis.CustomEvent = class {};

const store = await import(A + 'store.js');
const i18n = await import(A + 'i18n.js');
const landing = await import(A + 'views/landing.js');
const pricing = await import(A + 'views/pricing.js');
const { TARIFFS, PLAN_IDS } = await import(A + 'tariffs.js');
const { CONTACT } = await import(A + 'site.js');
store.load();

const LANGS = ['ru', 'en', 'es'];
const LOCALE = { ru: 'ru_RU', en: 'en_US', es: 'es_ES' };
const ROUTES = { landing: landing.render, pricing: pricing.render };

// Заголовок и описание для поиска. Заголовок — до 60 знаков, описание — до 155.
const META = {
  landing: {
    ru: ['ApexChamp — платформа для судейства бьюти-чемпионатов', 'Онлайн- и офлайн-чемпионаты по наращиванию ресниц, бровям и ногтям: приём работ с фото, слепое судейство, автоподсчёт мест и Гран-при. Демо без регистрации.'],
    en: ['Lash & Beauty Competition Judging Software | ApexChamp', 'Collect photo entries, run blind judging by criteria and get scores, places and Grand Prix calculated automatically. For lash, brow, nail and PMU events.'],
    es: ['Software para campeonatos de pestañas y belleza | ApexChamp', 'Inscripciones con fotos, jurado a ciegas por criterios y cálculo automático de puntos, puestos y Gran Premio. Pestañas, cejas, uñas y micropigmentación.'],
  },
  pricing: {
    ru: ['Тарифы ApexChamp — цена платформы для бьюти-чемпионатов', 'От 2 900 ₽ за чемпионат: онлайн — от 50 ₽ за работу, офлайн — от 50 ₽ за участника. Первый чемпионат до 30 работ — бесплатно.'],
    en: ['Pricing | ApexChamp beauty competition software', 'From 2,900 ₽ per championship: pay per entry online or per participant on-site. Your first championship of up to 30 entries is free.'],
    es: ['Precios | ApexChamp, software para campeonatos de belleza', 'Desde 2 900 ₽ por campeonato: pagas por trabajo online o por participante presencial. Tu primer campeonato de hasta 30 trabajos es gratis.'],
  },
};
const OG_ALT = { ru: 'ApexChamp — платформа для судейства бьюти-чемпионатов', en: 'ApexChamp — judging software for beauty competitions', es: 'ApexChamp — software para campeonatos de belleza' };

const dir = (lang, route) => `${lang === 'ru' ? '' : lang + '/'}${route === 'pricing' ? 'pricing/' : ''}`;
const abs = (lang, route) => SITE + dir(lang, route);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dec = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const CYR = /[А-Яа-яЁё]/;
const tr = (v) => (CYR.test(v) ? i18n.translate(v) : /\d,\d/.test(v) ? i18n.plainNumbers(v) : v);

// Перевод готовой вёрстки: то же, что приложение делает в браузере, только над строкой.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
function translateHtml(html) {
  let out = '';
  const stack = [];
  let skip = 0;
  for (const tok of html.match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g) || []) {
    if (tok.startsWith('<!--')) { out += tok; continue; }
    if (tok[0] !== '<') { out += skip ? tok : esc(tr(dec(tok))).replace(/&quot;/g, '"'); continue; }
    if (tok[1] === '/') { if (stack.pop()) skip--; out += tok; continue; }
    const name = tok.match(/^<([a-zA-Z0-9]+)/)[1].toLowerCase();
    const own = /\sdata-no-i18n/.test(tok);
    const closed = ['script', 'style', 'textarea'].includes(name);
    out += skip || own || name === 'script' || name === 'style' ? tok : tok.replace(/\s(title|placeholder|aria-label|alt)="([^"]*)"/g, (m, a, v) => ` ${a}="${esc(tr(dec(v)))}"`);
    if (!VOID.has(name) && !tok.endsWith('/>')) { stack.push(own || closed); if (own || closed) skip++; }
  }
  if (stack.length) throw new Error('вёрстка не сошлась: остались незакрытые теги');
  return out;
}

function jsonLd(lang, route) {
  const [title, description] = META[route][lang];
  const org = { '@type': 'Organization', '@id': SITE + '#org', name: 'ApexChamp', url: SITE, logo: SITE + 'img/icon-512.png', ...(CONTACT.email ? { email: CONTACT.email } : {}) };
  const site = { '@type': 'WebSite', '@id': SITE + '#site', name: 'ApexChamp', url: SITE, inLanguage: LANGS, publisher: { '@id': SITE + '#org' } };
  const page = { '@type': 'WebPage', '@id': abs(lang, route), url: abs(lang, route), name: title, description, inLanguage: lang, isPartOf: { '@id': SITE + '#site' } };
  const mins = PLAN_IDS.flatMap((id) => [TARIFFS[id].online.min, TARIFFS[id].offline.min]);
  const app = {
    '@type': 'SoftwareApplication', '@id': SITE + '#app', name: 'ApexChamp', url: abs(lang, 'landing'), description: META.landing[lang][1],
    applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: LANGS, publisher: { '@id': SITE + '#org' },
    offers: { '@type': 'AggregateOffer', priceCurrency: 'RUB', lowPrice: Math.min(...mins), highPrice: Math.max(...mins), offerCount: PLAN_IDS.length, url: abs(lang, 'pricing') },
  };
  const graph = [org, site, page, app];
  if (route === 'landing') graph.push({ '@type': 'FAQPage', '@id': abs(lang, route) + '#faq', inLanguage: lang, mainEntity: landing.FAQ.map(([q, a]) => ({ '@type': 'Question', name: tr(q), acceptedAnswer: { '@type': 'Answer', text: tr(a) } })) });
  if (route === 'pricing') graph.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'ApexChamp', item: abs(lang, 'landing') }, { '@type': 'ListItem', position: 2, name: tr('Тарифы'), item: abs(lang, 'pricing') }] });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

function head(lang, route, root) {
  const [title, description] = META[route][lang];
  const url = abs(lang, route);
  const img = `${SITE}img/og-${lang}.png`;
  const v = CFG.verification || {};
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
${LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${abs(l, route)}">`).join('\n')}
  <link rel="alternate" hreflang="x-default" href="${abs('en', route)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="ApexChamp">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${img}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(OG_ALT[lang])}">
  <meta property="og:locale" content="${LOCALE[lang]}">
${LANGS.filter((l) => l !== lang).map((l) => `  <meta property="og:locale:alternate" content="${LOCALE[l]}">`).join('\n')}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${img}">
  <meta name="theme-color" content="#C4476E">${v.google ? `\n  <meta name="google-site-verification" content="${esc(v.google)}">` : ''}${v.yandex ? `\n  <meta name="yandex-verification" content="${esc(v.yandex)}">` : ''}
  <link rel="icon" type="image/svg+xml" href="${root}img/favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="${root}img/icon-32.png">
  <link rel="apple-touch-icon" href="${root}img/icon-180.png">
  <link rel="manifest" href="${root}site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${root}css/tokens.css">
  <link rel="stylesheet" href="${root}css/app.css">
  <script>document.documentElement.classList.add('js')</script>
  <script type="application/ld+json">${jsonLd(lang, route)}</script>`;
}

const written = [];
const leftovers = [];
for (const lang of LANGS) {
  await i18n.loadLang(lang);
  for (const route of Object.keys(ROUTES)) {
    const d = dir(lang, route);
    const root = d ? '../'.repeat(d.split('/').filter(Boolean).length) : './';
    Object.assign(dataset, { lang, route, root });
    let body = ROUTES[route]();
    if (lang !== 'ru') {
      body = translateHtml(body);
      const rest = body.replace(/<[^>]*\sdata-no-i18n[^>]*>[\s\S]*?<\/[a-z]+>/g, '').replace(/<[^>]+>/g, '\n').split('\n').filter((x) => CYR.test(x) && x.trim() !== 'Русский');
      if (rest.length) leftovers.push(`${d || '/'}: ${rest.slice(0, 3).join(' | ')}`);
    }
    const html = `<!doctype html>
<html lang="${lang}" class="platform" data-lang="${lang}" data-route="${route}" data-root="${root}">
<head>
  ${head(lang, route, root)}
</head>
<body>
  <div id="app" class="app">${body}</div>
  <div id="toast" class="toast" hidden></div>
  <script type="module" src="${root}js/app.js"></script>
</body>
</html>
`;
    fs.mkdirSync(path.join(APP, d), { recursive: true });
    fs.writeFileSync(path.join(APP, d, 'index.html'), html);
    written.push(d + 'index.html');
  }
}

// Карта сайта: шесть страниц, у каждой — её версии на других языках.
const today = new Date().toISOString().slice(0, 10);
const urls = Object.keys(ROUTES).flatMap((route) => LANGS.map((lang) => `  <url>
    <loc>${abs(lang, route)}</loc>
    <lastmod>${today}</lastmod>
${LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${abs(l, route)}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs('en', route)}"/>
  </url>`));
fs.writeFileSync(path.join(APP, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);
// robots.txt поисковики читают только в корне домена: на своём домене этот файл заработает сам.
fs.writeFileSync(path.join(APP, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(APP, 'site.webmanifest'), JSON.stringify({
  name: 'ApexChamp', short_name: 'ApexChamp', start_url: './', display: 'standalone', background_color: '#F8F8F8', theme_color: '#C4476E',
  icons: [{ src: 'img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2) + '\n');
// Страница «не найдено»: её показывает хостинг для несуществующих адресов.
fs.writeFileSync(path.join(APP, '404.html'), `<!doctype html>
<html lang="ru" class="platform">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Страница не найдена · ApexChamp</title>
  <meta name="robots" content="noindex">
  <link rel="icon" type="image/svg+xml" href="${SITE}img/favicon.svg">
  <link rel="stylesheet" href="${SITE}css/tokens.css">
  <link rel="stylesheet" href="${SITE}css/app.css">
</head>
<body>
  <div class="gate"><div class="gate-card">
    <span class="wordmark">apex<span>champ</span></span>
    <h1 style="font-size:28px">Страница не найдена</h1>
    <p class="muted">Такого адреса нет. Page not found. Página no encontrada.</p>
    <div class="row" style="gap:8px"><a class="btn primary" href="${SITE}">На главную</a><a class="btn" href="${SITE}en/">English</a><a class="btn" href="${SITE}es/">Español</a></div>
  </div></div>
</body>
</html>
`);

console.log(`страниц: ${written.length} (${written.join(', ')}), sitemap.xml, robots.txt, site.webmanifest, 404.html`);
for (const [route, byLang] of Object.entries(META)) for (const [lang, [t, d]] of Object.entries(byLang)) {
  if (t.length > 60 || d.length > 160) console.log(`длинно: ${route}/${lang} — заголовок ${t.length}, описание ${d.length}`);
}
if (leftovers.length) { console.log('остался русский текст:\n' + leftovers.join('\n')); process.exitCode = 1; }
