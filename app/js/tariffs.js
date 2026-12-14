// Тарифы портала. Единственное место, где записаны цены: страница тарифов, кабинеты дистрибьютора,
// агента и владельца считают деньги отсюда.
//
// Платят не за чемпионат целиком, а за его размер: онлайн — за поданную работу, офлайн — за участника.
// У каждого тарифа есть минимум: меньше этой суммы чемпионат не стоит, даже если работ совсем мало.
// Цифры — предложение для обсуждения (notes/07-тарифы.md), а не утверждённый прайс.

export const FORMATS = {
  online: { name: 'Онлайн', unit: 'за работу', units: ['работа', 'работы', 'работ'], example: 60 },
  offline: { name: 'Офлайн', unit: 'за участника', units: ['участник', 'участника', 'участников'], example: 100 },
};

export const TARIFFS = {
  count: {
    name: 'Подсчёт',
    lead: 'Самый минимум: вы вносите баллы судей, система считает проценты, места и Гран-при.',
    online: { rate: 50, min: 2900 }, offline: { rate: 50, min: 2900 },
  },
  judging: {
    name: 'Судейство',
    lead: 'Судьи сами ставят баллы в своих кабинетах и не видят имён. Вы следите за ходом и публикуете итоги.',
    online: { rate: 150, min: 6900 }, offline: { rate: 250, min: 9900 },
  },
  full: {
    name: 'Полный',
    lead: 'Весь чемпионат в одной системе: регистрация, подача работ, судейство, итоги и страница чемпионата.',
    online: { rate: 250, min: 9900 }, offline: { rate: 400, min: 14900 },
  },
};
export const PLAN_IDS = ['count', 'judging', 'full'];
export const FORMAT_IDS = ['online', 'offline'];

/** Доля портала при продаже через дистрибьютора и доля агента за приведённого организатора. */
export const WHOLESALE_SHARE = 0.6;
export const AGENT_RATE = 0.2;

export const rub = (n) => `${n < 0 ? '−' : ''}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;

/** Розничная цена чемпионата: ставка × размер, но не меньше минимума тарифа. */
export function price(plan, format, units) {
  const t = TARIFFS[plan]?.[format] || TARIFFS.full.online;
  return Math.max(t.min, Math.round(units || 0) * t.rate);
}
/** Минимум тарифа — столько списывается в момент активации. */
export const minimum = (plan, format) => (TARIFFS[plan]?.[format] || TARIFFS.full.online).min;
/** Оптовая цена для дистрибьютора — доля портала от розничной. */
export const wholesale = (amount) => Math.round(amount * WHOLESALE_SHARE);
export const agentFee = (amount) => Math.round(amount * AGENT_RATE);
