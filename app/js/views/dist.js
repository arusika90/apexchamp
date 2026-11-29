// Дистрибьютор: продаёт платформу на своём рынке. Заводит организаторов и чемпионаты, активирует их с предоплаченного баланса.
// Правило «ничего мимо кассы»: чемпионат начинает работать только после активации, а активация списывает оптовую цену
// и навсегда остаётся в журнале, который видит владелец платформы. Внутрь чемпионата (имена, оценки) дистрибьютор не заходит.
import { st, ui, save } from '../store.js';
import { esc, I, plural, rerender, toast, dateTime } from '../ui.js';
import { shell } from './common.js';

export const rub = (n) => `${n < 0 ? '−' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;
/** Сумма в вёрстке: не переводится и не разбирается словарём. */
const money = (n) => `<span data-no-i18n>${rub(n)}</span>`;
const PLAN_NAME = { judging: 'Судейство', full: 'Полный' };
export const distById = (id) => (st().distributors || []).find((d) => d.id === id) || null;
/** Дистрибьютор, под которым открыт кабинет. В демо он один. */
const mine = () => (st().distributors || [])[0];

/** Сводка по дистрибьютору: её видит и он сам, и владелец платформы. */
export function totals(d) {
  const champs = d.orgs.flatMap((o) => o.champs);
  const sum = (kind) => d.ledger.filter((x) => x.kind === kind).reduce((a, x) => a + Math.abs(x.amount), 0);
  return {
    orgs: d.orgs.length, champs: champs.length, active: champs.filter((c) => c.plan).length,
    people: champs.reduce((a, c) => a + c.people, 0), charged: sum('activation') + sum('overage'), paid: sum('topup'),
    balance: d.ledger.reduce((a, x) => a + x.amount, 0),
  };
}

const kpis = (t) => `
  <div class="grid-4">
    <section class="card kpi"><span class="label">Организаторов</span><span class="value">${t.orgs}</span></section>
    <section class="card kpi"><span class="label">Чемпионатов</span><span class="value">${t.champs}</span><span class="small muted">${t.active} ${plural(t.active, 'активирован', 'активировано', 'активировано')}</span></section>
    <section class="card kpi"><span class="label">Людей в чемпионатах</span><span class="value">${t.people}</span><span class="small muted">участники и судьи</span></section>
    <section class="card kpi"><span class="label">Баланс</span><span class="value" style="font-size:30px">${money(t.balance)}</span><span class="small muted">оплачено ${money(t.paid)} · списано ${money(t.charged)}</span></section>
  </div>`;

/** Журнал баланса: пополнения и активации, с остатком после каждой операции. Записи не удаляются. */
export function ledgerTable(d, limit = 0) {
  let run = 0;
  const rows = d.ledger.map((x) => { run += x.amount; return { ...x, after: run }; }).reverse();
  return `
    <div class="table-wrap"><table class="table compact">
      <thead><tr><th>Когда</th><th>Операция</th><th style="text-align:right">Сумма</th><th style="text-align:right">Остаток</th></tr></thead>
      <tbody>${(limit ? rows.slice(0, limit) : rows).map((x) => `
        <tr><td class="small muted">${dateTime(x.at)}</td>
          <td class="small">${x.kind === 'topup' ? '<b>Пополнение баланса</b>' : x.kind === 'overage' ? `Сверх лимита · ${x.count} чел.` : `Активация · ${PLAN_NAME[x.plan]}`}${x.what ? `<div class="xs muted" ${x.kind === 'topup' ? '' : 'data-no-i18n'}>${esc(x.what)}</div>` : ''}</td>
          <td class="num" style="text-align:right;color:${x.amount > 0 ? 'var(--ok)' : 'inherit'}"><b>${x.amount > 0 ? '+' : ''}${money(x.amount)}</b></td>
          <td class="num small muted" style="text-align:right">${money(x.after)}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

/** Чемпионаты дистрибьютора. actions — показывать ли кнопки активации (у владельца их нет). */
export function champsTable(d, actions) {
  const rows = d.orgs.flatMap((o) => o.champs.map((c) => `
    <tr data-search="${esc((c.name + ' ' + o.name).toLowerCase())}" data-tags="${c.plan ? 'active' : 'draft'}">
      <td><b data-no-i18n>${esc(c.name)}</b><div class="xs muted">${esc(o.name)}</div></td>
      <td class="num" style="min-width:120px">${c.people ? `${c.people} <span class="xs muted">из ${d.limit}</span><div class="bar thin ${c.people > d.limit ? 'warn' : 'ok'}" style="margin-top:6px"><i style="width:${Math.min(100, Math.round((c.people / d.limit) * 100))}%"></i></div>${c.people > d.limit ? `<div class="xs" style="color:var(--warn);margin-top:4px">сверх лимита: ${c.people - d.limit}</div>` : ''}` : '—'}</td>
      <td>${c.plan ? `<span class="chip ok">${PLAN_NAME[c.plan]}</span>` : '<span class="chip warn">не активирован</span>'}</td>
      <td>${c.plan || !actions ? (c.plan ? `<span class="xs muted">${dateTime(c.at)}</span>` : '<span class="xs muted">ждёт активации</span>')
    : `<div class="col" style="gap:6px;align-items:flex-start">${['judging', 'full'].map((p) => `<button class="btn xs ${p === 'full' ? 'primary' : ''}" data-action="dist-activate" data-org="${o.id}" data-champ="${c.id}" data-plan="${p}">${PLAN_NAME[p]} · ${rub(d.wholesale[p])}</button>`).join('')}</div>`}</td>
    </tr>`)).join('');
  return `
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Чемпионат и организатор</th><th>Людей</th><th>Тариф</th><th>${actions ? 'Активация' : 'Активирован'}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

export function home() {
  const d = mine();
  const t = totals(d);
  const low = t.balance < d.wholesale.judging;
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1 data-no-i18n>${esc(d.name)}</h1><p class="muted">Ваши организаторы и чемпионаты на рынке «${esc(d.market)}». Чемпионат начинает работать после активации — она списывает оптовую цену с баланса.</p></div>
    </div>
    ${kpis(t)}
    ${low ? `<section class="card lemon row-between"><span><b>Баланса не хватит на следующую активацию.</b> Пополните его, чтобы открывать новые чемпионаты.</span></section>` : ''}
    <div class="two-col">
      <div class="main stack">
        <section class="card flat">
          <div class="section-title"><h3>Чемпионаты</h3><span class="small muted">имён участников и оценок здесь нет — их видит только организатор</span></div>
          ${champsTable(d, true)}
        </section>
        <section class="card flat">
          <div class="section-title"><h3>Движение по балансу</h3><span class="small muted">тот же журнал видит владелец платформы</span></div>
          ${ledgerTable(d)}
        </section>
      </div>
      <aside class="side">
        <form class="card dark stack" data-form="dist-topup" style="gap:12px">
          <h3 style="color:#fff">Пополнить баланс</h3>
          <div class="field"><label for="dt-sum" style="color:rgba(255,255,255,.8)">Сумма</label>
            <select id="dt-sum" name="amount" class="input" style="color:var(--ink)">${[50000, 100000, 200000].map((x) => `<option value="${x}">${rub(x)}</option>`).join('')}</select></div>
          <button class="btn primary" type="submit">Оплатить</button>
          <span class="xs muted">В демо деньги зачисляются сразу. В рабочей версии — после оплаты картой или по счёту, чек формируется автоматически.</span>
        </form>
        <section class="card stack" style="gap:8px">
          <h3>Оптовые цены</h3>
          ${['judging', 'full'].map((p) => `<div class="row-between small" style="padding:8px 0;border-top:1px solid var(--line)"><b>${PLAN_NAME[p]}</b><span>${money(d.wholesale[p])} <span class="muted">за чемпионат</span></span></div>`).join('')}
          <div class="row-between small" style="padding:8px 0;border-top:1px solid var(--line)"><b>Лимит</b><span>${d.limit} <span class="muted">человек в чемпионате</span></span></div>
          <div class="row-between small" style="padding:8px 0;border-top:1px solid var(--line)"><b>Сверх лимита</b><span>${money(d.over.judging)} <span class="muted">и</span> ${money(d.over.full)} <span class="muted">за человека</span></span></div>
          <p class="xs muted">Цену для организатора вы назначаете сами. Платформа списывает оптовую цену в момент активации, а доплату за людей сверх лимита — когда чемпионат закрывает приём работ.</p>
        </section>
        <form class="card stack" data-form="dist-org" style="gap:12px">
          <h3>Новый организатор</h3>
          <div class="field req"><label for="do-name">Имя и фамилия</label><input id="do-name" name="name" class="input s" required></div>
          <div class="field req"><label for="do-email">Почта</label><input id="do-email" name="email" class="input s" type="email" required></div>
          <div class="field req"><label for="do-champ">Название чемпионата</label><input id="do-champ" name="champ" class="input s" required></div>
          <button class="btn" type="submit">${I.plus}<span>Добавить</span></button>
          <span class="xs muted">Организатор получит приглашение и сможет настраивать чемпионат. Приём работ откроется после активации.</span>
        </form>
      </aside>
    </div>`;
  return shell('dist', body);
}

/** Раздел «Дистрибьюторы» в кабинете владельца платформы. */
export function ownerSection() {
  const list = st().distributors || [];
  if (!list.length) return '';
  return `
    <section class="stack" style="gap:12px">
      <div class="row-between"><h3>Дистрибьюторы</h3><span class="small muted">продают платформу на своих рынках; активации списываются с их баланса</span></div>
      ${list.map((d) => { const t = totals(d); return `
        <article class="card stack" style="gap:14px">
          <div class="row-between">
            <div class="col" style="gap:2px"><b style="font-size:18px" data-no-i18n>${esc(d.name)}</b><span class="small muted">${esc(d.market)} · <span data-no-i18n>${esc(d.person)}</span></span></div>
            <a class="btn s" href="#/owner/dist/${d.id}">Открыть ${I.right.replace('<svg', '<svg width="14" height="14"')}</a>
          </div>
          <div class="grid-4">
            <div class="col" style="gap:0"><span class="xs muted">Организаторов</span><b style="font-size:22px">${t.orgs}</b></div>
            <div class="col" style="gap:0"><span class="xs muted">Чемпионатов</span><b style="font-size:22px">${t.champs}</b></div>
            <div class="col" style="gap:0"><span class="xs muted">Людей внутри</span><b style="font-size:22px">${t.people}</b></div>
            <div class="col" style="gap:0"><span class="xs muted">Списано за активации</span><b style="font-size:22px">${money(t.charged)}</b></div>
          </div>
          <span class="small muted">Оплачено ${money(t.paid)} · на балансе ${money(t.balance)} · не активировано: ${t.champs - t.active}</span>
        </article>`; }).join('')}
    </section>`;
}

/** Дистрибьютор глазами владельца: те же цифры и тот же журнал, без права активировать. */
export function ownerView(id) {
  const d = distById(id);
  if (!d) return shell('owner', '<div class="empty">Дистрибьютор не найден.</div>');
  const t = totals(d);
  return shell('owner', `
    <div class="crumbs"><a href="#/owner">← Платформа</a></div>
    <div class="page-head"><div class="col" style="gap:8px"><h1 data-no-i18n>${esc(d.name)}</h1><p class="muted">Дистрибьютор · ${esc(d.market)} · <span data-no-i18n>${esc(d.person)}, ${esc(d.email)}</span></p></div></div>
    ${kpis(t)}
    <section class="card pad-s small">Каждый работающий чемпионат прошёл активацию: она списала оптовую цену и записана в журнал. Обойти это нельзя — без активации приём работ не открывается. Розничную цену дистрибьютор назначает сам, вы её не видите.</section>
    <section class="card flat"><div class="section-title"><h3>Журнал баланса</h3><span class="small muted">пополнения и активации; записи не удаляются</span></div>${ledgerTable(d, 12)}</section>
    <section class="card flat"><div class="section-title"><h3>Чемпионаты</h3><span class="small muted">${t.active} из ${t.champs} активировано</span></div>${champsTable(d, false)}</section>`);
}

export const actions = {
  'dist-activate': (el) => {
    const d = mine();
    const org = d.orgs.find((o) => o.id === el.dataset.org);
    const champ = org?.champs.find((c) => c.id === el.dataset.champ);
    const plan = el.dataset.plan;
    if (!champ || champ.plan) return;
    const price = d.wholesale[plan];
    const lack = price - totals(d).balance;
    if (lack > 0) { toast(`Не хватает ${rub(lack)}. Пополните баланс`); return; }
    champ.plan = plan;
    champ.at = Date.now();
    d.ledger.push({ kind: 'activation', plan, amount: -price, what: `${champ.name} · ${org.name}`, at: Date.now() });
    save();
    toast(`Чемпионат активирован, списано ${rub(price)}`);
    rerender();
  },
};

export const forms = {
  'dist-topup': (form) => {
    const amount = Number(form.amount.value);
    if (!(amount > 0)) return;
    mine().ledger.push({ kind: 'topup', amount, what: 'оплата картой', at: Date.now() });
    save();
    toast(`Баланс пополнен на ${rub(amount)}`);
    rerender();
  },
  'dist-org': (form) => {
    const f = Object.fromEntries(new FormData(form).entries());
    if (!f.name?.trim() || !f.email?.trim() || !f.champ?.trim()) { toast('Заполните все поля'); return; }
    const id = Date.now().toString(36);
    mine().orgs.unshift({ id: 'o' + id, name: f.name.trim(), email: f.email.trim(), champs: [{ id: 'c' + id, name: f.champ.trim(), people: 0, plan: null }] });
    ui.tf = ui.tf || {};
    save();
    toast('Организатор добавлен, приглашение отправлено');
    rerender();
  },
};
