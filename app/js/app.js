// Точка входа: пароль на вход, роутер на hash, делегирование событий, общие действия.
import { isUnlocked, lock, checkPassword, renderLogin } from './gate.js';
import { PERSONAS } from './personas.js';
import { demoDates } from './data.js';
import { initI18n, setNameSource } from './i18n.js';
import { pageRoute, ANCHORS } from './site.js';
import { applyTheme, resetTheme } from './theme.js';
import { load, st, ui, save, roleHome, resetData, addParticipant, updateParticipant, sessionUser, confirmInvite } from './store.js';
import { toast, rerender, isEmail } from './ui.js';
import { ROLE_NAME } from './views/common.js';
import * as roles from './views/roles.js';
import * as design from './views/design.js';
import * as results from './views/results.js';
import * as org from './views/org.js';
import * as judge from './views/judge.js';
import * as participant from './views/participant.js';
import * as owner from './views/owner.js';
import * as setup from './views/setup.js';
import * as pricing from './views/pricing.js';
import * as landing from './views/landing.js';
import * as research from './views/research.js';
import * as dist from './views/dist.js';
import * as ceremony from './views/ceremony.js';

const ROUTES = [
  { p: 'login', v: () => renderLogin(ui.loginError || ''), t: 'Вход' },
  // demo: страницы полного демо-режима (пароль от него отдельный); only: кроме демо-режима, открыты этой роли
  { p: 'roles', v: roles.render, t: 'Выбор роли', demo: true },
  { p: 'register', v: roles.register, t: 'Регистрация' },
  { p: 'design', v: design.render, t: 'Дизайн-система', demo: true, only: 'designer' },
  { p: 'pricing', v: pricing.render, t: 'Тарифы' },
  { p: 'landing', v: landing.render, t: 'О платформе' },
  { p: 'research', v: research.list, t: 'Исследования', demo: true, only: 'researcher' },
  { p: 'research/:id', v: research.doc, t: 'Исследование', demo: true, only: 'researcher' },
  { p: 'results', v: results.render, t: 'Результаты' },
  { p: 'org', v: org.dashboard, role: 'org', t: 'Обзор' },
  { p: 'org/settings', v: org.settings, role: 'org', t: 'Чемпионат' },
  { p: 'org/nominations', v: org.nominations, role: 'org', t: 'Номинации' },
  { p: 'org/nomination/:id', v: org.nomination, role: 'org', t: 'Номинация' },
  { p: 'org/judges', v: org.judges, role: 'org', t: 'Судьи' },
  { p: 'org/participants', v: org.participants, role: 'org', t: 'Участники' },
  { p: 'org/work/:code', v: org.work, role: 'org', t: 'Работа' },
  { p: 'org/places', v: org.places, role: 'org', t: 'Места и Гран-при' },
  { p: 'org/ceremony', v: ceremony.render, role: 'org', t: 'Церемония' },
  { p: 'judge', v: judge.list, role: 'judge', t: 'Мои работы' },
  { p: 'judge/work/:code', v: judge.sheet, role: 'judge', t: 'Ведомость' },
  { p: 'me', v: participant.home, role: 'part', t: 'Мои работы' },
  { p: 'owner', v: owner.console_, role: 'owner', t: 'Платформа' },
  { p: 'owner/tenant/:id', v: owner.tenant, role: 'owner', t: 'Чемпионат' },
  { p: 'owner/dist/:id', v: dist.ownerView, role: 'owner', t: 'Дистрибьютор' },
  { p: 'dist', v: dist.home, role: 'dist', t: 'Мой рынок' },
  { p: 'dist/agent', v: dist.agent, role: 'dist', t: 'Агент' },
];

function match(path) {
  let segs;
  try { segs = path.split('/').filter(Boolean).map(decodeURIComponent); } catch (e) { return null; }
  for (const r of ROUTES) {
    const ps = r.p.split('/');
    if (ps.length !== segs.length) continue;
    const params = [];
    let ok = true;
    ps.forEach((x, i) => { if (x.startsWith(':')) params.push(segs[i]); else if (x !== segs[i]) ok = false; });
    if (ok) return { r, params };
  }
  return null;
}

// Куда вести человека по умолчанию: в его кабинет; без входа — на лендинг (в демо-режиме — к выбору роли).
const home = () => '#/' + (st().session ? roleHome(st().session.role) : isUnlocked() ? 'roles' : 'landing');
const entry = () => (isUnlocked() ? '#/roles' : '#/login');
let lastPath = null;
// Заголовок входной страницы написан для поиска и приходит в готовом HTML — его не трогаем.
const ENTRY_TITLE = document.title;

function render() {
  const raw = location.hash.replace(/^#\/?/, '');
  // #features и другие якоря главной — это место на странице, а не экран приложения
  const anchor = ANCHORS.includes(raw) ? raw : '';
  const path = anchor ? '' : raw;
  const s = st();
  // Без адреса после «#» гость видит входную страницу (главную или тарифы) прямо по её адресу, без переадресации.
  const entryPage = !path && ((!s.session && !isUnlocked()) || !!anchor);
  const m = path ? match(path) : entryPage ? match(anchor ? 'landing' : pageRoute()) : null;
  if (!m) { location.replace(home()); return; }
  if (m.r.role && !s.session) { location.replace(entry()); return; }
  if (m.r.role && s.session.role !== m.r.role) { location.replace(home()); return; }
  if (m.r.demo && !isUnlocked() && !(m.r.only && s.session?.role === m.r.only)) { location.replace(s.session ? home() : '#/login'); return; }
  if (m.r.p !== 'login') ui.loginError = '';
  if (path !== lastPath && ui.roleModal) ui.roleModal = false;
  if (path !== lastPath) ui.navOpen = false;
  if (path !== lastPath && ui.bridge && !ui.bridge.keep) ui.bridge = null;
  if (ui.bridge) ui.bridge.keep = false;
  const wasOpen = !!document.getElementById('role-modal');
  const platformPage = ['login', 'dist', 'dist/agent', 'owner/dist/:id', 'roles', 'design', 'owner', 'register', 'pricing', 'landing', 'research', 'research/:id'].includes(m.r.p);
  if (platformPage) resetTheme(); else applyTheme(s.championship.theme);
  document.documentElement.classList.toggle('platform', platformPage);
  document.getElementById('app').innerHTML = m.r.v(...m.params);
  document.title = entryPage && !anchor ? ENTRY_TITLE : `${m.r.t} · ApexChamp`;
  applyTableFilters();
  motion();
  tickCountdown();
  document.body.classList.toggle('modal-open', !!ui.roleModal || !!ui.navOpen || !!ui.stageAsk || !!ui.bridge);
  if (ui.bridge) document.getElementById('bridge-dialog')?.focus();
  if (ui.roleModal && !wasOpen) document.getElementById('role-modal')?.focus();
  if (anchor) document.getElementById(anchor)?.scrollIntoView();
  else if (path !== lastPath) window.scrollTo(0, 0);
  lastPath = path;
}

// Оживление страниц: блоки с data-reveal появляются при прокрутке, числа с data-count досчитываются до значения.
// Кто просил в системе «меньше движения», получает всё сразу, без анимации.
let revealer = null;
function motion() {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window);
  revealer?.disconnect();
  const items = document.querySelectorAll('[data-reveal], [data-count]');
  if (calm) { items.forEach((el) => el.classList.add('in')); return; }
  revealer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      revealer.unobserve(e.target);
      e.target.classList.add('in');
      const to = Number(e.target.dataset.count);
      if (!to) continue;
      const t0 = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / 900);
        e.target.textContent = String(Math.round(to * (1 - (1 - k) ** 3)));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: 0.2 });
  items.forEach((el) => revealer.observe(el));
}

// Обратный отсчёт на странице чемпионата: раз в секунду обновляет цифры в блоке [data-countdown].
function tickCountdown() {
  for (const box of document.querySelectorAll('[data-countdown]')) {
    const left = Math.max(0, Math.floor((new Date(box.dataset.countdown).getTime() - Date.now()) / 1000));
    const parts = { d: Math.floor(left / 86400), h: Math.floor(left / 3600) % 24, m: Math.floor(left / 60) % 60, s: left % 60 };
    for (const [key, value] of Object.entries(parts)) {
      const el = box.querySelector(`[data-cd="${key}"]`);
      const text = key === 'd' ? String(value) : String(value).padStart(2, '0');
      if (el && el.textContent !== text) el.textContent = text;
    }
  }
}
setInterval(tickCountdown, 1000);

// Применяет сохранённые поиск и чип к таблицам на странице.
function applyTableFilters() {
  document.querySelectorAll('[data-toolbar]').forEach((tb) => {
    const id = tb.dataset.toolbar;
    const f = ui.tf[id] || { q: '', tag: '' };
    const inp = tb.querySelector('[data-input="table-search"]');
    if (inp && inp.value !== f.q) inp.value = f.q;
    tb.querySelectorAll('[data-action="table-chip"]').forEach((b) => b.classList.toggle('active', (b.dataset.tag || '') === (f.tag || '')));
    const q = f.q.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll(`[data-rows="${id}"] tr[data-search]`).forEach((tr) => {
      const ok = (!q || tr.dataset.search.includes(q)) && (!f.tag || (' ' + (tr.dataset.tags || '') + ' ').includes(' ' + f.tag + ' '));
      tr.classList.toggle('hide', !ok);
      if (ok) shown++;
    });
    const empty = document.querySelector(`[data-empty="${id}"]`);
    if (empty) empty.classList.toggle('hide', shown > 0);
  });
}

function closeModal() {
  if (!ui.roleModal) return;
  ui.roleModal = false;
  render();
  document.querySelector('[data-action="open-role-modal"]')?.focus();
}

function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

const common = {
  'open-role-modal': () => { ui.roleModal = true; ui.modalRole = null; ui.modalState = null; render(); },
  'nav-open': () => { ui.navOpen = true; render(); document.getElementById('nav-drawer')?.focus(); },
  'nav-close': () => { ui.navOpen = false; render(); },
  'nav-go': (el) => { ui.navOpen = false; go(el.getAttribute('href')); },
  'nav-roles': () => { ui.navOpen = false; ui.roleModal = true; ui.modalRole = null; render(); },
  'modal-open-role': (el) => { ui.roleModal = true; ui.modalRole = el.dataset.role; ui.modalState = null; render(); },
  'modal-role': (el) => { ui.modalRole = el.dataset.role || null; ui.modalState = null; render(); },
  'modal-state': (el) => { ui.modalState = el.dataset.i === '' ? null : Number(el.dataset.i); render(); },
  'close-modal': () => closeModal(),
  'login-persona': (el) => {
    const role = el.dataset.role;
    if (el.dataset.stage) { st().championship.stage = el.dataset.stage; Object.assign(st().championship, demoDates(el.dataset.stage)); }
    ui.setupStep = 0;
    if (el.dataset.preset) st().ownerPreset = el.dataset.preset;
    st().session = { role, id: el.dataset.user || null };
    ui.roleModal = false;
    ui.expanded = {};
    confirmInvite(role, el.dataset.user);
    ui.newWork = false;
    save();
    toast(`Вы вошли как ${ROLE_NAME[role].toLowerCase()}`);
    go('#/' + roleHome(role));
  },
  // один человек — несколько кабинетов: дистрибьютор, агент и организатор своих чемпионатов
  'partner-as': (el) => {
    const role = el.dataset.role;
    st().session = role === 'org' ? { role: 'org', id: null, partner: true } : { role: 'dist', id: null };
    save();
    go(el.dataset.to || '#/' + roleHome(role));
  },
  'event-scroll': (el) => { document.getElementById(el.dataset.target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  'close-modal-link': (el) => { ui.roleModal = false; go(el.getAttribute('href')); },
  login: (el) => {
    const role = el.dataset.role;
    let id = null;
    if (role === 'judge') id = document.getElementById('pick-judge')?.value;
    if (role === 'part') id = document.getElementById('pick-part')?.value;
    st().session = { role, id };
    ui.roleModal = false;
    confirmInvite(role, id);
    save();
    toast(`Вы вошли как ${ROLE_NAME[role].toLowerCase()}`);
    go('#/' + roleHome(role));
  },
  logout: () => {
    st().session = null;
    ui.roleModal = false;
    save();
    toast('Вы вышли из аккаунта');
    go(isUnlocked() ? '#/roles' : '#/landing');
  },
  'lock-demo': () => {
    lock();
    st().session = null;
    ui.roleModal = false;
    save();
    toast('Демо-режим закрыт');
    go('#/landing');
  },
  impersonate: (el) => {
    st().session = { role: el.dataset.role, id: el.dataset.id || null, by: st().session?.role === 'owner' ? 'owner' : 'org' };
    save();
    toast('Вы смотрите кабинет глазами пользователя');
    go('#/' + roleHome(el.dataset.role));
  },
  'back-to-org': () => {
    st().session = { role: st().session?.by === 'owner' ? 'owner' : 'org' };
    ui.roleModal = false;
    save();
    go('#/org');
  },
  'stage-ask': (el) => { ui.stageAsk = el.dataset.stage; render(); document.getElementById('stage-dialog')?.focus(); },
  'stage-cancel': () => { ui.stageAsk = null; render(); },
  'bridge-close': () => { ui.bridge = null; render(); },
  'bridge-go': (el) => { ui.bridge = null; go(el.getAttribute('href')); },
  'set-stage': (el) => {
    const wasSetup = st().championship.stage === 'setup';
    ui.stageAsk = null;
    st().championship.stage = el.dataset.stage;
    if (el.dataset.stage === 'published') st().championship.publishedAt = Date.now(); // от этой даты считается срок апелляции онлайн
    save();
    toast({ submission: 'Приём работ открыт', judging: 'Судейство открыто', published: 'Итоги опубликованы: участники видят проценты, места и комментарии' }[el.dataset.stage] || 'Этап изменён');
    if (wasSetup) { ui.setupStep = 0; location.hash = '#/org'; }
    rerender();
  },
  'reset-data': () => {
    resetData();
    toast('Демо-данные сброшены');
    rerender();
  },
  'profile-edit': () => { ui.editProfile = true; rerender(); },
  'table-chip': (el) => { const id = el.dataset.table; ui.tf[id] = { ...(ui.tf[id] || { q: '' }), tag: el.dataset.tag || '' }; applyTableFilters(); },
  'profile-cancel': () => { ui.editProfile = false; rerender(); },
};

/** Вход в кабинет роли по паролю: тот же пользователь, что в демо для текущего этапа чемпионата. */
function enterRole(role) {
  const s = st();
  const persona = (PERSONAS[role] || []).find((x) => x.stage === s.championship.stage) || (PERSONAS[role] || [])[0];
  const id = persona?.user || null;
  if (role === 'owner') s.ownerPreset = 'all';
  s.session = { role, id };
  ui.roleModal = false;
  ui.expanded = {};
  ui.newWork = false;
  confirmInvite(role, id);
  save();
  toast(`Вы вошли как ${ROLE_NAME[role].toLowerCase()}`);
  go('#/' + roleHome(role));
}

const FORMS = {
  'login-pass': async (form) => {
    const found = await checkPassword(form.password.value);
    if (!found) { ui.loginError = 'Пароль не подошёл'; render(); document.getElementById('gate-pass')?.focus(); return; }
    ui.loginError = '';
    if (found.demo) { toast('Открыт полный демо-режим: можно менять роли и этапы'); go('#/roles'); return; }
    enterRole(found.role);
  },
  register: (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!d.name?.trim()) { toast('Укажите имя и фамилию'); form.name.focus(); return; }
    if (!isEmail(d.email)) { toast('Укажите почту: по ней вы войдёте в кабинет'); form.email.focus(); return; }
    if (st().participants.some((p) => (p.email || '').toLowerCase() === d.email.trim().toLowerCase())) { toast('Участник с такой почтой уже зарегистрирован. Войдите в кабинет'); return; }
    if (!form.querySelector('input[type="checkbox"]')?.checked) { toast('Нужно согласие на обработку данных'); return; }
    const id = addParticipant(d);
    st().session = { role: 'part', id };
    ui.roleModal = false;
    save();
    toast('Аккаунт создан, вы вошли как участник');
    go('#/me');
  },
  'judge-apply': (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!d.name?.trim() || !d.email?.trim() || !d.about?.trim()) { toast('Заполните имя, почту и опыт'); return; }
    const s = st();
    s.judgeApps = [...(s.judgeApps || []), { id: 'ja' + Date.now().toString(36), name: d.name.trim(), email: d.email.trim(), country: (d.country || '').trim(), about: d.about.trim(), at: Date.now() }];
    ui.judgeApplied = true;
    save();
    toast('Заявка отправлена оргкомитету');
    rerender();
  },
  profile: (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!d.name?.trim()) { toast('Имя не может быть пустым'); return; }
    if (!d.country?.trim()) { toast('Укажите страну'); return; }
    if (!d.email?.trim()) { toast('Укажите почту'); return; }
    updateParticipant(sessionUser().id, d);
    ui.editProfile = false;
    toast('Профиль сохранён');
    rerender();
  },
};

Object.assign(FORMS, dist.forms, participant.forms, owner.forms, org.forms, setup.forms);
const ACTIONS = { ...common, ...ceremony.actions, ...dist.actions, ...design.actions, ...results.actions, ...org.actions, ...judge.actions, ...participant.actions, ...owner.actions, ...setup.actions, ...pricing.actions };
const CHANGES = { ...org.changes, ...judge.changes, ...owner.changes, ...participant.changes, ...setup.changes };
const INPUTS = { ...pricing.inputs, ...results.inputs, ...judge.inputs, ...owner.inputs, 'table-search': (el) => { const id = el.dataset.table; ui.tf[id] = { ...(ui.tf[id] || { tag: '' }), q: el.value }; applyTableFilters(); } };

function start() {
  load();
  setNameSource(() => [...(st().participants || []), ...(st().judges || []), ...(st().judgeApps || []), ...(st().distributors || []).flatMap((d) => [{ name: d.person }, ...d.orgs]), ...(st().directOrgs || [])].map((x) => x.name).concat((st().tenants || []).map((x) => x.orgName)));
  document.addEventListener('click', (e) => {
    if (e.target.hasAttribute?.('data-stage-backdrop')) { ui.stageAsk = null; render(); return; }
    if (e.target.hasAttribute?.('data-bridge-backdrop')) { ui.bridge = null; render(); return; }
    if (e.target.classList?.contains('modal-backdrop')) { if (e.target.hasAttribute('data-nav-backdrop')) { ui.navOpen = false; render(); } else closeModal(); return; }
    const jump = e.target.closest('a[data-scroll]');
    const target = jump && document.getElementById(jump.dataset.scroll);
    if (target) { e.preventDefault(); ui.navOpen = false; target.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const rowLink = e.target.closest('tr.row-link');
    if (rowLink && !e.target.closest('a, button, input, select')) { location.hash = rowLink.dataset.href; return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.action];
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-form]');
    if (!form || !FORMS[form.dataset.form]) return;
    e.preventDefault();
    FORMS[form.dataset.form](form, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el && INPUTS[el.dataset.input]) INPUTS[el.dataset.input](el, e);
  });
  document.addEventListener('keydown', (e) => {
    if (ceremony.onKey(e)) return;
    if (e.key === 'Escape' && ui.bridge) { ui.bridge = null; render(); return; }
    if (e.key === 'Escape' && ui.stageAsk) { ui.stageAsk = null; render(); return; }
    if (e.key === 'Escape' && ui.navOpen) { ui.navOpen = false; render(); return; }
    if (e.key === 'Escape' && ui.roleModal) { closeModal(); return; }
    if (e.key === 'Enter' && e.target.matches('input[data-change]')) e.target.blur();
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('app:render', render);
  render();
}

if (await initI18n() !== false) start();
