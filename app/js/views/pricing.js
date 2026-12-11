// Страница тарифов. Цена зависит от размера чемпионата: онлайн — за работу, офлайн — за участника.
// Все цифры берутся из tariffs.js; оплаты в демо нет.
import { ui } from '../store.js';
import { esc, I, toast, rerender } from '../ui.js';
import { shell } from './common.js';
import { isUnlocked } from '../gate.js';
import { TARIFFS, FORMATS, PLAN_IDS, rub, price } from '../tariffs.js';

const FEATS = {
  count: ['Номинации, критерии и пороги мест', 'Баллы судей вносите вы сами или загружаете таблицей', 'Проценты, места и Гран-при считаются сами', 'Публичная таблица результатов по номерам работ', 'Выгрузка итогов'],
  judging: ['Всё из «Подсчёта»', 'Кабинеты судей с онлайн-ведомостями', 'Слепое судейство: судьи видят только номера работ', 'Комментарий судьи к каждой работе', 'Прогресс судей и разброс оценок'],
  full: ['Всё из «Судейства»', 'Регистрация участников по ссылке', 'Подача работ и фото по ракурсам', 'Участник видит свои оценки и комментарии', 'Страница чемпионата в ваших цветах, жюри, заявки судей', 'Дополнительные языки'],
};
const OFFLINE_NOTE = { count: '', judging: 'Судьи ставят баллы с телефона прямо в зале', full: 'Регистрация участников заранее, номера работ в день события' };

// строки сравнения: значение для каждого тарифа (true — есть, false — нет)
const ROWS = [
  ['Номинации, критерии, пороги мест, Гран-при', true, true, true],
  ['Публичная таблица результатов', true, true, true],
  ['Кто вносит баллы', 'организатор', 'судьи', 'судьи'],
  ['Кабинеты судей и слепое судейство', false, true, true],
  ['Комментарии судей участникам', false, true, true],
  ['Регистрация участников и подача работ', false, false, true],
  ['Кабинеты участников с оценками', false, false, true],
  ['Страница чемпионата, жюри, заявки судей', false, false, true],
  ['Языки', 'русский и английский', 'русский и английский', 'плюс языки на выбор'],
  ['Оформление', 'стандартное', 'свой логотип', 'своя тема, обложка, фото'],
];

const check = I.check.replace('<svg', '<svg width="16" height="16"');
const cell = (v) => (v === true ? `<span class="yes" title="Есть">${check}</span>` : v === false ? '<span class="muted" title="Нет">—</span>' : `<span class="small">${esc(v)}</span>`);
const money = (n) => `<span data-no-i18n style="white-space:nowrap">${rub(n)}</span>`;

function card(id, format, units) {
  const p = TARIFFS[id];
  const t = p[format];
  const top = id === 'full';
  return `
    <section class="price-card ${top ? 'top' : ''}">
      <div class="col" style="gap:8px">
        <div class="row-between"><h2>${p.name}</h2>${top ? '<span class="chip" style="background:var(--cta);color:var(--cta-ink)">Всё как в демо</span>' : id === 'count' ? '<span class="chip">Минимум</span>' : ''}</div>
        <p class="small price-lead">${p.lead}</p>
      </div>
      <div class="col" style="gap:2px">
        <span class="price">${money(t.rate)}</span>
        <span class="small price-per">${FORMATS[format].unit} · минимум ${money(t.min)}</span>
      </div>
      <div class="price-meta small"><div class="row-between"><span>Ваш чемпионат</span><b data-calc="${id}">${money(price(id, format, units))}</b></div></div>
      <ul class="feats">${FEATS[id].map((f) => `<li>${check}<span>${f}</span></li>`).join('')}${format === 'offline' && OFFLINE_NOTE[id] ? `<li>${check}<span>${OFFLINE_NOTE[id]}</span></li>` : ''}</ul>
      <button type="button" class="btn ${top ? 'primary' : ''}" data-action="pricing-pick" data-name="${p.name}">Выбрать</button>
    </section>`;
}

export function render() {
  const format = ui.pricingFormat === 'offline' ? 'offline' : 'online';
  const f = FORMATS[format];
  const units = Math.max(1, Math.min(500, Number(ui.pricingUnits?.[format]) || f.example));
  const body = `
    <section class="hero stack">
      <span class="chip" style="background:rgba(255,255,255,.2);color:#fff;align-self:flex-start">Тарифы</span>
      <h1>Тарифы: платите за размер чемпионата,<br>а не за пустые места</h1>
      <p class="muted" style="max-width:680px;font-size:17px">Онлайн — за каждую поданную работу, офлайн — за каждого участника. Маленький чемпионат стоит мало, большой — больше. Число судей и номинаций на цену не влияет.</p>
    </section>

    <div class="tabs" role="tablist" aria-label="Формат чемпионата">
      <button type="button" class="tab ${format === 'online' ? 'active' : ''}" data-action="pricing-format" data-format="online">Онлайн-чемпионат</button>
      <button type="button" class="tab ${format === 'offline' ? 'active' : ''}" data-action="pricing-format" data-format="offline">Офлайн-чемпионат</button>
    </div>

    <section class="card stack" style="gap:12px">
      <div class="row-between">
        <div class="col" style="gap:4px"><h3>${format === 'online' ? 'Сколько работ вы ждёте?' : 'Сколько участников вы ждёте?'}</h3><span class="small muted">${format === 'online' ? 'Работа — это одна заявка участника в одной номинации.' : 'Участник платит за билет и работает в зале; номинаций у него может быть несколько.'}</span></div>
        <b style="font-size:32px" class="num"><span data-calc-units data-no-i18n>${units}</span></b>
      </div>
      <input type="range" min="10" max="300" step="5" value="${units}" data-input="pricing-units" data-format="${format}" aria-label="${format === 'online' ? 'Число работ' : 'Число участников'}" style="width:100%;accent-color:var(--brand)">
      <span class="xs muted">${format === 'online' ? 'Платите по факту: сколько работ подали к закрытию приёма. При старте — только минимум тарифа.' : 'Платите по факту: сколько участников зарегистрировалось к началу события. При старте — только минимум тарифа.'}</span>
    </section>

    <div class="price-grid">${PLAN_IDS.map((id) => card(id, format, units)).join('')}</div>

    <div class="grid-3">
      <section class="card stack" style="gap:8px">
        <h3>${format === 'online' ? 'Сколько это от взноса' : 'Сколько это от билета'}</h3>
        <p class="small">${format === 'online'
    ? `При взносе 3 500–4 000 ₽ за номинацию «Полный» — это около 7 % взноса. Участник разницу не заметит, если заложить ${rub(TARIFFS.full.online.rate)} в цену участия.`
    : `При билете 15 000–20 000 ₽ «Полный» — это 2–3 % его цены: ${rub(TARIFFS.full.offline.rate)} с участника.`}</p>
      </section>
      <section class="card stack" style="gap:8px">
        <h3>Нужен только подсчёт?</h3>
        <p class="small">Тариф «Подсчёт»: вы вносите баллы судей, система считает проценты, места и Гран-при и публикует таблицу. От ${rub(TARIFFS.count[format].min)} за чемпионат.</p>
      </section>
      <section class="card peach stack" style="gap:8px">
        <h3>Попробовать бесплатно</h3>
        <p class="small">Первый чемпионат до 30 работ на тарифе «Полный» — бесплатно. Хватит, чтобы провести небольшой чемпионат и посмотреть систему в деле.</p>
        <a class="btn s" style="align-self:flex-start" href="#/${isUnlocked() ? 'roles' : 'login'}">Открыть демо</a>
      </section>
    </div>

    <section class="card flat">
      <div style="padding:20px 24px 4px"><h3>Что входит в тарифы</h3></div>
      <div class="table-wrap">
        <table class="table compact">
          <thead><tr><th></th>${PLAN_IDS.map((id) => `<th>${TARIFFS[id].name}</th>`).join('')}</tr></thead>
          <tbody>${ROWS.map(([name, ...vals]) => `<tr><td class="small">${name}</td>${vals.map((v) => `<td>${cell(v)}</td>`).join('')}</tr>`).join('')}
            <tr><td class="small"><b>Онлайн, за работу</b></td>${PLAN_IDS.map((id) => `<td><b>${money(TARIFFS[id].online.rate)}</b><div class="xs muted">минимум ${money(TARIFFS[id].online.min)}</div></td>`).join('')}</tr>
            <tr><td class="small"><b>Офлайн, за участника</b></td>${PLAN_IDS.map((id) => `<td><b>${money(TARIFFS[id].offline.rate)}</b><div class="xs muted">минимум ${money(TARIFFS[id].offline.min)}</div></td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card stack" style="gap:8px">
      <h3>Школам и федерациям</h3>
      <p class="small">Проводите больше пяти чемпионатов в год или хотите свой домен и несколько организаторов? Условия обсуждаются отдельно — напишите нам.</p>
    </section>

    <p class="xs muted">Цены — черновик для обсуждения. Оплаты в демо нет.</p>`;
  return shell('pricing', body);
}

export const actions = {
  'pricing-format': (el) => { ui.pricingFormat = el.dataset.format; rerender(); },
  'pricing-pick': (el) => { toast(`Демо: заявка на «${el.dataset.name}» записана, оплаты здесь нет`); },
};

// Ползунок: цифры в карточках меняются на лету, без перерисовки страницы.
export const inputs = {
  'pricing-units': (el) => {
    const format = el.dataset.format;
    const units = Number(el.value);
    ui.pricingUnits = { ...(ui.pricingUnits || {}), [format]: units };
    const out = document.querySelector('[data-calc-units]');
    if (out) out.textContent = String(units);
    for (const id of PLAN_IDS) {
      const box = document.querySelector(`[data-calc="${id}"] span`);
      if (box) box.textContent = rub(price(id, format, units));
    }
  },
};
