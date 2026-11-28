// Английский язык портала.
// Интерфейс написан по-русски. При языке «en» готовая страница переводится на лету:
// каждый текстовый кусок ищется в словаре i18n-en.js. Числа, даты и номера работ в ключах заменены на «#».
// Введённое людьми (имена, комментарии судей) не переводится.
import { EN } from './i18n-en.js';
import { RULES } from './i18n-rules.js';

const KEY = 'predragovic.lang';
const CYR = /[А-Яа-яЁё]/;
const MONTHS = { января: 'January', февраля: 'February', марта: 'March', апреля: 'April', мая: 'May', июня: 'June', июля: 'July', августа: 'August', сентября: 'September', октября: 'October', ноября: 'November', декабря: 'December' };
// Дата «31 декабря 2026», номер работы «ВК-303» или «LM -101», число «71,38».
const BASE = `(\\d{1,2}) (${Object.keys(MONTHS).join('|')})(?: (\\d{4}))?|[A-ZА-ЯЁ]{1,3} ?- ?\\d+|\\d+(?:[.,]\\d+)?`;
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

export function getLang() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'ru' || v === 'en') return v;
  } catch (e) { /* приватный режим */ }
  const nav = (globalThis.navigator?.language || 'ru').toLowerCase();
  return nav.startsWith('ru') || nav.startsWith('be') || nav.startsWith('uk') || nav.startsWith('kk') ? 'ru' : 'en';
}

export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch (e) { /* приватный режим */ }
}

export const misses = new Set();

const fmtToken = (m, d, mon, y) => {
  if (mon) return `${MONTHS[mon]} ${d}${y ? ', ' + y : ''}`;
  if (/^\d+,\d+$/.test(m)) return m.replace(',', '.');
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
  if (Object.prototype.hasOwnProperty.call(EN, core)) return fill(EN[core], []);
  const vals = [];
  const key = core.replace(TOKEN, (...a) => { vals.push(fmtToken(...a)); return '#'; });
  if (!CYR.test(key)) return fill(key, vals);
  if (Object.prototype.hasOwnProperty.call(EN, key)) return fill(EN[key], vals);
  // тот же текст с другой первой буквой: «судья» ↔ «Судья»
  const up = upperFirst(key);
  const low = lowerFirst(key);
  if (up !== key && Object.prototype.hasOwnProperty.call(EN, up)) return lowerFirst(fill(EN[up], vals));
  if (low !== key && Object.prototype.hasOwnProperty.call(EN, low)) return upperFirst(fill(EN[low], vals));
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
  let r = /^[А-ЯЁ]{1,3}$/.test(core) && !Object.prototype.hasOwnProperty.call(EN, core) ? translit(core).toUpperCase().slice(0, 3) : lookup(core);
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

const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA']);

function walk(node) {
  if (node.nodeType === 3) {
    if (node.parentNode && SKIP.has(node.parentNode.nodeName)) return;
    const v = node.nodeValue;
    if (CYR.test(v) || /\d,\d/.test(v)) {
      const t = CYR.test(v) ? translate(v) : v.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d) %/g, '$1%');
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

// Включает перевод страницы. Вызывается один раз при старте.
export function initI18n() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-lang]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    setLang(b.dataset.lang);
    location.reload();
  }, true);
  if (lang !== 'en') return;
  window.__i18nMiss = misses;
  const fixTitle = () => { const t = translate(document.title); if (t !== document.title) document.title = t; };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') {
        const v = m.target.getAttribute(m.attributeName);
        if (v && CYR.test(v)) { const t = translate(v); if (t !== v) m.target.setAttribute(m.attributeName, t); }
      }
    }
    fixTitle();
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
  fixTitle();
}

// Кнопка переключения языка для шапки и экрана пароля.
export function langSwitch() {
  const lang = getLang();
  const other = lang === 'ru' ? 'en' : 'ru';
  return `<button type="button" class="lang-btn" data-lang="${other}" data-no-i18n title="${lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}" aria-label="${lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}">${other.toUpperCase()}</button>`;
}
