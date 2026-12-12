// Дистрибьютор: продаёт платформу на своём рынке. Заводит организаторов и чемпионаты, активирует их с предоплаченного баланса.
// Правило «ничего мимо кассы»: чемпионат начинает работать только после активации, а активация списывает оптовую цену
// и навсегда остаётся в журнале, который видит владелец платформы. Внутрь чемпионата (имена, оценки) дистрибьютор не заходит.
import { st, ui, save } from '../store.js';
import { esc, I, plural, rerender, toast, dateTime, isEmail } from '../ui.js';
import { shell } from './common.js';
import { HOLD_DAYS } from '../data.js';
import { TARIFFS, FORMATS, PLAN_IDS, FORMAT_IDS, AGENT_RATE, WHOLESALE_SHARE, rub, price, minimum, wholesale, agentFee } from '../tariffs.js';
export { rub };

/** Сумма в вёрстке: не переводится и не разбирается словарём. */
const money = (n) => `<span data-no-i18n style="white-space:nowrap">${rub(n)}</span>`;
const PLAN_NAME = Object.fromEntries(PLAN_IDS.map((id) => [id, TARIFFS[id].name]));
const unitWord = (format, n) => plural(n, ...FORMATS[format].units);
export const distById = (id) => (st().distributors || []).find((d) => d.id === id) || null;
/** Дистрибьютор, под которым открыт кабинет. В демо он один. */
const mine = () => (st().distributors || [])[0];

/** Сводка по дистрибьютору: её видит и он сам, и владелец платформы. */
export function totals(d) {
  const champs = d.orgs.flatMap((o) => o.champs);
  const sum = (kind) => d.ledger.filter((x) => x.kind === kind).reduce((a, x) => a + Math.abs(x.amount), 0);
  return {
    orgs: d.orgs.length, champs: champs.length, active: champs.filter((c) => c.plan).length,
    people: champs.reduce((a, c) => a + c.people, 0), charged: sum('activation') + sum('usage'), reward: sum('reward'), paid: sum('topup'),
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
          <td class="small">${x.kind === 'topup' ? '<b>Пополнение баланса</b>' : x.kind === 'reward' ? '<b>Вознаграждение агента</b>' : x.kind === 'grant' ? 'Активация за счёт платформы' : x.kind === 'usage' ? `Доплата по размеру · ${x.count} ${unitWord(x.format, x.count)}` : `Активация · ${PLAN_NAME[x.plan]}`}${x.what ? `<div class="xs muted" ${x.kind === 'topup' ? '' : 'data-no-i18n'}>${esc(x.what)}</div>` : ''}</td>
          <td class="num" style="text-align:right;color:${x.amount > 0 ? 'var(--ok)' : 'inherit'}"><b>${x.amount > 0 ? '+' : ''}${x.kind === 'grant' ? '–' : money(x.amount)}</b></td>
          <td class="num small muted" style="text-align:right">${money(x.after)}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

/** Чемпионаты дистрибьютора. actions — показывать ли кнопки активации (у владельца их нет). */
export function champsTable(d, actions) {
  const rows = d.orgs.flatMap((o) => o.champs.map((c) => `
    <tr data-search="${esc((c.name + ' ' + o.name).toLowerCase())}" data-tags="${c.plan ? 'active' : 'draft'}">
      <td><b data-no-i18n>${esc(c.name)}</b><div class="xs muted">${esc(o.name)}</div>${o.own ? `<span class="chip peach" style="margin-top:6px">${actions ? 'ваш чемпионат' : 'чемпионат самого дистрибьютора'}</span>` : ''}</td>
      <td><span class="chip ${c.format === 'offline' ? 'dark' : ''}">${FORMATS[c.format].name}</span></td>
      <td class="num">${c.people ? `${c.people} <span class="xs muted">${unitWord(c.format, c.people)}</span>` : '–'}</td>
      <td>${c.plan ? `<span class="chip ok">${PLAN_NAME[c.plan]}</span>${c.free ? '<div class="xs" style="color:var(--brand);margin-top:4px">за счёт платформы</div>' : `<div class="xs muted" style="margin-top:4px">опт ${money(wholesale(price(c.plan, c.format, c.people)))}</div>`}` : '<span class="chip warn">не активирован</span>'}</td>
      <td>${c.plan ? `<span class="xs muted">${dateTime(c.at)}</span>`
    : actions ? `<div class="col" style="gap:6px;align-items:flex-start">${PLAN_IDS.map((p) => `<button class="btn xs ${p === 'full' ? 'primary' : ''}" data-action="dist-activate" data-org="${o.id}" data-champ="${c.id}" data-plan="${p}">${PLAN_NAME[p]} · от ${rub(wholesale(minimum(p, c.format)))}</button>`).join('')}</div>`
    : `<div class="col" style="gap:6px;align-items:flex-start"><span class="xs muted">ждёт активации</span><button class="btn xs" data-action="owner-grant" data-dist="${d.id}" data-org="${o.id}" data-champ="${c.id}">Активировать за счёт платформы</button></div>`}</td>
    </tr>`)).join('');
  return `
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Чемпионат и организатор</th><th>Формат</th><th>Размер</th><th>Тариф</th><th>${actions ? 'Активация' : 'Активирован'}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

/** Таблица ставок: розница, минимум и кому сколько достаётся с единицы. cols — какие доли показывать. */
function ratesTable(cols) {
  const th = { retail: 'Розница', min: 'Минимум', portal: 'Порталу', dist: 'Дистрибьютору', agent: 'Агенту' };
  const val = (col, t) => ({ retail: t.rate, min: t.min, portal: wholesale(t.rate), dist: t.rate - wholesale(t.rate), agent: agentFee(t.rate) })[col];
  return `
    <div class="table-wrap"><table class="table compact">
      <thead><tr><th>Тариф</th><th>Формат</th>${cols.map((c) => `<th style="text-align:right">${th[c]}</th>`).join('')}</tr></thead>
      <tbody>${PLAN_IDS.flatMap((p) => FORMAT_IDS.map((f, i) => `<tr>
        <td class="small">${i === 0 ? `<b>${PLAN_NAME[p]}</b>` : ''}</td>
        <td class="small">${FORMATS[f].name} <span class="xs muted">${FORMATS[f].unit}</span></td>
        ${cols.map((c) => `<td class="num" style="text-align:right">${money(val(c, TARIFFS[p][f]))}</td>`).join('')}
      </tr>`)).join('')}</tbody>
    </table></div>`;
}

export function home() {
  const d = mine();
  const t = totals(d);
  const low = t.balance < wholesale(minimum('full', 'offline'));
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Дистрибьютор · <span data-no-i18n>${esc(d.market)}</span></h1><p class="muted">Ваши организаторы и чемпионаты на рынке «${esc(d.market)}». Чемпионат начинает работать после активации: с баланса списывается оптовый минимум тарифа, а после закрытия приёма ещё и доплата по числу работ или участников.</p></div>
    </div>
    ${kpis(t)}
    ${low ? `<section class="card lemon row-between"><span><b>Баланса не хватит на следующую активацию.</b> Пополните его, чтобы открывать новые чемпионаты.</span></section>` : ''}
    <div class="two-col">
      <div class="main stack">
        <section class="card flat">
          <div class="section-title"><h3>Чемпионаты</h3><span class="small muted">имён участников и оценок здесь нет, их видит только организатор</span></div>
          ${champsTable(d, true)}
        </section>
        <section class="card flat">
          <div class="section-title"><h3>Движение по балансу</h3><span class="small muted">тот же журнал видит владелец платформы</span></div>
          ${ledgerTable(d)}
        </section>
        ${moneyBlock(d, ['dist', 'own'], 'dist')}
        <section class="card flat"><div class="section-title"><h3>Ставки</h3><span class="small muted">за одну работу или участника</span></div>${ratesTable(['retail', 'min', 'portal', 'dist'])}</section>
      </div>
      <aside class="side">
        <form class="card dark stack" data-form="dist-topup" style="gap:12px">
          <h3 style="color:#fff">Пополнить баланс</h3>
          <div class="field"><label for="dt-sum" style="color:rgba(255,255,255,.8)">Сумма</label>
            <select id="dt-sum" name="amount" class="input" style="color:var(--ink)">${[20000, 50000, 100000].map((x) => `<option value="${x}">${rub(x)}</option>`).join('')}</select></div>
          <button class="btn primary" type="submit">Оплатить</button>
          <span class="xs muted">В демо деньги зачисляются сразу. В рабочей версии они зачисляются после оплаты картой или по счёту, чек формируется автоматически.</span>
        </form>
        <section class="card stack" style="gap:8px">
          <h3>Как считается цена</h3>
          <p class="small muted">Онлайн оплата идёт за каждую поданную работу, а офлайн за каждого участника. У тарифа есть минимум: он списывается при активации. Вам остаётся ${Math.round((1 - WHOLESALE_SHARE) * 100)} % от розничной цены.</p>
          <a class="btn s" style="align-self:flex-start" href="#/pricing">Страница тарифов</a>
        </section>
        <form class="card stack" data-form="dist-org" style="gap:12px">
          <h3>Новый организатор</h3>
          <div class="field req"><label for="do-name">Имя и фамилия</label><input id="do-name" name="name" class="input s" required></div>
          <div class="field req"><label for="do-email">Почта</label><input id="do-email" name="email" class="input s" type="email" required></div>
          <div class="field req"><label for="do-champ">Название чемпионата</label><input id="do-champ" name="champ" class="input s" required></div>
          <div class="field"><label for="do-format">Формат</label><select id="do-format" name="format" class="input s">${FORMAT_IDS.map((f) => `<option value="${f}">${FORMATS[f].name}</option>`).join('')}</select></div>
          <button class="btn" type="submit">${I.plus}<span>Добавить</span></button>
          <span class="xs muted">Организатор получит приглашение и сможет настраивать чемпионат. Приём работ откроется после активации.</span>
        </form>
      </aside>
    </div>`;
  return shell('dist', body);
}

// ---------- как делятся деньги ----------
// Один и тот же расчёт показывается всем трём сторонам: владельцу — все варианты, дистрибьютору и агенту — свои.
const SHARE = { portal: ['Порталу', 'var(--dark)'], dist: ['Дистрибьютору', 'var(--brand)'], agent: ['Агенту', 'var(--warn-bar)'], saved: ['Экономия', 'var(--fill-2)'] };
/** Варианты продажи одного чемпионата: тариф plan, формат format, размер units. Кто платит, сколько и кому достаётся. */
function scenarios(plan, format, units) {
  const retail = price(plan, format, units);
  const opt = wholesale(retail);
  const fee = agentFee(retail);
  return {
    dist: { title: 'Через дистрибьютора', where: 'Россия', pays: retail, to: 'организатор платит дистрибьютору', parts: [['portal', opt], ['dist', retail - opt]], note: 'Портал получает свою долю с баланса дистрибьютора: минимум при активации, остальное после закрытия приёма. Розничную цену дистрибьютор назначает сам, здесь рекомендованная.' },
    own: { title: 'Свой чемпионат дистрибьютора', where: 'Россия', pays: opt, to: 'дистрибьютор платит порталу', parts: [['portal', opt], ['saved', retail - opt]], note: 'Дистрибьютор здесь сам организатор: платит со своего баланса по оптовой цене, без наценки.' },
    agent: { title: 'Напрямую, привёл агент', where: 'Турция, Азербайджан', pays: retail, to: 'организатор платит порталу', parts: [['portal', retail - fee], ['agent', fee]], note: `Агент получает ${Math.round(AGENT_RATE * 100)} % от оплаченной суммы: зачётом на баланс дистрибьютора через ${HOLD_DAYS} дней после оплаты.` },
    direct: { title: 'Напрямую', where: 'Мексика и другие страны', pays: retail, to: 'организатор платит порталу', parts: [['portal', retail]], note: 'Дистрибьютора и агента нет, вся сумма остаётся порталу.' },
    pilot: { title: 'Пилот за счёт платформы', where: 'по решению владельца', pays: 0, to: 'никто не платит', parts: [], note: 'Бесплатная активация: в журнале остаётся запись без списания.' },
  };
}

/** Блок «Как делятся деньги» на двух примерах: онлайн и офлайн. keys — какие варианты показать, me — чья доля подписана «Вам». */
function moneyBlock(d, keys, me) {
  const examples = [['full', 'online', FORMATS.online.example], ['full', 'offline', FORMATS.offline.example], ['count', 'online', FORMATS.online.example]];
  const wide = keys.length > 2; // владельцу — все варианты на одном примере и таблица ставок; партнёру — свои варианты на трёх примерах
  const label = ([plan, format, units]) => `${PLAN_NAME[plan]} · ${FORMATS[format].name.toLowerCase()} · ${units} ${unitWord(format, units)}`;
  const row = (sc, ex) => {
    const total = sc.parts.reduce((a, [, v]) => a + v, 0) || 1;
    return `
      <div class="split">
        <div class="row-between" style="align-items:baseline"><b>${sc.title}${wide ? '' : ` <span class="chip" style="margin-left:6px">${label(ex)}</span>`}</b><span class="small muted">${sc.to}: ${sc.pays ? money(sc.pays) : '–'}</span></div>
        ${sc.parts.length ? `<div class="split-bar">${sc.parts.map(([who, v]) => `<i style="flex:${v};background:${SHARE[who][1]}"></i>`).join('')}</div>
        <div class="row" style="gap:16px">${sc.parts.map(([who, v]) => `<span class="small"><i class="split-dot" style="background:${SHARE[who][1]}"></i>${who === me ? '<b>Вам</b>' : SHARE[who][0]} <b>${money(v)}</b> <span class="xs muted">${Math.round((v / total) * 100)} %</span></span>`).join('')}</div>` : ''}
        ${wide ? `<span class="xs muted">${sc.note}</span>` : ''}
      </div>`;
  };
  return `
    <section class="card stack" style="gap:18px">
      <div class="row-between"><h3>Как делятся деньги</h3><span class="small muted">${wide ? `пример: ${label(examples[0])}` : 'на трёх примерах'}</span></div>
      ${keys.flatMap((k) => (wide ? [examples[0]] : examples).map((ex) => row(scenarios(...ex)[k], ex))).join('')}
      ${wide ? `<div class="col" style="gap:8px"><b class="small">Ставки за одну работу или участника</b>${ratesTable(['retail', 'min', 'portal', 'dist', 'agent'])}</div>` : `<span class="xs muted">${scenarios(...examples[0])[keys[0]].note}</span>`}
      <p class="xs muted">Цена чемпионата равна ставке, умноженной на число работ (онлайн) или участников (офлайн), но не меньше минимума тарифа. Доли одинаковы для любого размера: порталу ${Math.round(WHOLESALE_SHARE * 100)} %, дистрибьютору ${Math.round((1 - WHOLESALE_SHARE) * 100)} %; агенту ${Math.round(AGENT_RATE * 100)} % при прямой продаже.</p>
    </section>`;
}

/** Доход портала по каналам — сводка для владельца. */
function portalIncome() {
  const s = st();
  const viaDist = (s.distributors || []).reduce((a, d) => a + totals(d).charged, 0);
  const refPaid = (s.directOrgs || []).filter((o) => o.ref).flatMap((o) => o.champs.filter((c) => c.paid));
  const rewards = refPaid.reduce((a, c) => a + reward(c), 0);
  const held = refPaid.filter((c) => rewardState(c) === 'hold').reduce((a, c) => a + reward(c), 0);
  const paid = (s.directOrgs || []).flatMap((o) => o.champs.filter((c) => c.paid).map((c) => ({ o, c })));
  const withAgent = paid.filter((x) => x.o.ref).reduce((a, x) => a + retailOf(x.c), 0);
  const noAgent = paid.filter((x) => !x.o.ref).reduce((a, x) => a + retailOf(x.c), 0);
  const line = (label, sub, v, strong) => `<div class="row-between" style="padding:10px 0;border-top:1px solid var(--line)"><span class="col" style="gap:0"><span class="${strong ? 'b' : 'small'}">${label}</span>${sub ? `<span class="xs muted">${sub}</span>` : ''}</span><b class="num" style="${strong ? 'font-size:22px' : ''}">${v < 0 ? '−' : ''}${money(Math.abs(v))}</b></div>`;
  return `
    <section class="card stack" style="gap:4px">
      <div class="row-between" style="margin-bottom:8px"><h3>Доход портала по каналам</h3><span class="small muted">за всё время, по оплаченным чемпионатам</span></div>
      ${line('Через дистрибьюторов', 'оптовая цена: минимум при активации и доплата по размеру', viaDist)}
      ${line('Напрямую, привёл агент', 'розничная цена', withAgent)}
      ${line('Вознаграждение агентам', held ? `зачётом на баланс дистрибьютора; из них на удержании ${money(held)}` : 'зачтено на их баланс дистрибьютора', -rewards)}
      ${line('Напрямую', 'розничная цена, без посредников', noAgent)}
      ${line('Итого порталу', '', viaDist + withAgent - rewards + noAgent, true)}
    </section>`;
}

/** Организаторы, которых этот человек привёл как агент: продаёт портал, ей идёт вознаграждение. */
const refsOf = (d) => (st().directOrgs || []).filter((o) => o.ref === d.id);
const retailOf = (c) => price(c.plan, c.format, c.units);
const reward = (c) => agentFee(retailOf(c));
// Состояние вознаграждения: ждёт оплаты → на удержании (14 дней после оплаты, на случай возврата) → начислено на баланс.
const rewardState = (c) => (!c.paid ? 'unpaid' : c.daysAgo < HOLD_DAYS ? 'hold' : 'done');
const releaseDate = (c) => new Date(Date.now() + (HOLD_DAYS - c.daysAgo) * 86400000).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

export function agent() {
  const d = mine();
  const refs = refsOf(d);
  const champs = refs.flatMap((o) => o.champs.map((c) => ({ o, c })));
  const sumOf = (state) => champs.filter((x) => rewardState(x.c) === state).reduce((a, x) => a + reward(x.c), 0);
  const earned = sumOf('done');
  const held = sumOf('hold');
  const pending = sumOf('unpaid');
  const link = `apexchamp.com/join?ref=${d.id}`;
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Агент</h1><p class="muted">Организаторы из стран, где вы не дистрибьютор. Продаёт им портал напрямую, а вы получаете ${Math.round(AGENT_RATE * 100)} % от оплаты каждого их чемпионата.</p></div>
    </div>
    <div class="grid-4">
      <section class="card kpi"><span class="label">Привели организаторов</span><span class="value">${refs.length}</span><span class="small muted">${[...new Set(refs.map((o) => o.country))].map((x) => `<span>${esc(x)}</span>`).join(', ')}</span></section>
      <section class="card kpi"><span class="label">Начислено</span><span class="value" style="font-size:30px">${money(earned)}</span><span class="small muted">зачислено на баланс дистрибьютора</span></section>
      <section class="card kpi"><span class="label">На удержании</span><span class="value" style="font-size:30px">${money(held)}</span><span class="small muted">${HOLD_DAYS} дней после оплаты, на случай возврата</span></section>
      <section class="card kpi"><span class="label">Ожидает оплаты</span><span class="value" style="font-size:30px">${money(pending)}</span><span class="small muted">начислится, когда организатор оплатит</span></section>
    </div>
    <div class="two-col">
      <div class="main stack">
        <section class="card flat">
          <div class="section-title"><h3>Кого вы привели</h3><span class="small muted">имён участников и оценок здесь нет</span></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Чемпионат и организатор</th><th>Тариф</th><th>Оплата</th><th style="text-align:right">Вознаграждение</th></tr></thead>
            <tbody>${champs.map(({ o, c }) => `<tr>
              <td><b data-no-i18n>${esc(c.name)}</b><div class="xs muted"><span>${esc(o.name)}</span> · <span>${esc(o.country)}</span></div></td>
              <td>${PLAN_NAME[c.plan]} <span class="xs muted">· ${FORMATS[c.format].name.toLowerCase()}, ${c.units} ${unitWord(c.format, c.units)}</span><div class="xs muted">${money(retailOf(c))}</div></td>
              <td>${c.paid ? '<span class="chip ok">оплачен</span>' : '<span class="chip warn">ждёт оплаты</span>'}</td>
              <td class="num" style="text-align:right"><b style="color:${rewardState(c) === 'done' ? 'var(--ok)' : 'var(--muted)'}">${rewardState(c) === 'done' ? '+' : ''}${money(reward(c))}</b><div class="xs muted">${rewardState(c) === 'done' ? 'на балансе' : rewardState(c) === 'hold' ? `удержание до ${releaseDate(c)}` : 'после оплаты'}</div></td>
            </tr>`).join('')}</tbody>
          </table></div>
        </section>
        ${moneyBlock(d, ['agent'], 'agent')}
      </div>
      <aside class="side">
        <section class="card dark stack" style="gap:10px">
          <h3 style="color:#fff">Ваша ссылка</h3>
          <code class="small" style="background:rgba(255,255,255,.12);padding:10px 12px;border-radius:10px;word-break:break-all" data-no-i18n>${link}</code>
          <span class="xs muted">Организатор, который оставит заявку по этой ссылке, закрепится за вами. Если он из России, попадёт к вам как дистрибьютору, а из другой страны как к агенту.</span>
        </section>
        <section class="card stack" style="gap:8px">
          <h3>Как это работает</h3>
          <ol class="ev-steps">
            <li class="small">Вы даёте организатору ссылку или называете его владельцу платформы.</li>
            <li class="small">Он покупает доступ у портала по обычной цене.</li>
            <li class="small">Через ${HOLD_DAYS} дней после оплаты ${Math.round(AGENT_RATE * 100)} % зачисляются на ваш баланс дистрибьютора: ими можно оплачивать активации в России.</li>
          </ol>
          <p class="xs muted">Вознаграждение идёт за все чемпионаты приведённого организатора в течение года после первого. Если организатору вернули деньги в первые ${HOLD_DAYS} дней, вознаграждение не начисляется.</p>
        </section>
      </aside>
    </div>`;
  return shell('dist/agent', body);
}

/** Все организаторы платформы по каналам: через дистрибьютора, напрямую, и кто кого привёл. */
function channels() {
  const s = st();
  const list = s.distributors || [];
  const direct = s.directOrgs || [];
  const name = (id) => list.find((d) => d.id === id)?.person;
  return `
    <section class="card flat">
      <div class="section-title"><h3>Каналы продаж</h3><span class="small muted">канал определяет страна организатора; менять его можете только вы</span></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Организатор</th><th>Страна</th><th>Канал</th><th>Кто привёл</th><th>Чемпионатов</th></tr></thead>
        <tbody>
          ${list.map((d) => `<tr><td><b>${d.orgs.length} ${plural(d.orgs.length, 'организатор', 'организатора', 'организаторов')}</b><div class="xs muted">список в карточке дистрибьютора</div></td><td>${esc(d.market)}</td><td><span class="chip dark">Дистрибьютор</span> <span class="small" data-no-i18n>${esc(d.name)}</span></td><td class="muted">–</td><td class="num">${d.orgs.reduce((a, o) => a + o.champs.length, 0)}</td></tr>`).join('')}
          ${direct.map((o) => `<tr><td><b>${esc(o.name)}</b></td><td>${esc(o.country)}</td><td><span class="chip">Напрямую</span></td><td>${o.ref ? `<span data-no-i18n>${esc(name(o.ref))}</span> <span class="xs muted">· агент, ${Math.round(AGENT_RATE * 100)} %</span>` : '<span class="muted">–</span>'}</td><td class="num">${o.champs.length}</td></tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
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
          <span class="small muted">Оплачено ${money(t.paid)} · вознаграждение агента ${money(t.reward)} · на балансе ${money(t.balance)} · не активировано: ${t.champs - t.active}</span>
        </article>`; }).join('')}
    </section>
    ${channels()}
    ${portalIncome()}
    ${list[0] ? moneyBlock(list[0], ['dist', 'own', 'agent', 'direct', 'pilot'], 'portal') : ''}`;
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
    <section class="card pad-s small">Каждый работающий чемпионат прошёл активацию: она списала оптовую цену и записана в журнал. Обойти это нельзя: без активации приём работ не открывается. Розничную цену дистрибьютор назначает сам, вы её не видите.</section>
    <section class="card flat"><div class="section-title"><h3>Журнал баланса</h3><span class="small muted">пополнения и активации; записи не удаляются</span></div>${ledgerTable(d, 12)}</section>
    <section class="card flat"><div class="section-title"><h3>Чемпионаты</h3><span class="small muted">${t.active} из ${t.champs} активировано</span></div>${champsTable(d, false)}</section>`);
}

export const actions = {
  // Владелец открывает чемпионат бесплатно — для пилота. Запись остаётся в журнале, деньги не списываются.
  'owner-grant': (el) => {
    const d = distById(el.dataset.dist);
    const org = d?.orgs.find((o) => o.id === el.dataset.org);
    const champ = org?.champs.find((c) => c.id === el.dataset.champ);
    if (!champ || champ.plan) return;
    Object.assign(champ, { plan: 'full', at: Date.now(), free: true });
    d.ledger.push({ kind: 'grant', plan: 'full', amount: 0, what: `${champ.name} · ${org.name}`, at: Date.now() });
    save();
    toast('Чемпионат активирован за счёт платформы');
    rerender();
  },
  'dist-activate': (el) => {
    const d = mine();
    const org = d.orgs.find((o) => o.id === el.dataset.org);
    const champ = org?.champs.find((c) => c.id === el.dataset.champ);
    const plan = el.dataset.plan;
    if (!champ || champ.plan) return;
    const cost = wholesale(minimum(plan, champ.format));
    const lack = cost - totals(d).balance;
    if (lack > 0) { toast(`Не хватает ${rub(lack)}. Пополните баланс`); return; }
    champ.plan = plan;
    champ.at = Date.now();
    d.ledger.push({ kind: 'activation', plan, format: champ.format, amount: -cost, what: `${champ.name} · ${org.name}`, at: Date.now() });
    save();
    toast(`Чемпионат активирован, списано ${rub(cost)}`);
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
    if (!isEmail(f.email)) { toast('Проверьте почту: нужен адрес вида name@example.com'); return; }
    const id = Date.now().toString(36);
    const champ = { id: 'c' + id, name: f.champ.trim(), people: 0, plan: null, format: f.format === 'offline' ? 'offline' : 'online' };
    const known = mine().orgs.find((o) => (o.email || '').toLowerCase() === f.email.trim().toLowerCase());
    if (known) {
      known.champs.push(champ);
      save();
      toast(`${known.name} уже ваш организатор: чемпионат добавлен к нему`);
      rerender();
      return;
    }
    mine().orgs.unshift({ id: 'o' + id, name: f.name.trim(), email: f.email.trim(), champs: [champ] });
    ui.tf = ui.tf || {};
    save();
    toast('Организатор добавлен, приглашение отправлено');
    rerender();
  },
};
