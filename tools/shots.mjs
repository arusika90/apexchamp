// Снимки настоящих экранов демо для главной: app/img/shots/<экран>-<язык>.webp.
// Запуск: сначала `python3 serve.py`, потом `node tools/shots.mjs`. Нужен установленный Google Chrome.
// Снимает то, что видит человек в демо: входит по паролю роли, открывает экран, делает снимок.
// После правки экранов судьи, организатора или итогов снимки стоит переснять.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'app/img/shots');
const BASE = process.env.SHOTS_BASE || 'http://localhost:5173/';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const LANGS = (process.env.SHOTS_LANGS || 'ru,en,es').split(',');
const PHONE = { width: 390, height: 780, deviceScaleFactor: 2, mobile: true };
const DESK = { width: 1200, height: 720, deviceScaleFactor: 1.5, mobile: false };
// узкое окно: боковая колонка с именами претендентов уходит вниз, в снимке остаётся только таблица мест
const NARROW = { width: 860, height: 620, deviceScaleFactor: 2, mobile: false };

// pass — пароль роли в демо; open — куда перейти после входа (функция выполняется на странице и возвращает адрес или ничего)
// Баллы, которые «судья» ставит перед снимком, чтобы ведомость была живой, а не пустой
const SCORES = [9, 8, 9, 7, 9, 8, 10, 8, 9, 9, 8, 9];
const fillSheet = `(async () => {
  const vals = ${JSON.stringify(SCORES)};
  const n = document.querySelectorAll('.crit').length;
  for (let i = 0; i < n; i++) {
    const pills = [...document.querySelectorAll('.crit')[i].querySelectorAll('[data-action="score"]')];
    if (!pills.length) continue;
    const want = Math.min(vals[i % vals.length], pills.length - 1);
    pills.find((p) => Number(p.dataset.val) === want)?.click();
    await new Promise((r) => setTimeout(r, 40));
  }
})()`;
// pass — пароль роли в демо; open — куда перейти после входа; prep — что сделать на экране; top — к чему прокрутить
const SHOTS = [
  { name: 'judge', view: PHONE, pass: 'judge', open: `document.querySelector('a[href^="#/judge/work/"]')?.getAttribute('href')`, prep: fillSheet, top: '.crit' },
  { name: 'judge-list', view: PHONE, pass: 'judge', open: `'#/judge'` },
  { name: 'part', view: PHONE, pass: 'participant', open: `'#/me'` },
  { name: 'org', view: DESK, pass: 'organizer', open: `'#/org'` },
  { name: 'results', view: NARROW, pass: 'organizer', open: `'#/results'`, top: 'main table', lift: 196 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  mkdirSync(OUT, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), 'apexshots-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'); } catch (e) { /* ещё запускается */ }
    }
    if (!target) throw new Error('Chrome не запустился');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const wait = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
    const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; wait.set(n, (d) => (d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
    const goto = async (url) => { await cdp('Page.navigate', { url }); await sleep(900); };
    await cdp('Page.enable');

    for (const lang of LANGS) {
      const base = BASE + (lang === 'ru' ? '' : lang + '/');
      for (const shot of SHOTS) {
        await cdp('Emulation.setDeviceMetricsOverride', shot.view);
        await goto(base);
        await js(`localStorage.clear(); localStorage.setItem('predragovic.lang', '${lang}'); 1`);
        await cdp('Page.reload'); await sleep(900); // состояние в памяти страницы иначе запишется обратно
        await goto(base + '#/login');
        await js(`(() => { const f = document.querySelector('[data-form="login-pass"]'); f.elements.password.value = '${shot.pass}'; f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); })()`);
        await sleep(900);
        const to = await js(shot.open);
        if (to) { await js(`location.hash = ${JSON.stringify(to)}; 1`); await sleep(900); }
        if (shot.prep) { await js(shot.prep); await sleep(300); }
        // всплывающее сообщение о входе и анимации появления в снимок не нужны
        await js(`(() => { document.querySelectorAll('.toast, #toast').forEach((e) => e.remove()); const s = document.createElement('style'); s.textContent = '*{animation:none!important;transition:none!important} [data-reveal]{opacity:1!important;transform:none!important}'; document.head.append(s); const t = ${JSON.stringify(shot.top || '')} && document.querySelector(${JSON.stringify(shot.top || 'x-none')}); scrollTo(0, t ? t.getBoundingClientRect().top + scrollY - ${shot.lift || 76} : 0); })()`);
        await sleep(300);
        const { data } = await cdp('Page.captureScreenshot', { format: 'webp', quality: 86 });
        const file = join(OUT, `${shot.name}-${lang}.webp`);
        writeFileSync(file, Buffer.from(data, 'base64'));
        console.log(`${shot.name}-${lang}.webp`, await js('location.hash'), Math.round(Buffer.from(data, 'base64').length / 1024) + ' КБ');
      }
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
