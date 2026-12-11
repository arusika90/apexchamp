// Лендинг платформы: продаёт ApexChamp организаторам чемпионатов.
// Структура — как у похожих сервисов (см. notes/08-рынок-и-лендинг.md). Отзывов и счётчиков клиентов нет намеренно.
import { st } from '../store.js';
import { I } from '../ui.js';
import { shell } from './common.js';
import { isUnlocked } from '../gate.js';

const ic = (svg, bg, color) => `<span class="icon-sq" style="background:${bg};color:${color}">${svg}</span>`;

const NOW = [
  [I.chat, 'Фото в мессенджерах', 'Работы приходят в чаты, на почту и в файлообменники. Что-то теряется, участник не знает, дошло ли.'],
  [I.table, 'Таблицы и бумага', 'Баллы переносят вручную из форм и листов. Одна ошибка в формуле — и место уходит не тому.'],
  [I.help, 'Споры об оценках', 'Участник видит только итог. Почему такой балл и что сказал судья — непонятно.'],
];

const STEPS = [
  ['Соберите чемпионат', 'Номинации, критерии с баллами, ракурсы фото, сроки и пороги мест. Есть готовые шаблоны для ресниц, ламинирования и бровей.'],
  ['Участники подают работы', 'Каждый загружает фото по ракурсам в своём кабинете. Работа получает номер — имя видит только организатор.'],
  ['Судьи оценивают вслепую', 'Судья видит номер работы и фото, ставит баллы кнопками и пишет комментарий. С телефона или компьютера.'],
  ['Итоги считаются сами', 'Проценты, места по категориям и Гран-при. Публикуете одной кнопкой: участники видят разбор, гости — таблицу.'],
];

const ROLES = [
  [I.sliders, 'var(--peach)', 'var(--brand)', 'Организатору', ['Видно, кто из судей не закончил, и можно напомнить', 'Работы с большим разбросом оценок подсвечены', 'Оплата, приглашения и этапы — в одном месте']],
  [I.gavel, 'var(--lemon)', 'var(--warn)', 'Судье', ['Только номера работ: ни имён, ни чужих оценок', 'Баллы выбираются кнопками, всё сохраняется само', 'Можно взять отвод, если узнал работу ученицы']],
  [I.user, 'var(--ok-bg)', 'var(--ok)', 'Участнику', ['Оценки каждого судьи по каждому критерию', 'Комментарии: что получилось и над чем работать', 'Процент и место — в кабинете сразу после оглашения']],
];

const TRUST = [
  [I.eyeOff, 'Слепое судейство', 'Судьи видят работу только по номеру и не знают оценок друг друга.'],
  [I.history, 'Журнал правок', 'Организатор может исправить оценку, но всегда видно кто, когда и что поменял.'],
  [I.lock, 'Оценки закрываются', 'Оценки меняются только во время судейства. После публикации итоги не «едут».'],
  [I.chat, 'Обратная связь каждому', 'Комментарий судьи обязателен. Участник получает разбор, а не только место.'],
];

const FAQ = [
  ['Видят ли судьи имена участников?', 'Нет. Судья видит номер работы, номинацию, категорию мастера и фото. Имена, инстаграм и страну видит только организатор.'],
  ['Что если судья не успел оценить?', 'На обзоре видно, кто не закончил, и можно отправить напоминание. Процент считается по отправленным ведомостям.'],
  ['Можно ли исправить оценку?', 'Да, пока идёт судейство. Судья правит отправленную оценку сам или через организатора — как решит организатор. Организатор может исправить оценку до публикации, правка попадает в журнал.'],
  ['Подходит ли для очного чемпионата?', 'Да. Судьи ставят баллы с телефона прямо на площадке, фото работ загружает организатор или участник.'],
  ['Свои критерии и правила мест?', 'Критерии, максимумы баллов, пороги мест и правило Гран-при настраиваются отдельно для каждого чемпионата.'],
  ['На каких языках работает?', 'Русский и английский есть у всех. Испанский и другие языки организатор подключает к своему чемпионату.'],
  ['Сколько времени на запуск?', 'Чемпионат по шаблону собирается за вечер: мастер из шести шагов ведёт от названия до открытия приёма работ.'],
];

// Мини-ведомость в первом экране: показывает продукт в действии. Чистый CSS, без данных и без смысла для скринридера.
function heroDemo() {
  const rows = [['Изгиб', 92], ['Чистота', 84], ['Симметричность', 97]];
  return `
    <div class="hero-demo" aria-hidden="true">
      <div class="hd-card">
        <div class="row-between"><b>Работа LM-104</b><span class="chip ok hd-sent">Отправлено</span></div>
        ${rows.map(([name, v], i) => `<div class="hd-row"><span class="small">${name}</span><span class="hd-bar"><i style="--w:${v}%;--i:${i}"></i></span></div>`).join('')}
        <div class="row-between hd-total"><span class="small muted">Средний процент</span><b class="hd-pct">91,0 %</b></div>
      </div>
      <div class="hd-place"><span class="place p1">1 место</span></div>
      <div class="hd-note"><span class="small"><b>Судья 2</b></span><span class="xs muted">Отличная работа.</span></div>
    </div>`;
}

export function render() {
  const s = st();
  const works = (s.works || []).length;
  const noms = (s.nominations || []).length;
  const judges = (s.judges || []).length;
  const body = `
    <section class="hero land-hero">
      <span class="land-blob b1" aria-hidden="true"></span><span class="land-blob b2" aria-hidden="true"></span>
      <div class="stack land-hero-text">
        <span class="chip" style="background:rgba(255,255,255,.2);color:#fff;align-self:flex-start"><span class="live-dot"></span>Для организаторов бьюти-чемпионатов</span>
        <h1>Чемпионат без таблиц,<br>чатов и ручного подсчёта</h1>
        <p class="muted" style="max-width:560px;font-size:18px">ApexChamp принимает работы, проводит слепое судейство и сам считает проценты, места и Гран-при. Участник получает оценки и комментарии каждого судьи.</p>
        <div class="row" style="gap:12px">
          <a class="btn primary" href="#/${isUnlocked() ? 'roles' : 'login'}">Посмотреть демо-чемпионат</a>
          <a class="btn" style="background:rgba(255,255,255,.16);color:#fff" href="#/pricing">Тарифы</a>
        </div>
      </div>
      ${heroDemo()}
    </section>

    <section class="stack" style="gap:16px">
      <div class="col" style="gap:6px"><h2>Как чемпионаты проходят сейчас</h2><p class="muted">Форма для заявки, почта для чека, файлообменник для фото, таблица для баллов.</p></div>
      <div class="grid-3">${NOW.map(([icon, t, d], i) => `<section class="card stack lift" data-reveal style="gap:10px;--d:${i * 90}ms">${ic(icon, 'var(--peach)', 'var(--brand)')}<h3>${t}</h3><p class="small muted">${d}</p></section>`).join('')}</div>
    </section>

    <section class="stack" style="gap:16px">
      <div class="col" style="gap:6px"><h2>Как это работает</h2><p class="muted">Четыре шага от пустой страницы до оглашения итогов.</p></div>
      <div class="grid-4 land-steps">${STEPS.map(([t, d], i) => `<section class="card stack lift" data-reveal style="gap:10px;--d:${i * 90}ms"><span class="num-badge">${i + 1}</span><h3>${t}</h3><p class="small muted">${d}</p></section>`).join('')}</div>
    </section>

    <section class="stack" style="gap:16px">
      <div class="col" style="gap:6px"><h2>Каждому — свой кабинет</h2><p class="muted">Никто не видит лишнего и не ищет нужное.</p></div>
      <div class="grid-3">${ROLES.map(([icon, bg, color, t, list], i) => `<section class="card stack lift" data-reveal style="gap:12px;--d:${i * 90}ms">${ic(icon, bg, color)}<h3>${t}</h3><ul class="land-list">${list.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}</div>
    </section>

    <section class="card dark stack" data-reveal style="gap:20px;padding:32px">
      <div class="col" style="gap:6px"><h2 style="color:#fff">Судейство, которому верят</h2><p class="muted">Главная причина участвовать в чемпионате — честная оценка и разбор работы.</p></div>
      <div class="grid-4">${TRUST.map(([icon, t, d], i) => `<div class="col" data-reveal style="gap:8px;--d:${i * 90}ms"><span class="trust-ic">${icon}</span><b>${t}</b><span class="small muted">${d}</span></div>`).join('')}</div>
    </section>

    <div class="grid-2">
      <section class="card peach stack" style="gap:10px">
        <h2>Сделано под бьюти</h2>
        <p class="small">Общие сервисы для премий не знают, что такое ракурс, категория мастера и Гран-при. Здесь это есть с первого дня.</p>
        <ul class="land-list">
          <li>Шаблоны критериев для наращивания, ламинирования и бровей</li>
          <li>Обязательные ракурсы фото с подсказками, как снимать</li>
          <li>Категории: юниор, мастер, эксперт — места считаются отдельно</li>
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
        <a class="btn s" style="align-self:flex-start" href="#/${isUnlocked() ? 'roles' : 'login'}">Открыть демо</a>
      </section>
    </div>

    <section class="card row-between" style="gap:20px;padding:28px 32px">
      <div class="col" style="gap:6px;max-width:640px">
        <h2>От 2 900 ₽ за чемпионат</h2>
        <p class="muted">Цена зависит от размера: онлайн — от 50 ₽ за работу, офлайн — от 50 ₽ за участника. Полный чемпионат на 60 работ — 15 000 ₽.</p>
      </div>
      <a class="btn dark" href="#/pricing">Смотреть тарифы</a>
    </section>

    <section class="stack" style="gap:16px">
      <h2>Вопросы и ответы</h2>
      <div class="card flat land-faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p class="small muted">${a}</p></details>`).join('')}</div>
    </section>

    <section class="hero stack" style="align-items:flex-start">
      <h2 style="color:#fff">Покажем на вашем регламенте</h2>
      <p class="muted" style="max-width:640px">Пришлите номинации и критерии вашего чемпионата — соберём его в системе и покажем, как он будет выглядеть для судей и участников.</p>
      <a class="btn primary" href="#/${isUnlocked() ? 'roles' : 'login'}">Посмотреть демо-чемпионат</a>
    </section>`;
  return shell('landing', body);
}
