// Общая шапка и каркас страниц.
import { st, ui, sessionUser, judgeById, partById, roleHome } from '../store.js';
import { esc, I } from '../ui.js';
import { progress } from '../scoring.js';
import { langSwitch, LANGS, PLATFORM_LANGS, EXTRA_LANGS } from '../i18n.js';
import { isUnlocked } from '../gate.js';
import { siteHref, pageRoute } from '../site.js';
import { PERSONAS, currentState, phaseName, ROLE_DESC, TIPS } from '../personas.js';

// Страница чемпионата (белый лейбл) или страница платформы.
const inChamp = (role, active) => !['roles', 'design', 'owner', 'dist', 'pricing', 'landing', 'research'].includes(active) && role !== 'owner' && role !== 'dist' && role !== 'designer' && role !== 'researcher';

export const ROLE_NAME = { org: 'Организатор', judge: 'Судья', part: 'Участник', guest: 'Гость', designer: 'Дизайн-система', owner: 'Владелец платформы', dist: 'Дистрибьютор', researcher: 'Исследователь' };

const NAV = {
  org: [['org', 'Обзор'], ['org/settings', 'Чемпионат'], ['org/nominations', 'Номинации'], ['org/judges', 'Судьи'], ['org/participants', 'Участники'], ['org/places', 'Места и Гран-при'], ['results', 'Результаты']],
  judge: [['judge', 'Мои работы'], ['results', 'Результаты']],
  part: [['me', 'Мои работы'], ['results', 'Общая таблица']],
  guest: [['results', 'Результаты']],
  designer: [['design', 'Дизайн-система'], ['results', 'Результаты']],
  researcher: [['research', 'Исследования'], ['landing', 'О платформе'], ['pricing', 'Тарифы']],
  owner: [['owner', 'Платформа'], ['org', 'Демо-чемпионат']],
  dist: [['dist', 'Мой рынок'], ['pricing', 'Тарифы']],
};

export const logoMark = () => `<span class="logo-mark">${I.lash}</span>`;
// Бренд чемпионата: его логотип (или код в цвете темы) и название.
export const champBrand = () => {
  const c = st().championship;
  const name = String(c.name || '');
  const m = name.match(/^(.*?)(\s+\d{4})$/) || name.match(/^(.*?)(\s+\S+)$/);
  const label = m ? `${esc(m[1])}<span class="accent">${esc(m[2])}</span>` : esc(name);
  return c.logo
    ? `<img class="champ-mark" src="${c.logo}" alt=""><span class="champ-name">${label}</span>`
    : `<span class="champ-name solo">${label}</span>`;
};

// Языки чемпионата: два языка платформы есть всегда, остальные организатор подключает сам.
export function langsField() {
  const on = st().championship.langs || [];
  return `<div class="field">
    <span class="label">Языки чемпионата</span>
    <div class="row" style="gap:8px">
      ${PLATFORM_LANGS.map((l) => `<span class="chip" data-no-i18n>${LANGS[l].name}</span>`).join('')}
      ${EXTRA_LANGS.map((l) => `<label class="check small"><input type="checkbox" data-change="champ-lang" data-lang="${l}" ${on.includes(l) ? 'checked' : ''}><span data-no-i18n>${LANGS[l].name}</span></label>`).join('')}
    </div>
    <span class="xs muted">Русский и английский есть у всех чемпионатов. Остальные языки подключаются здесь: участники, судьи и гости выбирают язык в шапке. Названия номинаций и критериев организатор переводит сам, в демо они уже переведены.</span>
  </div>`;
}

export const wordmark = () => `<span class="wordmark">apex<span>champ</span></span>`;

export function header(active) {
  const s = st();
  const role = s.session?.role;
  const u = sessionUser();
  const nav = role ? NAV[role] : [];
  const navHtml = nav.map(([r, label]) => `<a href="#/${r}" class="${active === r ? 'active' : ''}">${label}</a>`).join('');
  const impersonated = !!s.session?.by;
  const backBtn = impersonated ? `<button class="btn xs" style="background:var(--peach);color:var(--brand-ink)" data-action="back-to-org">${s.session.by === 'owner' ? 'Вернуться к платформе' : 'Вернуться к организатору'}</button>` : '';
  const userHtml = u
    ? `${backBtn}
       <button type="button" class="avatar-btn" data-action="open-role-modal" title="${esc(u.name)} · ${ROLE_NAME[role]}${currentState() ? ' · ' + esc(currentState()) : ''}. Нажмите, чтобы сменить роль или выйти" aria-label="${esc(u.name)}, ${ROLE_NAME[role]}. Сменить роль или выйти" aria-haspopup="dialog"><span class="avatar ${role === 'org' || role === 'designer' || role === 'owner' || role === 'researcher' ? 'brand' : ''}">${esc(u.initials)}</span></button>`
    : `<button type="button" class="avatar-btn" data-action="open-role-modal" title="Роль не выбрана. Нажмите, чтобы войти" aria-label="Выбрать роль" aria-haspopup="dialog"><span class="avatar" style="background:var(--fill-2);color:var(--ink)">?</span></button>`;
  // Обычный вход (по паролю роли): имя и «Выйти», без смены ролей. Смена ролей и этапов — только в полном демо-режиме.
  const demo = isUnlocked();
  const portalUser = u
    ? `${backBtn}<span class="avatar ${role === 'org' || role === 'owner' || role === 'dist' ? 'brand' : ''}" title="${esc(u.name)} · ${ROLE_NAME[role]}">${esc(u.initials)}</span><button type="button" class="btn s" data-action="logout">Выйти</button>`
    : active === 'login' ? '' : `<a class="btn s primary" href="#/login">Войти</a>`;
  const platformHome = demo ? 'roles' : 'landing';
  // Гость на главной и в тарифах видит меню сайта: разделы главной, тарифы, вход и кнопку демо.
  if (!role && !demo && (active === 'landing' || active === 'pricing')) {
    const jump = (id, label) => (active === 'landing' ? `<a href="#${id}" data-scroll="${id}">${label}</a>` : `<a href="${siteHref('landing')}#${id}">${label}</a>`);
    return `
  <header class="topbar">
    <div class="topbar-in">
      <a class="logo" href="${siteHref('landing')}" aria-label="ApexChamp: на главную">${logoMark()}${wordmark()}</a>
      <nav class="nav site-nav" aria-label="Разделы сайта">
        ${jump('features', 'Возможности')}${jump('how', 'Как это работает')}${jump('for', 'Кому подходит')}
        <a href="${siteHref('pricing')}" class="${active === 'pricing' ? 'active' : ''}">Тарифы</a>${jump('faq', 'Вопросы')}
      </nav>
      <div class="user">${langSwitch(EXTRA_LANGS)}<a class="btn s site-login" href="#/login">Войти</a><a class="btn s primary" href="#/login">Открыть демо</a></div>
    </div>
  </header>`;
  }
  return `
  <header class="topbar">
    <div class="topbar-in">
      ${nav.length ? `<button type="button" class="btn icon burger" data-action="nav-open" aria-label="Меню" aria-expanded="${ui.navOpen ? 'true' : 'false'}">${I.menu}</button>` : ''}
      ${inChamp(role, active) ? `<a class="logo" href="#/${role ? roleHome(role) : 'results'}">${champBrand()}</a>` : `<a class="logo" href="#/${platformHome}">${logoMark()}${wordmark()}</a>`}
      <nav class="nav" aria-label="Разделы">${navHtml}</nav>
      <div class="user">${langSwitch(inChamp(role, active) ? s.championship.langs || [] : [])}${demo ? userHtml : portalUser}</div>
    </div>
  </header>`;
}

// Переключатель кабинетов для партнёра: один вход, три роли. Каждая видит своё.
function partnerBar(active) {
  const s = st().session;
  if (!s || !(s.role === 'dist' || (s.role === 'org' && s.partner))) return '';
  const tab = (on, label, sub, attrs) => `<button type="button" class="cab ${on ? 'on' : ''}" ${attrs}><b>${label}</b><span class="xs">${sub}</span></button>`;
  return `
    <nav class="cabs" aria-label="Мои кабинеты">
      ${tab(s.role === 'dist' && active === 'dist', 'Дистрибьютор', 'Россия · организаторы и баланс', 'data-action="partner-as" data-role="dist" data-to="#/dist"')}
      ${tab(s.role === 'dist' && active === 'dist/agent', 'Агент', 'кого привела в другие страны', 'data-action="partner-as" data-role="dist" data-to="#/dist/agent"')}
      ${tab(s.role === 'org', 'Организатор', `<span data-no-i18n>${esc(st().championship.name)}</span>`, 'data-action="partner-as" data-role="org" data-to="#/org"')}
    </nav>`;
}

// Подвал сайта для гостя: разделы, кому подходит, языки. Ссылки на языки — настоящие адреса, их видит поисковик.
function siteFooter() {
  const home = siteHref('landing');
  return `
  <footer class="footer">
    <div class="footer-in site-footer">
      <div class="col" style="gap:8px">
        <span class="wordmark" style="font-size:17px">apex<span>champ</span></span>
        <span class="xs muted">Платформа для проведения и судейства бьюти-чемпионатов: приём работ, анонимное судейство, подсчёт мест и Гран-при.</span>
      </div>
      <nav class="col" aria-label="Платформа"><b class="xs muted">Платформа</b><a href="${home}#features">Возможности</a><a href="${home}#how">Как это работает</a><a href="${siteHref('pricing')}">Тарифы</a><a href="${home}#faq">Вопросы и ответы</a></nav>
      <nav class="col" aria-label="Демо"><b class="xs muted">Демо</b><a href="#/login">Демо-чемпионат</a><a href="#/results">Страница и итоги чемпионата</a><a href="#/login">Вход</a></nav>
      <nav class="col" aria-label="Языки" data-no-i18n><b class="xs muted">Language</b>${Object.keys(LANGS).map((l) => `<a href="${siteHref(pageRoute(), l)}" hreflang="${l}" lang="${l}">${LANGS[l].name}</a>`).join('')}</nav>
    </div>
    <div class="footer-in site-legal"><span class="xs muted">© 2026 ApexChamp</span><span class="xs muted">Сайт работает в демо-режиме: данные хранятся в вашем браузере.</span><span class="xs muted">Фотографии на главной созданы нейросетью.</span></div>
  </footer>`;
}

export function footer() {
  if (!st().session && !isUnlocked()) return siteFooter();
  return `
  <footer class="footer">
    <div class="footer-in">
      <div class="col" style="gap:4px">
        <span class="wordmark" style="font-size:17px">apex<span>champ</span></span>
        <span class="xs muted">Платформа судейства бьюти-чемпионатов. Организатор настраивает номинации и критерии, судьи ставят баллы, система считает места.</span>
      </div>
      <nav class="row" style="gap:16px" aria-label="Подвал">
        ${isUnlocked() ? '<a href="#/roles">Роли и состояния</a>' : ''}
        <a href="#/landing">О платформе</a>
        ${isUnlocked() ? '<a href="#/research">Исследования</a>' : ''}
        <a href="#/pricing">Тарифы</a>
        <a href="#/results">Результаты</a>
        ${isUnlocked() ? '<a href="#/design">Дизайн-система</a><a href="#/landing" data-action="lock-demo">Закрыть демо-режим</a>' : st().session ? '' : '<a href="#/login">Вход</a>'}
      </nav>
      <span class="xs muted">© 2026 ApexChamp · демо, данные живут в этом браузере</span>
    </div>
  </footer>`;
}

export function navDrawer(active) {
  const s = st();
  const role = s.session?.role;
  const u = sessionUser();
  const nav = role ? NAV[role] : [];
  return `
  <div class="modal-backdrop left" data-nav-backdrop>
    <div class="modal nav-drawer" id="nav-drawer" role="dialog" aria-modal="true" aria-label="Меню" tabindex="-1">
      <div class="row-between" style="flex-wrap:nowrap">
        ${inChamp(role, active) ? `<span class="logo">${champBrand()}</span>` : `<a class="logo" href="#/${isUnlocked() ? 'roles' : 'landing'}">${logoMark()}${wordmark()}</a>`}
        <button class="btn icon ghost" data-action="nav-close" aria-label="Закрыть">${I.plus.replace('<svg', '<svg style="transform:rotate(45deg)"')}</button>
      </div>
      ${u ? `<div class="row" style="gap:10px;padding:4px 0"><span class="avatar ${role === 'org' || role === 'designer' || role === 'owner' || role === 'researcher' ? 'brand' : ''}">${esc(u.initials)}</span><span class="col" style="gap:0;line-height:1.2"><b class="small">${esc(u.name)}</b><span class="xs muted">${ROLE_NAME[role]}${currentState() ? ' · ' + esc(currentState()) : ''}</span></span></div>` : ''}
      <nav class="nav-list" aria-label="Разделы">${nav.map(([r, label]) => `<a href="#/${r}" class="${active === r ? 'active' : ''}" data-action="nav-go">${label}</a>`).join('')}</nav>
      <div class="row-between" style="border-top:1px solid var(--line);padding-top:14px;margin-top:auto">
        ${isUnlocked() ? `<button class="btn s" data-action="nav-roles">${I.swap}<span>Сменить роль</span></button>` : '<span></span>'}
        <button class="btn s ghost" data-action="logout">${I.logout}<span>Выйти</span></button>
      </div>
    </div>
  </div>`;
}

const STAGE_INFO = {
  submission: {
    title: 'Открыть приём работ',
    lead: 'Участники смогут подавать работы и загружать фото. Настройки номинаций и критериев останутся доступны.',
    what: ['Участники создают работы, номер присваивается автоматически', 'Загружают фото по ракурсам регламента и подают на судейство', 'Вы приглашаете судей и участников, отмечаете оплату', 'Судейство пока закрыто: судьи видят только свои номинации'],
    btn: 'Открыть приём',
  },
  judging: {
    title: 'Закрыть приём и открыть судейство',
    lead: 'Новые работы подать будет нельзя. Судьи начнут оценивать поданные работы.',
    what: ['Судьи видят работы своих номинаций только по номерам', 'Ставят баллы по критериям, штраф и обязательный комментарий', 'Вы следите за прогрессом и разбросом оценок, можете поправить оценку', 'Участники видят «На оценке», итоги скрыты до оглашения'],
    btn: 'Открыть судейство',
  },
  published: {
    title: 'Опубликовать итоги',
    lead: 'Участники увидят проценты, места и комментарии судей. Гости увидят публичную таблицу.',
    what: ['Публичная таблица по номерам работ без имён', 'Гран-при и спец-призы', 'Участники видят оценки по группам критериев и комментарии «Судья N»', 'Ведомости судей закрываются для правок. Итоги можно снять с публикации'],
    btn: 'Опубликовать',
  },
};

export function stageDialog() {
  const to = ui.stageAsk;
  const info = STAGE_INFO[to];
  if (!info) return '';
  const s = st();
  const warn = [];
  if (to === 'judging') {
    const drafts = s.works.filter((w) => w.status === 'draft').length;
    const unpaid = s.works.filter((w) => w.status !== 'draft' && partById(w.pid) && !partById(w.pid).paid && !partById(w.pid).free).length;
    if (drafts) warn.push(`Черновиков: ${drafts}. Они не поданы, и судьи их не увидят.`);
    if (unpaid) warn.push(`Поданных работ без отметки об оплате: ${unpaid}. В судейство они попадут, проверьте оплату в «Участниках».`);
  }
  if (to === 'published') {
    const pr = progress();
    if (pr.sent < pr.expected) warn.push(`Судьи отправили ${pr.sent} из ${pr.expected} оценок. Проценты и места посчитаются только по отправленным ведомостям.`);
  }
  return `
  <div class="modal-backdrop center" data-stage-backdrop>
    <div class="dialog" id="stage-dialog" role="dialog" aria-modal="true" aria-labelledby="stage-dialog-title" tabindex="-1">
      <div class="row-between" style="flex-wrap:nowrap"><h2 id="stage-dialog-title" style="font-size:22px">${info.title}?</h2><button class="btn icon ghost" data-action="stage-cancel" aria-label="Закрыть">${I.plus.replace('<svg', '<svg style="transform:rotate(45deg)"')}</button></div>
      <p class="muted">${info.lead}</p>
      ${warn.map((x) => `<div class="attention"><span class="small">${x}</span></div>`).join('')}
      <details class="stage-details">
        <summary>Что будет на этом этапе</summary>
        <ul>${info.what.map((x) => `<li>${x}</li>`).join('')}</ul>
      </details>
      <div class="row" style="justify-content:flex-end;gap:10px"><button class="btn" data-action="stage-cancel">Отмена</button><button class="btn primary" data-action="set-stage" data-stage="${to}">${info.btn}</button></div>
    </div>
  </div>`;
}

// Мостик «что дальше» после ключевого действия. ui.bridge = { title, lead, details: [], actions: [{ label, href | action+data, primary }] }
export function bridgeDialog() {
  const b = ui.bridge;
  if (!b) return '';
  const btn = (a) => a.href
    ? `<a class="btn ${a.primary ? 'primary' : ''}" href="${a.href}" data-action="bridge-go">${esc(a.label)}</a>`
    : `<button class="btn ${a.primary ? 'primary' : ''}" data-action="${a.action}" ${Object.entries(a.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(a.label)}</button>`;
  return `
  <div class="modal-backdrop center" data-bridge-backdrop>
    <div class="dialog" id="bridge-dialog" role="dialog" aria-modal="true" aria-labelledby="bridge-title" tabindex="-1">
      <div class="row-between" style="flex-wrap:nowrap"><h2 id="bridge-title" style="font-size:22px">${b.icon === 'ok' ? `<span class="bridge-ok">${I.check}</span>` : ''}${esc(b.title)}</h2><button class="btn icon ghost" data-action="bridge-close" aria-label="Закрыть">${I.plus.replace('<svg', '<svg style="transform:rotate(45deg)"')}</button></div>
      ${b.lead ? `<p class="muted">${esc(b.lead)}</p>` : ''}
      ${b.details && b.details.length ? `<details class="stage-details"><summary>${esc(b.detailsTitle || 'Что дальше')}</summary><ul>${b.details.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <div class="row" style="justify-content:flex-end;gap:10px">${(b.actions || []).map(btn).join('')}</div>
    </div>
  </div>`;
}

export function shell(active, body, actionbar = '') {
  return `${header(active)}<main class="page">${partnerBar(active)}${body}</main>${actionbar}${footer()}${ui.navOpen ? navDrawer(active) : ''}${ui.roleModal ? roleModal() : ''}${ui.stageAsk ? stageDialog() : ''}${ui.bridge ? bridgeDialog() : ''}`;
}

// Всплывающее окно «Выйти»: сразу предлагает, кем и в каком состоянии войти.
export function personaName(role, pr) {
  if (role === 'judge') return judgeById(pr.user)?.short || '';
  if (role === 'part') return partById(pr.user)?.name?.split(' ')[0] || '';
  return '';
}

export function personaButton(role, pr, compact = false, index = null) {
  const name = personaName(role, pr);
  return `<button type="button" class="persona ${compact ? 'compact' : ''}" data-action="login-persona" data-role="${role}" data-user="${pr.user || ''}" data-stage="${pr.stage || ''}" data-preset="${pr.preset || ''}">
    <span class="persona-top">
      ${index != null ? `<span class="num-badge">${index}</span>` : ''}
      <span class="chip phase-${pr.phase}">${phaseName(pr.phase)}</span>
      ${compact ? '' : `<span class="persona-go">Войти ${I.right.replace('<svg', '<svg width="16" height="16"')}</span>`}
    </span>
    <b class="persona-title">${esc(pr.label)}${name ? ` <span class="muted" style="font-weight:600">· ${esc(name)}</span>` : ''}</b>
    ${compact ? '' : `<span class="xs muted">${esc(pr.desc)}</span>`}
  </button>`;
}

export function roleModal() {
  const s = st();
  const role = s.session?.role;
  const u = sessionUser();
  const ROLES = [
    ['org', 'Организатор', I.sliders, 'Видит всё, правит оценки, публикует итоги'],
    ['judge', 'Судья', I.gavel, 'Только номера работ, баллы и комментарий'],
    ['part', 'Участник', I.user, 'Подаёт работы, видит свои оценки'],
    ['guest', 'Гость', I.globe, 'Публичная таблица без имён'],
    ['owner', 'Владелец платформы', I.star, 'Чемпионаты, организаторы, доступы'],
    ['dist', 'Дистрибьютор', I.users, 'Свои организаторы, активации, баланс'],
    ['designer', 'Дизайн-система', I.palette, 'Цвета, шрифты, компоненты'],
    ['researcher', 'Исследователь', I.search, 'Рынок, конкуренты, чемпионаты'],
  ];
  const cur = ui.modalRole;
  let body;
  if (!cur) {
    body = `
      <p class="small muted">${u ? `Сейчас: ${esc(u.name)}, ${ROLE_NAME[role].toLowerCase()}${currentState() ? ', ' + esc(currentState()) : ''}.` : ''} Выберите роль, затем её состояние.</p>
      <div class="persona-rows">${ROLES.map(([r, name, icon, desc]) => `
        <button type="button" class="persona-row" data-action="modal-role" data-role="${r}">
          <span class="icon-sq">${icon.replace('<svg', '<svg width="20" height="20"')}</span>
          <span class="col grow" style="gap:1px"><b class="small">${name}${role === r ? ' <span class="chip peach" style="height:22px;font-size:11px">сейчас</span>' : ''}</b><span class="xs muted">${desc}</span></span>
          <span class="muted">${I.right}</span>
        </button>`).join('')}</div>`;
  } else if (ui.modalState != null && PERSONAS[cur][ui.modalState]) {
    const pr = PERSONAS[cur][ui.modalState];
    const [, name, icon] = ROLES.find((x) => x[0] === cur) || [cur, ROLE_NAME[cur], ''];
    const pn = personaName(cur, pr);
    const rd = ROLE_DESC[cur] || {};
    body = `
      <button type="button" class="btn s ghost" style="align-self:flex-start;margin-left:-10px" data-action="modal-state" data-i="">${I.left}<span>${name}</span></button>
      <div class="row" style="gap:10px"><span class="num-badge">${ui.modalState + 1}</span><span class="chip phase-${pr.phase}">${phaseName(pr.phase)}</span></div>
      <div class="col" style="gap:4px"><h3>${esc(pr.label)}${pn ? ` <span class="muted" style="font-weight:600">· ${esc(pn)}</span>` : ''}</h3><span class="small muted">${esc(pr.desc)}</span></div>
      <div class="col" style="gap:4px;padding:14px;border-radius:14px;background:var(--fill)"><b class="small">Кто такой ${name.toLowerCase()}</b><span class="small">${esc(rd.what || '')}</span><span class="small muted">${esc(rd.differs || '')}</span></div>
      <div class="col" style="gap:4px;padding:14px;border-radius:14px;background:var(--peach)"><b class="small" style="color:var(--brand-ink)">Что посмотреть</b><span class="small">${esc(pr.look || TIPS[cur] || '')}</span></div>
      <button type="button" class="btn primary" data-action="login-persona" data-role="${cur}" data-user="${pr.user || ''}" data-stage="${pr.stage || ''}" data-preset="${pr.preset || ''}">Войти ${pn ? 'как ' + esc(pn) : ''}</button>`;
  } else {
    const [, name] = ROLES.find((x) => x[0] === cur) || [cur, ROLE_NAME[cur]];
    body = `
      <button type="button" class="btn s ghost" style="align-self:flex-start;margin-left:-10px" data-action="modal-role" data-role="">${I.left}<span>Роли</span></button>
      <div class="col" style="gap:2px"><h3>${name}</h3><span class="small muted">Выберите состояние: до, во время или после чемпионата. Внутри описание и что посмотреть.</span></div>
      <div class="persona-rows">${PERSONAS[cur].map((pr, i) => {
        const pn = personaName(cur, pr);
        return `<button type="button" class="persona-row" data-action="modal-state" data-i="${i}">
          <span class="num-badge">${i + 1}</span>
          <span class="chip phase-${pr.phase}">${phaseName(pr.phase)}</span>
          <span class="col grow" style="gap:1px"><b class="small">${esc(pr.label)}${pn ? ` <span class="muted" style="font-weight:600">· ${esc(pn)}</span>` : ''}</b><span class="xs muted">${esc(pr.desc)}</span></span>
          <span class="muted">${I.right}</span>
        </button>`; }).join('')}</div>`;
  }
  return `
  <div class="modal-backdrop">
    <div class="modal" id="role-modal" role="dialog" aria-modal="true" aria-labelledby="role-modal-title" tabindex="-1">
      <div class="row-between" style="flex-wrap:nowrap">
        <h2 id="role-modal-title" style="font-size:22px">${u ? 'Сменить роль' : 'Войти'}</h2>
        <button class="btn icon ghost" data-action="close-modal" aria-label="Закрыть">${I.plus.replace('<svg', '<svg style="transform:rotate(45deg)"')}</button>
      </div>
      ${body}
      <div class="row-between" style="border-top:1px solid var(--line);padding-top:14px">
        ${u ? `<button class="btn s ghost" data-action="logout">${I.logout}<span>Выйти</span></button>` : '<span></span>'}
        <button class="btn s" data-action="close-modal">Отмена</button>
      </div>
    </div>
  </div>`;
}

export function stageChip() {
  const c = st().championship;
  if (c.stage === 'published') return '<span class="chip ok"><span class="dot"></span>Итоги опубликованы</span>';
  if (c.stage === 'setup') return '<span class="chip"><span class="dot"></span>Настройка</span>';
  if (c.stage === 'submission') return '<span class="chip info"><span class="dot"></span>Идёт приём работ</span>';
  return '<span class="chip warn"><span class="dot"></span>Идёт судейство</span>';
}
