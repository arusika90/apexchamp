// Лендинг платформы: продаёт ApexChamp организаторам чемпионатов.
// Структура — как у похожих сервисов (см. notes/08-рынок-и-лендинг.md). Отзывов и счётчиков клиентов нет намеренно.
import { st } from '../store.js';
import { I } from '../ui.js';
import { shell, logoMark } from './common.js';
import { isUnlocked } from '../gate.js';
import { siteHref, CONTACT, shot, photo } from '../site.js';
import { TARIFFS, PLAN_IDS, rub } from '../tariffs.js';

const ic = (svg, bg, color) => `<span class="icon-sq" style="background:${bg};color:${color}">${svg}</span>`;

const NOW = [
  [I.chat, 'Фото в мессенджерах', 'Работы приходят в чаты, на почту и в файлообменники. Что-то теряется, участник не знает, дошло ли.'],
  [I.table, 'Таблицы и бумага', 'Баллы переносят вручную из форм и листов. Одна ошибка в формуле, и место уходит не тому.'],
  [I.help, 'Споры об оценках', 'Участник видит только итог. Почему такой балл и что сказал судья, непонятно.'],
];

const STEPS = [
  ['Соберите чемпионат', 'Номинации, критерии с баллами, ракурсы фото, сроки и пороги мест. Есть готовые шаблоны для ресниц, ламинирования и бровей.'],
  ['Участники подают работы', 'Каждый загружает фото по ракурсам в своём кабинете. Работа получает номер, а имя видит только организатор.'],
  ['Судьи оценивают вслепую', 'Судья видит номер работы и фото, ставит баллы кнопками и пишет комментарий. С телефона или компьютера.'],
  ['Итоги считаются сами', 'Проценты, места по категориям и Гран-при. Публикуете одной кнопкой: участники видят разбор, а гости таблицу.'],
];

// Картинки к шагам «Как это работает»: кусочек настоящего интерфейса на цветной подложке, как у сервисов вроде Профи.ру
function stepArt(i) {
  const pills = (from, on) => `<span class="sa-pills" data-no-i18n>${Array.from({ length: 5 }, (_, k) => `<i${from + k === on ? ' class="on"' : ''}>${from + k}</i>`).join('')}</span>`;
  const arts = [
    `<span class="sa-card"><b class="sa-h">Новый чемпионат</b>
      <span class="sa-seg"><i class="on">Онлайн</i><i>Офлайн</i></span>
      ${['Классика', '2-5 D', 'Мокрый эффект'].map((t) => `<span class="sa-row">${I.check}<span>${t}</span></span>`).join('')}
      <span class="sa-note">Критерии от 0 до 10 баллов</span></span>`,
    `<span class="sa-card"><span class="sa-top"><b class="sa-h">Работа 107</b><span class="sa-chip ok">${I.check}<span>принята</span></span></span>
      <span class="sa-shots">${['Открытый глаз', 'Закрытый глаз', 'Крупно'].map((t, k) => `<span class="sa-shot"><img src="${photo('work-' + (k + 1))}" alt="" loading="lazy" decoding="async"><span>${t}</span></span>`).join('')}</span></span>`,
    `<span class="sa-card"><span class="sa-top"><b class="sa-h">Работа 107</b><span class="sa-chip">${I.eyeOff}<span>имя скрыто</span></span></span>
      <span class="sa-lbl">Общее впечатление</span>${pills(6, 9)}
      <span class="sa-lbl">Симметричность</span>${pills(6, 8)}
      <span class="sa-bubble">Ровные изгибы, чистая база</span></span>`,
    `<span class="sa-card"><b class="sa-h">Классика · итоги</b>
      ${[['107', '92,4 %'], ['101', '88,1 %'], ['115', '85,0 %']].map(([n, v], k) => `<span class="sa-place"><i class="p${k + 1}" data-no-i18n>${k + 1}</i><span>Работа ${n}</span><b data-no-i18n>${v}</b></span>`).join('')}
      <span class="sa-chip gp">${I.trophy}<span>Гран-при: работа 107</span></span></span>`,
  ];
  return `<span class="step-art t${i + 1}" aria-hidden="true">${arts[i]}</span>`;
}

const ROLES = [
  [I.sliders, 'var(--peach)', 'var(--brand)', 'Организатору', ['Видно, кто из судей не закончил, и можно напомнить', 'Работы с большим разбросом оценок подсвечены', 'Оплата, приглашения и этапы в одном месте']],
  [I.gavel, 'var(--lemon)', 'var(--warn)', 'Судье', ['Только номера работ: ни имён, ни чужих оценок', 'Баллы выбираются кнопками, всё сохраняется само', 'Можно взять отвод, если узнал работу ученицы']],
  [I.user, 'var(--ok-bg)', 'var(--ok)', 'Участнику', ['Оценки каждого судьи по каждому критерию', 'Комментарии: что получилось и над чем работать', 'Процент и место в кабинете сразу после оглашения']],
];

const TRUST = [
  [I.eyeOff, 'Слепое судейство', 'Судьи видят работу только по номеру и не знают оценок друг друга.'],
  [I.history, 'Журнал правок', 'Организатор может исправить оценку, но всегда видно кто, когда и что поменял.'],
  [I.lock, 'Оценки закрываются', 'Оценки меняются только во время судейства. После публикации итоги не «едут».'],
  [I.chat, 'Обратная связь каждому', 'Комментарий судьи обязателен. Участник получает разбор, а не только место.'],
];

export const FAQ = [
  ['Видят ли судьи имена участников?', 'Нет. Судья видит номер работы, номинацию, категорию мастера и фото. Имена, инстаграм и страну видит только организатор.'],
  ['Что если судья не успел оценить?', 'На обзоре видно, кто не закончил, и можно отправить напоминание. Процент считается по отправленным ведомостям.'],
  ['Можно ли исправить оценку?', 'Да, пока идёт судейство. Судья правит отправленную оценку сам или через организатора, как решит организатор. Организатор может исправить оценку до публикации, правка попадает в журнал.'],
  ['Подходит ли для очного чемпионата?', 'Да. Судьи ставят баллы с телефона прямо на площадке, фото работ загружает организатор или участник.'],
  ['Свои критерии и правила мест?', 'Критерии, максимумы баллов, пороги мест и правило Гран-при настраиваются отдельно для каждого чемпионата.'],
  ['На каких языках работает?', 'Русский и английский есть у всех. Испанский и другие языки организатор подключает к своему чемпионату.'],
  ['Нужно ли что-то устанавливать?', 'Нет. ApexChamp работает в браузере на телефоне и компьютере: и у организатора, и у судей, и у участников.'],
  ['Сколько это стоит?', 'Цена зависит от размера чемпионата: от 50 ₽ за работу или участника, минимум 2 900 ₽ за чемпионат. Первый чемпионат до 30 работ бесплатно.'],
  ['Как участники оплачивают взнос?', 'Взнос участник платит организатору напрямую. Организатор отмечает оплату в системе и видит, какие работы ещё не оплачены.'],
  ['Сколько времени на запуск?', 'Чемпионат по шаблону собирается за вечер: мастер из шести шагов ведёт от названия до открытия приёма работ.'],
];

const FACTS = [
  ['Онлайн и офлайн', 'по фото и видео или на площадке'],
  ['Слепое судейство', 'судья видит только номер работы'],
  ['Три языка', 'русский, английский, испанский'],
  ['От 2 900 ₽', 'за чемпионат, по числу работ'],
];

const FEATURES = [
  [I.photo, 'Приём работ по ракурсам', 'Участник загружает фото и видео в своём кабинете: под каждый обязательный ракурс свой слот с подсказкой.'],
  [I.eyeOff, 'Работы под номерами', 'Работа получает номер. Судья не видит ни имени участника, ни оценок других судей.'],
  [I.gavel, 'Ведомость в телефоне', 'Баллы ставятся кнопками, штраф и комментарий там же. Черновик сохраняется сам.'],
  [I.table, 'Подсчёт без формул', 'Проценты, места по категориям мастеров, равные результаты и штрафы считаются по правилам вашего регламента.'],
  [I.trophy, 'Гран-при и спец-призы', 'Гран-при по направлениям, вице-Гран-при и именные призы судей.'],
  [I.chat, 'Разбор для участника', 'Оценки каждого судьи по каждому критерию и комментарии в кабинете участника.'],
  [I.globe, 'Страница чемпионата', 'Своя страница с номинациями, жюри, сроками и регистрацией. Ваши цвета и логотип.'],
  [I.star, 'Церемония награждения', 'Экран для оглашения итогов: места открываются по одному.'],
  [I.history, 'Апелляции и журнал правок', 'Участник подаёт апелляцию в кабинете, а любая правка оценки остаётся в истории.'],
];

const FORMATS = [
  [I.globe, 'Онлайн-чемпионат', 'Участники из разных стран присылают фото и видео работ. Судьи оценивают в удобное время.', ['Обязательные ракурсы и видео до и после', 'Черновики и приём работ до назначенного срока', 'Оплата по числу поданных работ']],
  [I.gavel, 'Офлайн-чемпионат', 'Судьи ходят по залу с телефонами, итоги готовы к церемонии.', ['Регистрация участников заранее или прямо в зале', 'Критерии можно распределить между судьями', 'Оплата по числу участников']],
];

const AUDIENCE = [
  [I.users, 'Школам и учебным центрам', 'Чемпионат для учениц и выпускниц без недели ручной сводки. Судья-преподаватель берёт отвод от работы своей ученицы.'],
  [I.palette, 'Брендам и дистрибьюторам', 'Чемпионат под вашим брендом: логотип, цвета, страница события. Участники из разных стран видят интерфейс на своём языке.'],
  [I.sliders, 'Оргкомитетам и выставкам', 'Десятки номинаций и судей в одном месте: видно, кто не закончил, где разброс оценок и какие работы без оплаты.'],
  [I.star, 'Топ-мастерам и судьям', 'Свой первый чемпионат по готовому шаблону за вечер. Первый чемпионат до 30 работ бесплатно.'],
];

const COMPARE = [
  ['Фото по обязательным ракурсам', 'собирать из чатов и папок', 'общая форма с файлами', 'слот под каждый ракурс'],
  ['Судейство без имён', 'имена скрывают вручную', 'есть', 'есть, по номерам работ'],
  ['Места по категориям, пороги, Гран-при', 'формулы в таблице', 'настраивать самим', 'считаются сами'],
  ['Лист оценок для участника', 'рассылать вручную', 'зависит от сервиса', 'в кабинете участника'],
  ['Шаблоны критериев для ресниц и бровей', 'нет', 'нет', 'есть'],
  ['Цена', 'бесплатно, но дни ручной работы', 'сотни и тысячи долларов в год', 'от 2 900 ₽ за чемпионат'],
];

// Плашка поверх снимка: один результат, который важен человеку на этом экране.
const pill = (icon, text, value, cls = '') => `<span class="shot-pill ${cls}"><span class="shot-pill-ic">${icon}</span><b>${text}</b>${value ? `<span class="shot-pill-val">${value}</span>` : ''}</span>`;
// Рамки устройств. У телефона сверху, как в жизни: чёрная полоса со временем и строка браузера; у окна браузера — вкладка и адрес.
const STATUS = '<span class="ph-status" aria-hidden="true" data-no-i18n><b>9:41</b><i class="ph-island"></i><span class="ph-sys"><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 26 12"><rect x=".7" y=".7" width="21.6" height="10.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="2.6" y="2.6" width="15" height="6.8" rx="1.6"/><rect x="23.6" y="3.8" width="2" height="4.4" rx="1"/></svg></span></span>';
const URLBAR = `<span class="dev-url" aria-hidden="true" data-no-i18n>${I.lock}<span>apexchamp</span></span>`;
const phone = (name, alt, eager) => `<span class="phone">${STATUS}<span class="ph-bar">${URLBAR}</span><img src="${shot(name)}" alt="${alt}" width="390" height="780" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span>`;
const browser = (name, alt, w, h) => `<span class="browser"><span class="browser-bar" aria-hidden="true"><i></i><i></i><i></i>${URLBAR}</span><img src="${shot(name)}" alt="${alt}" width="${w}" height="${h}" loading="lazy" decoding="async"></span>`;

// Первый экран: настоящая ведомость судьи из демо, а не рисунок.
// Первый экран: перед судьёй по очереди появляются обезличенные работы, и она каждую оценивает.
// Карточка работы: фото, номер без имени, три критерия. Баллы ставятся по одному, сумма растёт, оценка уходит, приходит следующая работа.
// Всё на CSS, без скриптов: у каждой карточки свой сдвиг по времени (--d).
const SHEET = ['Общее впечатление', 'Моделирование взгляда', 'Симметричность'];
const WORKS = [[101, [9, 8, 9]], [102, [8, 9, 10]], [103, [10, 9, 9]]];
function heroWorks() {
  const card = ([num, picks], i) => {
    const sums = picks.reduce((acc, v) => [...acc, acc[acc.length - 1] + v], [0]);
    return `<span class="wk-card" style="--d:${i * 6}s">
      <span class="wk-photo"><img src="${photo('work-' + (i + 1))}" alt="" width="660" height="408" decoding="async"><span class="wk-hidden">${I.eyeOff}<span>имя скрыто</span></span></span>
      <b class="wk-num">Работа ${num}</b>
      ${SHEET.map((t, n) => `<span class="wk-crit"><span class="wk-title"><span>${t}</span><b class="wk-val v${n + 1}" data-no-i18n>${picks[n]}</b></span><span class="wk-row" data-no-i18n>${Array.from({ length: 11 }, (_, v) => `<i${v === picks[n] ? ` class="on on${n + 1}"` : ''}>${v}</i>`).join('')}</span></span>`).join('')}
      <span class="wk-foot"><span class="wk-sum"><span>Сумма</span><b data-no-i18n>${sums.map((v, k) => `<i class="t${k}">${v}</i>`).join('')}</b></span><span class="wk-btn"><span class="wk-send">Отправить оценку</span><span class="wk-sent">${I.check}<span>Оценка отправлена</span></span></span></span>
    </span>`;
  };
  return `<span class="work-deck" role="img" aria-label="Перед судьёй по очереди появляются работы без имён, она ставит баллы и отправляет оценку"><span class="wk-ghost g2"></span><span class="wk-ghost g1"></span><span aria-hidden="true">${WORKS.map(card).join('')}</span></span>`;
}
function heroDemo() {
  return `
    <div class="hero-demo with-photo">
      <img class="hero-photo" src="${photo('hero-judge')}" alt="Судья с телефоном в зале чемпионата" width="840" height="1120" fetchpriority="high" decoding="async">
      ${heroWorks()}
    </div>`;
}

// «Как это выглядит внутри»: четыре настоящих экрана демо. Числа в плашках — те же, что на снимках.
const INSIDE = [
  ['Участник', 'Участник видит, что работа дошла', 'Номер работы, статус и сколько судей уже оценили видно в кабинете участника. После оглашения там же лист оценок с комментариями.',
    () => phone('part', 'Кабинет участника: работа BK-303, на оценке, оценки и комментарии судей'), () => pill(I.check, 'Работа BK-303', 'на оценке · 4 из 4', 'pb')],
  ['Судья', 'Судья оценивает с телефона и не видит имён', 'В списке только номера работ. Баллы ставятся нажатием, сумма считается сама, черновик сохраняется.',
    () => phone('judge-list', 'Кабинет судьи: список работ по номерам, имена участников скрыты'), () => pill(I.eyeOff, 'Работа 107', 'имя скрыто', 'pb')],
  ['Организатор', 'Организатор видит ход чемпионата', 'Сколько работ подано, сколько оценок отправлено и кто из судей ещё не закончил: всё на одном экране.',
    () => browser('org', 'Обзор организатора: этапы чемпионата, 49 работ, отправлено 86 % оценок, 10 судей', 1800, 1080), () => pill(I.gavel, 'Оценки отправлены', '86 %', 'pb')],
  ['Итоги', 'Места и Гран-при считаются сами', 'Средний процент по судьям, места по категориям и порогам, спец-призы. Организатор проверяет и публикует.',
    () => browser('results', 'Таблица итогов номинации: работы, категории, средний балл и места', 1720, 1240), () => pill(I.trophy, 'Работа 107', '81,00 % · 1 место', 'pb')],
];

// Три роли, как у людей на чемпионате: организатор, судья, участник. Подписи — что человек получает, без выдуманных отзывов.
const ROLE_CARDS = [
  ['org', I.gavel, 'Организатор', 'Весь чемпионат на одном экране', 'Работы, оплаты, судьи и итоги без таблиц и чатов.', 'Организатор с планшетом в зале чемпионата, за ней мастера работают под кольцевыми лампами'],
  ['judge', I.eyeOff, 'Судья', 'Оценивает с телефона и не видит имён', 'Баллы ставятся нажатием, сумма считается сама.', 'Судья с телефоном в зале чемпионата'],
  ['part', I.trophy, 'Участник', 'Знает, за что получила каждый балл', 'Лист оценок с комментариями судей в своём кабинете.', 'Участница с кубком на награждении, за ней розовые шары'],
];

export function render() {
  const s = st();
  const works = (s.works || []).length;
  const noms = (s.nominations || []).length;
  const judges = (s.judges || []).length;
  const demo = `#/${isUnlocked() ? 'roles' : 'login'}`;
  const pricing = s.session || isUnlocked() ? '#/pricing' : siteHref('pricing');
  const head = (id, title, lead) => `<div class="col land-head" style="gap:6px"><h2${id ? ` id="${id}"` : ''}>${title}</h2>${lead ? `<p class="muted">${lead}</p>` : ''}</div>`;
  const glass = 'style="background:rgba(255,255,255,.16);color:#fff"';
  const contact = [
    CONTACT.email ? `<a class="btn primary" href="mailto:${CONTACT.email}">Написать на почту</a>` : '',
    CONTACT.telegram ? `<a class="btn" ${glass} href="https://t.me/${CONTACT.telegram}" rel="noopener">Написать в Telegram</a>` : '',
  ].join('');
  const cards = (list, cols) => `<div class="grid-${cols}">${list.map(([icon, t, d], i) => `<section class="card stack lift" data-reveal style="gap:10px;--d:${(i % cols) * 90}ms">${ic(icon, 'var(--peach)', 'var(--brand)')}<h3>${t}</h3><p class="small muted">${d}</p></section>`).join('')}</div>`;
  const body = `
    <section class="hero land-hero">
      <span class="land-blob b1" aria-hidden="true"></span><span class="land-blob b2" aria-hidden="true"></span>
      <div class="stack land-hero-text">
        <span class="chip" style="background:rgba(255,255,255,.2);color:#fff;align-self:flex-start"><span class="live-dot"></span>Для организаторов бьюти-чемпионатов</span>
        <h1>Платформа для онлайн- и офлайн-чемпионатов по красоте</h1>
        <p class="muted" style="max-width:580px;font-size:18px">Наращивание ресниц, ламинирование, брови, ногти и перманентный макияж без таблиц, чатов и ручного подсчёта. ApexChamp принимает работы, проводит слепое судейство и сам считает проценты, места и Гран-при.</p>
        <div class="row" style="gap:12px">
          <a class="btn primary" href="${demo}">Посмотреть демо-чемпионат</a>
          <a class="btn" ${glass} href="${pricing}">Тарифы</a>
        </div>
        <span class="small land-note">Без регистрации и установки · работает в браузере и на телефоне · первый чемпионат до 30 работ бесплатно</span>
      </div>
      ${heroDemo()}
    </section>

    <section class="land-facts" aria-label="Коротко о платформе">${FACTS.map(([t, d]) => `<div class="land-fact"><b>${t}</b><span class="small muted">${d}</span></div>`).join('')}</section>

    <section class="stack" style="gap:20px">
      ${head('roles', 'Удобно всем, кто на чемпионате', 'У каждого свой кабинет и только то, что нужно ему.')}
      <div class="role-cards">${ROLE_CARDS.map(([ph, icon, tag, t, d, alt], i) => `<a class="role-card" href="${demo}" data-reveal style="--d:${i * 90}ms">
        <img src="${photo('role-' + ph)}" alt="${alt}" width="840" height="1120" loading="lazy" decoding="async">
        <span class="role-tag">${icon}${tag}</span>
        <span class="role-text"><b>${t}</b><span>${d}</span><span class="role-brand" aria-hidden="true" data-no-i18n>${logoMark()}apexchamp</span></span>
      </a>`).join('')}</div>
    </section>

    <section class="stack" style="gap:20px">
      ${head('inside', 'Как это выглядит внутри', 'Настоящие экраны демо-чемпионата. Любой из них можно открыть и потрогать.')}
      ${INSIDE.map(([tag, t, d, media, p], i) => `<div class="inside-row${i % 2 ? ' flip' : ''}" data-reveal>
        <div class="inside-media">${media()}${p()}</div>
        <div class="stack inside-text" style="gap:12px"><span class="chip" style="align-self:flex-start">${tag}</span><h3>${t}</h3><p class="muted">${d}</p><a class="btn" style="align-self:flex-start" href="${demo}">Открыть в демо</a></div>
      </div>`).join('')}
    </section>

    <section class="stack" style="gap:16px">
      ${head('', 'Как чемпионаты проходят сейчас', 'Форма для заявки, почта для чека, файлообменник для фото, таблица для баллов.')}
      ${cards(NOW, 3)}
    </section>

    <section class="stack" style="gap:16px">
      ${head('how', 'Как это работает', 'Четыре шага от пустой страницы до оглашения итогов.')}
      <div class="grid-4 land-steps">${STEPS.map(([t, d], i) => `<section class="step stack" data-reveal style="gap:10px;--d:${i * 90}ms">${stepArt(i)}<h3><span class="num-badge">${i + 1}</span>${t}</h3><p class="small muted">${d}</p></section>`).join('')}</div>
    </section>

    <section class="stack" style="gap:16px">
      ${head('features', 'Возможности', 'Всё, что нужно чемпионату: от заявки участника до церемонии награждения.')}
      ${cards(FEATURES, 3)}
    </section>

    <section class="stack" style="gap:16px">
      ${head('formats', 'Онлайн и офлайн', 'Один сервис для чемпионата по фото и для чемпионата на площадке.')}
      <div class="grid-2">${FORMATS.map(([icon, t, d, list], i) => `<section class="card ${i ? '' : 'peach'} stack" data-reveal style="gap:10px;--d:${i * 90}ms">${ic(icon, i ? 'var(--peach)' : '#fff', 'var(--brand)')}<h3>${t}</h3><p class="small">${d}</p><ul class="land-list">${list.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}</div>
    </section>

    <section class="stack" style="gap:16px">
      ${head('for', 'Кому подходит', 'Тем, кто проводит чемпионаты по ресницам, бровям, ламинированию и другим бьюти-направлениям.')}
      ${cards(AUDIENCE, 4)}
    </section>

    <section class="stack" style="gap:16px">
      ${head('', 'Каждому свой кабинет', 'Никто не видит лишнего и не ищет нужное.')}
      <div class="grid-3">${ROLES.map(([icon, bg, color, t, list], i) => `<section class="card stack lift" data-reveal style="gap:12px;--d:${i * 90}ms">${ic(icon, bg, color)}<h3>${t}</h3><ul class="land-list">${list.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}</div>
    </section>

    <section class="card dark stack" data-reveal style="gap:20px;padding:32px">
      <div class="col" style="gap:6px"><h2 style="color:#fff">Судейство, которому верят</h2><p class="muted">Главная причина участвовать в чемпионате: честная оценка и разбор работы.</p></div>
      <div class="grid-4">${TRUST.map(([icon, t, d], i) => `<div class="col" data-reveal style="gap:8px;--d:${i * 90}ms"><span class="trust-ic">${icon}</span><b>${t}</b><span class="small muted">${d}</span></div>`).join('')}</div>
    </section>

    <section class="stack" style="gap:16px">
      ${head('compare', 'Чем это лучше таблиц и общих сервисов', 'Общие сервисы для премий не знают, что такое ракурс, категория мастера и Гран-при.')}
      <div class="card flat"><div class="table-wrap"><table class="table compact land-compare">
        <thead><tr><th></th><th>Формы, таблицы и чаты</th><th>Общие сервисы для премий</th><th data-no-i18n>ApexChamp</th></tr></thead>
        <tbody>${COMPARE.map(([name, a, b, c]) => `<tr><td class="small"><b>${name}</b></td><td class="small muted">${a}</td><td class="small muted">${b}</td><td class="small"><b>${c}</b></td></tr>`).join('')}</tbody>
      </table></div></div>
    </section>

    <div class="grid-2">
      <section class="card peach stack" style="gap:10px">
        <h2>Сделано под бьюти</h2>
        <p class="small">Номинации, ракурсы и категории мастеров есть с первого дня. Свои критерии можно собрать для любого направления: ногти, перманентный макияж, макияж, причёски.</p>
        <ul class="land-list">
          <li>Шаблоны критериев для наращивания, ламинирования и бровей</li>
          <li>Обязательные ракурсы фото с подсказками, как снимать</li>
          <li>Категории: юниор, мастер, эксперт. Места считаются отдельно</li>
          <li>Гран-при по направлениям и спец-призы судей</li>
          <li>Свои цвета, логотип и страница чемпионата</li>
        </ul>
      </section>
      <section class="card stack" style="gap:10px">
        <h2>Проверено на настоящей ведомости</h2>
        <p class="small">Правила подсчёта сверены с ведомостью прошедшего чемпионата: проценты сошлись до сотых.</p>
        <div class="grid-3" style="gap:12px">
          <div class="kpi"><span class="value" data-count="${noms}">${noms}</span><span class="label">номинаций</span></div>
          <div class="kpi"><span class="value" data-count="${works}">${works}</span><span class="label">работ</span></div>
          <div class="kpi"><span class="value" data-count="${judges}">${judges}</span><span class="label">судей</span></div>
        </div>
        <p class="xs muted">Это данные демо-чемпионата: его можно открыть и пройти за любую роль.</p>
        <a class="btn s" style="align-self:flex-start" href="${demo}">Открыть демо</a>
      </section>
    </div>

    <section class="stack" style="gap:16px">
      ${head('', 'Сколько стоит', 'Платите за размер чемпионата: онлайн за работу, офлайн за участника. Первый чемпионат до 30 работ бесплатно.')}
      <div class="grid-3">${PLAN_IDS.map((id) => `<section class="card stack" style="gap:8px"><h3>${TARIFFS[id].name}</h3><p class="small muted">${TARIFFS[id].lead}</p><b class="land-price"><span data-no-i18n>${rub(TARIFFS[id].online.min)}</span></b><span class="xs muted">минимум за чемпионат</span></section>`).join('')}</div>
      <a class="btn dark" style="align-self:flex-start" href="${pricing}">Смотреть тарифы</a>
    </section>

    <section class="stack" style="gap:16px">
      ${head('faq', 'Вопросы и ответы', '')}
      <div class="card flat land-faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p class="small muted">${a}</p></details>`).join('')}</div>
    </section>

    <section class="hero stack" id="contact" style="align-items:flex-start">
      ${contact
    ? `<h2 style="color:#fff">Покажем на вашем регламенте</h2>
      <p class="muted" style="max-width:640px">Пришлите номинации и критерии вашего чемпионата. Соберём его в системе и покажем, как он будет выглядеть для судей и участников.</p>
      <div class="row" style="gap:12px">${contact}<a class="btn" ${glass} href="${demo}">Посмотреть демо-чемпионат</a></div>`
    : `<h2 style="color:#fff">Пройдите чемпионат за любую роль</h2>
      <p class="muted" style="max-width:640px">В демо-чемпионате ${noms} номинаций, ${works} работ и ${judges} судей. Откройте его как организатор, судья или участник, без регистрации.</p>
      <a class="btn primary" href="${demo}">Посмотреть демо-чемпионат</a>`}
    </section>`;
  return shell('landing', body);
}
