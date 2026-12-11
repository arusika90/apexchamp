// Языки портала.
// Интерфейс написан по-русски. При другом языке готовая страница переводится на лету:
// каждый текстовый кусок ищется в словаре i18n-<язык>.js, фразы с именами и ролями — в i18n-<язык>-rules.js.
// Числа, даты, номера работ и имена в ключах словаря заменены на «#».
// Введённое людьми (комментарии судей, названия, которые придумал организатор) не переводится.
//
// Как добавить язык: положить рядом i18n-xx.js (export const DICT) и i18n-xx-rules.js (export const RULES)
// с теми же ключами, что в английском, и дописать язык в LANGS ниже.

import { pageLang, pageRoute, siteHref } from './site.js';

const KEY = 'predragovic.lang';
const CYR = /[А-Яа-яЁё]/;
const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

// decimal — знак дроби; date — как писать «31 декабря 2026»; pctSpace — пробел перед знаком процента.
export const LANGS = {
  ru: { name: 'Русский' },
  en: {
    name: 'English', decimal: '.', pctSpace: false,
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    date: (d, m, y) => `${m} ${d}${y ? ', ' + y : ''}`,
  },
  es: {
    name: 'Español', decimal: ',', pctSpace: true,
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    date: (d, m, y) => `${d} de ${m}${y ? ' de ' + y : ''}`,
  },
};
// Языки самой платформы — есть всегда. Остальные организатор подключает к своему чемпионату.
export const PLATFORM_LANGS = ['ru', 'en'];
export const EXTRA_LANGS = Object.keys(LANGS).filter((l) => !PLATFORM_LANGS.includes(l));

let lang = 'ru';
let F = LANGS.ru;
let DICT = {};
let RULES = [];
const has = (k) => Object.prototype.hasOwnProperty.call(DICT, k);

// Дата «31 декабря 2026», номер работы «ВК-303» или «LM -101», число «71,38».
const BASE = `(\\d{1,2}) (${RU_MONTHS.join('|')})(?: (\\d{4}))?|[A-ZА-ЯЁ]{1,3} ?- ?\\d+|\\d+(?:[.,]\\d+)?`;
let TOKEN = new RegExp(BASE, 'g');

// Имена людей не переводятся, а пишутся латиницей и подставляются в перевод как есть.
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export const translit = (s) => s.replace(/[А-Яа-яЁё]/g, (c) => {
  const l = c.toLowerCase();
  const r = TR[l] ?? c;
  return c === l ? r : r.charAt(0).toUpperCase() + r.slice(1);
}).replace(/iya\b/g, 'ia').replace(/yy\b/g, 'y');
let nameSource = () => [];
let nameCount = -1;
export function setNameSource(fn) { nameSource = fn; nameCount = -1; }
function refreshNames() {
  const names = nameSource().filter(Boolean);
  if (names.length === nameCount) return;
  nameCount = names.length;
  const set = new Set();
  for (const n of names) {
    const [a, b] = String(n).trim().split(/\s+/);
    set.add(String(n).trim()); set.add(a);
    if (b) set.add(`${a} ${b[0]}.`);
  }
  const list = [...set].filter((x) => CYR.test(x) && x.length > 2).sort((x, y) => y.length - x.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  TOKEN = new RegExp(BASE + (list.length ? `|(?<![А-Яа-яЁё])(?:${list.join('|')})(?![А-Яа-яЁё])` : ''), 'g');
}

// Порядок выбора языка:
// 1) адрес страницы: /en/ и /es/ всегда на своём языке;
// 2) язык, который человек выбрал сам;
// 3) главная и тарифы у корня сайта — по-русски: поисковик приходит без выбора и должен увидеть язык адреса;
// 4) внутри приложения (кабинеты, результаты) — язык браузера.
const stored = () => {
  try {
    const v = localStorage.getItem(KEY);
    return v && LANGS[v] ? v : null;
  } catch (e) { return null; /* приватный режим */ }
};
const onEntryPage = () => !/^#\/./.test(globalThis.location?.hash || '');

export function getLang() {
  const page = pageLang();
  if (page !== 'ru' && LANGS[page]) return page;
  const v = stored();
  if (v) return v;
  if (onEntryPage()) return 'ru';
  const nav = (globalThis.navigator?.language || 'ru').toLowerCase();
  return nav.startsWith('ru') || nav.startsWith('be') || nav.startsWith('uk') || nav.startsWith('kk') ? 'ru' : 'en';
}

export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch (e) { /* приватный режим */ }
}

// Загружает словарь и правила языка. Для русского ничего не нужно.
export async function loadLang(l) {
  lang = LANGS[l] ? l : 'ru';
  F = LANGS[lang];
  if (lang === 'ru') { DICT = {}; RULES = []; return; }
  const [d, r] = await Promise.all([import(`./i18n-${lang}.js`), import(`./i18n-${lang}-rules.js`)]);
  DICT = d.DICT; RULES = r.RULES;
}

export const misses = new Set();

const fmtToken = (m, d, mon, y) => {
  if (mon) return F.date(d, F.months[RU_MONTHS.indexOf(mon)], y);
  if (/^\d+,\d+$/.test(m)) return m.replace(',', F.decimal);
  if (CYR.test(m) && !/\d/.test(m)) return translit(m);
  return m;
};

function fill(tpl, vals) {
  const out = typeof tpl === 'function' ? tpl(vals) : tpl;
  let i = 0;
  return out.replace(/\{(\d+)\}|#/g, (m, n) => (n ? vals[n - 1] : vals[i++]) ?? '');
}

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function lookup(core) {
  if (has(core)) return fill(DICT[core], []);
  const vals = [];
  const key = core.replace(TOKEN, (...a) => { vals.push(fmtToken(...a)); return '#'; });
  if (!CYR.test(key)) return fill(key, vals);
  if (has(key)) return fill(DICT[key], vals);
  // тот же текст с другой первой буквой: «судья» ↔ «Судья»
  const up = upperFirst(key);
  const low = lowerFirst(key);
  if (up !== key && has(up)) return lowerFirst(fill(DICT[up], vals));
  if (low !== key && has(low)) return upperFirst(fill(DICT[low], vals));
  for (const [re, fn] of RULES) {
    const m = core.match(re);
    if (m) return fn(m, core1);
  }
  return null;
}

// Перевод куска с сохранением его правил: без записи в промахи.
function core1(text) {
  const r = translate(text, true);
  return r;
}

export function translate(text, quiet = false) {
  if (!text || !CYR.test(text)) return text;
  refreshNames();
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  const core = text.slice(lead.length, text.length - trail.length).replace(/\s+/g, ' ');
  let r = /^[А-ЯЁ]{1,3}$/.test(core) && !has(core) ? translit(core).toUpperCase().slice(0, 3) : lookup(core);
  if (r == null) {
    // хвостовой знак: «Категория:» → «Category:»
    const p = core.match(/^(.*?)([:.…,!?]+)$/);
    if (p && CYR.test(p[1])) { const x = lookup(p[1]); if (x != null) r = x + p[2]; }
  }
  if (r == null && /^· |^→ | ·$| →$/.test(core)) {
    const m = core.match(/^((?:· |→ )?)(.*?)((?: ·| →)?)$/);
    const x = CYR.test(m[2]) ? translate(m[2], true) : m[2];
    if (x !== m[2] || !CYR.test(m[2])) r = m[1] + x + m[3];
  }
  if (r == null && core.includes(' · ')) {
    const parts = core.split(' · ').map((x) => { if (!CYR.test(x.replace(TOKEN, ''))) return lookup(x) ?? x; const y = translate(x, true); return y === x ? null : y; });
    if (parts.every((x) => x != null)) r = parts.join(' · ');
    else if (parts.some((x) => x != null)) {
      const src = core.split(' · ');
      r = src.map((x, i) => parts[i] ?? x).join(' · ');
      if (!quiet) src.forEach((x, i) => { if (parts[i] == null) misses.add(x); });
    }
  }
  if (r == null && core.includes(', ')) {
    // перечисление: «Классика, Мокрый эффект» — переводим, только если известны все части
    const parts = core.split(', ').map((x) => { if (!CYR.test(x)) return x; const y = lookup(x); return y; });
    if (parts.every((x) => x != null)) r = parts.join(', ');
  }
  if (r == null) {
    if (!quiet) for (const part of core.split(' · ')) { const q = part.replace(/^· |^→ | ·$| →$/g, ''); if (CYR.test(q.replace(TOKEN, '')) && translate(q, true) === q) misses.add(q); }
    return text;
  }
  return lead + r + trail;
}

// Числа в тексте без слов: «71,38 %» → «71.38%» для английского.
export const plainNumbers = (v) => { let r = F.decimal === ',' ? v : v.replace(/(\d),(\d)/g, `$1${F.decimal}$2`); if (!F.pctSpace) r = r.replace(/(\d) %/g, '$1%'); return r; };

const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA']);

function walk(node) {
  if (node.nodeType === 3) {
    if (node.parentNode && SKIP.has(node.parentNode.nodeName)) return;
    const v = node.nodeValue;
    if (CYR.test(v) || /\d,\d/.test(v)) {
      const t = CYR.test(v) ? translate(v) : plainNumbers(v);
      if (t !== v) node.nodeValue = t;
    }
    return;
  }
  if (node.nodeType !== 1 || node.nodeName === 'SCRIPT' || node.nodeName === 'STYLE' || node.hasAttribute('data-no-i18n')) return;
  for (const a of ATTRS) {
    const v = node.getAttribute(a);
    if (v && CYR.test(v)) { const t = translate(v); if (t !== v) node.setAttribute(a, t); }
  }
  if (SKIP.has(node.nodeName)) return;
  for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
}

// Включает перевод страницы. Вызывается один раз при старте, до первого показа.
export async function initI18n() {
  // Человек уже выбирал другой язык, а открыл главную или тарифы у корня — ведём на адрес его языка.
  const mine = stored();
  if (pageLang() === 'ru' && mine && mine !== 'ru' && onEntryPage()) { location.replace(siteHref(pageRoute(), mine) + location.hash); return false; }
  const l = getLang();
  document.documentElement.lang = l;
  document.addEventListener('change', (e) => {
    const sel = e.target.closest?.('[data-lang-select]');
    if (!sel) return;
    setLang(sel.value);
    // у каждого языка свой адрес: /, /en/, /es/ — экран приложения после «#» сохраняется
    const hash = /^#\/./.test(location.hash) ? location.hash : '';
    const to = new URL(siteHref(hash ? 'landing' : pageRoute(), sel.value) + hash, location.href).href;
    if (to === location.href) location.reload(); else location.href = to;
  });
  await loadLang(l);
  if (l === 'ru') return true;
  window.__i18nMiss = misses;
  const fixTitle = () => { const t = translate(document.title); if (t !== document.title) document.title = t; };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') {
        if (m.target.closest?.('[data-no-i18n]')) continue;
        const v = m.target.getAttribute(m.attributeName);
        if (v && CYR.test(v)) { const t = translate(v); if (t !== v) m.target.setAttribute(m.attributeName, t); }
      }
    }
    fixTitle();
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
  fixTitle();
}

// Выбор языка для шапки и экрана пароля. extra — языки, которые подключил организатор чемпионата.
export function langSwitch(extra = []) {
  const cur = getLang();
  const list = [...new Set([...PLATFORM_LANGS, ...extra.filter((l) => LANGS[l]), cur])];
  return `<select class="lang-select" data-lang-select data-no-i18n aria-label="Language">${list.map((l) => `<option value="${l}" ${l === cur ? 'selected' : ''}>${l.toUpperCase()}</option>`).join('')}</select>`;
}
