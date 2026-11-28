// Страница тарифов: три пакета за мероприятие и подписки на год.
// Цены и лимиты — черновик из notes/07-тарифы.md, оплаты в демо нет.
import { ui } from '../store.js';
import { esc, I, toast, rerender } from '../ui.js';
import { shell } from './common.js';

const rub = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;

const PACKS = [
  {
    id: 'count', name: 'Подсчёт', price: 9900,
    lead: 'Оценки собираете сами. Система считает проценты, места и Гран-при.',
    feats: ['Номинации, критерии и пороги мест', 'Оценки вносит организатор или загружает из таблицы', 'Проценты, места и Гран-при считаются сами', 'Публичная таблица результатов', 'Выгрузка итогов'],
    limit: 'До 150 работ', over: '50 ₽ за работу сверх лимита', look: 'Стандартное оформление платформы',
  },
  {
    id: 'judging', name: 'Судейство', price: 24900,
    lead: 'Судьи ставят баллы онлайн. Вы следите за прогрессом.',
    feats: ['Всё из «Подсчёта»', 'Кабинеты судей с онлайн-ведомостями', 'Слепое судейство: судьи видят только номера работ', 'Прогресс судей и разброс оценок', 'Приглашения судьям на почту'],
    limit: 'До 150 работ', over: '100 ₽ за работу сверх лимита', look: 'Стандартное оформление, меняются название и логотип',
  },
  {
    id: 'full', name: 'Полный', price: 39900, top: true,
    lead: 'Весь чемпионат в одной системе: от подачи работ до дипломов.',
    feats: ['Всё из «Судейства»', 'Кабинеты участников: подача работ и фото по ракурсам', 'Участник видит оценки и комментарии судей', 'Лендинг чемпионата', 'Дипломы в PDF'],
    limit: 'До 150 участников', over: '250 ₽ за участника сверх лимита', look: 'Своя тема: цвета, логотип, обложка',
  },
];

const SUBS = [
  {
    id: 'season', name: 'Сезон', price: 69900,
    lead: 'Для тех, кто проводит два чемпионата в год.',
    feats: ['2 мероприятия на пакете «Полный»', 'Экономия 9 900 ₽ к оплате по отдельности', 'Архив прошлых чемпионатов остаётся открытым', 'Настройки и критерии переносятся в новый сезон'],
  },
  {
    id: 'school', name: 'Школа и федерация', price: 149000, top: true,
    lead: 'Для школ и федераций с несколькими чемпионатами и командой.',
    feats: ['Мероприятия без ограничений на пакете «Полный»', 'Свой домен', 'Несколько организаторов', 'Архив всех чемпионатов'],
  },
];

// строки сравнения: название и значение для каждого пакета (true — есть, false — нет)
const ROWS = [
  ['Номинации, критерии, пороги мест, Гран-при', true, true, true],
  ['Публичная таблица результатов', true, true, true],
  ['Кто вносит оценки', 'организатор', 'судьи онлайн', 'судьи онлайн'],
  ['Кабинеты судей и слепое судейство', false, true, true],
  ['Прогресс судей и разброс оценок', false, true, true],
  ['Приглашения на почту', false, true, true],
  ['Кабинеты участников и фото по ракурсам', false, false, true],
  ['Оценки и комментарии у участника', false, false, true],
  ['Лендинг чемпионата', false, false, true],
  ['Дипломы в PDF', false, false, true],
  ['Оформление', 'стандартное', 'стандартное, свой логотип', 'своя тема и цвета'],
  ['Лимит', '150 работ', '150 работ', '150 участников'],
];

const check = I.check.replace('<svg', '<svg width="16" height="16"');

function card(p, per) {
  return `
    <section class="price-card ${p.top ? 'top' : ''}">
      <div class="col" style="gap:8px">
        <div class="row-between"><h2>${esc(p.name)}</h2>${p.top ? `<span class="chip" style="background:var(--cta);color:var(--cta-ink)">${per === 'year' ? 'Без ограничений' : 'Всё как в демо'}</span>` : ''}</div>
        <p class="small price-lead">${esc(p.lead)}</p>
      </div>
      <div class="col" style="gap:2px">
        <span class="price">${rub(p.price)}</span>
        <span class="small price-per">${per === 'year' ? 'в год' : 'за мероприятие'}</span>
      </div>
      <ul class="feats">${p.feats.map((f) => `<li>${check}<span>${esc(f)}</span></li>`).join('')}</ul>
      ${p.limit ? `<div class="price-meta small"><div class="row-between"><span>Лимит</span><b>${esc(p.limit)}</b></div><div class="row-between"><span>Сверх лимита</span><b>${esc(p.over)}</b></div><div class="row-between"><span>Оформление</span><b>${esc(p.look)}</b></div></div>` : ''}
      <button type="button" class="btn ${p.top ? 'primary' : ''}" data-action="pricing-pick" data-name="${esc(p.name)}">Выбрать</button>
    </section>`;
}

const cell = (v) => (v === true ? `<span class="yes" title="Есть">${check}</span>` : v === false ? '<span class="muted" title="Нет">—</span>' : `<span class="small">${esc(v)}</span>`);

export function render() {
  const mode = ui.pricingMode || 'event';
  const body = `
    <section class="hero stack">
      <span class="chip" style="background:rgba(255,255,255,.2);color:#fff;align-self:flex-start">Тарифы</span>
      <h1>Платите за чемпионат,<br>а не за каждого участника</h1>
      <p class="muted" style="max-width:680px;font-size:17px">Три пакета: от подсчёта мест до всего чемпионата под ключ. Цена не зависит от числа судей и номинаций.</p>
    </section>

    <div class="tabs" role="tablist" aria-label="Как платить">
      <button type="button" class="tab ${mode === 'event' ? 'active' : ''}" data-action="pricing-mode" data-mode="event">За мероприятие</button>
      <button type="button" class="tab ${mode === 'year' ? 'active' : ''}" data-action="pricing-mode" data-mode="year">Подписка на год</button>
    </div>

    ${mode === 'event'
      ? `<div class="price-grid">${PACKS.map((p) => card(p, 'event')).join('')}</div>`
      : `<div class="price-grid two">${SUBS.map((p) => card(p, 'year')).join('')}
          <section class="card peach stack" style="gap:8px;align-self:start">
            <h3>Один чемпионат в год?</h3>
            <p class="small">Подписка не нужна: выгоднее заплатить за одно мероприятие. Перейти на подписку можно в любой момент, уже оплаченное засчитается.</p>
            <button type="button" class="btn s" style="align-self:flex-start" data-action="pricing-mode" data-mode="event">Смотреть пакеты</button>
          </section>
        </div>`}

    <div class="grid-3">
      <section class="card stack" style="gap:8px">
        <h3>Сколько это на участника</h3>
        <p class="small">Чемпионат на 100 участников на пакете «Полный» — 39 900 ₽. Это 399 ₽ с участника, или около 2–3 % выручки при билете 15 000–20 000 ₽.</p>
      </section>
      <section class="card stack" style="gap:8px">
        <h3>Попробовать бесплатно</h3>
        <p class="small">Один чемпионат до 30 работ на пакете «Полный» — бесплатно. Хватит, чтобы провести небольшой чемпионат и посмотреть систему в деле.</p>
      </section>
      <section class="card stack" style="gap:8px">
        <h3>Что после чемпионата</h3>
        <p class="small">Кабинеты закрываются, публичная таблица результатов остаётся открытой. Данные хранятся в архиве, новый сезон можно собрать из прошлого.</p>
      </section>
    </div>

    <section class="card flat">
      <div style="padding:20px 24px 4px"><h3>Что входит в пакеты</h3></div>
      <div class="table-wrap">
        <table class="table compact">
          <thead><tr><th></th>${PACKS.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr></thead>
          <tbody>${ROWS.map(([name, ...vals]) => `<tr><td class="small">${esc(name)}</td>${vals.map((v) => `<td>${cell(v)}</td>`).join('')}</tr>`).join('')}
            <tr><td class="small"><b>Цена за мероприятие</b></td>${PACKS.map((p) => `<td><b style="white-space:nowrap">${rub(p.price)}</b></td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
    </section>

    <p class="xs muted">Цены и лимиты — черновик для обсуждения. Оплаты в демо нет.</p>`;
  return shell('pricing', body);
}

export const actions = {
  'pricing-mode': (el) => { ui.pricingMode = el.dataset.mode; rerender(); },
  'pricing-pick': (el) => { toast(`Демо: заявка на «${el.dataset.name}» записана, оплаты здесь нет`); },
};
