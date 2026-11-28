// Исследования: рынок, конкуренты, практика чемпионатов. Роль «Исследователь» открывает этот раздел.
// Тексты лежат в app/research/*.md (их публикует tools/publish-research.py из notes/) и показываются как есть, по-русски.
import { esc, I, href, rerender, plural } from '../ui.js';
import { shell } from './common.js';
import { DOCS } from '../research-index.js';

const cache = {}; // id → текст, 'loading' или 'error'

function load(id) {
  if (cache[id]) return;
  cache[id] = 'loading';
  fetch(`./research/${id}.md`).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
    .then((t) => { cache[id] = { text: t }; rerender(); })
    .catch(() => { cache[id] = 'error'; rerender(); });
}

// ---------- Маркдаун → HTML: заголовки, абзацы, списки, таблицы, цитаты, ссылки, жирный, код ----------

function inline(s) {
  let t = esc(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (m, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '').slice(0, 60)}</a>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  return t;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

export function markdown(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const n = Math.min(h[1].length + 1, 4); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
    if (/^\s*\|/.test(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push(`<div class="table-wrap"><table class="table compact"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }
    const li = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (m) { items.push({ depth: m[1].length >= 2 ? 1 : 0, text: m[3] }); i++; continue; }
        if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1].text += ' ' + lines[i].trim(); i++; continue; }
        break;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((x) => `<li${x.depth ? ' class="sub"' : ''}>${inline(x.text)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (/^---+$/.test(line.trim())) { out.push('<hr>'); i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*>|\s*([-*]|\d+\.)\s)/.test(lines[i])) { buf.push(lines[i].trim()); i++; }
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

// ---------- Экраны ----------

const meta = (d) => `<span class="xs muted">${d.date ? `${esc(d.date)} · ` : ''}${d.sources} ${plural(d.sources, 'источник', 'источника', 'источников')}</span>`;

export function list() {
  const tags = [...new Set(DOCS.map((d) => d.tag))];
  const body = `
    <section class="hero stack">
      <span class="chip" style="background:rgba(255,255,255,.2);color:#fff;align-self:flex-start">Исследования</span>
      <h1>На чём основаны решения</h1>
      <p class="muted" style="max-width:680px;font-size:17px">Рынок, конкуренты, практика других чемпионатов и голоса участников. Каждый вывод — со ссылкой на источник. Материалы на русском.</p>
    </section>
    ${tags.map((tag) => `
      <section class="stack" style="gap:12px">
        <h2>${esc(tag)}</h2>
        <div class="grid-2">${DOCS.filter((d) => d.tag === tag).map((d) => `
          <a class="card stack research-card" style="gap:8px;color:var(--ink)" href="${href('research', d.id)}">
            <h3>${esc(d.title)}</h3>
            <p class="small muted">${esc(d.lead)}</p>
            <span class="row-between">${meta(d)}<span class="btn s">Читать${I.right}</span></span>
          </a>`).join('')}</div>
      </section>`).join('')}`;
  return shell('research', body);
}

export function doc(id) {
  const d = DOCS.find((x) => x.id === id);
  if (!d) return shell('research', '<div class="empty">Исследование не найдено.</div>');
  load(id);
  const c = cache[id];
  const content = c === 'loading' ? '<p class="muted">Загружаем…</p>'
    : c === 'error' ? '<p class="muted">Не удалось загрузить текст. Обновите страницу.</p>'
      : `<article class="prose" data-no-i18n lang="ru">${markdown(c.text)}</article>`;
  const others = DOCS.filter((x) => x.id !== id);
  const body = `
    <div class="crumbs"><a href="#/research">${I.left}<span>Все исследования</span></a></div>
    <div class="two-col">
      <div class="main"><section class="card">${content}</section></div>
      <aside class="side">
        <section class="card stack" style="gap:6px">
          <h3>Об этом материале</h3>
          <span class="small muted">${esc(d.tag)}</span>
          ${meta(d)}
          <p class="xs muted">Собрано по открытым источникам. Где вывод наш, а не источника, это сказано в тексте.</p>
        </section>
        <section class="card stack" style="gap:10px">
          <h3>Другие исследования</h3>
          ${others.map((x) => `<a class="small" href="${href('research', x.id)}">${esc(x.title)}</a>`).join('')}
        </section>
      </aside>
    </div>`;
  return shell('research', body);
}
